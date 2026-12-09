import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import * as ModuleSizes from "@module-viewer/domain/ModuleSizes";
import * as ViewerApi from "@module-viewer/domain/ViewerApi";
import { Context, Effect, Layer, Schema } from "effect";
import { RpcClient } from "effect/rpc";
import type { RpcClientError } from "effect/rpc";

// The server could not be reached or its answer could not be read. What is
// stored is unaffected, so asking again may succeed.
export class RequestFailed extends Schema.TaggedError<
  RequestFailed,
  { readonly brand: unique symbol }
>()("RequestFailed", {
  reason: Schema.String,
}) {}

// A view's data with the revision it was derived from, as `ViewerApi` sends it.
const shown = <S extends Schema.Top>(data: S) =>
  Schema.Struct({ data, revision: Schema.String });

export const Projects = Schema.Array(ViewerApi.ProjectSummary);
export const ShownModuleSizes = shown(ModuleSizes.ModuleSizes);

export const ShownModuleDependencies = shown(
  ModuleDependencies.ModuleDependencies
);

// All of the app's I/O. Queries capture it, so no component names it.
export class ViewerClient extends Context.Service<
  ViewerClient,
  {
    readonly listProjects: Effect.Effect<typeof Projects.Type, RequestFailed>;
    moduleSizes(
      project: string
    ): Effect.Effect<
      typeof ShownModuleSizes.Type,
      ViewerApi.ViewUnavailable | RequestFailed
    >;
    moduleDependencies(
      project: string
    ): Effect.Effect<
      typeof ShownModuleDependencies.Type,
      ViewerApi.ViewUnavailable | RequestFailed
    >;
  }
>()("web/ViewerClient") {}

const requestFailed = (error: RpcClientError.RpcClientError) =>
  Effect.fail(new RequestFailed({ reason: error.message }));

// `ViewerApi` over HTTP at the path and in the encoding the server uses. It
// requires only an `HttpClient`, which the entry module provides.
export const layerHttp = Layer.effect(
  ViewerClient,
  Effect.gen(function* () {
    const client = yield* RpcClient.make(ViewerApi.ViewerApi);

    return ViewerClient.of({
      listProjects: client
        .ListProjects()
        .pipe(Effect.catchTag("RpcClientError", requestFailed)),
      moduleDependencies: (project) =>
        client
          .GetModuleDependencies({ project })
          .pipe(Effect.catchTag("RpcClientError", requestFailed)),
      moduleSizes: (project) =>
        client
          .GetModuleSizes({ project })
          .pipe(Effect.catchTag("RpcClientError", requestFailed)),
    });
  })
).pipe(
  Layer.provide(RpcClient.layerProtocolHttp({ url: ViewerApi.path })),
  Layer.provide(ViewerApi.serialization)
);
