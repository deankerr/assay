import { Schema } from "effect";

// What a project is called: in an address, on the command line and in the
// data directory, so it is one plain word.
export const Name = Schema.String.check(
  Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]*$/u, {
    message:
      "a name starts with a letter or a digit, and holds only letters, digits, '.', '_' and '-'",
  })
);

// A repository to be analysed.
export const Project = Schema.Struct({
  name: Name,
  // The absolute path of the project's git checkout.
  root: Schema.String,
});
