import { Schema } from "effect";

import * as Revision from "./Revision.ts";

export const SourceFile = Schema.Struct({
  content: Schema.String,
  // Relative to the project root, with `/` separators.
  path: Schema.String,
});

// A project's text files at one revision. Analyses are pure functions of it.
export const SourceSnapshot = Schema.Struct({
  files: Schema.Array(SourceFile),
  // Identifies the content: two snapshots with the same revision hold the
  // same files.
  revision: Revision.Revision,
});
