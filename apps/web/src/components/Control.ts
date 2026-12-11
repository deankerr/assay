import * as stylex from "@stylexjs/stylex";

import { color, line, radius, size, space } from "./tokens.stylex.ts";

// What the controls a page is steered with share.
export const control = stylex.create({
  // The box a value is typed into or chosen in.
  box: {
    backgroundColor: color.surface,
    blockSize: size.row,
    borderColor: color.borderStrong,
    borderRadius: radius.sm,
    borderStyle: "solid",
    borderWidth: line.hairline,
    color: {
      default: color.foreground,
      ":is([data-disabled])": color.mutedForeground,
    },
    font: "inherit",
    minInlineSize: 0,
    paddingBlock: 0,
    paddingInline: space.s2,
  },
  // A control and its label, on one line.
  field: {
    alignItems: "center",
    display: "inline-flex",
    gap: space.s2,
    minInlineSize: 0,
  },
  label: {
    color: color.mutedForeground,
    whiteSpace: "nowrap",
  },
});
