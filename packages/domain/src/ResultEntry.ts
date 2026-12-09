import { Schema } from "effect";

import * as Revision from "./Revision.ts";

// One stored result, without its value: which kind of result, of which
// version, for which project at which revision.
export const ResultEntry = Schema.Struct({
  kind: Schema.String,
  project: Schema.String,
  revision: Revision.Revision,
  storedAt: Schema.DateTimeUtcFromString,
  version: Schema.Int,
});
