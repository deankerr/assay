import { Schema } from "effect";

// One build of the service and of the web app it serves. The two are made
// together and carry one id, so a page can tell whether the service that
// answers it is the one it came from.
export const Build = Schema.Struct({
  builtAt: Schema.DateTimeUtcFromString,
  // The commit the build was made from, and whether the checkout had changes
  // that are in no commit.
  commit: Schema.String,
  id: Schema.String,
  uncommitted: Schema.Boolean,
});

export const fromJson = Schema.decodeUnknownOption(
  Schema.fromJsonString(Build)
);

export const toJson = Schema.encodeEffect(Schema.fromJsonString(Build));
