import * as DataStore from "@module-viewer/analysis/DataStore";
import * as ProjectConfig from "@module-viewer/analysis/ProjectConfig";
import * as ImportGraph from "@module-viewer/domain/ImportGraph";
import * as LineCounts from "@module-viewer/domain/LineCounts";
import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import * as PackageInventory from "@module-viewer/domain/PackageInventory";
import type * as ResultKind from "@module-viewer/domain/ResultKind";
import * as ViewerApi from "@module-viewer/domain/ViewerApi";
import * as ViewKind from "@module-viewer/domain/ViewKind";
import { Array, Effect } from "effect";

interface ViewRequest {
  readonly project: string;
}

// Reads one kind of result at the revision a view is shown at.
type Read = <A, I>(
  kind: ResultKind.ResultKind<A, I>
) => Effect.Effect<A, ViewerApi.ViewUnavailable>;

// The receipt of one request for a view: what was served and from which
// revision, or why nothing was.
const receipt =
  (view: ViewKind.ViewKind) =>
  <A, R>(
    served: Effect.Effect<
      { readonly data: A; readonly revision: string },
      ViewerApi.ViewUnavailable | ViewerApi.ProjectUnknown,
      R
    >,
    { project }: ViewRequest
  ) =>
    served.pipe(
      Effect.tap(({ revision }) =>
        Effect.annotateLogs(Effect.logInfo("View served"), { revision })
      ),
      Effect.tapErrorTag("ViewUnavailable", ({ missing }) =>
        Effect.annotateLogs(Effect.logWarning("View unavailable"), { missing })
      ),
      Effect.tapErrorTag("ProjectUnknown", () =>
        Effect.logWarning("Project unknown")
      ),
      Effect.annotateLogs({ module: "ViewerApi", project, view: view.id })
    );

export const layer = ViewerApi.ViewerApi.toLayer(
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;
    const config = yield* ProjectConfig.ProjectConfig;

    // Serves a view of a project: derived from the results of the newest
    // revision that has every kind the view reads.
    const show = <A>(
      view: ViewKind.ViewKind,
      derive: (read: Read) => Effect.Effect<A, ViewerApi.ViewUnavailable>
    ) =>
      Effect.fn("ViewerApi.show")(function* ({ project }: ViewRequest) {
        const unavailable = (missing: ReadonlyArray<ResultKind.Identity>) =>
          new ViewerApi.ViewUnavailable({
            missing: Array.map(missing, (kind) => kind.id),
            project,
            view: view.id,
          });

        yield* Effect.mapError(
          config.project(project),
          () => new ViewerApi.ProjectUnknown({ project })
        );

        const entries = yield* Effect.orDie(store.entries(project));

        const revision = yield* Effect.mapError(
          Effect.fromResult(ViewKind.available(view, entries)),
          unavailable
        );

        const data = yield* derive((kind) =>
          store.get(kind, { project, revision }).pipe(
            Effect.orDie,
            // Listed a moment ago, but gone or no longer decodable.
            Effect.flatMap(Effect.fromOption(() => unavailable([kind])))
          )
        );

        return { data, revision };
      }, receipt(view));

    return ViewerApi.ViewerApi.of({
      GetLineCounts: show(LineCounts.kind, (read) =>
        Effect.map(read(PackageInventory.kind), LineCounts.derive)
      ),
      GetModuleDependencies: show(ModuleDependencies.kind, (read) =>
        Effect.zipWith(
          read(PackageInventory.kind),
          read(ImportGraph.kind),
          ModuleDependencies.derive
        )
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
    });
  })
);
