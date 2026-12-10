import { assert, describe, it } from "@effect/vitest";
import * as AnalysisPipeline from "@module-viewer/analysis-pipeline";
import * as DataStore from "@module-viewer/data-store";
import * as ResultKind from "@module-viewer/domain/ResultKind";
import * as ProjectConfig from "@module-viewer/project-config";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, DateTime, Effect, Layer, Option, Schema } from "effect";
import { TestClock } from "effect/testing";

import * as ProjectActions from "./ProjectActions.ts";
import * as ProjectActionsHandlers from "./ProjectActionsHandlers.ts";

const inventory: typeof PackageInventory.PackageInventory.Type = {
  packages: [
    {
      directory: "packages/shop",
      aliases: [],
      exports: [],
      files: [
        { lines: 10, path: "packages/shop/src/Cart.ts" },
        { lines: 20, path: "packages/shop/src/Order.ts" },
      ],
      name: "@acme/shop",
    },
  ],
};

// A kind of result the service has never heard of, with a value that is not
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

// A pipeline that reads no checkout: `blank` has none to read, and any other
// project is at `r9` with nothing to compute.
const pipeline = Layer.succeed(
  AnalysisPipeline.AnalysisPipeline,
  AnalysisPipeline.AnalysisPipeline.of({
    run: ({ name, root }) =>
      name === "blank"
        ? Effect.fail(
            new AnalysisPipeline.CheckoutError({
              project: name,
              reason: `${root} is not a git checkout`,
            })
          )
        : Effect.succeed({ project: name, results: [], revision: "r9" }),
  })
);

const served = ProjectActionsHandlers.layerClient.pipe(
  Layer.provide(ProjectActionsHandlers.layer),
  Layer.provide(seeded),
  Layer.provide(config),
  Layer.provide(pipeline)
);

const client = ProjectActions.Client;

describe("ProjectActions handlers", () => {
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
          {
            name: "shop",
            results: [
              "visit v3 r2",
              `package-inventory v${PackageInventory.kind.version} r1`,
            ],
          },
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
          { ...request, version: PackageInventory.kind.version + 1 },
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

  it.effect("analyses a configured project and gives the report", () =>
    Effect.gen(function* () {
      const api = yield* client;

      assert.deepStrictEqual(yield* api.AnalyzeProject({ project: "shop" }), {
        project: "shop",
        results: [],
        revision: "r9",
      });
    }).pipe(Effect.provide(served))
  );

  it.effect("says why a project was not analysed", () =>
    Effect.gen(function* () {
      const api = yield* client;

      const unknown = yield* Effect.flip(
        api.AnalyzeProject({ project: "nope" })
      );

      const unreadable = yield* Effect.flip(
        api.AnalyzeProject({ project: "blank" })
      );

      assert.deepStrictEqual(
        unknown,
        new ProjectActions.ProjectUnknown({ project: "nope" })
      );
      assert.deepStrictEqual(
        unreadable,
        new ProjectActions.AnalysisFailed({
          project: "blank",
          reason: "/work/blank is not a git checkout",
        })
      );
    }).pipe(Effect.provide(served))
  );

  it.effect("removes what is stored for one revision of a project", () =>
    Effect.gen(function* () {
      const api = yield* client;

      yield* api.DeleteRevision({ project: "shop", revision: "r1" });
      // Nothing is stored for it any more, which is not an error.
      yield* api.DeleteRevision({ project: "shop", revision: "r1" });

      const [shop] = yield* api.ListProjects();

      assert.deepStrictEqual(
        Array.map(shop?.results ?? [], (entry) => entry.revision),
        ["r2"]
      );
    }).pipe(Effect.provide(served))
  );
});
