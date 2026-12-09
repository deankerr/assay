import type { Schema } from "effect";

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
