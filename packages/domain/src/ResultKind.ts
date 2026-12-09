import type { Schema } from "effect";

// The identity of what one analysis produces: its id, the version of the
// analysis and of this shape, and the Schema its results are stored through.
// A changed analysis or Schema takes a new version, so older stored results
// are no longer found.
export interface ResultKind<A, I = unknown> {
  readonly id: string;
  readonly version: number;
  readonly schema: Schema.Codec<A, I>;
}

export const make = <A, I>(kind: ResultKind<A, I>): ResultKind<A, I> => kind;
