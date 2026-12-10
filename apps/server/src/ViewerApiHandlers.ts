import * as AnalysisPipeline from "@module-viewer/analysis-pipeline";
import * as DataStore from "@module-viewer/data-store";
import * as ResultKind from "@module-viewer/domain/ResultKind";
import * as ProjectConfig from "@module-viewer/project-config";
import * as ViewerApi from "@module-viewer/viewer-api";
import { Array, Effect, Option, Semaphore } from "effect";

// `ViewerApi` over the configured projects, `DataStore` and the
// `AnalysisPipeline`. Each of those logs what it does, so the handlers only
// log what is theirs.
export const layer = ViewerApi.ViewerApi.toLayer(
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;
    const config = yield* ProjectConfig.ProjectConfig;
    const pipeline = yield* AnalysisPipeline.AnalysisPipeline;

    // One analysis of a project at a time: a second request waits, and then
    // finds stored what the first computed.
    const analysing = new Map(
      Array.map(config.projects, ({ name }) => [name, Semaphore.makeUnsafe(1)])
    );

    return ViewerApi.ViewerApi.of({
      AnalyzeProject: Effect.fn("ViewerApi.AnalyzeProject")(function* ({
        project: name,
      }) {
        const unknown = () => new ViewerApi.ProjectUnknown({ project: name });
        const project = yield* Effect.mapError(config.project(name), unknown);

        const turn = yield* Effect.fromOption(
          Option.fromUndefinedOr(analysing.get(name)),
          unknown
        );

        return yield* turn.withPermit(pipeline.run(project)).pipe(
          Effect.catchTags({
            CheckoutError: ({ reason }) =>
              Effect.fail(
                new ViewerApi.AnalysisFailed({ project: name, reason })
              ),
            DataStoreError: Effect.die,
          })
        );
      }),
      DeleteRevision: Effect.fn("ViewerApi.DeleteRevision")((address) =>
        Effect.orDie(store.remove(address))
      ),
      ListProjects: Effect.fn("ViewerApi.ListProjects")(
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
              module: "ViewerApi",
              projects: projects.length,
            })
          )
        )
      ),
      ReadResult: Effect.fn("ViewerApi.ReadResult")(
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
