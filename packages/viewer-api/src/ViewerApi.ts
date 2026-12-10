import * as ResultEntry from "@module-viewer/domain/ResultEntry";
import * as Revision from "@module-viewer/domain/Revision";
import { Schema } from "effect";
import { Rpc, RpcGroup, RpcSerialization } from "effect/rpc";

// What the web app asks the server: which projects there are, and what is
// stored for them. The server knows nothing of what the results hold or of
// how they are shown.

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

// Where the server mounts the group, over what, and how both sides encode it,
// so the handlers and every client agree.
export const path = "/rpc";
export const protocol = "http";
export const serialization = RpcSerialization.layerNdjson;

export const ViewerApi = RpcGroup.make(
  Rpc.make("ListProjects", { success: Projects }),
  Rpc.make("ReadResult", { payload: ResultRequest, success: StoredResult })
);
