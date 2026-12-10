import type { Html } from "effect/ui/html";

import * as PackagePalette from "./PackagePalette.ts";

import "./Table.css";

// The frame of a table of rows in groups: a header that stays while its rows
// scroll, a row that names each group, and a footer. A view adds its own
// columns and what its cells hold.
export const Table = <M>(h: Html.H<M>) => h.table.class("table");

// What names a package in the row above its modules: its colour, its name
// and where it is.
export const PackageLabel = <M>(
  h: Html.H<M>,
  options: {
    readonly category: string;
    readonly directory: string;
    readonly name: string;
  }
) => [
  PackagePalette.Swatch(h, options.category),
  h.span.class("table-group-name").children(options.name),
  h.span.class("table-note").children(options.directory),
];
