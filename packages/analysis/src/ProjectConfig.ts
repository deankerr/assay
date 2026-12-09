import {
  Array,
  Context,
  Effect,
  FileSystem,
  Layer,
  Path,
  Record,
  Result,
  Schema,
} from "effect";
import { Json5 } from "effect/encoding";

export const Project = Schema.Struct({
  name: Schema.String,
  // The absolute path of the project's git checkout.
  root: Schema.String,
});

export class ProjectNotFound extends Schema.TaggedError<
  ProjectNotFound,
  { readonly brand: unique symbol }
>()("ProjectNotFound", { project: Schema.String }) {}

export class ProjectConfigError extends Schema.TaggedError<
  ProjectConfigError,
  { readonly brand: unique symbol }
>()("ProjectConfigError", { path: Schema.String, reason: Schema.String }) {}

// The shape of `module-viewer.jsonc`. Its paths are relative to the file.
const ConfigFile = Schema.Struct({
  dataDirectory: Schema.String,
  projects: Schema.Record(
    Schema.String,
    Schema.Struct({ root: Schema.String })
  ),
});

export class ProjectConfig extends Context.Service<
  ProjectConfig,
  {
    // The absolute path of the directory results and the action log are kept in.
    readonly dataDirectory: string;
    readonly projects: ReadonlyArray<typeof Project.Type>;
    project(name: string): Effect.Effect<typeof Project.Type, ProjectNotFound>;
  }
>()("@module-viewer/analysis/ProjectConfig") {
  static readonly layerFile = (
    path: string
  ): Layer.Layer<
    ProjectConfig,
    ProjectConfigError,
    FileSystem.FileSystem | Path.Path
  > =>
    Layer.effect(
      ProjectConfig,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const paths = yield* Path.Path;
        const file = paths.resolve(path);

        const fail = (reason: string) =>
          new ProjectConfigError({ path: file, reason });

        const text = yield* fs
          .readFileString(file)
          .pipe(Effect.mapError((error) => fail(error.message)));

        // JSON5 and not JSONC: the formatter leaves trailing commas, which
        // Effect's JSONC parser rejects.
        const parsed = yield* Effect.fromResult(
          Result.mapError(Json5.parse(text), (error) => fail(error.message))
        );

        const config = yield* Schema.decodeUnknownEffect(ConfigFile)(
          parsed
        ).pipe(Effect.mapError((error) => fail(error.message)));

        const directory = paths.dirname(file);

        const byName = Record.map(config.projects, ({ root }, name) => ({
          name,
          root: paths.resolve(directory, root),
        }));

        const projects = Record.values(byName);

        yield* Effect.logInfo("config loaded").pipe(
          Effect.annotateLogs({
            module: "ProjectConfig",
            path: file,
            projects: Array.length(projects),
          })
        );

        return ProjectConfig.of({
          dataDirectory: paths.resolve(directory, config.dataDirectory),
          project: Effect.fn("ProjectConfig.project")((name: string) =>
            Effect.mapError(
              Effect.fromOption(Record.get(byName, name)),
              () => new ProjectNotFound({ project: name })
            )
          ),
          projects,
        });
      })
    );
}
