import * as AnalysisPipeline from "@module-viewer/analysis-pipeline";
import * as DataStore from "@module-viewer/data-store";
import * as ResultKind from "@module-viewer/domain/ResultKind";
import * as ProjectCatalog from "@module-viewer/project-catalog";
import { TaskBoard } from "@module-viewer/service-control/TaskBoard";
import { Array, Effect, Layer, Semaphore } from "effect";
import { RpcTest } from "effect/rpc";

import * as ProjectActions from "./ProjectActions.ts";

// What each action does, over the `ProjectCatalog`, the `DataStore` and the
// `AnalysisPipeline`. Each of those logs what it does, so the handlers only
// log what is theirs.
export const layer = ProjectActions.ProjectActions.toLayer(
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;
    const catalog = yield* ProjectCatalog.ProjectCatalog;
    const pipeline = yield* AnalysisPipeline.AnalysisPipeline;
    const board = yield* TaskBoard;

    // One analysis of a project at a time: a second request waits, and then
    // finds stored what the first computed. Removing the project waits for
    // the same turn.
    const turns = new Map<string, Semaphore.Semaphore>();

    const turnOf = (name: string) => {
      const turn = turns.get(name) ?? Semaphore.makeUnsafe(1);

      turns.set(name, turn);

      return turn;
    };

    const find = (name: string) =>
      catalog.project(name).pipe(
        Effect.catchTags({
          ProjectCatalogError: Effect.die,
          ProjectNotFound: () =>
            Effect.fail(new ProjectActions.ProjectUnknown({ project: name })),
        })
      );

    return ProjectActions.ProjectActions.of({
      AddProject: Effect.fn("ProjectActions.AddProject")((offered) =>
        catalog.add(offered).pipe(
          Effect.catchTags({
            ProjectCatalogError: Effect.die,
            ProjectExists: ({ project }) =>
              Effect.fail(new ProjectActions.ProjectExists({ project })),
            ProjectRejected: ({ reason }) =>
              Effect.fail(new ProjectActions.ProjectRejected({ reason })),
          })
        )
      ),
      AnalyzeProject: Effect.fn("ProjectActions.AnalyzeProject")(function* ({
        project: name,
      }) {
        // Asked before the turn, so that a name there is no project of
        // takes none, and again in it, where a removal cannot be under way.
        yield* find(name);

        const analysis = turnOf(name)
          .withPermit(Effect.flatMap(find(name), pipeline.run))
          .pipe(
            Effect.catchTags({
              CheckoutError: ({ reason }) =>
                Effect.fail(
                  new ProjectActions.AnalysisFailed({ project: name, reason })
                ),
              DataStoreError: Effect.die,
            })
          );

        // A task, so that every client sees it, it carries on when whoever
        // asked goes away, and the service waits for it before it stops.
        return yield* board
          .run(
            {
              failure: (error) =>
                error._tag === "AnalysisFailed"
                  ? error.reason
                  : `No project "${error.project}".`,
              kind: "analysis",
              subject: name,
              success: (report) => {
                const computed = Array.filter(
                  report.results,
                  (result) => result.outcome === "computed"
                ).length;

                return `${computed} of ${report.results.length} computed at ${report.revision}`;
              },
            },
            analysis
          )
          .pipe(
            Effect.catchTag("TaskBoardClosed", () =>
              Effect.fail(
                new ProjectActions.AnalysisFailed({
                  project: name,
                  reason: "The service is stopping.",
                })
              )
            )
          );
      }),
      DeleteRevision: Effect.fn("ProjectActions.DeleteRevision")((address) =>
        Effect.orDie(store.remove(address))
      ),
      ListProjects: Effect.fn("ProjectActions.ListProjects")(
        function* () {
          return yield* Effect.forEach(
            yield* Effect.orDie(catalog.projects),
            (project) =>
              Effect.map(
                Effect.orDie(store.entries(project.name)),
                (results) => ({ ...project, results })
              )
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
      RemoveProject: Effect.fn("ProjectActions.RemoveProject")(
        ({ project: name }) =>
          turnOf(name)
            .withPermit(Effect.andThen(catalog.remove(name), store.clear(name)))
            .pipe(
              Effect.orDie,
              Effect.ensuring(Effect.sync(() => turns.delete(name)))
            )
      ),
    });
  })
);

// The handlers over the services a data directory holds: the projects and
// what is stored for them, with the pipeline that analyses a checkout. This
// is the one place the services are put together. The board is the
// service's own, which its host provides.
export const layerFiles = (options: { readonly directory: string }) =>
  layer.pipe(
    Layer.provide(AnalysisPipeline.AnalysisPipeline.layer),
    Layer.provide(DataStore.DataStore.layerFiles(options)),
    Layer.provide(ProjectCatalog.ProjectCatalog.layerFiles(options))
  );

// The actions called in the process that has the handlers, with no transport
// between them.
export const layerClient = Layer.effect(
  ProjectActions.Client,
  RpcTest.makeClient(ProjectActions.ProjectActions)
);
