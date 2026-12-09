import * as ResultEntry from "@module-viewer/domain/ResultEntry";
import type * as ResultKind from "@module-viewer/domain/ResultKind";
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

// Where one result belongs: the project, and what the analysis read from it.
export interface Address {
  readonly input: string;
  readonly project: string;
}

type Entry = typeof ResultEntry.ResultEntry.Type;

export interface Stored<A> {
  readonly entry: Entry;
  readonly value: A;
}

export class DataStoreError extends Schema.TaggedError<
  DataStoreError,
  { readonly brand: unique symbol }
>()("DataStoreError", { operation: Schema.String, reason: Schema.String }) {}

// The text files results are kept in, by `/`-separated key. Both layers store
// the same keys and the same text.
interface Files {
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

const kindDirectory = <A, I>(
  kind: ResultKind.ResultKind<A, I>,
  project: string
) => `${projectDirectory(project)}/${segment(kind.id)}/v${kind.version}`;

const fileKey = <A, I>(kind: ResultKind.ResultKind<A, I>, address: Address) =>
  `${kindDirectory(kind, address.project)}/${segment(address.input)}.json`;

// How many names deep a result file is beneath a kind's directory, and
// beneath a project's.
const depthInKind = 1;
const depthInProject = 3;

const StoredEntry = Schema.fromJsonString(
  Schema.Struct({ entry: ResultEntry.ResultEntry })
);

const storedResult = <A, I>(kind: ResultKind.ResultKind<A, I>) =>
  Schema.fromJsonString(
    Schema.Struct({
      entry: ResultEntry.ResultEntry,
      value: Schema.toCodecJson(kind.schema),
    }),
    { space: 2 }
  );

const newestFirst = Order.flip(
  Order.mapInput(
    DateTime.Order,
    ({ entry }: { readonly entry: Entry }) => entry.storedAt
  )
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

  const load = Effect.fnUntraced(function* <A, I>(
    kind: ResultKind.ResultKind<A, I>,
    key: string
  ) {
    const text = yield* files.read(key);

    if (Option.isNone(text)) {
      return Option.none<Stored<A>>();
    }

    return yield* Schema.decodeEffect(storedResult(kind))(text.value).pipe(
      Effect.asSome,
      Effect.catch((error) => undecodable(key, error.message))
    );
  });

  // The entry of every result file at a depth beneath a directory, newest
  // first.
  const entriesIn = Effect.fnUntraced(function* (
    directory: string,
    depth: number
  ) {
    const names = yield* files.list(directory);

    const found = yield* Effect.forEach(
      Array.filter(
        names,
        (name) =>
          String.endsWith(".json")(name) &&
          Array.length(String.split(name, "/")) === depth
      ),
      Effect.fnUntraced(function* (name) {
        const key = `${directory}/${name}`;
        const text = yield* files.read(key);

        if (Option.isNone(text)) {
          return Option.none<{ readonly entry: Entry; readonly key: string }>();
        }

        return yield* Schema.decodeEffect(StoredEntry)(text.value).pipe(
          Effect.map(({ entry }) => Option.some({ entry, key })),
          Effect.catch((error) => undecodable(key, error.message))
        );
      }),
      { concurrency: 16 }
    );

    return Array.sort(Array.getSomes(found), newestFirst);
  });

  return DataStore.of({
    entries: Effect.fn("DataStore.entries")(function* (project: string) {
      const found = yield* entriesIn(projectDirectory(project), depthInProject);

      yield* Effect.logInfo("entries listed").pipe(
        Effect.annotateLogs({ entries: Array.length(found), project })
      );

      return Array.map(found, ({ entry }) => entry);
    }, receipts("entries")),
    get: Effect.fn("DataStore.get")(function* <A, I>(
      kind: ResultKind.ResultKind<A, I>,
      address: Address
    ) {
      const key = fileKey(kind, address);
      const found = yield* load(kind, key);

      yield* Effect.logInfo(
        Option.isSome(found) ? "result found" : "result missed"
      ).pipe(
        Effect.annotateLogs({
          input: address.input,
          kind: kind.id,
          path: files.locate(key),
          project: address.project,
          version: kind.version,
        })
      );

      return Option.map(found, ({ value }) => value);
    }, receipts("get")),
    latest: Effect.fn("DataStore.latest")(function* <A, I>(
      kind: ResultKind.ResultKind<A, I>,
      project: string
    ) {
      const newest = Array.head(
        yield* entriesIn(kindDirectory(kind, project), depthInKind)
      );

      const found = Option.isSome(newest)
        ? yield* load(kind, newest.value.key)
        : Option.none<Stored<A>>();

      yield* Effect.logInfo(
        Option.isSome(found) ? "latest result found" : "latest result missed"
      ).pipe(
        Effect.annotateLogs({
          kind: kind.id,
          project,
          version: kind.version,
          ...Option.match(newest, {
            onNone: () => ({}),
            onSome: ({ entry, key }) => ({
              input: entry.input,
              path: files.locate(key),
            }),
          }),
        })
      );

      return found;
    }, receipts("latest")),
    put: Effect.fn("DataStore.put")(function* <A, I>(
      kind: ResultKind.ResultKind<A, I>,
      address: Address,
      value: A
    ) {
      const key = fileKey(kind, address);

      const entry: Entry = {
        input: address.input,
        kind: kind.id,
        project: address.project,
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
        Effect.annotateLogs({
          input: address.input,
          kind: kind.id,
          path: files.locate(key),
          project: address.project,
          version: kind.version,
        })
      );
    }, receipts("put")),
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
    // The most recently stored result of a kind, whatever its input.
    latest<A, I>(
      kind: ResultKind.ResultKind<A, I>,
      project: string
    ): Effect.Effect<Option.Option<Stored<A>>, DataStoreError>;
    // Everything stored for a project, newest first.
    entries(
      project: string
    ): Effect.Effect<
      ReadonlyArray<typeof ResultEntry.ResultEntry.Type>,
      DataStoreError
    >;
  }
>()("@module-viewer/analysis/DataStore") {
  // One pretty-printed JSON file per result, at
  // `<directory>/results/<project>/<kind id>/v<version>/<input>.json`.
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
      write: (key, text) =>
        Effect.sync(() => {
          texts.set(key, text);
        }),
    });
  });
}
