import type * as ImportGraph from "@module-viewer/results/ImportGraph";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Order } from "effect";

import * as Resolution from "./ImportGraphAnalysis/Resolution.ts";
import * as Statement from "./ImportGraphAnalysis/Statement.ts";
import type * as SourceSnapshot from "./SourceSnapshot.ts";

const byPath = Order.mapInput(
  Order.String,
  ({ path }: typeof SourceSnapshot.SourceFile.Type) => path
);

export const run = (
  snapshot: typeof SourceSnapshot.SourceSnapshot.Type,
  inventory: typeof PackageInventory.PackageInventory.Type
): typeof ImportGraph.ImportGraph.Type => {
  const targetOf = Resolution.make(snapshot, inventory);

  const sources = new Set(
    Array.flatMap(inventory.packages, ({ files }) =>
      Array.map(files, ({ path }) => path)
    )
  );

  const sourceFiles = Array.sort(
    Array.filter(snapshot.files, ({ path }) => sources.has(path)),
    byPath
  );

  const imports = Array.flatMap(sourceFiles, ({ content, path }) =>
    Array.map(
      Statement.read(path, content),
      ({ names, specifier, typeOnly }) => ({
        from: path,
        names,
        specifier,
        target: targetOf(path, specifier),
        typeOnly,
      })
    )
  );

  return { imports };
};
