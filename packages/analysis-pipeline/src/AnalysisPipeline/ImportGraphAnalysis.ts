import type * as ImportGraph from "@module-viewer/results/ImportGraph";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array } from "effect";

import * as Resolution from "./ImportGraphAnalysis/Resolution.ts";
import * as Statement from "./ImportGraphAnalysis/Statement.ts";
import * as SourceSnapshot from "./SourceSnapshot.ts";

export const run = (
  snapshot: typeof SourceSnapshot.SourceSnapshot.Type,
  inventory: typeof PackageInventory.PackageInventory.Type
): typeof ImportGraph.ImportGraph.Type => {
  const targetOf = Resolution.make(snapshot, inventory);

  const imports = Array.flatMap(
    SourceSnapshot.sources(snapshot, inventory),
    ({ content, path }) =>
      Array.map(
        Statement.read(path, content),
        ({ members, names, specifier, typeOnly }) => ({
          from: path,
          members,
          names,
          specifier,
          target: targetOf(path, specifier),
          typeOnly,
        })
      )
  );

  return { imports };
};
