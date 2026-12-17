import * as Revision from "@module-viewer/domain/Revision";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Order, Schema } from "effect";

export const SourceFile = Schema.Struct({
  content: Schema.String,
  // Relative to the project root, with `/` separators.
  path: Schema.String,
});

// A symbolic link git lists, such as `.claude/skills` to `../.agents/skills`.
// What it leads to is read as well, when that is a file.
export const Link = Schema.Struct({
  path: Schema.String,
  // As the link holds it.
  target: Schema.String,
});

// A project's text files at one revision. Analyses are pure functions of it.
export const SourceSnapshot = Schema.Struct({
  files: Schema.Array(SourceFile),
  links: Schema.Array(Link),
  // Identifies the content: two snapshots with the same revision hold the
  // same files.
  revision: Revision.Revision,
});

const byPath = Order.mapInput(
  Order.String,
  ({ path }: typeof SourceFile.Type) => path
);

// The source files of the inventory's packages with their contents, in the
// order of their paths.
export const sources = (
  snapshot: typeof SourceSnapshot.Type,
  inventory: typeof PackageInventory.PackageInventory.Type
): ReadonlyArray<typeof SourceFile.Type> => {
  const paths = new Set(
    Array.flatMap(inventory.packages, ({ files }) =>
      Array.map(files, ({ path }) => path)
    )
  );

  return Array.sort(
    Array.filter(snapshot.files, ({ path }) => paths.has(path)),
    byPath
  );
};
