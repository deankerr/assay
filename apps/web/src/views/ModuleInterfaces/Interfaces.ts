import * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Match, Number, Option, Order, Schema, pipe } from "effect";

import * as SourceModule from "../internal/SourceModule.ts";

// One name a module declares, as it is shown.
export const Declared = Schema.Struct({
  kind: ModuleSymbols.Kind,
  line: Schema.Int,
  // Of the whole declaration.
  lines: Schema.Int,
  // What it is made with. As written in the source: the function a
  // variable's value is built by calling, the name it stands for, or what a
  // class extends. Or in a word of ours: `function`, `object`, or the type of
  // a value that is written out, such as `string`. Empty when there is
  // nothing to say.
  madeWith: Schema.Struct({ asWritten: Schema.Boolean, text: Schema.String }),
  name: Schema.String,
});

// A source file that is not a test, with what it declares on each side of
// its interface.
export const Module = Schema.Struct({
  exported: Schema.Array(Declared),
  lines: Schema.Int,
  local: Schema.Array(Declared),
  // The path below the package's `src/`, without its extension.
  name: Schema.String,
  path: Schema.String,
  // Listed in the package's `exports`.
  public: Schema.Boolean,
});

export const Package = Schema.Struct({
  directory: Schema.String,
  exported: Schema.Int,
  local: Schema.Int,
  modules: Schema.Array(Module),
  name: Schema.String,
});

// What every module of a project exports and what it keeps to itself.
export const Interfaces = Schema.Struct({
  exported: Schema.Int,
  local: Schema.Int,
  packages: Schema.Array(Package),
});

const written = (text: string) => ({ asWritten: true, text });
const worded = (text: string) => ({ asWritten: false, text });

const madeWith = (origin: typeof ModuleSymbols.Origin.Type) =>
  Match.value(origin).pipe(
    Match.tagsExhaustive({
      Call: ({ callee }) => written(callee),
      Function: () => worded("function"),
      Literal: ({ type }) => worded(type),
      Object: () => worded("object"),
      Other: () => worded(""),
      Reference: ({ name }) => written(name),
    })
  );

const declared = (
  symbol: typeof ModuleSymbols.Symbol.Type
): typeof Declared.Type => ({
  kind: symbol.kind,
  line: symbol.line,
  lines: symbol.endLine - symbol.line + 1,
  madeWith: Option.match(symbol.origin, {
    onNone: () => worded(""),
    onSome: madeWith,
  }),
  name: symbol.name,
});

const total = <A>(items: ReadonlyArray<A>, count: (item: A) => number) =>
  Number.sumAll(Array.map(items, count));

export const derive = (
  inventory: typeof PackageInventory.PackageInventory.Type,
  symbols: typeof ModuleSymbols.ModuleSymbols.Type
): typeof Interfaces.Type => {
  const symbolsOf = (path: string) =>
    pipe(
      symbols.modules,
      Array.filter((module) => module.path === path),
      Array.flatMap((module) => module.symbols)
    );

  const packages = pipe(
    inventory.packages,
    Array.filter((pkg) => Array.isReadonlyArrayNonEmpty(pkg.files)),
    Array.map((pkg) => {
      const modules = pipe(
        SourceModule.modules(pkg),
        Array.map((file) => {
          const all = symbolsOf(file.path);
          const exported = Array.filter(all, (symbol) => symbol.exported);
          const local = Array.filter(all, (symbol) => !symbol.exported);

          return {
            exported: Array.map(exported, declared),
            lines: file.lines,
            local: Array.map(local, declared),
            name: SourceModule.name(pkg, file),
            path: file.path,
            public: Array.some(
              pkg.exports,
              (entry) => entry.path === file.path
            ),
          };
        }),
        Array.sortWith((module) => module.name, Order.String)
      );

      return {
        directory: pkg.directory,
        exported: total(modules, (module) => module.exported.length),
        local: total(modules, (module) => module.local.length),
        modules,
        name: pkg.name,
      };
    })
  );

  return {
    exported: total(packages, (pkg) => pkg.exported),
    local: total(packages, (pkg) => pkg.local),
    packages,
  };
};
