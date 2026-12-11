import * as stylex from "@stylexjs/stylex";

// The tokens of `ThemeTokens.css`, by name. A style written in TypeScript
// takes them from here, so a token that does not exist does not compile. The
// values stay in the stylesheet, which is still the one place they are set.

export const color = stylex.defineConsts({
  accent: "var(--color-accent)",
  background: "var(--color-background)",
  border: "var(--color-border)",
  borderStrong: "var(--color-border-strong)",
  danger: "var(--color-status-danger)",
  foreground: "var(--color-foreground)",
  muted: "var(--color-muted)",
  mutedForeground: "var(--color-muted-foreground)",
  surface: "var(--color-surface)",
  warning: "var(--color-status-warning)",
});

// The colour of each kind of symbol that has one of its own.
export const symbol = stylex.defineConsts({
  class: "var(--color-symbol-class)",
  enum: "var(--color-symbol-enum)",
  function: "var(--color-symbol-function)",
  interface: "var(--color-symbol-interface)",
  namespace: "var(--color-symbol-namespace)",
  type: "var(--color-symbol-type)",
});

// The colours that tell a project's packages apart.
export const categorical = stylex.defineConsts({
  c1: "var(--color-category-1)",
  c2: "var(--color-category-2)",
  c3: "var(--color-category-3)",
  c4: "var(--color-category-4)",
  c5: "var(--color-category-5)",
  c6: "var(--color-category-6)",
  c7: "var(--color-category-7)",
  c8: "var(--color-category-8)",
  other: "var(--color-category-other)",
});

export const space = stylex.defineConsts({
  s05: "var(--space-0-5)",
  s1: "var(--space-1)",
  s2: "var(--space-2)",
  s3: "var(--space-3)",
  s4: "var(--space-4)",
  s6: "var(--space-6)",
});

export const size = stylex.defineConsts({
  caret: "var(--size-caret)",
  check: "var(--size-check)",
  columnLg: "var(--size-column-lg)",
  dialog: "var(--size-dialog)",
  bar: "var(--size-bar)",
  columnMd: "var(--size-column-md)",
  columnSm: "var(--size-column-sm)",
  columnXs: "var(--size-column-xs)",
  mark: "var(--size-mark)",
  meter: "var(--size-meter)",
  page: "var(--size-page)",
  row: "var(--size-row)",
});

export const line = stylex.defineConsts({
  dash: "var(--line-dash)",
  emphasis: "var(--line-emphasis)",
  hairline: "var(--line-hairline)",
});

export const radius = stylex.defineConsts({
  md: "var(--radius-md)",
  sm: "var(--radius-sm)",
});

export const type = stylex.defineConsts({
  leadingNormal: "var(--leading-normal)",
  leadingTight: "var(--leading-tight)",
  mono: "var(--font-mono)",
  sans: "var(--font-sans)",
  textMd: "var(--text-md)",
  textSm: "var(--text-sm)",
  textXs: "var(--text-xs)",
  weightMedium: "var(--weight-medium)",
  weightNormal: "var(--weight-normal)",
  weightStrong: "var(--weight-strong)",
});

export const opacity = stylex.defineConsts({
  dimmed: "var(--opacity-dimmed)",
  recessive: "var(--opacity-recessive)",
});

export const duration = stylex.defineConsts({
  fast: "var(--duration-fast)",
});
