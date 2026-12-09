import type * as ResultEntry from "@module-viewer/domain/ResultEntry";
import type * as ResultKind from "@module-viewer/domain/ResultKind";
import { Context, Schema } from "effect";
import type { Effect, Option } from "effect";

// Where one result belongs: the project, and what the analysis read from it.
export interface Address {
  readonly input: string;
  readonly project: string;
}

export interface Stored<A> {
  readonly entry: typeof ResultEntry.ResultEntry.Type;
  readonly value: A;
}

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
>()("@module-viewer/analysis/DataStore") {}
