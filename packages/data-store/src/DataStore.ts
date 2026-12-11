import * as ResultEntry from "@module-viewer/domain/ResultEntry";
import * as ResultKind from "@module-viewer/domain/ResultKind";
import type * as Revision from "@module-viewer/domain/Revision";
import {
  Array,
  Context,
  DateTime,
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

// Where one result belongs: the project, and the revision of it that was
// analysed.
export interface Address {
  readonly project: string;
  readonly revision: typeof Revision.Revision.Type;
}

type Entry = typeof ResultEntry.ResultEntry.Type;

export class DataStoreError extends Schema.TaggedError<
  DataStoreError,
  { readonly brand: unique symbol }
>()("DataStoreError", { operation: Schema.String, reason: Schema.String }) {}

// The text files results are kept in, by `/`-separated key. Both layers store
// the same keys and the same text.
interface Files {
  // Removes every key beneath a directory. Nothing happens when there is
  // none.
  readonly clear: (
    directory: string
  ) => Effect.Effect<void, PlatformError.PlatformError>;
  // The names beneath a directory, as paths relative to it. None if it does
  // not exist.
  readonly list: (
    directory: string
  ) => Effect.Effect<ReadonlyArray<string>, PlatformError.PlatformError>;
  // Where a key is kept, for the log.
  readonly locate: (key: string) => string;
  readonly read: (
    key: string
  ) => Effect.Effect<Option.Option<string>, PlatformError.PlatformError>;
  // Nothing happens when the key is not kept.
  readonly remove: (
    key: string
  ) => Effect.Effect<void, PlatformError.PlatformError>;
  readonly write: (
    key: string,
    text: string
  ) => Effect.Effect<void, PlatformError.PlatformError>;
}

const percentEncoded = (text: string) =>
  Array.join(
    Array.map(
      Array.fromIterable(new TextEncoder().encode(text)),
      (byte) => `%${String.padStart(2, "0")(byte.toString(16))}`
    ),
    ""
  );

// A name as one path segment. Two names never share a segment, and a segment
// is never empty, `.` or `..`.
const segment = (name: string) =>
  String.isEmpty(name)
    ? "%"
    : Array.join(
        Array.map(Array.fromIterable(name), (character, index) =>
          /^[\w+-]$/u.test(character) || (character === "." && index > 0)
            ? character
            : percentEncoded(character)
        ),
        ""
      );

const projectDirectory = (project: string) => `results/${segment(project)}`;

const fileKey = (kind: ResultKind.Identity, address: Address) =>
  `${projectDirectory(address.project)}/${segment(kind.id)}/v${kind.version}/${segment(address.revision)}.json`;

// How many names deep a result file is beneath a project's directory: the
// kind, the version, the file.
const fileDepth = 3;

const isResultFile = (name: string) =>
  String.endsWith(".json")(name) &&
  Array.length(String.split(name, "/")) === fileDepth;

const StoredEntry = Schema.fromJsonString(
  Schema.Struct({ entry: ResultEntry.ResultEntry })
);

const storedResult = <A, I>(kind: ResultKind.ResultKind<A, I>) =>
  Schema.fromJsonString(
    Schema.Struct({
      entry: ResultEntry.ResultEntry,
      value: ResultKind.json(kind),
    }),
    { space: 2 }
  );

const newestFirst = Order.flip(
  Order.mapInput(DateTime.Order, (entry: Entry) => entry.storedAt)
);

const receipts =
  (operation: string) =>
  <A, R>(
    effect: Effect.Effect<A, DataStoreError | PlatformError.PlatformError, R>
  ) =>
    effect.pipe(
      Effect.catchTag("PlatformError", (error) =>
        Effect.fail(new DataStoreError({ operation, reason: error.message }))
      ),
      Effect.annotateLogs({ module: "DataStore" })
    );

const make = (files: Files): DataStore["Service"] => {
  const undecodable = (key: string, reason: string) =>
    Effect.logWarning("stored result does not decode").pipe(
      Effect.annotateLogs({ path: files.locate(key), reason }),
      Effect.as(Option.none())
    );

  // What a receipt says of the one result an operation was about.
  const described = (
    kind: ResultKind.Identity,
    address: Address,
    key: string
  ) => ({
    kind: kind.id,
    path: files.locate(key),
    project: address.project,
    revision: address.revision,
    version: kind.version,
  });

  return DataStore.of({
    clear: Effect.fn("DataStore.clear")(function* (project: string) {
      yield* files.clear(projectDirectory(project));
      yield* Effect.logInfo("project cleared").pipe(
        Effect.annotateLogs({ project })
      );
    }, receipts("clear")),
    entries: Effect.fn("DataStore.entries")(function* (project: string) {
      const directory = projectDirectory(project);
      const names = yield* files.list(directory);

      const found = yield* Effect.forEach(
        Array.filter(names, isResultFile),
        Effect.fnUntraced(function* (name) {
          const key = `${directory}/${name}`;
          const text = yield* files.read(key);

          if (Option.isNone(text)) {
            return Option.none<Entry>();
          }

          return yield* Schema.decodeEffect(StoredEntry)(text.value).pipe(
            Effect.map(({ entry }) => Option.some(entry)),
            Effect.catch((error) => undecodable(key, error.message))
          );
        }),
        { concurrency: 16 }
      );

      const entries = Array.sort(Array.getSomes(found), newestFirst);

      yield* Effect.logInfo("entries listed").pipe(
        Effect.annotateLogs({ entries: Array.length(entries), project })
      );

      return entries;
    }, receipts("entries")),
    get: Effect.fn("DataStore.get")(function* <A, I>(
      kind: ResultKind.ResultKind<A, I>,
      address: Address
    ) {
      const key = fileKey(kind, address);
      const text = yield* files.read(key);

      const found = Option.isSome(text)
        ? yield* Schema.decodeEffect(storedResult(kind))(text.value).pipe(
            Effect.map(({ value }) => Option.some(value)),
            Effect.catch((error) => undecodable(key, error.message))
          )
        : Option.none<A>();

      yield* Effect.logInfo(
        Option.isSome(found) ? "result found" : "result missed"
      ).pipe(Effect.annotateLogs(described(kind, address, key)));

      return found;
    }, receipts("get")),
    put: Effect.fn("DataStore.put")(function* <A, I>(
      kind: ResultKind.ResultKind<A, I>,
      address: Address,
      value: A
    ) {
      const key = fileKey(kind, address);

      const entry: Entry = {
        kind: kind.id,
        project: address.project,
        revision: address.revision,
        storedAt: yield* DateTime.now,
        version: kind.version,
      };

      const text = yield* Schema.encodeEffect(storedResult(kind))({
        entry,
        value,
      }).pipe(
        Effect.mapError(
          (error) =>
            new DataStoreError({ operation: "put", reason: error.message })
        )
      );

      yield* files.write(key, `${text}\n`);
      yield* Effect.logInfo("result stored").pipe(
        Effect.annotateLogs(described(kind, address, key))
      );
    }, receipts("put")),
    remove: Effect.fn("DataStore.remove")(function* (address: Address) {
      const directory = projectDirectory(address.project);
      const file = `/${segment(address.revision)}.json`;

      const names = Array.filter(
        yield* files.list(directory),
        (name) => isResultFile(name) && String.endsWith(file)(name)
      );

      yield* Effect.forEach(
        names,
        (name) => files.remove(`${directory}/${name}`),
        { discard: true }
      );
      yield* Effect.logInfo("revision removed").pipe(
        Effect.annotateLogs({
          project: address.project,
          results: Array.length(names),
          revision: address.revision,
        })
      );
    }, receipts("remove")),
  });
};

const isNotFound = (error: PlatformError.PlatformError) =>
  error.reason._tag === "NotFound";

export class DataStore extends Context.Service<
  DataStore,
  {
    // A result that is missing, or no longer decodes, is `None`.
    get<A, I>(
      kind: ResultKind.ResultKind<A, I>,
      address: Address
    ): Effect.Effect<Option.Option<A>, DataStoreError>;
    put<A, I>(
      kind: ResultKind.ResultKind<A, I>,
      address: Address,
      value: A
    ): Effect.Effect<void, DataStoreError>;
    // Removes everything stored for a project at a revision: every kind, at
    // every version.
    remove(address: Address): Effect.Effect<void, DataStoreError>;
    // Removes everything stored for a project.
    clear(project: string): Effect.Effect<void, DataStoreError>;
    // Everything stored for a project, newest first.
    entries(
      project: string
    ): Effect.Effect<
      ReadonlyArray<typeof ResultEntry.ResultEntry.Type>,
      DataStoreError
    >;
  }
>()("@module-viewer/data-store/DataStore") {
  // One pretty-printed JSON file per result, at
  // `<directory>/results/<project>/<kind id>/v<version>/<revision>.json`.
  static readonly layerFiles = (options: {
    readonly directory: string;
  }): Layer.Layer<DataStore, never, FileSystem.FileSystem | Path.Path> =>
    Layer.effect(
      DataStore,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const paths = yield* Path.Path;
        const locate = (key: string) => paths.join(options.directory, key);

        return make({
          clear: (directory) =>
            fs
              .remove(locate(directory), { recursive: true })
              .pipe(Effect.catchIf(isNotFound, () => Effect.void)),
          list: (directory) =>
            fs
              .readDirectory(locate(directory), { recursive: true })
              .pipe(
                Effect.catchIf(isNotFound, () =>
                  Effect.succeed(Array.empty<string>())
                )
              ),
          locate,
          read: (key) =>
            fs.readFileString(locate(key)).pipe(
              Effect.asSome,
              Effect.catchIf(isNotFound, () => Effect.succeedNone)
            ),
          remove: (key) =>
            fs
              .remove(locate(key))
              .pipe(Effect.catchIf(isNotFound, () => Effect.void)),
          // Written beside its place and then renamed, so a reader never sees
          // half a file.
          write: (key, text) =>
            Effect.gen(function* () {
              const file = locate(key);
              const directory = paths.dirname(file);

              yield* fs.makeDirectory(directory, { recursive: true });

              const temporary = yield* fs.makeTempFileScoped({
                directory,
                prefix: ".tmp-",
              });

              yield* fs.writeFileString(temporary, text);
              yield* fs.rename(temporary, file);
            }).pipe(Effect.scoped),
        });
      })
    );

  // Keeps results for the life of the layer, as the text `layerFiles` would
  // write. For tests.
  static readonly layerMemory = Layer.sync(DataStore, () => {
    const texts = new Map<string, string>();

    return make({
      clear: (directory) =>
        Effect.sync(() => {
          for (const key of Array.fromIterable(texts.keys())) {
            if (String.startsWith(`${directory}/`)(key)) {
              texts.delete(key);
            }
          }
        }),
      list: (directory) =>
        Effect.sync(() =>
          Array.map(
            Array.filter(
              Array.fromIterable(texts.keys()),
              String.startsWith(`${directory}/`)
            ),
            String.slice(directory.length + 1)
          )
        ),
      locate: (key) => `memory:${key}`,
      read: (key) => Effect.sync(() => Option.fromUndefinedOr(texts.get(key))),
      remove: (key) =>
        Effect.sync(() => {
          texts.delete(key);
        }),
      write: (key, text) =>
        Effect.sync(() => {
          texts.set(key, text);
        }),
    });
  });
}
