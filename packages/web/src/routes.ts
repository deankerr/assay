import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import * as ModuleSizes from "@module-viewer/domain/ModuleSizes";
import { Schema } from "effect";
import { Route } from "effect/ui";

const project = { project: Schema.String };

// Each view's path ends in the view's id, so the URL names the view the
// domain declares.
export const AppRoute = Route.union({
  ModuleDependencies: Route.make(
    `/projects/:project/${ModuleDependencies.id}` as const,
    { params: project }
  ),
  ModuleSizes: Route.make(`/projects/:project/${ModuleSizes.id}` as const, {
    params: project,
  }),
  NotFound: Route.make("/*"),
  Projects: Route.make("/"),
});
