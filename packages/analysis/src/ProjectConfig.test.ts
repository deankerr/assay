import { BunServices } from "@effect/platform-bun";
import { assert, layer } from "@effect/vitest";
import { Array, Effect, FileSystem, Path } from "effect";

import * as ProjectConfig from "./ProjectConfig.ts";

const writeConfig = Effect.fn("writeConfig")(function* (text: string) {
  const fs = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const directory = yield* fs.makeTempDirectoryScoped();
  const file = paths.join(directory, "module-viewer.jsonc");

  yield* fs.writeFileString(file, text);

  return { directory, file };
});

const loadError = (file: string) =>
  Effect.service(ProjectConfig.ProjectConfig).pipe(
    Effect.provide(ProjectConfig.ProjectConfig.layerFile(file)),
    Effect.flip
  );

layer(BunServices.layer)("ProjectConfig.layerFile", (it) => {
  it.effect("resolves the paths in the file against its directory", () =>
    Effect.gen(function* () {
      const paths = yield* Path.Path;

      const { directory, file } = yield* writeConfig(`{
        // Comments and trailing commas, as the formatter leaves them.
        "dataDirectory": "data",
        "projects": {
          "beside": { "root": "../beside" },
          "here": { "root": "." },
          "elsewhere": { "root": "/srv/elsewhere" },
        },
      }`);

      const { config, here, missing } = yield* Effect.gen(function* () {
        const service = yield* ProjectConfig.ProjectConfig;

        return {
          config: service,
          here: yield* service.project("here"),
          missing: yield* Effect.flip(service.project("nowhere")),
        };
      }).pipe(Effect.provide(ProjectConfig.ProjectConfig.layerFile(file)));

      assert.strictEqual(config.dataDirectory, paths.join(directory, "data"));
      assert.deepStrictEqual(config.projects, [
        { name: "beside", root: paths.join(directory, "..", "beside") },
        { name: "here", root: directory },
        { name: "elsewhere", root: "/srv/elsewhere" },
      ]);
      assert.deepStrictEqual(here, { name: "here", root: directory });
      assert.deepStrictEqual(
        missing,
        new ProjectConfig.ProjectNotFound({ project: "nowhere" })
      );
    })
  );

  it.effect("fails for a file that is missing or is not a config", () =>
    Effect.gen(function* () {
      const paths = yield* Path.Path;
      const { directory } = yield* writeConfig("");
      const absent = paths.join(directory, "absent.jsonc");
      const truncated = yield* writeConfig(`{ "dataDirectory": `);

      const rootless = yield* writeConfig(
        `{ "dataDirectory": "data", "projects": { "here": {} } }`
      );

      const errors = yield* Effect.forEach(
        [absent, truncated.file, rootless.file],
        loadError
      );

      assert.deepStrictEqual(
        Array.map(errors, (error) => [error._tag, error.path]),
        [
          ["ProjectConfigError", absent],
          ["ProjectConfigError", truncated.file],
          ["ProjectConfigError", rootless.file],
        ]
      );
    })
  );
});
