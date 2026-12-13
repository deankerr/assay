import * as stylex from "@stylexjs/stylex";
import { Option, Schema } from "effect";
import { Head, Router, UiSchema } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";

import { Problem } from "./components/Notice.ts";
import { sx } from "./components/sx.ts";
import { ProjectPage } from "./pages/projects/ProjectPage.ts";
import { ProjectsIndex } from "./pages/ProjectsIndex.ts";
import { ServicePage } from "./pages/ServicePage.ts";
import { PageFrame } from "./parts/PageFrame.ts";
import * as Trail from "./parts/Trail.ts";
import { AppRoute } from "./routes.ts";
import * as Views from "./views/Views.ts";

import "./ThemeTokens.css";
import "./App.css";

// The app fills the window, which itself never scrolls.
const styles = stylex.create({ root: { blockSize: "100dvh" } });

const missing = "Page not found";
const titled = (title: string): string => `${title} · ${Trail.appName}`;

const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
});

const NotFound = (h: Html.H<typeof AppMessage.Type>) =>
  PageFrame(h, {
    children: [
      Problem(h, {
        detail: "Nothing is at this address.",
        link: { href: AppRoute.Projects.href(), label: "Back to the projects" },
        title: missing,
        tone: "warning",
      }),
    ],
    trail: Trail.projects,
  });

// An address names a page unless it is one no route matches, or that of a
// view there is not.
const isMissing = (route: typeof AppRoute.Type): boolean =>
  route._tag === "NotFound" ||
  (route._tag === "View" && Option.isNone(Views.find(route.params.view)));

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
    ...(isMissing(model.route) ? [Head.title(titled(missing))] : []),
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
    h.div.class(sx(styles.root)).children(
      AppRoute.match(route, {
        NotFound: () => NotFound(h),
        Project: (route) =>
          ProjectPage(h, {
            key: AppRoute.printPath(route),
            props: { project: route.params.project },
          }),
        Projects: (route) =>
          ProjectsIndex(h, { key: AppRoute.printPath(route) }),
        Service: (route) => ServicePage(h, { key: AppRoute.printPath(route) }),
        View: (route) =>
          Option.match(Views.find(route.params.view), {
            onNone: () => NotFound(h),
            onSome: (kind) =>
              Views.Page(h, kind, {
                key: AppRoute.printPath(route),
                props: { project: route.params.project },
              }),
          }),
      })
    ),
});
