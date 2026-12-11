import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Effect, Schema } from "effect";
import { RpcClientError } from "effect/rpc";
import { Command } from "effect/ui";

import { StoredTag } from "../queries/StoredTag.ts";

// Has the service forget a project and everything stored for it.
export class RemoveProject extends Command.Service<RemoveProject>()(
  "web/RemoveProject",
  {
    args: { project: Schema.String },
    error: RpcClientError.RpcClientError,
    invalidates: () => [StoredTag],
    success: Schema.Void,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const actions = yield* ProjectActions.Client;

      return ({ project }) => actions.RemoveProject({ project });
    })
  );
}
