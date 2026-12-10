import * as ResultKind from "@module-viewer/domain/ResultKind";
import { Schema } from "effect";

// Every path is relative to the project root, with `/` separators.

export const SourceFile = Schema.Struct({
  lines: Schema.Int,
  path: Schema.String,
});

// One entry of a package.json `exports` map, such as `./Order` to
// `packages/shop/src/Order.ts`.
export const PackageExport = Schema.Struct({
  path: Schema.String,
  subpath: Schema.String,
});

// A name the package's own files can import by, such as `#lib/*` for
// `apps/shop/src/lib/*`: an entry of its package.json `imports`, or of the
// `paths` of the tsconfig.json beside it. A pattern can lead to several
// paths, which are tried in order.
export const PackageAlias = Schema.Struct({
  path: Schema.String,
  pattern: Schema.String,
});

export const Package = Schema.Struct({
  aliases: Schema.Array(PackageAlias),
  directory: Schema.String,
  exports: Schema.Array(PackageExport),
  // The package's TypeScript and JavaScript source files, tests included.
  files: Schema.Array(SourceFile),
  name: Schema.String,
});

export const PackageInventory = Schema.Struct({
  packages: Schema.Array(Package),
});

export const kind = ResultKind.make({
  id: "package-inventory",
  schema: PackageInventory,
  version: 2,
});
