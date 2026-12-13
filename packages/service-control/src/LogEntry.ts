import { Schema } from "effect";

// One line of the service's log.
export const LogEntry = Schema.Struct({
  annotations: Schema.Record(Schema.String, Schema.String),
  // What went wrong, when the line is about a failure.
  cause: Schema.NullOr(Schema.String),
  level: Schema.String,
  message: Schema.String,
  timestamp: Schema.DateTimeUtcFromString,
});
