import * as stylex from "@stylexjs/stylex";

import { color, type } from "./tokens.stylex.ts";

// A popup is shown above the page by the browser, which draws it as a box of
// its own, and it is written where its button is, so it inherits how text is
// set there.
export const topLayer = stylex.create({
  // What a popup holds reads as the page does, wherever it was written.
  content: {
    color: color.foreground,
    fontFamily: type.sans,
    fontSize: type.textSm,
    fontWeight: "normal",
    letterSpacing: "normal",
    lineHeight: type.leadingNormal,
    outlineStyle: "none",
    pointerEvents: "auto",
    textAlign: "start",
    textTransform: "none",
    whiteSpace: "normal",
  },
  // Only a place: none of the box the browser gives a popover. The margins are
  // left alone, since the kit reads the room a popup keeps from them.
  place: {
    backgroundColor: "transparent",
    borderWidth: 0,
    color: "inherit",
    overflow: "visible",
    padding: 0,
  },
});
