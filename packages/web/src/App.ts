import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import * as ModuleSizes from "@module-viewer/domain/ModuleSizes";
import { Schema } from "effect";
import { Head, Router, UiSchema } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";
import { NavigationLinks } from "effect/ui/kit";

import { ModuleDependenciesPage } from "./pages/projects/ModuleDependenciesPage.ts";
import { ModuleSizesPage } from "./pages/projects/ModuleSizesPage.ts";
import { ProjectsIndex } from "./pages/ProjectsIndex.ts";
import { AppRoute } from "./routes.ts";

import "./ThemeTokens.css";
import "./App.css";

const name = "module-viewer";
const missing = "Page not found";
const titled = (title: string): string => `${title} · ${name}`;

const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
});

type Route = typeof AppRoute.Type;

// The views of a project, for the routes that are about one.
const ProjectViews = (h: Html.H<typeof AppMessage.Type>, route: Route) => {
  if (route._tag === "Projects" || route._tag === "NotFound") {
    return null;
  }

  const { params } = route;

  return [
    h.span.class("app-project").children(params.project),
    NavigationLinks(h, {
      view: (links) =>
        links
          .root(h.nav.class("app-views").attr("aria-label", "Views"))
          .children(
            links.list(h.ul).children(
              links.item(h.li.key(ModuleSizes.id)).children(
                links
                  .link({
                    active: route._tag === "ModuleSizes",
                    element: h.a.attr(
                      "href",
                      AppRoute.ModuleSizes.href({ params })
                    ),
                  })
                  .children(ModuleSizes.title)
              ),
              links.item(h.li.key(ModuleDependencies.id)).children(
                links
                  .link({
                    active: route._tag === "ModuleDependencies",
                    element: h.a.attr(
                      "href",
                      AppRoute.ModuleDependencies.href({ params })
                    ),
                  })
                  .children(ModuleDependencies.title)
              )
            )
          ),
    }),
  ];
};

export const App = Html.component({
  message: AppMessage,
  model: Schema.Struct({ route: AppRoute }),
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
}).make({
  // A page sets its own title, which the template wraps. The address with no
  // page is titled here, where the template does not reach.
  head: ({ model }) => [
    Head.titleTemplate(titled),
    HtmlHead.lang("en"),
    ...(model.route._tag === "NotFound" ? [Head.title(titled(missing))] : []),
  ],
  init: ($) => ({ route: $.props.route }),
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessage.ChangedRoute({ route })
    ),
  ],
  update: { ChangedRoute: (_, { route }) => ({ route }) },
  view: (h, { route }) =>
    h.div.class("app").children(
      h.header
        .class("app-bar")
        .children(
          h.a
            .class("app-name")
            .attr("href", AppRoute.Projects.href())
            .children(name),
          ProjectViews(h, route)
        ),
      h.main.class("app-main").children(
        AppRoute.match(route, {
          ModuleDependencies: (route) =>
            ModuleDependenciesPage(h, {
              key: AppRoute.printPath(route),
              props: { project: route.params.project },
            }),
          ModuleSizes: (route) =>
            ModuleSizesPage(h, {
              key: AppRoute.printPath(route),
              props: { project: route.params.project },
            }),
          NotFound: () =>
            h.section
              .class("page")
              .children(
                h.h1.class("app-missing").children(missing),
                h.p(
                  "Nothing is at this address. ",
                  h.a
                    .attr("href", AppRoute.Projects.href())
                    .children("Back to the projects")
                )
              ),
          Projects: (route) =>
            ProjectsIndex(h, { key: AppRoute.printPath(route) }),
        })
      )
    ),
});
