import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import * as Trail from "./Trail.ts";

import "./PageFrame.css";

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
  h.div.class("frame").children(
    h.header
      .class("frame-bar")
      .children(Trail.Breadcrumbs(h, options.trail), options.status),
    options.tools !== undefined &&
      h.div
        .class("frame-tools")
        .attr("data-wide", options.wide === true ? "" : undefined)
        .children(options.tools),
    h.main.class("frame-main").children(
      h.div
        .class("frame-content")
        .attr("data-wide", options.wide === true ? "" : undefined)
        .children(options.children)
    )
  );
