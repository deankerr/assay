import { assert, describe, it } from "@effect/vitest";
import * as DataStore from "@module-viewer/analysis/DataStore";
import * as ProjectConfig from "@module-viewer/analysis/ProjectConfig";
import * as ImportGraph from "@module-viewer/domain/ImportGraph";
import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import * as ModuleSizes from "@module-viewer/domain/ModuleSizes";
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
  String,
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
// nothing stored.
const projects = [
  { name: "shop", root: "/work/shop" },
  { name: "half", root: "/work/half" },
  { name: "blank", root: "/work/blank" },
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

    yield* store.put(
      PackageInventory.kind,
      { input: "r1", project: "shop" },
      inventory
    );
    yield* TestClock.adjust("1 second");
    yield* store.put(
      ImportGraph.kind,
      { input: "r1", project: "shop" },
      imports
    );
    yield* store.put(
      PackageInventory.kind,
      { input: "r7", project: "half" },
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
  reason: Schema.optionalKey(Schema.String),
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
            (entry) => `${entry.kind} ${entry.input}`
          ),
        })),
        [
          {
            name: "shop",
            results: ["import-graph r1", "package-inventory r1"],
          },
          { name: "half", results: ["package-inventory r7"] },
          { name: "blank", results: [] },
        ]
      );
    }).pipe(Effect.provide(served))
  );

  it.effect("serves each view with the revision it was derived from", () => {
    const logged = capture();

    return Effect.gen(function* () {
      const api = yield* client;

      assert.deepStrictEqual(yield* api.GetModuleSizes({ project: "shop" }), {
        data: ModuleSizes.derive(inventory),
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
          view: "module-sizes",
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

  it.effect("says why a view cannot be shown", () => {
    const logged = capture();

    return Effect.gen(function* () {
      const api = yield* client;

      const unknown = yield* Effect.flip(
        api.GetModuleSizes({ project: "nope" })
      );

      const blank = yield* Effect.flip(
        api.GetModuleSizes({ project: "blank" })
      );

      // The inventory of `half` is stored, but no import graph of the same
      // revision.
      const half = yield* Effect.flip(
        api.GetModuleDependencies({ project: "half" })
      );

      assert(unknown._tag === "ViewUnavailable");
      assert.strictEqual(unknown.project, "nope");
      assert.strictEqual(unknown.view, "module-sizes");

      assert(blank._tag === "ViewUnavailable");
      assert.strictEqual(blank.view, "module-sizes");
      assert.isTrue(String.includes("package-inventory")(blank.reason));

      assert(half._tag === "ViewUnavailable");
      assert.strictEqual(half.view, "module-dependencies");
      assert.isTrue(String.includes("import-graph")(half.reason));
      assert.isTrue(String.includes("r7")(half.reason));

      assert.deepStrictEqual(
        Array.map(logged.receipts, ({ project, reason }) => [project, reason]),
        [
          ["nope", unknown.reason],
          ["blank", blank.reason],
          ["half", half.reason],
        ]
      );
    }).pipe(Effect.provide(Layer.provideMerge(served, logged.layer)));
  });
});
