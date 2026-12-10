import type * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import {
  Array,
  Match,
  Number,
  Option,
  Order,
  Schema,
  String,
  pipe,
} from "effect";

import * as SourceModule from "../internal/SourceModule.ts";

// The widest place something is used from. `tests` when only tests use it,
// and `project` when a module of another package does.
export const Reach = Schema.Literals([
  "nowhere",
  "tests",
  "directory",
  "package",
  "project",
]);

// Who imports an exported symbol, or a module. An import is all that counts:
// what a framework finds by its name or its place is used from `nowhere`.
export const Usage = Schema.Struct({
  // The modules that use it and are not tests.
  modules: Schema.Int,
  reach: Reach,
});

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

const Exported = Schema.Struct({
  ...Declared.fields,
  usage: Usage,
});

// A source file that is not a test or a declaration file, with what it
// declares on each side of its interface.
const Module = Schema.Struct({
  exported: Schema.Array(Exported),
  lines: Schema.Int,
  local: Schema.Array(Declared),
  // The path below the package's `src/`.
  name: Schema.String,
  path: Schema.String,
  // Listed in the package's `exports`.
  public: Schema.Boolean,
  usage: Usage,
});

const Package = Schema.Struct({
  directory: Schema.String,
  exported: Schema.Int,
  lines: Schema.Int,
  local: Schema.Int,
  modules: Schema.Array(Module),
  name: Schema.String,
});

// What every module of a project exports and what it keeps to itself.
export const Interfaces = Schema.Struct({
  exported: Schema.Int,
  lines: Schema.Int,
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

const directoryOf = (path: string) =>
  Option.match(String.lastIndexOf(path, "/"), {
    onNone: () => "",
    onSome: (index) => String.slice(path, 0, index),
  });

type Import = typeof ImportGraph.Import.Type;

// Whether an import takes a symbol that is exported under the given names.
// A namespace nothing is read from is handed on whole, as `export *` does,
// so it takes every one.
const takes = (
  { members, names }: Import,
  exportedAs: ReadonlyArray<string>
) => {
  const among = (taken: ReadonlyArray<string>) =>
    Array.some(taken, (name) => Array.contains(exportedAs, name));

  return (
    among(names) ||
    (Array.contains(names, "*") &&
      (Array.isReadonlyArrayEmpty(members) || among(members)))
  );
};

export const derive = (
  inventory: typeof PackageInventory.PackageInventory.Type,
  symbols: typeof ModuleSymbols.ModuleSymbols.Type,
  graph: typeof ImportGraph.ImportGraph.Type
): typeof Interfaces.Type => {
  const symbolsOf = new Map(
    Array.map(symbols.modules, (module) => [module.path, module.symbols])
  );

  // Where each file of the project is, and whether it is a test. A
  // declaration file has no place: what it imports is not counted as used.
  const places = new Map(
    Array.flatMap(inventory.packages, (pkg) =>
      Array.map(
        Array.filter(pkg.files, (file) => !SourceModule.isDeclaration(file)),
        (file) =>
          [
            file.path,
            {
              directory: directoryOf(file.path),
              package: pkg.name,
              test: SourceModule.isTest(file),
            },
          ] as const
      )
    )
  );

  // The imports of each file from another file of the project.
  const importsOf = Array.groupBy(
    Array.filter(
      graph.imports,
      ({ from, target }) => target._tag === "File" && target.path !== from
    ),
    ({ target }) => (target._tag === "File" ? target.path : "")
  );

  // How far the use of something in a file reaches, from the files that
  // import it.
  const usage = (path: string, users: ReadonlyArray<Import>) => {
    const from = Array.getSomes(
      Array.map(Array.dedupe(Array.map(users, (user) => user.from)), (user) =>
        Option.fromNullishOr(places.get(user))
      )
    );

    const modules = Array.filter(from, (place) => !place.test);
    const own = places.get(path);

    const reach = (): typeof Reach.Type => {
      if (Array.isReadonlyArrayEmpty(modules)) {
        return Array.isReadonlyArrayEmpty(from) ? "nowhere" : "tests";
      }

      if (Array.some(modules, (place) => place.package !== own?.package)) {
        return "project";
      }

      return Array.every(modules, (place) => place.directory === own?.directory)
        ? "directory"
        : "package";
    };

    return { modules: modules.length, reach: reach() };
  };

  const packages = pipe(
    inventory.packages,
    Array.filter((pkg) => Array.isReadonlyArrayNonEmpty(pkg.files)),
    Array.map((pkg) => {
      const modules = pipe(
        SourceModule.modules(pkg),
        Array.map((file) => {
          const all = symbolsOf.get(file.path) ?? [];
          const imports = importsOf[file.path] ?? [];

          return {
            exported: pipe(
              all,
              Array.filter((symbol) =>
                Array.isReadonlyArrayNonEmpty(symbol.exportedAs)
              ),
              Array.map((symbol) => ({
                ...declared(symbol),
                usage: usage(
                  file.path,
                  Array.filter(imports, (imported) =>
                    takes(imported, symbol.exportedAs)
                  )
                ),
              }))
            ),
            lines: file.lines,
            local: pipe(
              all,
              Array.filter((symbol) =>
                Array.isReadonlyArrayEmpty(symbol.exportedAs)
              ),
              Array.map(declared)
            ),
            name: SourceModule.name(pkg, file),
            path: file.path,
            public: Array.some(
              pkg.exports,
              (entry) => entry.path === file.path
            ),
            usage: usage(file.path, imports),
          };
        }),
        Array.sortWith((module) => module.name, Order.String)
      );

      return {
        directory: pkg.directory,
        exported: total(modules, (module) => module.exported.length),
        lines: total(modules, (module) => module.lines),
        local: total(modules, (module) => module.local.length),
        modules,
        name: pkg.name,
      };
    })
  );

  return {
    exported: total(packages, (pkg) => pkg.exported),
    lines: total(packages, (pkg) => pkg.lines),
    local: total(packages, (pkg) => pkg.local),
    packages,
  };
};

// What of the symbols is asked for.
export const Criteria = Schema.Struct({
  // Only this kind, or every kind.
  kind: Schema.OptionFromNullOr(ModuleSymbols.Kind),
  // What a module keeps to itself is shown beside what it exports.
  local: Schema.Boolean,
  // Only what is used from here, or from anywhere. What a module keeps to
  // itself is used from nowhere else, so asking leaves it out.
  reach: Schema.OptionFromNullOr(Reach),
  // What a symbol's name holds, or its module's, in any case.
  text: Schema.String,
});

export const everything: typeof Criteria.Type = {
  kind: Option.none(),
  local: false,
  reach: Option.none(),
  text: "",
};

// The kinds there are symbols of, in the order of their names.
export const kinds = (
  interfaces: typeof Interfaces.Type
): ReadonlyArray<typeof ModuleSymbols.Kind.Type> =>
  Array.sort(
    pipe(
      interfaces.packages,
      Array.flatMap((pkg) => pkg.modules),
      Array.flatMap((module) => [...module.exported, ...module.local]),
      Array.map((symbol) => symbol.kind),
      Array.dedupe
    ),
    Order.String
  );

// The packages and modules with the symbols that meet the criteria. Once a
// name, a kind or a reach is asked for, a module with no such symbol is left
// out, and so is a package with no such module.
export const select = (
  interfaces: typeof Interfaces.Type,
  criteria: typeof Criteria.Type
) => {
  const text = String.toLowerCase(String.trim(criteria.text));

  const holds = (name: string) =>
    String.includes(text)(String.toLowerCase(name));

  const narrowed =
    text !== "" ||
    Option.isSome(criteria.kind) ||
    Option.isSome(criteria.reach);

  const packages = Array.map(interfaces.packages, (pkg) => ({
    modules: pipe(
      pkg.modules,
      Array.map((module) => {
        const named = holds(module.name);

        const meets = (symbol: typeof Declared.Type) =>
          (named || holds(symbol.name)) &&
          Option.match(criteria.kind, {
            onNone: () => true,
            onSome: (kind) => symbol.kind === kind,
          });

        return {
          exported: Array.filter(
            module.exported,
            (symbol) =>
              meets(symbol) &&
              Option.match(criteria.reach, {
                onNone: () => true,
                onSome: (reach) => symbol.usage.reach === reach,
              })
          ),
          local:
            criteria.local && Option.isNone(criteria.reach)
              ? Array.filter(module.local, meets)
              : [],
          module,
        };
      }),
      Array.filter(
        ({ exported, local }) => !narrowed || exported.length + local.length > 0
      )
    ),
    package: pkg,
  }));

  const shown = Array.filter(
    packages,
    ({ modules }) => !narrowed || Array.isReadonlyArrayNonEmpty(modules)
  );

  return {
    packages: shown,
    symbols: total(shown, ({ modules }) =>
      total(modules, ({ exported, local }) => exported.length + local.length)
    ),
  };
};
