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

// All of the app's I/O. Queries capture it, so no component names it.
export class ViewerClient extends Context.Service<
  ViewerClient,
  {
    readonly listProjects: Effect.Effect<
      typeof ViewerApi.Projects.Type,
      RequestFailed
    >;
    lineCounts(
      project: string
    ): Effect.Effect<
      typeof ViewerApi.ShownLineCounts.Type,
      typeof ViewerApi.ViewError.Type | RequestFailed
    >;
    moduleDependencies(
      project: string
    ): Effect.Effect<
      typeof ViewerApi.ShownModuleDependencies.Type,
      typeof ViewerApi.ViewError.Type | RequestFailed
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
      lineCounts: (project) =>
        client
          .GetLineCounts({ project })
          .pipe(Effect.catchTag("RpcClientError", requestFailed)),
    });
  })
).pipe(
  Layer.provide(RpcClient.layerProtocolHttp({ url: ViewerApi.path })),
  Layer.provide(ViewerApi.serialization)
);
