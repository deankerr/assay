import { assert, describe, it } from "@effect/vitest";
import * as ImportGraph from "@module-viewer/analyses/ImportGraph";
import * as PackageInventory from "@module-viewer/analyses/PackageInventory";
import * as DataStore from "@module-viewer/data-store";
import * as ProjectSource from "@module-viewer/project-source";
import { Context, Effect, Layer, Option, Ref } from "effect";

import * as AnalysisPipeline from "./AnalysisPipeline.ts";

const project = { name: "fixture", root: "/fixture" };

const files = [
  { content: `{ "name": "fixture" }`, path: "package.json" },
  { content: `import "./b.ts";\n`, path: "src/a.ts" },
  { content: "", path: "src/b.ts" },
];

// The revision the stub ProjectSource reads the fixture at.
class Revision extends Context.Service<Revision, Ref.Ref<string>>()(
  "@module-viewer/analysis-pipeline/AnalysisPipeline.test/Revision"
) {
  static readonly layer = Layer.effect(Revision, Ref.make("r1"));
}

const source = Layer.effect(
  ProjectSource.ProjectSource,
  Effect.gen(function* () {
    const revision = yield* Revision;

    return ProjectSource.ProjectSource.of({
      snapshot: () =>
        Effect.map(Ref.get(revision), (current) => ({
          files,
          revision: current,
        })),
    });
  })
);

const pipeline = AnalysisPipeline.AnalysisPipeline.layer.pipe(
  Layer.provideMerge(Layer.mergeAll(source, DataStore.DataStore.layerMemory)),
  Layer.provideMerge(Revision.layer)
);

const report = (revision: string, outcome: "computed" | "reused") => ({
  project: "fixture",
  results: [
    { kind: "package-inventory", outcome, version: 1 },
    { kind: "import-graph", outcome, version: 1 },
  ],
  revision,
});

describe("AnalysisPipeline.run", () => {
  it.effect("computes each kind once for a revision and stores it", () =>
    Effect.gen(function* () {
      const { run } = yield* AnalysisPipeline.AnalysisPipeline;
      const store = yield* DataStore.DataStore;
      const revision = yield* Revision;

      assert.deepStrictEqual(yield* run(project), report("r1", "computed"));
      assert.deepStrictEqual(yield* run(project), report("r1", "reused"));

      const graph = yield* store.get(ImportGraph.kind, {
        project: "fixture",
        revision: "r1",
      });

      assert.deepStrictEqual(
        Option.map(graph, ({ imports }) => imports),
        Option.some([
          {
            from: "src/a.ts",
            names: [],
            specifier: "./b.ts",
            target: { _tag: "File" as const, path: "src/b.ts" },
            typeOnly: false,
          },
        ])
      );

      yield* Ref.set(revision, "r2");

      assert.deepStrictEqual(yield* run(project), report("r2", "computed"));
    }).pipe(Effect.provide(pipeline))
  );

  it.effect("gives the import analysis the inventory that was stored", () =>
    Effect.gen(function* () {
      const { run } = yield* AnalysisPipeline.AnalysisPipeline;
      const store = yield* DataStore.DataStore;
      const address = { project: "fixture", revision: "r1" };

      yield* store.put(PackageInventory.kind, address, { packages: [] });

      const { results } = yield* run(project);
      const graph = yield* store.get(ImportGraph.kind, address);

      assert.deepStrictEqual(results, [
        { kind: "package-inventory", outcome: "reused", version: 1 },
        { kind: "import-graph", outcome: "computed", version: 1 },
      ]);
      assert.deepStrictEqual(graph, Option.some({ imports: [] }));
    }).pipe(Effect.provide(pipeline))
  );
});
