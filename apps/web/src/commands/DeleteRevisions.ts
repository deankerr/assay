import * as Revision from "@module-viewer/domain/Revision";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { StoredTag } from "../queries/StoredTag.ts";
import * as ViewerClient from "../services/ViewerClient.ts";

// Removes everything stored for a project at each of the revisions.
export class DeleteRevisions extends Command.Service<DeleteRevisions>()(
  "web/DeleteRevisions",
  {
    args: {
      project: Schema.String,
      revisions: Schema.Array(Revision.Revision),
    },
    error: ViewerClient.RequestFailed,
    invalidates: () => [StoredTag],
    success: Schema.Void,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const viewer = yield* ViewerClient.ViewerClient;

      return ({ project, revisions }) =>
        Effect.forEach(
          revisions,
          (revision) => viewer.deleteRevision({ project, revision }),
          { discard: true }
        );
    })
  );
}
