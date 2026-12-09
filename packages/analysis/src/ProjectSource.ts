import { Context, Schema } from "effect";
import type { Effect } from "effect";

import type * as ProjectConfig from "./ProjectConfig.ts";
import type * as SourceSnapshot from "./SourceSnapshot.ts";

export class ProjectSourceError extends Schema.TaggedError<
  ProjectSourceError,
  { readonly brand: unique symbol }
>()("ProjectSourceError", { project: Schema.String, reason: Schema.String }) {}

export class ProjectSource extends Context.Service<
  ProjectSource,
  {
    snapshot(
      project: typeof ProjectConfig.Project.Type
    ): Effect.Effect<
      typeof SourceSnapshot.SourceSnapshot.Type,
      ProjectSourceError
    >;
  }
>()("@module-viewer/analysis/ProjectSource") {}
