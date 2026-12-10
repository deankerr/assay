import { Schema } from "effect";

import * as Revision from "./Revision.ts";

export const Outcome = Schema.Literals(["computed", "reused"]);

// What one analysis of a project did for each kind of result, and the
// revision the project was at.
export const RunReport = Schema.Struct({
  project: Schema.String,
  results: Schema.Array(
    Schema.Struct({
      kind: Schema.String,
      outcome: Outcome,
      version: Schema.Int,
    })
  ),
  revision: Revision.Revision,
});
