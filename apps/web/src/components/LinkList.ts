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
  detail: { color: color.mutedForeground, minInlineSize: 0 },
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
  row: {
    color: "inherit",
    display: "grid",
    gap: space.s1,
    // The detail is as wide as the row, whatever it holds.
    gridTemplateColumns: "minmax(0, 1fr)",
    paddingBlock: space.s2,
    paddingInline: space.s3,
  },
  title: { fontWeight: type.weightMedium, overflowWrap: "anywhere" },
  titleLinked: { color: color.accent },
  titleUnlinked: { color: color.mutedForeground },
});

// A list of things that each have a page. The items are added to what it
// returns.
export const LinkList = <M>(h: Html.H<M>) => h.ul.class(sx(styles.root));

// One of them: the whole row is the link to its page, or no link when it has
// no page yet. `aside` is what is said of it in short, and `detail` is a line
// about it under its title.
export const Item = <
  M,
  D extends View.Children<M>,
  A extends View.Children<M> = [],
>(
  h: Html.H<M>,
  options: {
    readonly aside?: A;
    readonly detail: D;
    readonly href?: string | undefined;
    readonly key: string;
    readonly title: string;
  }
) => {
  const linked = options.href !== undefined;

  const content = [
    h.span
      .class(sx(styles.head))
      .children(
        h.span
          .class(
            sx(styles.title, linked ? styles.titleLinked : styles.titleUnlinked)
          )
          .children(options.title),
        h.span.class(sx(styles.aside)).children(options.aside)
      ),
    h.span.class(sx(styles.detail)).children(options.detail),
  ];

  return h.li
    .key(options.key)
    .class(sx(styles.item))
    .children(
      linked
        ? h.a
            .class(sx(styles.row, styles.link))
            .attr("href", options.href)
            .children(content)
        : h.div.class(sx(styles.row)).children(content)
    );
};
