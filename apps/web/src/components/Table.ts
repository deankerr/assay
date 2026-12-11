import * as stylex from "@stylexjs/stylex";
import { Array } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { count } from "./format.ts";
import { sx } from "./sx.ts";
import { tableVars } from "./table.stylex.ts";
import { color, line, opacity, size, space, type } from "./tokens.stylex.ts";

// A table of rows, which may be in groups. Every row is one line of one size
// of one font: a row is told from the next by its weight, its indent, its
// colour and its rules. A long value is cut and never wraps, and the columns
// keep the table at least as wide as `style` says.

const styles = stylex.create({
  body: {
    [tableVars.leadRule]: { default: line.hairline, ":first-of-type": "0px" },
  },
  cell: {
    backgroundColor: tableVars.background,
    blockSize: size.row,
    borderBlockStartColor: tableVars.ruleColor,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: tableVars.rule,
    fontWeight: tableVars.weight,
    overflow: "hidden",
    paddingBlock: 0,
    paddingInline: space.s3,
    textAlign: "start",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  // Above the rows that scroll under it, and against the bar once it sticks.
  column: {
    backgroundColor: color.surface,
    blockSize: size.row,
    borderBlockEndColor: color.borderStrong,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: line.hairline,
    color: color.mutedForeground,
    fontSize: type.textXs,
    fontWeight: type.weightNormal,
    insetBlockStart: 0,
    overflow: "hidden",
    paddingBlock: 0,
    paddingInline: space.s3,
    position: "sticky",
    textAlign: "start",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    zIndex: 1,
  },
  // The colour and not the cell is faint, so the cell's rule stays whole.
  faint: {
    color: `color-mix(in srgb, ${color.mutedForeground} calc(${opacity.recessive} * 100%), transparent)`,
  },
  fixed: { tableLayout: "fixed" },
  foot: {
    [tableVars.rule]: line.hairline,
    [tableVars.ruleColor]: color.borderStrong,
    [tableVars.weight]: type.weightStrong,
  },
  // The row that names a group of rows, such as a package's.
  group: {
    [tableVars.background]: color.background,
    [tableVars.rule]: tableVars.leadRule,
  },
  hover: {
    [tableVars.background]: { default: "transparent", ":hover": color.muted },
  },
  indent1: {
    paddingInlineStart: `calc(${space.s3} + ${size.mark} + ${space.s2})`,
  },
  indent2: {
    paddingInlineStart: `calc(${space.s3} + ${size.mark} + ${space.s2} + ${space.s4})`,
  },
  muted: { color: color.mutedForeground },
  // What is said beside a name, in the same size and a quieter colour.
  note: {
    color: color.mutedForeground,
    fontWeight: type.weightNormal,
    marginInlineStart: space.s2,
  },
  numeric: { fontVariantNumeric: "tabular-nums", textAlign: "end" },
  root: {
    backgroundColor: color.surface,
    // Separate, since a collapsed border does not stay with a cell that
    // sticks.
    borderCollapse: "separate",
    borderColor: color.border,
    borderSpacing: 0,
    borderStyle: "solid",
    borderWidth: line.hairline,
    fontSize: type.textSm,
    fontVariantNumeric: "tabular-nums",
    inlineSize: "100%",
  },
  // A rule above the row, which the first row of a body leaves to the header.
  ruled: {
    [tableVars.rule]: { default: line.hairline, ":first-child": "0px" },
  },
  shrink: { inlineSize: 0 },
});

const widths = stylex.create({
  lg: { inlineSize: size.columnLg },
  md: { inlineSize: size.columnMd },
  sm: { inlineSize: size.columnSm },
  xs: { inlineSize: size.columnXs },
});

const indents = { 0: null, 1: styles.indent1, 2: styles.indent2 };

type Extra = stylex.StyleXStyles;

// The table. `columns` gives each column a width that does not depend on
// what its rows hold, so choosing what is shown moves nothing sideways: a
// column with none takes the room that is left.
export const Table = <M>(
  h: Html.H<M>,
  options: {
    readonly columns?: ReadonlyArray<keyof typeof widths | undefined>;
    readonly style?: Extra;
  } = {}
) =>
  h.table
    .class(
      sx(
        styles.root,
        options.columns !== undefined && styles.fixed,
        options.style
      )
    )
    .children(
      options.columns !== undefined &&
        h.colgroup(
          Array.map(options.columns, (width, index) =>
            h.col
              .key(`${index}`)
              .class(sx(width !== undefined && widths[width]))
          )
        )
    );

// The header, which stays while the rows scroll under it.
export const Head = <M, C extends View.Children<M>>(h: Html.H<M>, columns: C) =>
  h.thead(h.tr(columns));

// What heads a column. `name` names one that shows no label.
export const Column = <M>(
  h: Html.H<M>,
  options: { readonly name?: string; readonly numeric?: boolean } = {}
) =>
  h.th
    .class(sx(styles.column, options.numeric === true && styles.numeric))
    .attrs({ "aria-label": options.name, scope: "col" });

// Rows that belong together. A table of groups has a body for each.
export const Body = <M>(h: Html.H<M>, style?: Extra) =>
  h.tbody.class(sx(styles.body, style));

// One row. A `group` row names the rows under it. A `ruled` row has a rule
// above it, and a `hover` row answers the pointer.
export const Row = <M>(
  h: Html.H<M>,
  options: {
    readonly group?: boolean;
    readonly hover?: boolean;
    readonly ruled?: boolean;
  } = {}
) =>
  h.tr
    .class(
      sx(
        options.hover === true && styles.hover,
        options.ruled === true && styles.ruled,
        options.group === true && styles.group
      )
    )
    .attr("data-row", options.group === true ? "group" : undefined);

// The last row, which sums up the rows above it.
export const Foot = <M, C extends View.Children<M>>(h: Html.H<M>, cells: C) =>
  h.tfoot(h.tr.class(sx(styles.foot)).children(cells));

// The cell that names its row, or the group its row heads.
export const Name = <M>(
  h: Html.H<M>,
  options: {
    readonly group?: boolean;
    readonly indent?: keyof typeof indents;
    readonly span?: number;
    readonly style?: Extra;
  } = {}
) =>
  h.th
    .class(sx(styles.cell, indents[options.indent ?? 0], options.style))
    .attrs({
      colspan: options.span === undefined ? undefined : `${options.span}`,
      scope: options.group === true ? "rowgroup" : "row",
    });

export const Cell = <M>(
  h: Html.H<M>,
  options: {
    readonly muted?: boolean;
    readonly numeric?: boolean;
    // As narrow as what it holds, for a last column of buttons.
    readonly shrink?: boolean;
    readonly style?: Extra;
  } = {}
) =>
  h.td.class(
    sx(
      styles.cell,
      options.numeric === true && styles.numeric,
      options.muted === true && styles.muted,
      options.shrink === true && styles.shrink,
      options.style
    )
  );

// A count, which is faint when it is none.
export const Count = <M>(h: Html.H<M>, value: number) =>
  h.td
    .class(sx(styles.cell, styles.numeric, value === 0 && styles.faint))
    .children(count(value));

export const Note = <M>(h: Html.H<M>) => h.span.class(sx(styles.note));
