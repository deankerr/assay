import type * as ImportGraph from "@module-viewer/results/ImportGraph";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Option, Order, String } from "effect";

import * as ProjectPath from "../ProjectPath.ts";
import type * as SourceSnapshot from "../SourceSnapshot.ts";

type Target = typeof ImportGraph.Target.Type;

type Package = typeof PackageInventory.Package.Type;

const unresolved: Target = { _tag: "Unresolved" };

const relative = /^\.\.?(?:\/|$)/u;
const javaScriptExtension = /\.(?<kind>[cm]?)js(?<jsx>x?)$/u;

// The files TypeScript would try for a path, as written first.
const candidates = (path: string) => [
  path,
  `${path}.ts`,
  `${path}.tsx`,
  `${path}.js`,
  `${path}.jsx`,
  `${path}/index.ts`,
  `${path}/index.tsx`,
  `${path}/index.js`,
  String.replace(path, javaScriptExtension, ".$<kind>ts$<jsx>"),
  // Types that stand for a file the project does not hold.
  `${path}.d.ts`,
  String.replace(path, javaScriptExtension, ".d.$<kind>ts"),
];

// `effect` for `effect/http`, `@effect/vitest` for `@effect/vitest/utils`.
const split = (specifier: string) => {
  const segments = String.split(specifier, "/");

  const [name, rest] = Array.splitAt(
    segments,
    String.startsWith(specifier, "@") ? 2 : 1
  );

  return {
    name: Array.join(name, "/"),
    subpath: Array.join([".", ...rest], "/"),
  };
};

// Where a pattern leads for a name. A pattern such as `./*` matches any name
// its `*` can stand for, and one with no `*` matches only itself.
const expand = (
  { path, pattern }: { readonly path: string; readonly pattern: string },
  name: string
) => {
  if (pattern === name) {
    return Option.some(path);
  }

  const [prefix, suffix, ...more] = String.split(pattern, "*");

  return suffix !== undefined &&
    Array.isArrayEmpty(more) &&
    name.length > prefix.length + suffix.length &&
    String.startsWith(name, prefix) &&
    String.endsWith(name, suffix)
    ? Option.some(
        String.replaceAll(
          path,
          "*",
          String.slice(name, prefix.length, name.length - suffix.length)
        )
      )
    : Option.none();
};

// An entry that names the subpath itself comes before one that matches it.
const exported = ({ exports }: Package, subpath: string) =>
  Array.findFirst(
    Array.sortWith(
      exports,
      (entry) => (entry.subpath === subpath ? 0 : 1),
      Order.Number
    ),
    ({ path, subpath: pattern }) => expand({ path, pattern }, subpath)
  );

// Every path the package's aliases give a specifier, in their order.
const aliased = ({ aliases }: Package, specifier: string) =>
  Array.getSomes(Array.map(aliases, (alias) => expand(alias, specifier)));

export const make = (
  snapshot: typeof SourceSnapshot.SourceSnapshot.Type,
  inventory: typeof PackageInventory.PackageInventory.Type
) => {
  const files = new Set(Array.map(snapshot.files, ({ path }) => path));

  const packages = new Map(
    Array.map(inventory.packages, (pkg) => [pkg.name, pkg])
  );

  const owners = new Map(
    Array.flatMap(inventory.packages, (pkg) =>
      Array.map(pkg.files, ({ path }) => [path, pkg] as const)
    )
  );

  const file = (paths: ReadonlyArray<string>): Target =>
    Option.match(
      Array.findFirst(paths, (path) => files.has(path)),
      {
        onNone: () => unresolved,
        onSome: (path) => ({ _tag: "File", path }),
      }
    );

  return (from: string, specifier: string): Target => {
    if (relative.test(specifier)) {
      return file(
        Array.flatMap(
          Array.fromOption(
            ProjectPath.resolve(ProjectPath.directoryOf(from), specifier)
          ),
          candidates
        )
      );
    }

    // A name the importing file's package gives a path of its own. One that
    // leads to no file is looked for as any other name, as TypeScript does.
    const alias = file(
      Array.flatMap(
        Array.flatMap(Array.fromNullishOr(owners.get(from)), (pkg) =>
          aliased(pkg, specifier)
        ),
        candidates
      )
    );

    if (alias._tag === "File") {
      return alias;
    }

    if (
      String.startsWith(specifier, "#") ||
      String.startsWith(specifier, "/")
    ) {
      return unresolved;
    }

    const { name, subpath } = split(specifier);

    return Option.match(Option.fromNullishOr(packages.get(name)), {
      onNone: () => ({ _tag: "External", package: name }),
      onSome: (pkg) => file(Array.fromOption(exported(pkg, subpath))),
    });
  };
};
