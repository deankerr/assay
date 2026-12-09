import type * as PackageInventory from "@module-viewer/domain/PackageInventory";
import {
  Array,
  Option,
  Order,
  Predicate,
  Record,
  Schema,
  String,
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

export const run = (
  snapshot: typeof SourceSnapshot.SourceSnapshot.Type
): typeof PackageInventory.PackageInventory.Type => {
  const manifests = Array.sortWith(
    Array.getSomes(
      Array.map(
        Array.filter(
          snapshot.files,
          ({ path }) =>
            path === manifestFile || String.endsWith(path, `/${manifestFile}`)
        ),
        ({ content, path }) =>
          Option.map(decodeManifest(content), (manifest) => ({
            directory: directoryOf(path),
            manifest,
          }))
      )
    ),
    ({ directory }) => directory,
    Order.String
  );

  const directories = new Set(
    Array.map(manifests, ({ directory }) => directory)
  );

  const filesByPackage = Array.groupBy(
    Array.getSomes(
      Array.map(
        Array.filter(snapshot.files, ({ path }) => sourceFile.test(path)),
        ({ content, path }) =>
          Option.map(nearest(directories, directoryOf(path)), (owner) => ({
            file: {
              lines: Array.fromIterable(String.linesIterator(content)).length,
              path,
            },
            owner,
          }))
      )
    ),
    ({ owner }) => owner
  );

  return {
    packages: Array.map(manifests, ({ directory, manifest }) => ({
      directory,
      exports: Option.match(manifest.exports, {
        onNone: () => [],
        onSome: (exports) => exportsOf(directory, exports),
      }),
      files: Array.sortWith(
        Array.map(
          Option.getOrElse(Record.get(filesByPackage, directory), () => []),
          ({ file }) => file
        ),
        ({ path }) => path,
        Order.String
      ),
      name: Option.getOrElse(manifest.name, () => directory),
    })),
  };
};
