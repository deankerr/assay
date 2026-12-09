import * as ViewerApi from "@module-viewer/domain/ViewerApi";
import { Effect, Schema } from "effect";
import { Query } from "effect/ui";

import * as ViewerClient from "../services/ViewerClient.ts";

export class GetModuleDependencies extends Query.Service<GetModuleDependencies>()(
  "web/GetModuleDependencies",
  {
    args: { project: Schema.String },
    error: Schema.Union([
      ViewerApi.ViewUnavailable,
      ViewerClient.RequestFailed,
    ]),
    staleTime: "10 seconds",
    success: ViewerClient.ShownModuleDependencies,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const viewer = yield* ViewerClient.ViewerClient;

      return ({ project }) => viewer.moduleDependencies(project);
    })
  );
}
