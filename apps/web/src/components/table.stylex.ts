import * as stylex from "@stylexjs/stylex";

// What a row of a table tells its cells, and a body its first row. A cell
// cannot be styled from its row, so the row sets these and the cell reads
// them.
export const tableVars = stylex.defineVars({
  background: "transparent",
  // The rule above the row that leads a body, which the first body leaves to
  // the header.
  leadRule: "var(--line-hairline)",
  rule: "0px",
  ruleColor: "var(--color-border)",
  weight: "var(--weight-normal)",
});
