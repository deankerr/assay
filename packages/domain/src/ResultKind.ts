import { Schema } from "effect";

// What tells one kind of result from another. A changed analysis or Schema
// takes a new version, so older stored results are no longer found.
export interface Identity {
  readonly id: string;
  readonly version: number;
}

// The identity of what one analysis produces, and the Schema its results are
// stored through.
export interface ResultKind<A, I = unknown> extends Identity {
  readonly schema: Schema.Codec<A, I>;
}

export const make = <A, I>(kind: ResultKind<A, I>): ResultKind<A, I> => kind;

// A result as the JSON it is stored and sent as, so that whatever writes one
// and whatever reads it agree.
export const json = <A, I>(kind: ResultKind<A, I>) =>
  Schema.toCodecJson(kind.schema);

// The kind with an identity whose results are left as the JSON they are
// stored as. For passing a result on without knowing its kind.
export const undecoded = (identity: Identity): ResultKind<Schema.Json> => ({
  ...identity,
  schema: Schema.Json,
});
