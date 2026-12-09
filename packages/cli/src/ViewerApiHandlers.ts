import * as DataStore from "@module-viewer/analysis/DataStore";
import * as ProjectConfig from "@module-viewer/analysis/ProjectConfig";
import * as ImportGraph from "@module-viewer/domain/ImportGraph";
import * as LineCounts from "@module-viewer/domain/LineCounts";
import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import * as PackageInventory from "@module-viewer/domain/PackageInventory";
import * as ViewerApi from "@module-viewer/domain/ViewerApi";
import { Effect } from "effect";

interface ViewRequest {
  readonly project: string;
}

const unavailable =
  ({ project }: ViewRequest, view: string, reason: string) =>
  () =>
    new ViewerApi.ViewUnavailable({ project, reason, view });

// The receipt of one request for a view: what was served and from which
// revision, or why nothing was.
const receipt =
  (view: string) =>
  <A, R>(
    served: Effect.Effect<
      { readonly data: A; readonly revision: string },
      ViewerApi.ViewUnavailable,
      R
    >,
    { project }: ViewRequest
  ) =>
    served.pipe(
      Effect.tap(({ revision }) =>
        Effect.annotateLogs(Effect.logInfo("View served"), { revision })
      ),
      Effect.tapError(({ reason }) =>
        Effect.annotateLogs(Effect.logWarning("View unavailable"), { reason })
      ),
      Effect.annotateLogs({ module: "ViewerApi", project, view })
    );

export const layer = ViewerApi.ViewerApi.toLayer(
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;
    const config = yield* ProjectConfig.ProjectConfig;

    const latestInventory = Effect.fnUntraced(function* (
      request: ViewRequest,
      view: string
    ) {
      const { project } = request;

      yield* Effect.mapError(
        config.project(project),
        unavailable(
          request,
          view,
          `"${project}" is not a project in the configuration.`
        )
      );

      return yield* store
        .latest(PackageInventory.kind, project)
        .pipe(
          Effect.orDie,
          Effect.flatMap(
            Effect.fromOption(
              unavailable(
                request,
                view,
                `No ${PackageInventory.kind.id} result is stored: run \`analyze ${project}\`.`
              )
            )
          )
        );
    });

    return ViewerApi.ViewerApi.of({
      GetModuleDependencies: Effect.fn("ViewerApi.GetModuleDependencies")(
        function* (request: ViewRequest) {
          const { project } = request;

          const { entry, value } = yield* latestInventory(
            request,
            ModuleDependencies.kind.id
          );

          // The import graph of the same revision as the inventory.
          const imports = yield* store
            .get(ImportGraph.kind, { input: entry.input, project })
            .pipe(
              Effect.orDie,
              Effect.flatMap(
                Effect.fromOption(
                  unavailable(
                    request,
                    ModuleDependencies.kind.id,
                    `No ${ImportGraph.kind.id} result is stored for revision ${entry.input}: run \`analyze ${project}\`.`
                  )
                )
              )
            );

          return {
            data: ModuleDependencies.derive(value, imports),
            revision: entry.input,
          };
        },
        receipt(ModuleDependencies.kind.id)
      ),
      GetLineCounts: Effect.fn("ViewerApi.GetLineCounts")(function* (
        request: ViewRequest
      ) {
        const { entry, value } = yield* latestInventory(
          request,
          LineCounts.kind.id
        );

        return { data: LineCounts.derive(value), revision: entry.input };
      }, receipt(LineCounts.kind.id)),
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
    });
  })
);
