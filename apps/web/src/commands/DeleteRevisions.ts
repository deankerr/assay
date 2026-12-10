import * as Revision from "@module-viewer/domain/Revision";
import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Effect, Schema } from "effect";
import { RpcClientError } from "effect/rpc";
import { Command } from "effect/ui";

import { StoredTag } from "../queries/StoredTag.ts";

// Removes everything stored for a project at each of the revisions.
export class DeleteRevisions extends Command.Service<DeleteRevisions>()(
  "web/DeleteRevisions",
  {
    args: {
      project: Schema.String,
      revisions: Schema.Array(Revision.Revision),
    },
    error: RpcClientError.RpcClientError,
    invalidates: () => [StoredTag],
    success: Schema.Void,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const actions = yield* ProjectActions.Client;

      return ({ project, revisions }) =>
        Effect.forEach(
          revisions,
          (revision) => actions.DeleteRevision({ project, revision }),
          { discard: true }
        );
    })
  );
}
