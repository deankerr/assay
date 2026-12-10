import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, String, pipe } from "effect";

type Package = typeof PackageInventory.Package.Type;

type SourceFile = typeof PackageInventory.SourceFile.Type;

const testSuffix = /\.(?:test|spec)\.[^./]+$/u;
const declarationSuffix = /\.d\.[cm]?ts$/u;
const extension = /\.[^./]+$/u;

export const isTest = (file: SourceFile) => testSuffix.test(file.path);

// A file of types alone, such as `env.d.ts`: often written by a tool, and
// with nothing in it that runs.
export const isDeclaration = (file: SourceFile) =>
  declarationSuffix.test(file.path);

// The path of a module or of its test, without what tells them apart, so that
// `Order.ts` and `Order.test.ts` share one.
export const stem = (file: SourceFile) =>
  pipe(file.path, String.replace(isTest(file) ? testSuffix : extension, ""));

const below = (directory: string) => (path: string) =>
  String.startsWith(`${directory}/`)(path)
    ? String.slice(directory.length + 1)(path)
    : path;

// The path below the package's `src/`, such as `Order/pricing.ts`.
export const name = (pkg: Package, file: SourceFile) =>
  pipe(file.path, below(pkg.directory), below("src"));

// The files a view shows as modules: neither tests nor declaration files.
export const modules = (pkg: Package) =>
  Array.filter(pkg.files, (file) => !isTest(file) && !isDeclaration(file));
