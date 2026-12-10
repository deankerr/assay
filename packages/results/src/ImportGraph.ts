import * as ResultKind from "@module-viewer/domain/ResultKind";
import { Schema } from "effect";

// Every path is relative to the project root, with `/` separators.

export const Target = Schema.Union([
  // A file of the project.
  Schema.TaggedStruct("File", { path: Schema.String }),
  // A package outside the project, such as `effect` for `effect/http`.
  Schema.TaggedStruct("External", { package: Schema.String }),
  Schema.TaggedStruct("Unresolved", {}),
]);

// One import or re-export statement.
export const Import = Schema.Struct({
  from: Schema.String,
  // The names read from the binding of a namespace import, as `total` in
  // `Order.total`. None for every other import, and none for a namespace
  // that is only handed on whole.
  members: Schema.Array(Schema.String),
  // The imported names as the target exports them. A namespace import is `*`
  // and a default import is `default`. An import for its side effects has none.
  names: Schema.Array(Schema.String),
  specifier: Schema.String,
  target: Target,
  // No value is imported: `import type`, or every name marked `type`.
  typeOnly: Schema.Boolean,
});

export const ImportGraph = Schema.Struct({
  imports: Schema.Array(Import),
});

export const kind = ResultKind.make({
  id: "import-graph",
  schema: ImportGraph,
  version: 2,
});
