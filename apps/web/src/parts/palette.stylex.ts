import * as stylex from "@stylexjs/stylex";

// The colour of the package that an element, and what is inside it, belongs
// to. `PackagePalette.within` sets it and the marks inside read it.
export const paletteVars = stylex.defineVars({
  category: "var(--color-category-other)",
});
