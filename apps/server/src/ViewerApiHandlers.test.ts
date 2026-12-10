import { assert, describe, it } from "@effect/vitest";
import * as DataStore from "@module-viewer/data-store";
import * as ResultKind from "@module-viewer/domain/ResultKind";
import * as ProjectConfig from "@module-viewer/project-config";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import * as ViewerApi from "@module-viewer/viewer-api";
import { Array, DateTime, Effect, Layer, Option, Schema } from "effect";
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

// A kind of result the server has never heard of, with a value that is not
// stored as it is held.
const Visit = ResultKind.make({
  id: "visit",
  schema: Schema.Struct({ at: Schema.DateTimeUtcFromString }),
  version: 3,
});

// `shop` has a result at each of two revisions, and `blank` has nothing
// stored.
const projects = [
  { name: "shop", root: "/work/shop" },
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
      { project: "shop", revision: "r1" },
      inventory
    );
    yield* TestClock.adjust("1 second");
    yield* store.put(
      Visit,
      { project: "shop", revision: "r2" },
      { at: DateTime.makeUnsafe("2026-12-09T14:32:05Z") }
    );
  })
).pipe(Layer.provideMerge(DataStore.DataStore.layerMemory));

const served = ViewerApiHandlers.layer.pipe(
  Layer.provide(seeded),
  Layer.provide(config)
);

const client = RpcTest.makeClient(ViewerApi.ViewerApi);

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
            (entry) => `${entry.kind} v${entry.version} ${entry.revision}`
          ),
        })),
        [
          { name: "shop", results: ["visit v3 r2", "package-inventory v1 r1"] },
          { name: "blank", results: [] },
        ]
      );
    }).pipe(Effect.provide(served))
  );

  it.effect("gives a stored result as JSON that decodes as its kind", () =>
    Effect.gen(function* () {
      const api = yield* client;

      const stored = yield* api.ReadResult({
        kind: PackageInventory.kind.id,
        project: "shop",
        revision: "r1",
        version: PackageInventory.kind.version,
      });

      const visit = yield* api.ReadResult({
        kind: "visit",
        project: "shop",
        revision: "r2",
        version: 3,
      });

      assert.deepStrictEqual(
        yield* Schema.decodeEffect(ResultKind.json(PackageInventory.kind))(
          Option.getOrNull(stored)
        ),
        inventory
      );
      assert.deepStrictEqual(
        visit,
        Option.some({ at: "2026-12-09T14:32:05.000Z" })
      );
    }).pipe(Effect.provide(served))
  );

  it.effect("gives none for a result that is not stored", () =>
    Effect.gen(function* () {
      const api = yield* client;

      const request = {
        kind: PackageInventory.kind.id,
        project: "shop",
        revision: "r1",
        version: PackageInventory.kind.version,
      };

      const absent = yield* Effect.forEach(
        [
          { ...request, revision: "r2" },
          { ...request, version: 2 },
          { ...request, kind: "import-graph" },
          { ...request, project: "blank" },
        ],
        (changed) => api.ReadResult(changed)
      );

      assert.deepStrictEqual(
        absent,
        Array.makeBy(4, () => Option.none())
      );
    }).pipe(Effect.provide(served))
  );
});
