import * as stylex from "@stylexjs/stylex";

import {
  color,
  line,
  opacity,
  radius,
  size,
  space,
  type,
} from "./tokens.stylex.ts";

// What every dialog is drawn with: the page dimmed behind it, and a box in
// the middle of the window with a title and a last line of buttons.
export const dialogBox = stylex.create({
  actions: {
    display: "flex",
    gap: space.s2,
    justifyContent: "flex-end",
    marginBlockStart: space.s4,
  },
  backdrop: {
    backgroundColor: color.foreground,
    inset: 0,
    opacity: opacity.dimmed,
    position: "fixed",
  },
  popup: {
    backgroundColor: color.surface,
    borderColor: color.borderStrong,
    borderRadius: radius.md,
    borderStyle: "solid",
    borderWidth: line.hairline,
    inlineSize: "100%",
    maxInlineSize: size.dialog,
    padding: space.s4,
  },
  // Only what holds the button and the dialog, with no box of its own.
  root: { display: "contents" },
  title: {
    fontSize: type.textMd,
    fontWeight: type.weightStrong,
    lineHeight: type.leadingTight,
    margin: 0,
  },
  viewport: {
    display: "grid",
    inset: 0,
    padding: space.s4,
    placeItems: "center",
    position: "fixed",
  },
});
