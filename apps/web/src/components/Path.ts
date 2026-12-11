import * as stylex from "@stylexjs/stylex";
import type { Html } from "effect/ui/html";

import { sx } from "./sx.ts";

const styles = stylex.create({
  // Set right to left so that what does not fit is cut at the start, and
  // aligned as the text around it is.
  base: {
    direction: "rtl",
    maxInlineSize: "100%",
    overflow: "hidden",
    textAlign: "left",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  block: { display: "block" },
  // On the line of what is beside it: a box that is cut would otherwise sit
  // on the line by its bottom edge.
  inline: { display: "inline-block", verticalAlign: "top" },
  // The path itself still reads left to right.
  text: { direction: "ltr", unicodeBidi: "isolate" },
});

// A file path, or anything else that is told apart by how it ends. Where it
// does not fit it is cut at its start, never at its end. It sits in a line of
// text, or with `block` takes a line of its own.
export const Path = <M>(
  h: Html.H<M>,
  path: string,
  options: {
    readonly block?: boolean;
    readonly style?: stylex.StyleXStyles;
  } = {}
) =>
  h.span
    .class(
      sx(
        styles.base,
        options.block === true ? styles.block : styles.inline,
        options.style
      )
    )
    .children(h.span.class(sx(styles.text)).children(path));
