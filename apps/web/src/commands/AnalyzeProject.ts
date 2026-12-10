import * as RunReport from "@module-viewer/domain/RunReport";
import * as ViewerApi from "@module-viewer/viewer-api";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { StoredTag } from "../queries/StoredTag.ts";
import * as ViewerClient from "../services/ViewerClient.ts";

// Analyses a project's checkout as it is now, on the server, and stores the
// results.
export class AnalyzeProject extends Command.Service<AnalyzeProject>()(
  "web/AnalyzeProject",
  {
    args: { project: Schema.String },
    error: Schema.Union([
      ViewerApi.ProjectUnknown,
      ViewerApi.AnalysisFailed,
      ViewerClient.RequestFailed,
    ]),
    invalidates: () => [StoredTag],
    success: RunReport.RunReport,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const viewer = yield* ViewerClient.ViewerClient;

      return ({ project }) => viewer.analyze(project);
    })
  );
}
