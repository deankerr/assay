import * as stylex from "@stylexjs/stylex";
import type { Html } from "effect/ui/html";

import { sx } from "./sx.ts";
import { color, line, radius, space, type } from "./tokens.stylex.ts";

const styles = stylex.create({
  root: {
    borderColor: color.borderStrong,
    borderRadius: radius.sm,
    borderStyle: "solid",
    borderWidth: line.hairline,
    color: color.mutedForeground,
    fontSize: type.textXs,
    fontWeight: type.weightNormal,
    marginInlineStart: space.s2,
    paddingBlock: 0,
    paddingInline: space.s1,
  },
});

// A word that marks what it is beside, such as a module that is public.
export const Tag = <M>(h: Html.H<M>, word: string) =>
  h.span.class(sx(styles.root)).children(word);
