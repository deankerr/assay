import type * as ImportGraph from "@module-viewer/results/ImportGraph";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Option, String } from "effect";

import type * as SourceSnapshot from "../SourceSnapshot.ts";

type Target = typeof ImportGraph.Target.Type;

type Package = typeof PackageInventory.Package.Type;

const unresolved: Target = { _tag: "Unresolved" };

const relative = /^\.\.?(?:\/|$)/u;
const javaScriptExtension = /\.(?<kind>[cm]?)js$/u;

// The path a relative specifier names, or none when it leaves the project.
const pathFrom = (from: string, specifier: string) =>
  Option.map(
    Array.reduce(
      [
        ...Array.initNonEmpty(String.split(from, "/")),
        ...String.split(specifier, "/"),
      ],
      Option.some<ReadonlyArray<string>>([]),
      (resolved, segment) =>
        Option.flatMap(resolved, (segments) => {
          if (segment === "" || segment === ".") {
            return Option.some(segments);
          }

          if (segment !== "..") {
            return Option.some(Array.append(segments, segment));
          }

          return Array.isReadonlyArrayNonEmpty(segments)
            ? Option.some(Array.initNonEmpty(segments))
            : Option.none();
        })
    ),
    Array.join("/")
  );

// The files TypeScript would try for a path, as written first.
const candidates = (path: string) => [
  path,
  `${path}.ts`,
  `${path}.tsx`,
  `${path}/index.ts`,
  String.replace(path, javaScriptExtension, ".$<kind>ts"),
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

// An entry such as `./*` matches any subpath its `*` can stand for.
const expand = (
  { path, subpath: pattern }: Package["exports"][number],
  subpath: string
) => {
  const [prefix, suffix, ...more] = String.split(pattern, "*");

  return suffix !== undefined &&
    Array.isArrayEmpty(more) &&
    subpath.length > prefix.length + suffix.length &&
    String.startsWith(subpath, prefix) &&
    String.endsWith(subpath, suffix)
    ? Option.some(
        String.replaceAll(
          path,
          "*",
          String.slice(subpath, prefix.length, subpath.length - suffix.length)
        )
      )
    : Option.none();
};

const exported = ({ exports }: Package, subpath: string) =>
  Option.orElse(
    Option.map(
      Array.findFirst(exports, (entry) => entry.subpath === subpath),
      ({ path }) => path
    ),
    () => Array.findFirst(exports, (entry) => expand(entry, subpath))
  );

export const make = (
  snapshot: typeof SourceSnapshot.SourceSnapshot.Type,
  inventory: typeof PackageInventory.PackageInventory.Type
) => {
  const files = new Set(Array.map(snapshot.files, ({ path }) => path));

  const packages = new Map(
    Array.map(inventory.packages, (pkg) => [pkg.name, pkg])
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
        Array.flatMap(Array.fromOption(pathFrom(from, specifier)), candidates)
      );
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
