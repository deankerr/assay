import { Schema } from "effect";
import { Rpc, RpcGroup, RpcSerialization } from "effect/rpc";

import * as LineCounts from "./LineCounts.ts";
import * as ModuleDependencies from "./ModuleDependencies.ts";
import * as ResultEntry from "./ResultEntry.ts";

export const ProjectSummary = Schema.Struct({
  name: Schema.String,
  // What is stored for the project, newest first.
  results: Schema.Array(ResultEntry.ResultEntry),
});

// The results a view reads are not stored for the project, so there is
// nothing to show until it is analysed.
export class ViewUnavailable extends Schema.TaggedError<
  ViewUnavailable,
  { readonly brand: unique symbol }
>()("ViewUnavailable", {
  project: Schema.String,
  reason: Schema.String,
  view: Schema.String,
}) {}

// A view's data, with the revision of the project it was derived from.
const shown = <S extends Schema.Top>(data: S) =>
  Schema.Struct({ data, revision: Schema.String });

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
    error: ViewUnavailable,
    payload: ViewRequest,
    success: ShownLineCounts,
  }),
  Rpc.make("GetModuleDependencies", {
    error: ViewUnavailable,
    payload: ViewRequest,
    success: ShownModuleDependencies,
  })
);
