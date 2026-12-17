import * as DataStore from "@module-viewer/data-store";
import type * as Project from "@module-viewer/domain/Project";
import type * as ResultKind from "@module-viewer/domain/ResultKind";
import type * as Revision from "@module-viewer/domain/Revision";
import * as AgentDocs from "@module-viewer/results/AgentDocs";
import * as DependencyDocs from "@module-viewer/results/DependencyDocs";
import * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Context, Effect, Layer, Option } from "effect";
import type { FileSystem, Path } from "effect";
import type { ChildProcessSpawner } from "effect/process";

import * as AgentDocsAnalysis from "./AnalysisPipeline/AgentDocsAnalysis.ts";
import * as AgentFiles from "./AnalysisPipeline/AgentFiles.ts";
import * as Checkout from "./AnalysisPipeline/Checkout.ts";
import * as DependencyDocsAnalysis from "./AnalysisPipeline/DependencyDocsAnalysis.ts";
import * as ImportGraphAnalysis from "./AnalysisPipeline/ImportGraphAnalysis.ts";
import * as ModuleSymbolsAnalysis from "./AnalysisPipeline/ModuleSymbolsAnalysis.ts";
import * as PackageInventoryAnalysis from "./AnalysisPipeline/PackageInventoryAnalysis.ts";

export { CheckoutError } from "./AnalysisPipeline/Checkout.ts";

// What one run did for each kind of result, and the revision it ran at.
export interface RunReport {
  readonly project: string;
  readonly results: ReadonlyArray<{
    readonly kind: string;
    readonly outcome: "computed" | "reused";
    readonly version: number;
  }>;
  readonly revision: typeof Revision.Revision.Type;
}

export class AnalysisPipeline extends Context.Service<
  AnalysisPipeline,
  {
    // Reads the project's git checkout and brings every kind of result up to
    // date for the revision it is at: reuses what is stored and computes the
    // rest.
    run(
      project: typeof Project.Project.Type
    ): Effect.Effect<
      RunReport,
      Checkout.CheckoutError | DataStore.DataStoreError
    >;
  }
>()("@module-viewer/analysis-pipeline/AnalysisPipeline") {
  static readonly layer: Layer.Layer<
    AnalysisPipeline,
    never,
    | DataStore.DataStore
    | ChildProcessSpawner.ChildProcessSpawner
    | FileSystem.FileSystem
    | Path.Path
  > = Layer.effect(
    AnalysisPipeline,
    Effect.gen(function* () {
      const checkout = yield* Checkout.make;
      const agentFiles = yield* AgentFiles.make;
      const store = yield* DataStore.DataStore;

      // Computes a result only when it is not stored, so what it reads is
      // only read then.
      const upToDate = Effect.fn("AnalysisPipeline.upToDate")(function* <A, I>(
        kind: ResultKind.ResultKind<A, I>,
        address: DataStore.Address,
        compute: Effect.Effect<A>
      ) {
        const stored = yield* store.get(kind, address);

        const value = yield* Option.match(stored, {
          onNone: () =>
            Effect.tap(compute, (computed) =>
              store.put(kind, address, computed)
            ),
          onSome: Effect.succeed,
        });

        const outcome: RunReport["results"][number]["outcome"] = Option.isSome(
          stored
        )
          ? "reused"
          : "computed";

        yield* Effect.logInfo(`result ${outcome}`).pipe(
          Effect.annotateLogs({
            kind: kind.id,
            module: "AnalysisPipeline",
            outcome,
            project: address.project,
            revision: address.revision,
          })
        );

        return {
          result: { kind: kind.id, outcome, version: kind.version },
          value,
        };
      });

      const run = Effect.fn("AnalysisPipeline.run")(function* (
        project: typeof Project.Project.Type
      ) {
        const snapshot = yield* checkout.snapshot(project);
        const address = { project: project.name, revision: snapshot.revision };

        const inventory = yield* upToDate(
          PackageInventory.kind,
          address,
          Effect.sync(() => PackageInventoryAnalysis.run(snapshot))
        );

        const imports = yield* upToDate(
          ImportGraph.kind,
          address,
          Effect.sync(() => ImportGraphAnalysis.run(snapshot, inventory.value))
        );

        const symbols = yield* upToDate(
          ModuleSymbols.kind,
          address,
          Effect.sync(() =>
            ModuleSymbolsAnalysis.run(snapshot, inventory.value)
          )
        );

        // These two also read node_modules, which the revision does not cover.
        // A result stored at a revision is of what was installed when it ran.
        const agentDocs = yield* upToDate(
          AgentDocs.kind,
          address,
          Effect.map(agentFiles.project(project, snapshot), (tree) =>
            AgentDocsAnalysis.run(tree, "project")
          )
        );

        const dependencyDocs = yield* upToDate(
          DependencyDocs.kind,
          address,
          Effect.map(agentFiles.packages(project), (installed) =>
            DependencyDocsAnalysis.run(snapshot, installed)
          )
        );

        return {
          project: project.name,
          results: [
            inventory.result,
            imports.result,
            symbols.result,
            agentDocs.result,
            dependencyDocs.result,
          ],
          revision: snapshot.revision,
        };
      });

      return AnalysisPipeline.of({ run });
    })
  );
}
