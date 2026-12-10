import type * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array } from "effect";

import * as Declaration from "./ModuleSymbolsAnalysis/Declaration.ts";
import * as SourceSnapshot from "./SourceSnapshot.ts";

export const run = (
  snapshot: typeof SourceSnapshot.SourceSnapshot.Type,
  inventory: typeof PackageInventory.PackageInventory.Type
): typeof ModuleSymbols.ModuleSymbols.Type => ({
  modules: Array.map(
    SourceSnapshot.sources(snapshot, inventory),
    ({ content, path }) => ({ path, symbols: Declaration.read(path, content) })
  ),
});
