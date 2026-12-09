import type * as PackageInventory from "@module-viewer/analyses/PackageInventory";
import { Array, String, pipe } from "effect";

type Package = typeof PackageInventory.Package.Type;

type SourceFile = typeof PackageInventory.SourceFile.Type;

const testSuffix = /\.(?:test|spec)\.[^./]+$/u;
const extension = /\.[^./]+$/u;

export const isTest = (file: SourceFile) => testSuffix.test(file.path);

// The path of a module or of its test, without what tells them apart, so that
// `Order.ts` and `Order.test.ts` share one.
export const stem = (file: SourceFile) =>
  pipe(file.path, String.replace(isTest(file) ? testSuffix : extension, ""));

const below = (directory: string) => (path: string) =>
  String.startsWith(`${directory}/`)(path)
    ? String.slice(directory.length + 1)(path)
    : path;

export const name = (pkg: Package, file: SourceFile) =>
  pipe(
    file.path,
    String.replace(extension, ""),
    below(pkg.directory),
    below("src")
  );

export const modules = (pkg: Package) =>
  Array.filter(pkg.files, (file) => !isTest(file));
