import * as stylex from "@stylexjs/stylex";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { sx } from "./sx.ts";
import { color, line, space, type } from "./tokens.stylex.ts";

const styles = stylex.create({
  aside: {
    alignItems: "baseline",
    color: color.mutedForeground,
    display: "inline-flex",
    gap: space.s3,
    whiteSpace: "nowrap",
  },
  // Cut at its start when it does not fit, since what tells two paths apart
  // is at their ends. It is set right to left for that, and what it holds is
  // kept left to right.
  detail: {
    color: color.mutedForeground,
    direction: "rtl",
    overflow: "hidden",
    textAlign: "left",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  detailText: { direction: "ltr", unicodeBidi: "isolate" },
  // The title, with the aside at the far end of the line, or under the title
  // where the line has no room for both.
  head: {
    alignItems: "baseline",
    columnGap: space.s4,
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: space.s1,
  },
  item: {
    borderBlockStartColor: color.border,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: { default: line.hairline, ":first-child": 0 },
  },
  link: {
    backgroundColor: { default: "transparent", ":hover": color.muted },
    color: "inherit",
    display: "grid",
    gap: space.s1,
    // The detail is as wide as the row, whatever it holds.
    gridTemplateColumns: "minmax(0, 1fr)",
    paddingBlock: space.s2,
    paddingInline: space.s3,
    textDecorationLine: "none",
  },
  root: {
    backgroundColor: color.surface,
    borderColor: color.border,
    borderStyle: "solid",
    borderWidth: line.hairline,
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  title: {
    color: color.accent,
    fontWeight: type.weightMedium,
    overflowWrap: "anywhere",
  },
});

// A list of things that each have a page. The items are added to what it
// returns.
export const LinkList = <M>(h: Html.H<M>) => h.ul.class(sx(styles.root));

// One of them: the whole row is the link to its page. `aside` is what is
// said of it in short, and `detail` a line that may be too long to fit.
export const Item = <M, A extends View.Children<M> = []>(
  h: Html.H<M>,
  options: {
    readonly aside?: A;
    readonly detail: string;
    readonly href: string;
    readonly key: string;
    readonly title: string;
  }
) =>
  h.li
    .key(options.key)
    .class(sx(styles.item))
    .children(
      h.a
        .class(sx(styles.link))
        .attr("href", options.href)
        .children(
          h.span
            .class(sx(styles.head))
            .children(
              h.span.class(sx(styles.title)).children(options.title),
              h.span.class(sx(styles.aside)).children(options.aside)
            ),
          h.span
            .class(sx(styles.detail))
            .children(
              h.span.class(sx(styles.detailText)).children(options.detail)
            )
        )
    );
