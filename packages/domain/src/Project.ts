import { Schema } from "effect";

// A repository to be analysed.
export const Project = Schema.Struct({
  name: Schema.String,
  // The absolute path of the project's git checkout.
  root: Schema.String,
});
