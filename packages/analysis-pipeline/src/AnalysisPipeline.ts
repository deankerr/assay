import * as ImportGraph from "@module-viewer/analyses/ImportGraph";
import * as ImportGraphAnalysis from "@module-viewer/analyses/ImportGraphAnalysis";
import * as PackageInventory from "@module-viewer/analyses/PackageInventory";
import * as PackageInventoryAnalysis from "@module-viewer/analyses/PackageInventoryAnalysis";
import * as DataStore from "@module-viewer/data-store";
import type * as Project from "@module-viewer/domain/Project";
import type * as ResultKind from "@module-viewer/domain/ResultKind";
import * as Revision from "@module-viewer/domain/Revision";
import * as ProjectSource from "@module-viewer/project-source";
import { Context, Effect, Layer, Option, Schema } from "effect";

export const Outcome = Schema.Literals(["computed", "reused"]);

// What one run did for each kind of result.
export const RunReport = Schema.Struct({
  project: Schema.String,
  results: Schema.Array(
    Schema.Struct({
      kind: Schema.String,
      outcome: Outcome,
      version: Schema.Int,
    })
  ),
  revision: Revision.Revision,
});

export class AnalysisPipeline extends Context.Service<
  AnalysisPipeline,
  {
    // Brings every kind of result up to date for the project's current
    // revision: reuses what is stored and computes the rest.
    run(
      project: typeof Project.Project.Type
    ): Effect.Effect<
      typeof RunReport.Type,
      ProjectSource.ProjectSourceError | DataStore.DataStoreError
    >;
  }
>()("@module-viewer/analysis-pipeline/AnalysisPipeline") {
  static readonly layer: Layer.Layer<
    AnalysisPipeline,
    never,
    ProjectSource.ProjectSource | DataStore.DataStore
  > = Layer.effect(
    AnalysisPipeline,
    Effect.gen(function* () {
      const source = yield* ProjectSource.ProjectSource;
      const store = yield* DataStore.DataStore;

      const upToDate = Effect.fn("AnalysisPipeline.upToDate")(function* <A, I>(
        kind: ResultKind.ResultKind<A, I>,
        address: DataStore.Address,
        compute: () => A
      ) {
        const stored = yield* store.get(kind, address);

        const value = yield* Option.match(stored, {
          onNone: () =>
            Effect.tap(Effect.sync(compute), (computed) =>
              store.put(kind, address, computed)
            ),
          onSome: Effect.succeed,
        });

        const outcome: typeof Outcome.Type = Option.isSome(stored)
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
        const snapshot = yield* source.snapshot(project);
        const address = { project: project.name, revision: snapshot.revision };

        const inventory = yield* upToDate(PackageInventory.kind, address, () =>
          PackageInventoryAnalysis.run(snapshot)
        );

        const imports = yield* upToDate(ImportGraph.kind, address, () =>
          ImportGraphAnalysis.run(snapshot, inventory.value)
        );

        return {
          project: project.name,
          results: [inventory.result, imports.result],
          revision: snapshot.revision,
        };
      });

      return AnalysisPipeline.of({ run });
    })
  );
}
