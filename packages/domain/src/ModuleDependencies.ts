import { Schema } from "effect";

export const id = "module-dependencies";
export const title = "Module dependencies";

// A source file that is not a test.
export const Module = Schema.Struct({
  // 0 for a module that imports no other module of the project, otherwise one
  // more than the deepest module it imports. Modules that import each other in
  // a cycle share a depth.
  depth: Schema.Int,
  // How many modules import this one, and how many it imports.
  fanIn: Schema.Int,
  fanOut: Schema.Int,
  lines: Schema.Int,
  name: Schema.String,
  package: Schema.String,
  path: Schema.String,
});

// Every import of `to` by `from`, merged into one.
export const Dependency = Schema.Struct({
  from: Schema.String,
  names: Schema.Array(Schema.String),
  to: Schema.String,
  // Every one of those imports is type-only.
  typeOnly: Schema.Boolean,
});

export const ModuleDependencies = Schema.Struct({
  // Each group of modules that import each other in a cycle, by path.
  cycles: Schema.Array(Schema.Array(Schema.String)),
  dependencies: Schema.Array(Dependency),
  modules: Schema.Array(Module),
});
