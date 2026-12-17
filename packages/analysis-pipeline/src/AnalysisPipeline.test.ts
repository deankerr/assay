import { BunServices } from "@effect/platform-bun";
import { assert, layer } from "@effect/vitest";
import * as DataStore from "@module-viewer/data-store";
import * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Effect, Layer, Option, String } from "effect";

import * as AnalysisPipeline from "./AnalysisPipeline.ts";
import * as Fixture from "./Checkout.fixture.ts";

// A checkout with one commit: a package whose one module imports another.
const makeCheckout = Effect.fn("makeCheckout")(function* () {
  const { commit, project, write } = yield* Fixture.empty("fixture");

  yield* write("package.json", `{ "name": "fixture" }`);
  yield* write("src/a.ts", `import "./b.ts";\n`);
  yield* write("src/b.ts", "");

  return { head: yield* commit("first"), project, write };
});

const report = (revision: string, outcome: "computed" | "reused") => ({
  project: "fixture",
  results: [
    { kind: "package-inventory", outcome, version: 2 },
    { kind: "import-graph", outcome, version: 3 },
    { kind: "module-symbols", outcome, version: 3 },
    { kind: "agent-docs", outcome, version: 1 },
    { kind: "dependency-docs", outcome, version: 1 },
  ],
  revision,
});

layer(
  AnalysisPipeline.AnalysisPipeline.layer.pipe(
    Layer.provideMerge(DataStore.DataStore.layerMemory),
    Layer.provideMerge(BunServices.layer)
  )
)("AnalysisPipeline.run", (it) => {
  it.effect("computes each kind once for a revision and stores it", () =>
    Effect.gen(function* () {
      const { run } = yield* AnalysisPipeline.AnalysisPipeline;
      const store = yield* DataStore.DataStore;
      const { head, project, write } = yield* makeCheckout();

      assert.deepStrictEqual(yield* run(project), report(head, "computed"));
      assert.deepStrictEqual(yield* run(project), report(head, "reused"));

      const graph = yield* store.get(ImportGraph.kind, {
        project: "fixture",
        revision: head,
      });

      assert.deepStrictEqual(
        Option.map(graph, ({ imports }) => imports),
        Option.some([
          {
            form: "static" as const,
            from: "src/a.ts",
            members: [],
            names: [],
            specifier: "./b.ts",
            target: { _tag: "File" as const, path: "src/b.ts" },
            typeOnly: false,
          },
        ])
      );

      // An uncommitted change is another revision of the same commit.
      yield* write("src/b.ts", "export const b = 1;\n");
      const changed = yield* run(project);

      assert.isTrue(String.startsWith(`${head}+`)(changed.revision));
      assert.deepStrictEqual(changed, report(changed.revision, "computed"));
    })
  );

  it.effect("gives the import analysis the inventory that was stored", () =>
    Effect.gen(function* () {
      const { run } = yield* AnalysisPipeline.AnalysisPipeline;
      const store = yield* DataStore.DataStore;
      const { head, project } = yield* makeCheckout();
      // Under another name, since a checkout made in the same second as the
      // first test's has the same head.
      const address = { project: "other", revision: head };

      yield* store.put(PackageInventory.kind, address, { packages: [] });

      const { results } = yield* run({ ...project, name: "other" });
      const graph = yield* store.get(ImportGraph.kind, address);

      assert.deepStrictEqual(results, [
        { kind: "package-inventory", outcome: "reused", version: 2 },
        { kind: "import-graph", outcome: "computed", version: 3 },
        { kind: "module-symbols", outcome: "computed", version: 3 },
        { kind: "agent-docs", outcome: "computed", version: 1 },
        { kind: "dependency-docs", outcome: "computed", version: 1 },
      ]);
      assert.deepStrictEqual(graph, Option.some({ imports: [] }));
    })
  );

  it.effect("fails for a project whose root is not a git checkout", () =>
    Effect.gen(function* () {
      const { run } = yield* AnalysisPipeline.AnalysisPipeline;

      const error = yield* Effect.flip(
        run({ name: "nowhere", root: "/nonexistent/module-viewer" })
      );

      assert.strictEqual(error._tag, "CheckoutError");
    })
  );
});
