import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import {
  Array,
  Option,
  Order,
  Predicate,
  Record,
  Result,
  Schema,
  String,
  pipe,
} from "effect";
import { Json5 } from "effect/encoding";

import * as ProjectPath from "./ProjectPath.ts";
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
    imports: Schema.OptionFromOptionalKey(
      Schema.Record(Schema.String, Schema.Unknown)
    ),
    name: Schema.OptionFromOptionalKey(Schema.String),
  })
);

// What of a tsconfig.json says where a name leads.
const CompilerConfig = Schema.Struct({
  compilerOptions: Schema.OptionFromOptionalKey(
    Schema.Struct({
      baseUrl: Schema.OptionFromOptionalKey(Schema.String),
      paths: Schema.OptionFromOptionalKey(
        Schema.Record(Schema.String, Schema.Array(Schema.String))
      ),
    })
  ),
});

const decodeManifest = Schema.decodeUnknownOption(Manifest);
const decodeExportsNode = Schema.decodeUnknownOption(ExportsNode);
const decodeCompilerConfig = Schema.decodeUnknownOption(CompilerConfig);

const manifestFile = "package.json";
const compilerConfigFile = "tsconfig.json";
const sourceFile = /\.(?:[cm]?[jt]s|[jt]sx)$/u;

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
          path: ProjectPath.within(directory, String.slice(target, 2)),
          subpath,
        }))
      )
    )
  );

// The package.json `imports` that lead to a file of the package.
const importsOf = (directory: string, imports: Record<string, unknown>) =>
  Array.getSomes(
    Array.map(Record.toEntries(imports), ([pattern, node]) =>
      decodeExportsNode(node).pipe(
        Option.flatMap(targetOf),
        Option.filter(String.startsWith("./")),
        Option.flatMap((target) => ProjectPath.resolve(directory, target)),
        Option.map((path) => ({ path, pattern }))
      )
    )
  );

// The `paths` of a tsconfig.json, each from its `baseUrl` or else from the
// directory the file is in. The file is JSON with comments and trailing
// commas. What it inherits with `extends` is not followed.
const pathsOf = (directory: string, content: string) =>
  pipe(
    Result.getSuccess(Json5.parse(content)),
    Option.flatMap(decodeCompilerConfig),
    Option.flatMap(({ compilerOptions }) => compilerOptions),
    Option.match({
      onNone: () => [],
      onSome: ({ baseUrl, paths }) =>
        Array.flatMap(
          Record.toEntries(Option.getOrElse(paths, () => ({}))),
          ([pattern, targets]) =>
            Array.getSomes(
              Array.map(targets, (target) =>
                Option.map(
                  ProjectPath.resolve(
                    directory,
                    `${Option.getOrElse(baseUrl, () => ".")}/${target}`
                  ),
                  (path) => ({ path, pattern })
                )
              )
            )
        ),
    })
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
    : nearest(directories, ProjectPath.directoryOf(directory));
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
        directory: ProjectPath.directoryOf(path),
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
      Option.map(
        nearest(packageDirectories, ProjectPath.directoryOf(path)),
        (owner) => ({
          file: {
            lines: Array.fromIterable(String.linesIterator(content)).length,
            path,
          },
          owner,
        })
      )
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

  const contents = new Map(
    Array.map(snapshot.files, ({ content, path }) => [path, content])
  );

  return {
    packages: Array.map(manifests, ({ directory, manifest }) => ({
      aliases: [
        ...Option.match(manifest.imports, {
          onNone: () => [],
          onSome: (imports) => importsOf(directory, imports),
        }),
        ...Option.match(
          Option.fromNullishOr(
            contents.get(ProjectPath.within(directory, compilerConfigFile))
          ),
          {
            onNone: () => [],
            onSome: (content) => pathsOf(directory, content),
          }
        ),
      ],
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
