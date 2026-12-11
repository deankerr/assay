import * as stylex from "@stylexjs/stylex";

// The layout counts characters across and rows down. Here a character is one
// of the graph's monospace type. A row is a module's box and the gap below
// it, which is where a curve between columns further apart runs level.
export const graph = stylex.defineConsts({
  box: "calc(var(--size-row) - var(--space-1))",
  row: "calc(var(--size-row) - var(--space-1) + var(--space-3))",
});

// What the drawing tells the modules and curves in it, and a module the
// shapes it is drawn with. A shape cannot be styled from what it is inside,
// so that sets these and the shape reads them.
export const graphVars = stylex.defineVars({
  boxFill: "var(--color-surface)",
  boxStroke: "var(--color-border-strong)",
  boxStrokeWidth: "var(--line-hairline)",
  // How strongly a curve that is not traced is drawn.
  edgeRest: "1",
  nameFill: "var(--color-foreground)",
  // How strongly a module that is not traced is drawn.
  nodeRest: "1",
});
