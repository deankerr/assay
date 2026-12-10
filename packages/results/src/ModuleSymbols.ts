import * as ResultKind from "@module-viewer/domain/ResultKind";
import { Schema } from "effect";

// Every path is relative to the project root, with `/` separators.

// What an expression starts from, as it is written. Nothing is resolved or
// understood: a name is the text in the source.
export const Origin = Schema.Union([
  // A call, or a chain of them. `callee` is the first thing called:
  // `Schema.Struct` for `Schema.Struct({})`, `Effect.fn` for
  // `Effect.fn("name")(body)`, and `Layer.effect` for
  // `Layer.effect(tag, make).pipe(provided)`. `new Map()` calls `Map`.
  Schema.TaggedStruct("Call", { callee: Schema.String }),
  // A function expression or an arrow function.
  Schema.TaggedStruct("Function", {}),
  // A value written out. A template is a string, and a number or bigint keeps
  // its type under a sign.
  Schema.TaggedStruct("Literal", {
    type: Schema.Literals([
      "bigint",
      "boolean",
      "null",
      "number",
      "regexp",
      "string",
    ]),
  }),
  Schema.TaggedStruct("Object", {}),
  // Another name alone, such as `defaults` or `Order.empty`.
  Schema.TaggedStruct("Reference", { name: Schema.String }),
  Schema.TaggedStruct("Other", {}),
]);

// The keyword a name is declared with. `namespace` is `module` too.
export const Kind = Schema.Literals([
  "class",
  "const",
  "enum",
  "function",
  "interface",
  "let",
  "namespace",
  "type",
  "using",
  "var",
]);

// One name declared at the top level of a module. A name declared twice, as
// a value and as a type, is two of these.
export const Symbol = Schema.Struct({
  // The lines of the whole declaration, counted from 1, `endLine` included.
  // Comments above it are not part of it.
  endLine: Schema.Int,
  // The names it is exported under: its own where it is declared, `default`,
  // and the ones an `export { }` of the module gives it. None when the
  // module keeps it to itself.
  exportedAs: Schema.Array(Schema.String),
  kind: Kind,
  line: Schema.Int,
  // `default` for an `export default` function or class that has none.
  name: Schema.String,
  // What a variable is initialised with, and what a class extends. None for
  // every other kind, for a variable with no initialiser, and for a name
  // taken out of a destructuring pattern.
  origin: Schema.OptionFromNullOr(Origin),
});

export const Module = Schema.Struct({
  path: Schema.String,
  // In the order they are written. Not among them: what the module only
  // re-exports from another, and an `export default` of an expression, which
  // declares no name. A file that does not parse has none.
  symbols: Schema.Array(Symbol),
});

// The top-level declarations of every source file of every package, tests
// included, in the order of their paths.
export const ModuleSymbols = Schema.Struct({
  modules: Schema.Array(Module),
});

export const kind = ResultKind.make({
  id: "module-symbols",
  schema: ModuleSymbols,
  version: 3,
});
