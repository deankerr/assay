import { BunServices } from "@effect/platform-bun";
import { assert, describe, it, layer } from "@effect/vitest";
import { Array, Effect, FileSystem, Path } from "effect";

import * as ProjectCatalog from "./ProjectCatalog.ts";

// A data directory, and beside it one directory that is a checkout and one
// that is not.
const workspace = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const directory = yield* fs.makeTempDirectoryScoped();
  const checkout = paths.join(directory, "shop");
  const plain = paths.join(directory, "notes");

  yield* fs.makeDirectory(paths.join(checkout, ".git"), { recursive: true });
  yield* fs.makeDirectory(plain);

  return { checkout, data: paths.join(directory, "data"), plain };
});

const over = (data: string) =>
  Effect.provide(ProjectCatalog.ProjectCatalog.layerFiles({ directory: data }));

layer(BunServices.layer)("ProjectCatalog.layerFiles", (it) => {
  it.effect("keeps a project in a file of its own until it is removed", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const paths = yield* Path.Path;
      const { checkout, data } = yield* workspace;
      const file = paths.join(data, "projects", "shop.json");

      const added = yield* Effect.gen(function* () {
        const catalog = yield* ProjectCatalog.ProjectCatalog;

        assert.deepStrictEqual(yield* catalog.projects, []);

        return yield* catalog.add({ name: "shop", root: checkout });
      }).pipe(over(data));

      assert.deepStrictEqual(added, { name: "shop", root: checkout });
      assert.strictEqual(
        yield* fs.readFileString(file),
        `{\n  "name": "shop",\n  "root": "${checkout}"\n}\n`
      );

      // Another catalog over the same directory finds what the first kept.
      yield* Effect.gen(function* () {
        const catalog = yield* ProjectCatalog.ProjectCatalog;

        assert.deepStrictEqual(yield* catalog.projects, [added]);
        assert.deepStrictEqual(yield* catalog.project("shop"), added);

        yield* catalog.remove("shop");
        yield* catalog.remove("shop");

        assert.deepStrictEqual(yield* catalog.projects, []);
        assert.deepStrictEqual(
          yield* Effect.flip(catalog.project("shop")),
          new ProjectCatalog.ProjectNotFound({ project: "shop" })
        );
      }).pipe(over(data));

      assert.isFalse(yield* fs.exists(file));
    })
  );

  it.effect("takes only a free name and the absolute path of a checkout", () =>
    Effect.gen(function* () {
      const { checkout, data, plain } = yield* workspace;

      const refused = yield* Effect.gen(function* () {
        const catalog = yield* ProjectCatalog.ProjectCatalog;

        yield* catalog.add({ name: "shop", root: checkout });

        return yield* Effect.forEach(
          [
            { name: "shop", root: checkout },
            { name: "notes", root: plain },
            { name: "relative", root: "shop" },
            { name: "../up", root: checkout },
            { name: "", root: checkout },
          ],
          (offered) => Effect.flip(catalog.add(offered))
        );
      }).pipe(over(data));

      assert.deepStrictEqual(
        Array.map(refused, (error) => error._tag),
        [
          "ProjectExists",
          "ProjectRejected",
          "ProjectRejected",
          "ProjectRejected",
          "ProjectRejected",
        ]
      );
    })
  );

  it.effect("leaves out a record that does not decode", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const paths = yield* Path.Path;
      const { checkout, data } = yield* workspace;
      const records = paths.join(data, "projects");

      yield* fs.makeDirectory(records, { recursive: true });
      yield* fs.writeFileString(paths.join(records, "torn.json"), `{ "na`);

      const projects = yield* Effect.gen(function* () {
        const catalog = yield* ProjectCatalog.ProjectCatalog;

        yield* catalog.add({ name: "shop", root: checkout });

        return yield* catalog.projects;
      }).pipe(over(data));

      assert.deepStrictEqual(projects, [{ name: "shop", root: checkout }]);
    })
  );
});

describe("ProjectCatalog.layerMemory", () => {
  it.effect("starts from the projects given, by name", () =>
    Effect.gen(function* () {
      const catalog = yield* ProjectCatalog.ProjectCatalog;

      yield* catalog.add({ name: "blog", root: "/work/blog" });

      assert.deepStrictEqual(
        Array.map(yield* catalog.projects, (project) => project.name),
        ["blog", "docs", "shop"]
      );
      assert.strictEqual(
        (yield* Effect.flip(catalog.add({ name: "bare", root: "/bare" })))._tag,
        "ProjectRejected"
      );
    }).pipe(
      Effect.provide(
        ProjectCatalog.ProjectCatalog.layerMemory({
          isCheckout: (root) => root !== "/bare",
          projects: [
            { name: "shop", root: "/work/shop" },
            { name: "docs", root: "/work/docs" },
          ],
        })
      )
    )
  );
});
