import * as stylex from "@stylexjs/stylex";
import { Array, Option, Order, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { Path } from "../components/Path.ts";
import { sx } from "../components/sx.ts";
import * as Table from "../components/Table.ts";
import {
  categorical,
  radius,
  size,
  space,
  type,
} from "../components/tokens.stylex.ts";
import { paletteVars } from "./palette.stylex.ts";

// The categorical colours there are. A package past the last one is `other`,
// since a colour used twice would name two packages.
const categories = stylex.create({
  c1: { [paletteVars.category]: categorical.c1 },
  c2: { [paletteVars.category]: categorical.c2 },
  c3: { [paletteVars.category]: categorical.c3 },
  c4: { [paletteVars.category]: categorical.c4 },
  c5: { [paletteVars.category]: categorical.c5 },
  c6: { [paletteVars.category]: categorical.c6 },
  c7: { [paletteVars.category]: categorical.c7 },
  c8: { [paletteVars.category]: categorical.c8 },
  other: { [paletteVars.category]: categorical.other },
});

const order = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"] as const;

export type Category = keyof typeof categories;

const styles = stylex.create({
  name: {
    fontWeight: type.weightStrong,
    marginInlineEnd: space.s1,
    marginInlineStart: space.s2,
  },
  swatch: {
    backgroundColor: paletteVars.category,
    blockSize: size.mark,
    borderRadius: radius.sm,
    display: "inline-block",
    inlineSize: size.mark,
    // On the middle of the lowercase letters beside it, not on their
    // baseline.
    verticalAlign: "middle",
  },
});

// A project's packages in the order they take the categorical colours. A
// package keeps its colour in every view of the project, because the order is
// the packages' names and not the order a view happens to list them in.
export const make = (packages: ReadonlyArray<string>): ReadonlyArray<string> =>
  Array.sort(Array.dedupe(packages), Order.String);

export const category = (
  palette: ReadonlyArray<string>,
  name: string
): Category =>
  pipe(
    Array.findFirstIndex(palette, (other) => other === name),
    Option.flatMap((index) => Array.get(order, index)),
    Option.getOrElse((): Category => "other")
  );

// The style of an element whose marks, however deep inside it, are drawn in
// a package's colour.
export const within = (of: Category): stylex.StyleXStyles => categories[of];

// The mark of the package it is within.
export const Swatch = <M>(h: Html.H<M>) =>
  h.span.class(sx(styles.swatch)).attr("aria-hidden", "true");

// What names a package in the row above its modules: its colour, its name
// and where it is.
export const Label = <M>(
  h: Html.H<M>,
  options: { readonly directory: string; readonly name: string }
) => [
  Swatch(h),
  h.span.class(sx(styles.name)).children(options.name),
  Table.Note(h).children(Path(h, options.directory)),
];
