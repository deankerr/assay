import * as stylex from "@stylexjs/stylex";

// The class of an element drawn in the styles given, the later of which win.
// What is not a style is left out, so a style can be given on a condition.
export const sx = (
  ...styles: ReadonlyArray<stylex.StyleXStyles | false | null | undefined>
): string => stylex.props(...styles).className ?? "";
