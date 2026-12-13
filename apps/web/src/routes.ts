import { Schema } from "effect";
import { Route, Router } from "effect/ui";

// The addresses follow what the app shows: projects, one project with its
// views and data, and one view of a project. A view's address ends in the id
// of its kind.
export const AppRoute = Route.union({
  NotFound: Route.make("/*"),
  Project: Route.make("/projects/:project", {
    params: { project: Schema.String },
  }),
  Projects: Route.make("/"),
  // The service itself: what it is, what it is doing and what it has logged.
  Service: Route.make("/service"),
  View: Route.make("/projects/:project/views/:view", {
    params: { project: Schema.String, view: Schema.String },
  }),
});

// The same addresses, for a page that goes to another once something is done.
export const AppNavigation = Router.navigable(AppRoute);
