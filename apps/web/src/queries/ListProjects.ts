import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Effect } from "effect";
import { RpcClientError } from "effect/rpc";
import { Query } from "effect/ui";

import { StoredTag } from "./StoredTag.ts";

export class ListProjects extends Query.Service<ListProjects>()(
  "web/ListProjects",
  {
    error: RpcClientError.RpcClientError,
    staleTime: "10 seconds",
    success: ProjectActions.Projects,
    tags: [StoredTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const actions = yield* ProjectActions.Client;

      return () => actions.ListProjects();
    })
  );
}
