import * as ResultKind from "@module-viewer/domain/ResultKind";
import * as Revision from "@module-viewer/domain/Revision";
import { Array, Effect, Schema } from "effect";

import * as ViewerClient from "../services/ViewerClient.ts";
import * as ViewKind from "../views/ViewKind.ts";

// What a view shows is derived in the browser, from the stored results it
// reads. This is the part every view's query shares: finding the revision to
// show, and reading the results of that revision.

// The project is not one the server is configured with.
class ProjectUnknown extends Schema.TaggedError<
  ProjectUnknown,
  { readonly brand: unique symbol }
>()("ProjectUnknown", { project: Schema.String }) {}

// No revision of the project has every result the view reads, so there is
// nothing to show until it is analysed. `missing` holds the ids of the kinds
// of result that are not stored.
export class ViewUnavailable extends Schema.TaggedError<
  ViewUnavailable,
  { readonly brand: unique symbol }
>()("ViewUnavailable", {
  missing: Schema.Array(Schema.String),
  project: Schema.String,
  view: Schema.String,
}) {}

// Why a view has nothing to show.
export const Failure = Schema.Union([
  ViewUnavailable,
  ProjectUnknown,
  ViewerClient.RequestFailed,
]);

// What a view derived, with the revision of the project it was derived from.
export const of = <S extends Schema.Top>(data: S) =>
  Schema.Struct({ data, revision: Revision.Revision });

// Reads one kind of result at the revision the view is shown at.
export type Read = <A, I>(
  kind: ResultKind.ResultKind<A, I>
) => Effect.Effect<A, ViewUnavailable | ViewerClient.RequestFailed>;

// Loads a view of a project: derived from the results of the newest revision
// that has every kind the view reads.
export const loader = Effect.fnUntraced(function* (view: ViewKind.ViewKind) {
  const viewer = yield* ViewerClient.ViewerClient;

  return Effect.fn("ViewData.load")(function* <A>(
    project: string,
    derive: (
      read: Read
    ) => Effect.Effect<A, ViewUnavailable | ViewerClient.RequestFailed>
  ) {
    const unavailable = (missing: ReadonlyArray<ResultKind.Identity>) =>
      new ViewUnavailable({
        missing: Array.map(missing, (kind) => kind.id),
        project,
        view: view.id,
      });

    const { results } = yield* Effect.fromOption(
      Array.findFirst(
        yield* viewer.listProjects,
        ({ name }) => name === project
      ),
      () => new ProjectUnknown({ project })
    );

    const revision = yield* Effect.mapError(
      Effect.fromResult(ViewKind.available(view, results)),
      unavailable
    );

    const data = yield* derive((kind) =>
      viewer
        .readResult({ kind: kind.id, project, revision, version: kind.version })
        .pipe(
          // Listed a moment ago, but gone since.
          Effect.flatMap(Effect.fromOption(() => unavailable([kind]))),
          Effect.flatMap((stored) =>
            Schema.decodeEffect(ResultKind.json(kind))(stored).pipe(
              // Analysing again replaces a result that no longer decodes.
              Effect.mapError(() => unavailable([kind]))
            )
          )
        )
    );

    return { data, revision };
  });
});
