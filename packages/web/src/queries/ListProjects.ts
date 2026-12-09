import * as ViewerApi from "@module-viewer/domain/ViewerApi";
import { Effect } from "effect";
import { Query } from "effect/ui";

import * as ViewerClient from "../services/ViewerClient.ts";

export class ListProjects extends Query.Service<ListProjects>()(
  "web/ListProjects",
  {
    error: ViewerClient.RequestFailed,
    staleTime: "10 seconds",
    success: ViewerApi.Projects,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const viewer = yield* ViewerClient.ViewerClient;

      return () => viewer.listProjects;
    })
  );
}
