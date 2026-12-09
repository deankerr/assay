import { Context, Schema } from "effect";
import type { Effect } from "effect";

export const Project = Schema.Struct({
  name: Schema.String,
  // The absolute path of the project's git checkout.
  root: Schema.String,
});

export class ProjectNotFound extends Schema.TaggedError<
  ProjectNotFound,
  { readonly brand: unique symbol }
>()("ProjectNotFound", { project: Schema.String }) {}

export class ProjectConfigError extends Schema.TaggedError<
  ProjectConfigError,
  { readonly brand: unique symbol }
>()("ProjectConfigError", { path: Schema.String, reason: Schema.String }) {}

export class ProjectConfig extends Context.Service<
  ProjectConfig,
  {
    // The absolute path of the directory results and the action log are kept in.
    readonly dataDirectory: string;
    readonly projects: ReadonlyArray<typeof Project.Type>;
    project(name: string): Effect.Effect<typeof Project.Type, ProjectNotFound>;
  }
>()("@module-viewer/analysis/ProjectConfig") {}
