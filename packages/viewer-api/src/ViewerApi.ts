import * as ResultEntry from "@module-viewer/domain/ResultEntry";
import * as Revision from "@module-viewer/domain/Revision";
import * as LineCounts from "@module-viewer/views/LineCounts";
import * as ModuleDependencies from "@module-viewer/views/ModuleDependencies";
import { Schema } from "effect";
import { Rpc, RpcGroup, RpcSerialization } from "effect/rpc";

export const ProjectSummary = Schema.Struct({
  name: Schema.String,
  // What is stored for the project, newest first.
  results: Schema.Array(ResultEntry.ResultEntry),
});

// The project is not one the server is configured with.
export class ProjectUnknown extends Schema.TaggedError<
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

// Why a request for a view has no view to answer with.
export const ViewError = Schema.Union([ViewUnavailable, ProjectUnknown]);

// A view's data, with the revision of the project it was derived from.
const shown = <S extends Schema.Top>(data: S) =>
  Schema.Struct({ data, revision: Revision.Revision });

export const Projects = Schema.Array(ProjectSummary);
export const ShownLineCounts = shown(LineCounts.LineCounts);

export const ShownModuleDependencies = shown(
  ModuleDependencies.ModuleDependencies
);

// Every view the API serves, in the order they are listed.
export const views = [LineCounts.kind, ModuleDependencies.kind] as const;

const ViewRequest = { project: Schema.String };

// Where the server mounts the group, over what, and how both sides encode it,
// so the handlers and every client agree.
export const path = "/rpc";
export const protocol = "http";
export const serialization = RpcSerialization.layerNdjson;

export const ViewerApi = RpcGroup.make(
  Rpc.make("ListProjects", { success: Projects }),
  Rpc.make("GetLineCounts", {
    error: ViewError,
    payload: ViewRequest,
    success: ShownLineCounts,
  }),
  Rpc.make("GetModuleDependencies", {
    error: ViewError,
    payload: ViewRequest,
    success: ShownModuleDependencies,
  })
);
