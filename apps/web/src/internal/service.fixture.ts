import * as AnalysisPipeline from "@module-viewer/analysis-pipeline";
import * as DataStore from "@module-viewer/data-store";
import type * as Project from "@module-viewer/domain/Project";
import * as ProjectActionsHandlers from "@module-viewer/project-actions/ProjectActionsHandlers";
import * as ProjectConfig from "@module-viewer/project-config";
import * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Effect, Layer } from "effect";
import { TestClock } from "effect/testing";

// The service as the app's tests have it: the real actions, called in the
// test's own process, over results held in memory, projects that are only
// names, and an analysis that reads no checkout.

export const revision = "3f2a9c1d5e6b7a8091a2b3c4d5e6f708192a3b4c";

const order = "packages/core/src/Order.ts";
const pricing = "packages/core/src/Order/pricing.ts";
const tax = "packages/core/src/Order/tax.ts";
const checkout = "packages/web/src/Checkout.ts";

const inventory: typeof PackageInventory.PackageInventory.Type = {
  packages: [
    {
      directory: "packages/core",
      exports: [{ path: order, subpath: "./Order" }],
      files: [
        { lines: 300, path: "packages/core/src/Order.test.ts" },
        { lines: 1200, path: order },
        { lines: 40, path: pricing },
        { lines: 25, path: tax },
      ],
      name: "@shop/core",
    },
    {
      directory: "packages/web",
      exports: [{ path: checkout, subpath: "./Checkout" }],
      files: [
        { lines: 60, path: "packages/web/src/Checkout.test.ts" },
        { lines: 240, path: checkout },
      ],
      name: "@shop/web",
    },
  ],
};

const importing = (
  from: string,
  to: string,
  name: string,
  typeOnly = false
): typeof ImportGraph.Import.Type => ({
  from,
  names: [name],
  specifier: to,
  target: { _tag: "File", path: to },
  typeOnly,
});

// Checkout imports Order, which imports pricing and tax; those two import
// each other.
const imports: typeof ImportGraph.ImportGraph.Type = {
  imports: [
    importing(checkout, order, "Order"),
    importing(order, pricing, "price"),
    importing(order, tax, "Tax", true),
    importing(pricing, tax, "rate"),
    importing(tax, pricing, "Price", true),
  ],
};

// The revision an analysis finds every checkout at.
export const analysedRevision = "9c1d5e6b7a8091a2b3c4d5e6f708192a3b4c3f2a";

const config = (names: ReadonlyArray<string>) => {
  const projects: ReadonlyArray<typeof Project.Project.Type> = Array.map(
    names,
    (name) => ({ name, root: `/work/${name}` })
  );

  return Layer.succeed(
    ProjectConfig.ProjectConfig,
    ProjectConfig.ProjectConfig.of({
      dataDirectory: "/work/data",
      project: (name) =>
        Effect.fromOption(
          Array.findFirst(projects, (project) => project.name === name),
          () => new ProjectConfig.ProjectNotFound({ project: name })
        ),
      projects,
    })
  );
};

// `shop` has everything stored and `docs` has a result that only some views
// read, both from the same moment.
const seeded = Layer.effectDiscard(
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;

    yield* TestClock.setTime(Date.parse("2026-12-09T14:32:05Z"));
    yield* store.put(ImportGraph.kind, { project: "shop", revision }, imports);
    yield* store.put(
      PackageInventory.kind,
      { project: "shop", revision },
      inventory
    );
    yield* store.put(
      PackageInventory.kind,
      { project: "docs", revision },
      inventory
    );
  })
).pipe(Layer.provideMerge(DataStore.DataStore.layerMemory));

// Stores both results at `analysedRevision`, a second after whatever was
// stored last. The checkout of `docs` cannot be read.
const pipeline = Layer.effect(
  AnalysisPipeline.AnalysisPipeline,
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;

    return AnalysisPipeline.AnalysisPipeline.of({
      run: Effect.fnUntraced(function* ({ name, root }) {
        if (name === "docs") {
          return yield* new AnalysisPipeline.CheckoutError({
            project: name,
            reason: `${root} is not a git checkout`,
          });
        }

        const address = { project: name, revision: analysedRevision };

        yield* TestClock.adjust("1 second");
        yield* store.put(ImportGraph.kind, address, imports);
        yield* store.put(PackageInventory.kind, address, inventory);

        const report: AnalysisPipeline.RunReport = {
          project: name,
          results: [
            { kind: "package-inventory", outcome: "computed", version: 1 },
            { kind: "import-graph", outcome: "computed", version: 1 },
          ],
          revision: analysedRevision,
        };

        return report;
      }),
    });
  })
);

const service = (projects: ReadonlyArray<string>) =>
  ProjectActionsHandlers.layerClient.pipe(
    Layer.provide(ProjectActionsHandlers.layer),
    Layer.provide(pipeline),
    Layer.provide(seeded),
    Layer.provide(config(projects))
  );

// A service configured with `shop`, `docs` and `blog`, the last of which has
// not been analysed.
export const served = service(["shop", "docs", "blog"]);

// A service with no project configured.
export const nothingConfigured = service([]);
