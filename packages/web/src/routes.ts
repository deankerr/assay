import * as ViewerApi from "@module-viewer/domain/ViewerApi";
import { Array, Schema } from "effect";
import { Route } from "effect/ui";

// A view's address ends in the id of its kind, so only a view the API serves
// has an address.
const ViewId = Schema.Literals(Array.map(ViewerApi.views, (kind) => kind.id));

// The addresses follow what the app shows: projects, one project with its
// views and data, and one view of a project.
export const AppRoute = Route.union({
  NotFound: Route.make("/*"),
  Project: Route.make("/projects/:project", {
    params: { project: Schema.String },
  }),
  Projects: Route.make("/"),
  View: Route.make("/projects/:project/views/:view", {
    params: { project: Schema.String, view: ViewId },
  }),
});
