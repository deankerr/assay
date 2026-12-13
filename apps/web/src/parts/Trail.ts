import * as stylex from "@stylexjs/stylex";
import { Array } from "effect";
import type { Html } from "effect/ui/html";

import { sx } from "../components/sx.ts";
import { color, space, type } from "../components/tokens.stylex.ts";
import { AppRoute } from "../routes.ts";
import type * as ViewKind from "../views/ViewKind.ts";

const styles = stylex.create({
  crumb: {
    color: { default: color.mutedForeground, ":hover": color.foreground },
    fontSize: type.textSm,
    fontWeight: type.weightMedium,
    lineHeight: type.leadingNormal,
    margin: 0,
    textDecorationLine: "none",
    whiteSpace: "nowrap",
  },
  current: {
    color: color.foreground,
    display: "inline",
    fontSize: type.textSm,
    fontWeight: type.weightStrong,
    lineHeight: type.leadingNormal,
    margin: 0,
    whiteSpace: "nowrap",
  },
  list: {
    alignItems: "baseline",
    display: "flex",
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  root: { minInlineSize: 0 },
  separator: { color: color.borderStrong, marginInline: space.s2 },
});

export const appName = "module-viewer";

// One page on the way from the list of projects to the page shown.
interface Crumb {
  readonly href: string;
  readonly label: string;
}

// Where a page sits: each page above it, then the page itself.
export type Trail = Array.NonEmptyReadonlyArray<Crumb>;

export const projects: Trail = [
  { href: AppRoute.Projects.href(), label: appName },
];

export const service: Trail = [
  ...projects,
  { href: AppRoute.Service.href(), label: "Service" },
];

export const project = (name: string): Trail => [
  ...projects,
  {
    href: AppRoute.Project.href({ params: { project: name } }),
    label: name,
  },
];

export const view = (name: string, kind: ViewKind.ViewKind): Trail => [
  ...project(name),
  {
    href: AppRoute.View.href({ params: { project: name, view: kind.id } }),
    label: kind.title,
  },
];

// Every page above is a link to it. The page itself is the heading, since the
// trail is where a page is named.
export const Breadcrumbs = <M>(h: Html.H<M>, trail: Trail) => {
  const current = Array.lastNonEmpty(trail);

  return h.nav
    .class(sx(styles.root))
    .attr("aria-label", "Breadcrumb")
    .children(
      h.ol.class(sx(styles.list)).children(
        Array.map(Array.initNonEmpty(trail), (crumb) =>
          h.li
            .key(crumb.href)
            .children(
              h.a
                .class(sx(styles.crumb))
                .attr("href", crumb.href)
                .children(crumb.label),
              h.span
                .class(sx(styles.separator))
                .attr("aria-hidden", "true")
                .children("/")
            )
        ),
        h.li
          .key(current.href)
          .children(
            h.h1
              .class(sx(styles.current))
              .attr("aria-current", "page")
              .children(current.label)
          )
      )
    );
};
