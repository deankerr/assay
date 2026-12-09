import { Array, Number, Option, Order, Record, Schema, pipe } from "effect";

import * as SourceModule from "./internal/SourceModule.ts";
import type * as PackageInventory from "./PackageInventory.ts";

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

const lines = (items: ReadonlyArray<{ readonly lines: number }>) =>
  Number.sumAll(Array.map(items, (item) => item.lines));

const sizePackage = (
  pkg: typeof PackageInventory.Package.Type
): typeof Package.Type => {
  const tests = Array.filter(pkg.files, SourceModule.isTest);
  const testsBeside = Array.groupBy(tests, SourceModule.stem);

  const modules = pipe(
    SourceModule.modules(pkg),
    Array.map((file) => ({
      lines: file.lines,
      name: SourceModule.name(pkg, file),
      path: file.path,
      public: Array.some(pkg.exports, (entry) => entry.path === file.path),
      testLines: Option.match(
        Record.get(testsBeside, SourceModule.stem(file)),
        { onNone: () => 0, onSome: lines }
      ),
    })),
    Array.sortWith((module) => module.name, Order.String)
  );

  return {
    directory: pkg.directory,
    lines: lines(modules),
    modules,
    name: pkg.name,
    testLines: lines(tests),
  };
};

export const derive = (
  inventory: typeof PackageInventory.PackageInventory.Type
): typeof ModuleSizes.Type => {
  const packages = pipe(
    inventory.packages,
    Array.filter((pkg) => Array.isReadonlyArrayNonEmpty(pkg.files)),
    Array.map(sizePackage)
  );

  return {
    lines: lines(packages),
    packages,
    testLines: Number.sumAll(Array.map(packages, (pkg) => pkg.testLines)),
  };
};
