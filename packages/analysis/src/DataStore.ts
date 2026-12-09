import type * as ResultEntry from "@module-viewer/domain/ResultEntry";
import type * as ResultKind from "@module-viewer/domain/ResultKind";
import {
  Array,
  Context,
  DateTime,
  Effect,
  Layer,
  Option,
  Order,
  Schema,
} from "effect";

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

const keyOf = <A, I>(kind: ResultKind.ResultKind<A, I>, address: Address) =>
  `${address.project}\n${kind.id}\n${kind.version}\n${address.input}`;

export class DataStoreError extends Schema.TaggedError<
  DataStoreError,
  { readonly brand: unique symbol }
>()("DataStoreError", { operation: Schema.String, reason: Schema.String }) {}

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
  // Keeps results for the life of the layer, encoded through their Schemas as
  // a stored file would be. For tests.
  static readonly layerMemory = Layer.sync(DataStore, () => {
    const stored = new Map<
      string,
      { readonly encoded: unknown; readonly entry: Entry }
    >();

    const newestFirst = (project: string) =>
      Array.sort(
        Array.filter(
          Array.fromIterable(stored.values()),
          ({ entry }) => entry.project === project
        ),
        Order.flip(
          Order.mapInput(
            DateTime.Order,
            ({ entry }: { readonly entry: Entry }) => entry.storedAt
          )
        )
      );

    return DataStore.of({
      entries: (project) =>
        Effect.sync(() =>
          Array.map(newestFirst(project), ({ entry }) => entry)
        ),
      get: (kind, address) =>
        Effect.suspend(() => {
          const found = stored.get(keyOf(kind, address));

          return found === undefined
            ? Effect.succeedNone
            : Schema.decodeUnknownEffect(kind.schema)(found.encoded).pipe(
                Effect.option
              );
        }),
      latest: (kind, project) =>
        Effect.suspend(() => {
          const found = Array.findFirst(
            newestFirst(project),
            ({ entry }) =>
              entry.kind === kind.id && entry.version === kind.version
          );

          return Option.match(found, {
            onNone: () => Effect.succeedNone,
            onSome: ({ encoded, entry }) =>
              Effect.map(
                Schema.decodeUnknownEffect(kind.schema)(encoded).pipe(
                  Effect.option
                ),
                Option.map((value) => ({ entry, value }))
              ),
          });
        }),
      put: (kind, address, value) =>
        Effect.gen(function* () {
          const encoded = yield* Schema.encodeEffect(kind.schema)(value).pipe(
            Effect.mapError(
              (error) =>
                new DataStoreError({ operation: "put", reason: error.message })
            )
          );

          const storedAt = yield* DateTime.now;
          stored.set(keyOf(kind, address), {
            encoded,
            entry: {
              input: address.input,
              kind: kind.id,
              project: address.project,
              storedAt,
              version: kind.version,
            },
          });
        }),
    });
  });
}
