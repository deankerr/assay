import * as ResultEntry from "@module-viewer/domain/ResultEntry";
import * as Revision from "@module-viewer/domain/Revision";
import { Context, Layer, Schema } from "effect";
import type { Effect } from "effect";
import { Rpc, RpcClient, RpcGroup, RpcSerialization } from "effect/rpc";

// Everything that can be done with the projects, and so the one interface of
// the tool. One long-running service performs the actions, and the web app,
// the command line and whatever comes next are its clients. An action names a
// project, never a path, and knows nothing of what a result holds or of how
// it is shown.

export const ProjectSummary = Schema.Struct({
  name: Schema.String,
  // What is stored for the project, newest first.
  results: Schema.Array(ResultEntry.ResultEntry),
});

export const Projects = Schema.Array(ProjectSummary);

// One stored result: its kind by id and version, and the project and
// revision it is of.
export const ResultRequest = Schema.Struct({
  kind: Schema.String,
  project: Schema.String,
  revision: Revision.Revision,
  version: Schema.Int,
});

// The result as the JSON it is stored as, for whoever asked to decode as its
// kind. None when it is not stored.
export const StoredResult = Schema.Option(Schema.Json);

// Everything stored for a project at one revision.
export const RevisionRequest = Schema.Struct({
  project: Schema.String,
  revision: Revision.Revision,
});

// What one analysis of a project did for each kind of result, and the
// revision the project was at.
export const RunReport = Schema.Struct({
  project: Schema.String,
  results: Schema.Array(
    Schema.Struct({
      kind: Schema.String,
      outcome: Schema.Literals(["computed", "reused"]),
      version: Schema.Int,
    })
  ),
  revision: Revision.Revision,
});

// The project is not one the service is configured with.
export class ProjectUnknown extends Schema.TaggedError<
  ProjectUnknown,
  { readonly brand: unique symbol }
>()("ProjectUnknown", { project: Schema.String }) {}

// The project's checkout could not be read, so nothing was analysed.
export class AnalysisFailed extends Schema.TaggedError<
  AnalysisFailed,
  { readonly brand: unique symbol }
>()("AnalysisFailed", { project: Schema.String, reason: Schema.String }) {}

export const ProjectActions = RpcGroup.make(
  Rpc.make("ListProjects", { success: Projects }),
  Rpc.make("ReadResult", { payload: ResultRequest, success: StoredResult }),
  // Analyses the project's checkout as it is now and stores the results,
  // reusing what is stored. One analysis of a project runs at a time.
  Rpc.make("AnalyzeProject", {
    error: Schema.Union([ProjectUnknown, AnalysisFailed]),
    payload: { project: Schema.String },
    success: RunReport,
  }),
  // Removes every result of the revision. Removing what is not stored is not
  // an error.
  Rpc.make("DeleteRevision", { payload: RevisionRequest })
);

// Where the service mounts the actions, over what, and how both ends encode
// them, so the service and every client agree.
export const path = "/rpc";
export const protocol = "http";
export const serialization = RpcSerialization.layerNdjson;

const makeClient = RpcClient.make(ProjectActions);

// The actions as a caller holds them: one function for each. A call fails
// with the action's own errors, or with `RpcClientError` when the service
// could not be reached or its answer could not be read.
export class Client extends Context.Service<
  Client,
  Effect.Success<typeof makeClient>
>()("@module-viewer/project-actions/Client") {
  // Over HTTP, to the service at an origin such as `http://localhost:4400`.
  // The empty origin is the one a web page was served from.
  static readonly layerHttp = (origin: string) =>
    Layer.effect(Client, makeClient).pipe(
      Layer.provide(RpcClient.layerProtocolHttp({ url: `${origin}${path}` })),
      Layer.provide(serialization)
    );
}
