import * as stylex from "@stylexjs/stylex";

// The tokens of `ThemeTokens.css`, by name. A style written in TypeScript
// takes them from here, so a token that does not exist does not compile. The
// values stay in the stylesheet, which is still the one place they are set.

export const color = stylex.defineConsts({
  accent: "var(--color-accent)",
  border: "var(--color-border)",
  borderStrong: "var(--color-border-strong)",
  danger: "var(--color-status-danger)",
  foreground: "var(--color-foreground)",
  muted: "var(--color-muted)",
  mutedForeground: "var(--color-muted-foreground)",
  surface: "var(--color-surface)",
  warning: "var(--color-status-warning)",
});

export const space = stylex.defineConsts({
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
  row: "var(--size-row)",
});

export const line = stylex.defineConsts({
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
  weightStrong: "var(--weight-strong)",
});

export const opacity = stylex.defineConsts({
  dimmed: "var(--opacity-dimmed)",
});
