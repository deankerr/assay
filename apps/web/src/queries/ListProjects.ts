import * as ViewerApi from "@module-viewer/viewer-api";
import { Effect } from "effect";
import { Query } from "effect/ui";

import * as ViewerClient from "../services/ViewerClient.ts";
import { StoredTag } from "./StoredTag.ts";

export class ListProjects extends Query.Service<ListProjects>()(
  "web/ListProjects",
  {
    error: ViewerClient.RequestFailed,
    staleTime: "10 seconds",
    success: ViewerApi.Projects,
    tags: [StoredTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const viewer = yield* ViewerClient.ViewerClient;

      return () => viewer.listProjects;
    })
  );
}
