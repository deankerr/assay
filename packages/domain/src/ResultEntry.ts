import { Schema } from "effect";

// One stored result, without its value. `input` identifies what the analysis
// read: for now, the revision of the project.
export const ResultEntry = Schema.Struct({
  input: Schema.String,
  kind: Schema.String,
  project: Schema.String,
  storedAt: Schema.DateTimeUtcFromString,
  version: Schema.Int,
});
