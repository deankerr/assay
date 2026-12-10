import * as AnalysisPipeline from "@module-viewer/analysis-pipeline";
import * as DataStore from "@module-viewer/data-store";
import * as ResultKind from "@module-viewer/domain/ResultKind";
import * as ProjectConfig from "@module-viewer/project-config";
import { Array, Effect, Layer, Option, Semaphore } from "effect";
import { RpcTest } from "effect/rpc";

import * as ProjectActions from "./ProjectActions.ts";

// What each action does, over the configured projects, `DataStore` and the
// `AnalysisPipeline`. Each of those logs what it does, so the handlers only
// log what is theirs.
export const layer = ProjectActions.ProjectActions.toLayer(
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;
    const config = yield* ProjectConfig.ProjectConfig;
    const pipeline = yield* AnalysisPipeline.AnalysisPipeline;

    // One analysis of a project at a time: a second request waits, and then
    // finds stored what the first computed.
    const analysing = new Map(
      Array.map(config.projects, ({ name }) => [name, Semaphore.makeUnsafe(1)])
    );

    return ProjectActions.ProjectActions.of({
      AnalyzeProject: Effect.fn("ProjectActions.AnalyzeProject")(function* ({
        project: name,
      }) {
        const unknown = () =>
          new ProjectActions.ProjectUnknown({ project: name });

        const project = yield* Effect.mapError(config.project(name), unknown);

        const turn = yield* Effect.fromOption(
          Option.fromUndefinedOr(analysing.get(name)),
          unknown
        );

        return yield* turn.withPermit(pipeline.run(project)).pipe(
          Effect.catchTags({
            CheckoutError: ({ reason }) =>
              Effect.fail(
                new ProjectActions.AnalysisFailed({ project: name, reason })
              ),
            DataStoreError: Effect.die,
          })
        );
      }),
      DeleteRevision: Effect.fn("ProjectActions.DeleteRevision")((address) =>
        Effect.orDie(store.remove(address))
      ),
      ListProjects: Effect.fn("ProjectActions.ListProjects")(
        function* () {
          return yield* Effect.forEach(config.projects, ({ name }) =>
            Effect.map(Effect.orDie(store.entries(name)), (results) => ({
              name,
              results,
            }))
          );
        },
        Effect.tap((projects) =>
          Effect.logInfo("Projects listed").pipe(
            Effect.annotateLogs({
              module: "ProjectActions",
              projects: projects.length,
            })
          )
        )
      ),
      ReadResult: Effect.fn("ProjectActions.ReadResult")(
        ({ kind, project, revision, version }) =>
          Effect.orDie(
            store.get(ResultKind.undecoded({ id: kind, version }), {
              project,
              revision,
            })
          )
      ),
    });
  })
);

// The handlers over the services a config file describes: its projects, the
// files in its data directory, and the pipeline that analyses a checkout.
// This is the one place the services are put together.
export const layerConfigured = (configPath: string) => {
  const store = Layer.unwrap(
    Effect.map(ProjectConfig.ProjectConfig, ({ dataDirectory }) =>
      DataStore.DataStore.layerFiles({ directory: dataDirectory })
    )
  );

  return layer.pipe(
    Layer.provide(AnalysisPipeline.AnalysisPipeline.layer),
    Layer.provide(store),
    Layer.provide(ProjectConfig.ProjectConfig.layerFile(configPath))
  );
};

// The actions called in the process that has the handlers, with no transport
// between them.
export const layerClient = Layer.effect(
  ProjectActions.Client,
  RpcTest.makeClient(ProjectActions.ProjectActions)
);
