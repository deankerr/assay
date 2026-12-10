import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Effect, Schema } from "effect";
import { RpcClientError } from "effect/rpc";
import { Command } from "effect/ui";

import { StoredTag } from "../queries/StoredTag.ts";

// Has the service analyse a project's checkout as it is now and store the
// results.
export class AnalyzeProject extends Command.Service<AnalyzeProject>()(
  "web/AnalyzeProject",
  {
    args: { project: Schema.String },
    error: Schema.Union([
      ProjectActions.ProjectUnknown,
      ProjectActions.AnalysisFailed,
      RpcClientError.RpcClientError,
    ]),
    invalidates: () => [StoredTag],
    success: ProjectActions.RunReport,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const actions = yield* ProjectActions.Client;

      return ({ project }) => actions.AnalyzeProject({ project });
    })
  );
}
