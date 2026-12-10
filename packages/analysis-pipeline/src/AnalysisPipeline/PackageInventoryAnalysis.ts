import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import {
  Array,
  Option,
  Order,
  Predicate,
  Record,
  Schema,
  String,
  pipe,
} from "effect";

import type * as SourceSnapshot from "./SourceSnapshot.ts";

// The shape of `exports` itself and of each entry in it: a target, or an
// object keyed by subpath or by condition.
const ExportsNode = Schema.Union([
  Schema.String,
  Schema.Record(Schema.String, Schema.Unknown),
]);

const Manifest = Schema.fromJsonString(
  Schema.Struct({
    exports: Schema.OptionFromOptionalKey(ExportsNode),
    name: Schema.OptionFromOptionalKey(Schema.String),
  })
);

const decodeManifest = Schema.decodeUnknownOption(Manifest);
const decodeExportsNode = Schema.decodeUnknownOption(ExportsNode);

const manifestFile = "package.json";
const sourceFile = /\.(?:[cm]?[jt]s|[jt]sx)$/u;

const directoryOf = (path: string) =>
  Option.match(String.lastIndexOf(path, "/"), {
    onNone: () => "",
    onSome: (index) => String.slice(path, 0, index),
  });

const within = (directory: string, path: string) =>
  directory === "" ? path : `${directory}/${path}`;

const isSubpath = String.startsWith(".");

// `exports` that is not keyed by subpath is the target of `.`.
const bySubpath = (exports: typeof ExportsNode.Type): Record<string, unknown> =>
  Predicate.isString(exports) || !Array.some(Record.keys(exports), isSubpath)
    ? { ".": exports }
    : exports;

const targetOf = (node: typeof ExportsNode.Type) =>
  Predicate.isString(node)
    ? Option.some(node)
    : Array.findFirst(
        [node.import, node.default, ...Record.values(node)],
        Predicate.isString
      );

const exportsOf = (directory: string, exports: typeof ExportsNode.Type) =>
  Array.getSomes(
    Array.map(Record.toEntries(bySubpath(exports)), ([subpath, node]) =>
      decodeExportsNode(node).pipe(
        Option.flatMap(targetOf),
        Option.filter(String.startsWith("./")),
        Option.map((target) => ({
          path: within(directory, String.slice(target, 2)),
          subpath,
        }))
      )
    )
  );

const nearest = (
  directories: ReadonlySet<string>,
  directory: string
): Option.Option<string> => {
  if (directories.has(directory)) {
    return Option.some(directory);
  }

  return directory === ""
    ? Option.none()
    : nearest(directories, directoryOf(directory));
};

type Snapshot = typeof SourceSnapshot.SourceSnapshot.Type;

const isManifest = ({ path }: typeof SourceSnapshot.SourceFile.Type) =>
  path === manifestFile || String.endsWith(path, `/${manifestFile}`);

// Each package.json that decodes with the directory it is in, in the order
// of their directories.
const manifestsIn = (snapshot: Snapshot) =>
  pipe(
    Array.filter(snapshot.files, isManifest),
    Array.map(({ content, path }) =>
      Option.map(decodeManifest(content), (manifest) => ({
        directory: directoryOf(path),
        manifest,
      }))
    ),
    Array.getSomes,
    Array.sortWith(({ directory }) => directory, Order.String)
  );

// The source files of each package, by its directory and in the order of
// their paths. A file belongs to the nearest package at or above it, and to
// none when there is no such package.
const sourceFilesByPackage = (
  snapshot: Snapshot,
  packageDirectories: ReadonlySet<string>
) =>
  pipe(
    Array.filter(snapshot.files, ({ path }) => sourceFile.test(path)),
    Array.map(({ content, path }) =>
      Option.map(nearest(packageDirectories, directoryOf(path)), (owner) => ({
        file: {
          lines: Array.fromIterable(String.linesIterator(content)).length,
          path,
        },
        owner,
      }))
    ),
    Array.getSomes,
    Array.groupBy(({ owner }) => owner),
    Record.map((owned) =>
      Array.sortWith(
        Array.map(owned, ({ file }) => file),
        ({ path }) => path,
        Order.String
      )
    )
  );

export const run = (
  snapshot: Snapshot
): typeof PackageInventory.PackageInventory.Type => {
  const manifests = manifestsIn(snapshot);

  const files = sourceFilesByPackage(
    snapshot,
    new Set(Array.map(manifests, ({ directory }) => directory))
  );

  return {
    packages: Array.map(manifests, ({ directory, manifest }) => ({
      directory,
      exports: Option.match(manifest.exports, {
        onNone: () => [],
        onSome: (exports) => exportsOf(directory, exports),
      }),
      files: Option.getOrElse(Record.get(files, directory), () => []),
      name: Option.getOrElse(manifest.name, () => directory),
    })),
  };
};
