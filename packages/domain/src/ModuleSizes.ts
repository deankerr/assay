import { Schema } from "effect";

export const id = "module-sizes";
export const title = "Module sizes";

// A source file that is not a test.
export const Module = Schema.Struct({
  lines: Schema.Int,
  // The path below the package's `src/`, without its extension, such as
  // `Order/pricing`.
  name: Schema.String,
  path: Schema.String,
  // Listed in the package's `exports`.
  public: Schema.Boolean,
  // Lines of the test beside it (`Order.test.ts` for `Order.ts`), or 0.
  testLines: Schema.Int,
});

export const Package = Schema.Struct({
  directory: Schema.String,
  lines: Schema.Int,
  modules: Schema.Array(Module),
  name: Schema.String,
  testLines: Schema.Int,
});

export const ModuleSizes = Schema.Struct({
  lines: Schema.Int,
  packages: Schema.Array(Package),
  testLines: Schema.Int,
});
