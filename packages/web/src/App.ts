import * as LineCounts from "@module-viewer/domain/LineCounts";
import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import { Match, Schema } from "effect";
import { Head, Router, UiSchema } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";

import { Problem } from "./components/Notice.ts";
import { PageFrame } from "./components/PageFrame.ts";
import * as Trail from "./components/Trail.ts";
import { ProjectPage } from "./pages/projects/ProjectPage.ts";
import { LineCountsPage } from "./pages/projects/views/LineCountsPage.ts";
import { ModuleDependenciesPage } from "./pages/projects/views/ModuleDependenciesPage.ts";
import { ProjectsIndex } from "./pages/ProjectsIndex.ts";
import { AppRoute } from "./routes.ts";

import "./ThemeTokens.css";
import "./App.css";

const missing = "Page not found";
const titled = (title: string): string => `${title} · ${Trail.appName}`;

const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
});

type ViewRoute = Extract<typeof AppRoute.Type, { readonly _tag: "View" }>;

// The page that draws each kind of view. A kind the API serves and no page
// draws does not compile.
const ViewPage = (h: Html.H<typeof AppMessage.Type>, route: ViewRoute) => {
  const page = {
    key: AppRoute.printPath(route),
    props: { project: route.params.project },
  };

  return Match.value(route.params.view).pipe(
    Match.when(LineCounts.kind.id, () => LineCountsPage(h, page)),
    Match.when(ModuleDependencies.kind.id, () =>
      ModuleDependenciesPage(h, page)
    ),
    Match.exhaustive
  );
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
  // The app only picks the page. Each page draws its own frame, since only
  // the page knows where it sits and what it shows.
  view: (h, { route }) =>
    h.div.class("app").children(
      AppRoute.match(route, {
        NotFound: () =>
          PageFrame(h, {
            children: [
              Problem(h, {
                detail: "Nothing is at this address.",
                title: missing,
                tone: "warning",
              }).children(
                h.p
                  .class("notice-detail")
                  .children(
                    h.a
                      .attr("href", AppRoute.Projects.href())
                      .children("Back to the projects")
                  )
              ),
            ],
            trail: Trail.projects,
          }),
        Project: (route) =>
          ProjectPage(h, {
            key: AppRoute.printPath(route),
            props: { project: route.params.project },
          }),
        Projects: (route) =>
          ProjectsIndex(h, { key: AppRoute.printPath(route) }),
        View: (route) => ViewPage(h, route),
      })
    ),
});
