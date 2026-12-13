import * as stylex from "@stylexjs/stylex";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { sx } from "../components/sx.ts";
import { color, line, size, space, type } from "../components/tokens.stylex.ts";
import { AppRoute } from "../routes.ts";
import * as Trail from "./Trail.ts";

const styles = stylex.create({
  bar: {
    alignItems: "center",
    backgroundColor: color.surface,
    borderBlockEndColor: color.border,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: line.hairline,
    columnGap: space.s3,
    display: "flex",
    flexWrap: "wrap",
    minBlockSize: size.bar,
    paddingBlock: space.s1,
    paddingInline: space.s4,
    rowGap: space.s1,
  },
  content: {
    marginInline: "auto",
    maxInlineSize: `calc(${size.page} + 2 * ${space.s4})`,
    padding: space.s4,
  },
  contentWide: { maxInlineSize: "none" },
  // The only part of a page that scrolls. It is positioned so that nothing
  // inside it is placed against the window instead and escapes the
  // scrolling. The padding is on what it holds, so what sticks to its edge
  // sits against the bar.
  main: {
    flexBasis: 0,
    flexGrow: 1,
    flexShrink: 1,
    minBlockSize: 0,
    overflow: "auto",
    overscrollBehavior: "none",
    position: "relative",
    // Room for the bar on both sides, so the content stays under the tools.
    scrollbarGutter: "stable both-edges",
  },
  root: { blockSize: "100%", display: "flex", flexDirection: "column" },
  // The way to the service's own page, at the far end of the bar.
  service: {
    color: { default: color.mutedForeground, ":hover": color.foreground },
    fontSize: type.textSm,
    marginInlineStart: "auto",
    textDecorationLine: "none",
  },
  // What a page is steered with, which stays in place below the bar. It is
  // as wide as what it steers, so its ends are above the ends of the
  // content.
  tools: {
    alignItems: "center",
    backgroundColor: color.surface,
    borderBlockEndColor: color.border,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: line.hairline,
    columnGap: space.s4,
    display: "flex",
    flexWrap: "wrap",
    paddingBlock: space.s2,
    paddingInline: `max(${space.s4}, calc((100% - ${size.page}) / 2))`,
    rowGap: space.s2,
  },
  toolsWide: { paddingInline: space.s4 },
});

// What every page is drawn in: a bar that says where the page sits, and what
// the page shows below it. The bar stays and only what is below it scrolls.
// `status` is what a page adds to the bar about what it shows, and `tools`
// is what it is steered with, in a row of its own below the bar.
export const PageFrame = <
  M,
  C extends View.Children<M>,
  S extends View.Children<M> = [],
  T extends View.Children<M> = [],
>(
  h: Html.H<M>,
  options: {
    readonly children: C;
    readonly status?: S;
    readonly tools?: T | undefined;
    readonly trail: Trail.Trail;
    // The page takes the whole width, for what does not fit a column of text.
    readonly wide?: boolean;
  }
) =>
  h.div
    .class(sx(styles.root))
    .children(
      h.header
        .class(sx(styles.bar))
        .children(
          Trail.Breadcrumbs(h, options.trail),
          options.status,
          h.a
            .class(sx(styles.service))
            .attr("href", AppRoute.Service.href())
            .children("Service")
        ),
      options.tools !== undefined &&
        h.div
          .class(sx(styles.tools, options.wide === true && styles.toolsWide))
          .children(options.tools),
      h.main
        .class(sx(styles.main))
        .children(
          h.div
            .class(
              sx(styles.content, options.wide === true && styles.contentWide)
            )
            .children(options.children)
        )
    );
