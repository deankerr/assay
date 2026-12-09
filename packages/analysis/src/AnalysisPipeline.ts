import { Context, Schema } from "effect";
import type { Effect } from "effect";

import type * as DataStore from "./DataStore.ts";
import type * as ProjectConfig from "./ProjectConfig.ts";
import type * as ProjectSource from "./ProjectSource.ts";

export const Outcome = Schema.Literals(["computed", "reused"]);

// What one run did for each kind of result.
export const RunReport = Schema.Struct({
  project: Schema.String,
  results: Schema.Array(
    Schema.Struct({
      kind: Schema.String,
      outcome: Outcome,
      version: Schema.Int,
    })
  ),
  revision: Schema.String,
});

export class AnalysisPipeline extends Context.Service<
  AnalysisPipeline,
  {
    // Brings every kind of result up to date for the project's current
    // revision: reuses what is stored and computes the rest.
    run(
      project: string
    ): Effect.Effect<
      typeof RunReport.Type,
      | ProjectConfig.ProjectNotFound
      | ProjectSource.ProjectSourceError
      | DataStore.DataStoreError
    >;
  }
>()("@module-viewer/analysis/AnalysisPipeline") {}
