import { Schema } from "effect";

// Work the service does in the background: what kind it is, what it is on,
// and how far it has come. A task is kept for a while after it ends.
export const Task = Schema.Struct({
  id: Schema.String,
  kind: Schema.String,
  startedAt: Schema.DateTimeUtcFromString,
  state: Schema.Union([
    Schema.TaggedStruct("Running", {}),
    Schema.TaggedStruct("Succeeded", {
      endedAt: Schema.DateTimeUtcFromString,
      summary: Schema.String,
    }),
    Schema.TaggedStruct("Failed", {
      endedAt: Schema.DateTimeUtcFromString,
      reason: Schema.String,
    }),
  ]),
  // What the task is on, such as a project's name.
  subject: Schema.String,
});

export const Tasks = Schema.Array(Task);

export const isRunning = (task: typeof Task.Type): boolean =>
  task.state._tag === "Running";
