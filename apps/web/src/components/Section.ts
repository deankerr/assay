import * as stylex from "@stylexjs/stylex";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { sx } from "./sx.ts";
import { space, type } from "./tokens.stylex.ts";

const styles = stylex.create({
  actions: { alignItems: "center", display: "flex", gap: space.s2 },
  // The title, and what acts on the section at the far end of its line.
  head: {
    alignItems: "center",
    display: "flex",
    flexWrap: "wrap",
    gap: space.s2,
    justifyContent: "space-between",
    marginBlockEnd: space.s2,
  },
  root: {
    marginBlockStart: { default: space.s6, ":first-child": 0 },
  },
  title: {
    fontSize: type.textMd,
    fontWeight: type.weightStrong,
    lineHeight: type.leadingTight,
    margin: 0,
  },
});

// A titled part of a page. What it holds is added to what it returns, and
// `actions` is what acts on the whole of it.
export const Section = <M, A extends View.Children<M> = []>(
  h: Html.H<M>,
  title: string,
  actions?: A
) =>
  h.section
    .class(sx(styles.root))
    .children(
      h.div
        .class(sx(styles.head))
        .children(
          h.h2.class(sx(styles.title)).children(title),
          h.div.class(sx(styles.actions)).children(actions)
        )
    );
