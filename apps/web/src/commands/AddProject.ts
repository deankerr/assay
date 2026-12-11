import * as Project from "@module-viewer/domain/Project";
import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Effect, Schema } from "effect";
import { RpcClientError } from "effect/rpc";
import { Command } from "effect/ui";

import { StoredTag } from "../queries/StoredTag.ts";

// Has the service take on a project: a name for it, and the path of its
// checkout on the machine the service runs on.
export class AddProject extends Command.Service<AddProject>()(
  "web/AddProject",
  {
    args: ProjectActions.ProjectOffer.fields,
    error: Schema.Union([
      ProjectActions.ProjectExists,
      ProjectActions.ProjectRejected,
      RpcClientError.RpcClientError,
    ]),
    invalidates: () => [StoredTag],
    success: Project.Project,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const actions = yield* ProjectActions.Client;

      return (offered) => actions.AddProject(offered);
    })
  );
}
