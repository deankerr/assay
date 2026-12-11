import * as Project from "@module-viewer/domain/Project";
import {
  Array,
  Context,
  Effect,
  FileSystem,
  Layer,
  Option,
  Order,
  Path,
  Schema,
  String,
} from "effect";
import type { PlatformError } from "effect";

type Described = typeof Project.Project.Type;

export class ProjectNotFound extends Schema.TaggedError<
  ProjectNotFound,
  { readonly brand: unique symbol }
>()("ProjectNotFound", { project: Schema.String }) {}

export class ProjectExists extends Schema.TaggedError<
  ProjectExists,
  { readonly brand: unique symbol }
>()("ProjectExists", { project: Schema.String }) {}

// What was offered as a project is not one, and why.
export class ProjectRejected extends Schema.TaggedError<
  ProjectRejected,
  { readonly brand: unique symbol }
>()("ProjectRejected", { reason: Schema.String }) {}

export class ProjectCatalogError extends Schema.TaggedError<
  ProjectCatalogError,
  { readonly brand: unique symbol }
>()("ProjectCatalogError", {
  operation: Schema.String,
  reason: Schema.String,
}) {}

// Where the records are kept, one text for each project by its name, and
// what the catalog asks of a root. Both layers keep the same text.
interface Records {
  readonly isCheckout: (
    root: string
  ) => Effect.Effect<boolean, PlatformError.PlatformError>;
  readonly names: Effect.Effect<
    ReadonlyArray<string>,
    PlatformError.PlatformError
  >;
  // Where a record is kept, for the log.
  readonly locate: (name: string) => string;
  readonly read: (
    name: string
  ) => Effect.Effect<Option.Option<string>, PlatformError.PlatformError>;
  // Nothing happens when there is no such record.
  readonly remove: (
    name: string
  ) => Effect.Effect<void, PlatformError.PlatformError>;
  readonly write: (
    name: string,
    text: string
  ) => Effect.Effect<void, PlatformError.PlatformError>;
}

const Record = Schema.fromJsonString(Project.Project, { space: 2 });

const reject = (reason: string) => new ProjectRejected({ reason });

// A record that could not be read or written fails the operation it was for.
const during =
  (operation: string) =>
  <A>(effect: Effect.Effect<A, PlatformError.PlatformError>) =>
    Effect.mapError(
      effect,
      (error) => new ProjectCatalogError({ operation, reason: error.message })
    );

const logged = Effect.annotateLogs({ module: "ProjectCatalog" });

const make = (
  records: Records,
  isAbsolute: (path: string) => boolean
): ProjectCatalog["Service"] => {
  // A record that no longer decodes is as good as absent.
  const read = Effect.fnUntraced(function* (operation: string, name: string) {
    const text = yield* during(operation)(records.read(name));

    if (Option.isNone(text)) {
      return Option.none<Described>();
    }

    return yield* Schema.decodeEffect(Record)(text.value).pipe(
      Effect.asSome,
      Effect.catch((error) =>
        Effect.logWarning("project record does not decode").pipe(
          Effect.annotateLogs({
            path: records.locate(name),
            reason: error.message,
          }),
          Effect.as(Option.none<Described>())
        )
      )
    );
  });

  return ProjectCatalog.of({
    add: Effect.fn("ProjectCatalog.add")(function* (offered) {
      const name = yield* Schema.decodeEffect(Project.Name)(offered.name).pipe(
        Effect.mapError(() =>
          reject(
            `"${offered.name}" cannot name a project: a name starts with a letter or a digit, and holds only letters, digits, ".", "_" and "-".`
          )
        )
      );

      if (!isAbsolute(offered.root)) {
        return yield* reject(`"${offered.root}" is not an absolute path.`);
      }

      if (!(yield* during("add")(records.isCheckout(offered.root)))) {
        return yield* reject(`${offered.root} is not a git checkout.`);
      }

      if (Option.isSome(yield* during("add")(records.read(name)))) {
        return yield* new ProjectExists({ project: name });
      }

      const project = { name, root: offered.root };
      const text = yield* Effect.orDie(Schema.encodeEffect(Record)(project));

      yield* during("add")(records.write(name, `${text}\n`));
      yield* Effect.logInfo("project added").pipe(
        Effect.annotateLogs({ path: records.locate(name), ...project })
      );

      return project;
    }, logged),
    project: Effect.fn("ProjectCatalog.project")(function* (name: string) {
      return yield* Effect.fromOption(yield* read("project", name)).pipe(
        Effect.mapError(() => new ProjectNotFound({ project: name }))
      );
    }, logged),
    projects: Effect.gen(function* () {
      const found = yield* Effect.forEach(
        yield* during("projects")(records.names),
        (name) => read("projects", name),
        { concurrency: 16 }
      );

      return Array.sortWith(
        Array.getSomes(found),
        (project) => project.name,
        Order.String
      );
    }).pipe(Effect.withSpan("ProjectCatalog.projects"), logged),
    remove: Effect.fn("ProjectCatalog.remove")(function* (name: string) {
      yield* during("remove")(records.remove(name));
      yield* Effect.logInfo("project removed").pipe(
        Effect.annotateLogs({ project: name })
      );
    }, logged),
  });
};

const isNotFound = (error: PlatformError.PlatformError) =>
  error.reason._tag === "NotFound";

const suffix = ".json";

// The projects there are. The service that holds it is the only writer.
export class ProjectCatalog extends Context.Service<
  ProjectCatalog,
  {
    // By name.
    readonly projects: Effect.Effect<
      ReadonlyArray<Described>,
      ProjectCatalogError
    >;
    project(
      name: string
    ): Effect.Effect<Described, ProjectNotFound | ProjectCatalogError>;
    // What is offered becomes a project only if its name can be one, its
    // root is the absolute path of a git checkout, and the name is free.
    add(offered: {
      readonly name: string;
      readonly root: string;
    }): Effect.Effect<
      Described,
      ProjectExists | ProjectRejected | ProjectCatalogError
    >;
    // Removing a project there is not is not an error.
    remove(name: string): Effect.Effect<void, ProjectCatalogError>;
  }
>()("@module-viewer/project-catalog/ProjectCatalog") {
  // One JSON file per project, at `<directory>/projects/<name>.json`.
  static readonly layerFiles = (options: {
    readonly directory: string;
  }): Layer.Layer<ProjectCatalog, never, FileSystem.FileSystem | Path.Path> =>
    Layer.effect(
      ProjectCatalog,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const paths = yield* Path.Path;
        const directory = paths.join(options.directory, "projects");
        const locate = (name: string) => paths.join(directory, name + suffix);

        return make(
          {
            // A worktree has a `.git` file where a clone has the directory.
            isCheckout: (root) => fs.exists(paths.join(root, ".git")),
            locate,
            names: fs.readDirectory(directory).pipe(
              Effect.catchIf(isNotFound, () =>
                Effect.succeed(Array.empty<string>())
              ),
              Effect.map((files) =>
                Array.map(
                  Array.filter(
                    files,
                    (file) =>
                      String.endsWith(suffix)(file) &&
                      !String.startsWith(".")(file)
                  ),
                  String.slice(0, -suffix.length)
                )
              )
            ),
            read: (name) =>
              fs.readFileString(locate(name)).pipe(
                Effect.asSome,
                Effect.catchIf(isNotFound, () => Effect.succeedNone)
              ),
            remove: (name) =>
              fs
                .remove(locate(name))
                .pipe(Effect.catchIf(isNotFound, () => Effect.void)),
            // Written beside its place and then renamed, so a reader never
            // sees half a file.
            write: (name, text) =>
              Effect.gen(function* () {
                yield* fs.makeDirectory(directory, { recursive: true });

                const temporary = yield* fs.makeTempFileScoped({
                  directory,
                  prefix: ".tmp-",
                });

                yield* fs.writeFileString(temporary, text);
                yield* fs.rename(temporary, locate(name));
              }).pipe(Effect.scoped),
          },
          paths.isAbsolute
        );
      })
    );

  // Keeps the projects for the life of the layer, starting from the ones
  // given. Every absolute root is a checkout unless `isCheckout` says
  // otherwise. For tests.
  static readonly layerMemory = (
    options: {
      readonly isCheckout?: (root: string) => boolean;
      readonly projects?: ReadonlyArray<Described>;
    } = {}
  ) =>
    Layer.effect(
      ProjectCatalog,
      Effect.gen(function* () {
        const texts = new Map(
          yield* Effect.forEach(options.projects ?? [], (project) =>
            Effect.map(
              Effect.orDie(Schema.encodeEffect(Record)(project)),
              (text) => [project.name, text] as const
            )
          )
        );

        return make(
          {
            isCheckout: (root) =>
              Effect.sync(() => options.isCheckout?.(root) ?? true),
            locate: (name) => `memory:${name}`,
            names: Effect.sync(() => Array.fromIterable(texts.keys())),
            read: (name) =>
              Effect.sync(() => Option.fromUndefinedOr(texts.get(name))),
            remove: (name) =>
              Effect.sync(() => {
                texts.delete(name);
              }),
            write: (name, text) =>
              Effect.sync(() => {
                texts.set(name, text);
              }),
          },
          String.startsWith("/")
        );
      })
    );
}
