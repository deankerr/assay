import * as DataStore from "@module-viewer/data-store";
import * as ResultKind from "@module-viewer/domain/ResultKind";
import * as ProjectConfig from "@module-viewer/project-config";
import * as ViewerApi from "@module-viewer/viewer-api";
import { Effect } from "effect";

// `ViewerApi` over the configured projects and the read side of `DataStore`.
// `DataStore` logs each result it finds or misses.
export const layer = ViewerApi.ViewerApi.toLayer(
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;
    const config = yield* ProjectConfig.ProjectConfig;

    return ViewerApi.ViewerApi.of({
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
