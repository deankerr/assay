import { Array, Schema, String, pipe } from "effect";

// What identifies the content of a project that was analysed. A checkout with
// no uncommitted changes is its commit. Any other is its commit, `+`, and a
// hash of the files that were read, so two revisions are equal only if what
// was analysed is.
export const Revision = Schema.String;

const separator = "+";
const hashLength = 12;
const shortLength = 7;

export const clean = (commit: string): typeof Revision.Type => commit;

export const dirty = (
  commit: string,
  contentHash: string
): typeof Revision.Type =>
  `${commit}${separator}${String.slice(0, hashLength)(contentHash)}`;

// Short enough to read and still tell revisions apart, as git shortens a
// commit. Each part is shortened.
export const short = (revision: typeof Revision.Type): string =>
  pipe(
    String.split(revision, separator),
    Array.map(String.slice(0, shortLength)),
    Array.join(separator)
  );
