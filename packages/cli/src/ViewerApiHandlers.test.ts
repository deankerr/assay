import { assert, describe, it } from "@effect/vitest";
import * as DataStore from "@module-viewer/analysis/DataStore";
import * as ProjectConfig from "@module-viewer/analysis/ProjectConfig";
import * as ImportGraph from "@module-viewer/domain/ImportGraph";
import * as LineCounts from "@module-viewer/domain/LineCounts";
import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import * as PackageInventory from "@module-viewer/domain/PackageInventory";
import * as ViewerApi from "@module-viewer/domain/ViewerApi";
import {
  Array,
  Effect,
  Layer,
  Logger,
  Option,
  References,
  Schema,
} from "effect";
import { RpcTest } from "effect/rpc";
import { TestClock } from "effect/testing";

import * as ViewerApiHandlers from "./ViewerApiHandlers.ts";

const inventory: typeof PackageInventory.PackageInventory.Type = {
  packages: [
    {
      directory: "packages/shop",
      exports: [],
      files: [
        { lines: 10, path: "packages/shop/src/Cart.ts" },
        { lines: 20, path: "packages/shop/src/Order.ts" },
      ],
      name: "@acme/shop",
    },
  ],
};

const imports: typeof ImportGraph.ImportGraph.Type = {
  imports: [
    {
      from: "packages/shop/src/Cart.ts",
      names: ["Order"],
      specifier: "./Order.ts",
      target: { _tag: "File", path: "packages/shop/src/Order.ts" },
      typeOnly: false,
    },
  ],
};

// `shop` is fully analysed, `half` has only its inventory and `blank` has
// nothing stored. `ahead` is fully analysed at one revision, and then has
// only its inventory at a newer one.
const projects = [
  { name: "shop", root: "/work/shop" },
  { name: "half", root: "/work/half" },
  { name: "blank", root: "/work/blank" },
  { name: "ahead", root: "/work/ahead" },
];

const config = Layer.succeed(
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

const seeded = Layer.effectDiscard(
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;

    const shop = { project: "shop", revision: "r1" };
    const older = { project: "ahead", revision: "r3" };

    yield* store.put(PackageInventory.kind, shop, inventory);
    yield* store.put(PackageInventory.kind, older, inventory);
    yield* store.put(ImportGraph.kind, older, imports);
    yield* TestClock.adjust("1 second");
    yield* store.put(ImportGraph.kind, shop, imports);
    yield* store.put(
      PackageInventory.kind,
      { project: "half", revision: "r7" },
      inventory
    );
    yield* store.put(
      PackageInventory.kind,
      { project: "ahead", revision: "r4" },
      inventory
    );
  })
).pipe(Layer.provideMerge(DataStore.DataStore.layerMemory));

const served = ViewerApiHandlers.layer.pipe(
  Layer.provide(seeded),
  Layer.provide(config)
);

const client = RpcTest.makeClient(ViewerApi.ViewerApi);

// Collects what ViewerApi logs about its requests, among the lines other
// modules log.
const Receipt = Schema.Struct({
  module: Schema.Literal("ViewerApi"),
  project: Schema.String,
  missing: Schema.optionalKey(Schema.Array(Schema.String)),
  revision: Schema.optionalKey(Schema.String),
  view: Schema.String,
});

const capture = () => {
  const receipts: Array<typeof Receipt.Type> = [];

  return {
    layer: Logger.layer([
      Logger.make(({ fiber }) => {
        receipts.push(
          ...Option.toArray(
            Schema.decodeUnknownOption(Receipt)(
              fiber.getRef(References.CurrentLogAnnotations)
            )
          )
        );
      }),
    ]),
    receipts,
  };
};

describe("ViewerApi handlers", () => {
  it.effect("lists every project with what is stored for it", () =>
    Effect.gen(function* () {
      const api = yield* client;
      const listed = yield* api.ListProjects();

      assert.deepStrictEqual(
        Array.map(listed, ({ name, results }) => ({
          name,
          results: Array.map(
            results,
            (entry) => `${entry.kind} ${entry.revision}`
          ),
        })),
        [
          {
            name: "shop",
            results: ["import-graph r1", "package-inventory r1"],
          },
          { name: "half", results: ["package-inventory r7"] },
          { name: "blank", results: [] },
          {
            name: "ahead",
            results: [
              "package-inventory r4",
              "package-inventory r3",
              "import-graph r3",
            ],
          },
        ]
      );
    }).pipe(Effect.provide(served))
  );

  it.effect("serves each view with the revision it was derived from", () => {
    const logged = capture();

    return Effect.gen(function* () {
      const api = yield* client;

      assert.deepStrictEqual(yield* api.GetLineCounts({ project: "shop" }), {
        data: LineCounts.derive(inventory),
        revision: "r1",
      });
      assert.deepStrictEqual(
        yield* api.GetModuleDependencies({ project: "shop" }),
        { data: ModuleDependencies.derive(inventory, imports), revision: "r1" }
      );
      assert.deepStrictEqual(logged.receipts, [
        {
          module: "ViewerApi",
          project: "shop",
          revision: "r1",
          view: "line-counts",
        },
        {
          module: "ViewerApi",
          project: "shop",
          revision: "r1",
          view: "module-dependencies",
        },
      ]);
    }).pipe(Effect.provide(Layer.provideMerge(served, logged.layer)));
  });

  it.effect(
    "serves a view from the newest revision that has all it reads",
    () =>
      Effect.gen(function* () {
        const api = yield* client;
        const counts = yield* api.GetLineCounts({ project: "ahead" });

        const dependencies = yield* api.GetModuleDependencies({
          project: "ahead",
        });

        assert.strictEqual(counts.revision, "r4");
        assert.strictEqual(dependencies.revision, "r3");
      }).pipe(Effect.provide(served))
  );

  it.effect("says what a view that cannot be shown is missing", () => {
    const logged = capture();

    return Effect.gen(function* () {
      const api = yield* client;

      const unknown = yield* Effect.flip(
        api.GetLineCounts({ project: "nope" })
      );

      const blank = yield* Effect.flip(
        api.GetModuleDependencies({ project: "blank" })
      );

      // The inventory of `half` is stored, but no import graph of the same
      // revision.
      const half = yield* Effect.flip(
        api.GetModuleDependencies({ project: "half" })
      );

      assert.deepStrictEqual(
        unknown,
        new ViewerApi.ProjectUnknown({ project: "nope" })
      );
      assert.deepStrictEqual(
        blank,
        new ViewerApi.ViewUnavailable({
          missing: ["package-inventory", "import-graph"],
          project: "blank",
          view: "module-dependencies",
        })
      );
      assert.deepStrictEqual(
        half,
        new ViewerApi.ViewUnavailable({
          missing: ["import-graph"],
          project: "half",
          view: "module-dependencies",
        })
      );

      assert.deepStrictEqual(
        Array.map(logged.receipts, ({ missing, project }) => [
          project,
          missing,
        ]),
        [
          ["nope", undefined],
          ["blank", ["package-inventory", "import-graph"]],
          ["half", ["import-graph"]],
        ]
      );
    }).pipe(Effect.provide(Layer.provideMerge(served, logged.layer)));
  });
});
