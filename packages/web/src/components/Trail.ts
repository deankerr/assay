import type * as ViewerApi from "@module-viewer/domain/ViewerApi";
import { Array } from "effect";
import type { Html } from "effect/ui/html";

import { AppRoute } from "../routes.ts";

import "./Trail.css";

export const appName = "module-viewer";

// One page on the way from the list of projects to the page shown.
interface Crumb {
  // A name taken from the project, such as its own, and not a word of the app.
  readonly code?: boolean;
  readonly href: string;
  readonly label: string;
}

// Where a page sits: each page above it, then the page itself.
export type Trail = Array.NonEmptyReadonlyArray<Crumb>;

export const projects: Trail = [
  { href: AppRoute.Projects.href(), label: appName },
];

export const project = (name: string): Trail => [
  ...projects,
  {
    code: true,
    href: AppRoute.Project.href({ params: { project: name } }),
    label: name,
  },
];

export const view = (
  name: string,
  kind: (typeof ViewerApi.views)[number]
): Trail => [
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
    .class("trail")
    .attr("aria-label", "Breadcrumb")
    .children(
      h.ol(
        Array.map(Array.initNonEmpty(trail), (crumb) =>
          h.li.key(crumb.href).children(
            h.a
              .class("trail-crumb", crumb.code === true && "trail-code")
              .attr("href", crumb.href)
              .children(crumb.label)
          )
        ),
        h.li.key(current.href).children(
          h.h1
            .class("trail-crumb", current.code === true && "trail-code")
            .attr("aria-current", "page")
            .children(current.label)
        )
      )
    );
};
