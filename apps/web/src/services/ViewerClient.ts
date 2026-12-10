import type * as RunReport from "@module-viewer/domain/RunReport";
import * as ViewerApi from "@module-viewer/viewer-api";
import { Context, Effect, Layer, Schema } from "effect";
import type { Option } from "effect";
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
    // A stored result as JSON, to decode as its kind. None when it is not
    // stored.
    readResult(
      request: typeof ViewerApi.ResultRequest.Type
    ): Effect.Effect<Option.Option<Schema.Json>, RequestFailed>;
    // Analyses the project's checkout as it is now and stores the results.
    analyze(
      project: string
    ): Effect.Effect<
      typeof RunReport.RunReport.Type,
      typeof ViewerApi.AnalyzeError.Type | RequestFailed
    >;
    // Removes everything stored for a project at a revision.
    deleteRevision(
      request: typeof ViewerApi.RevisionRequest.Type
    ): Effect.Effect<void, RequestFailed>;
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
      analyze: (project) =>
        client
          .AnalyzeProject({ project })
          .pipe(Effect.catchTag("RpcClientError", requestFailed)),
      deleteRevision: (request) =>
        client
          .DeleteRevision(request)
          .pipe(Effect.catchTag("RpcClientError", requestFailed)),
      listProjects: client
        .ListProjects()
        .pipe(Effect.catchTag("RpcClientError", requestFailed)),
      readResult: (request) =>
        client
          .ReadResult(request)
          .pipe(Effect.catchTag("RpcClientError", requestFailed)),
    });
  })
).pipe(
  Layer.provide(RpcClient.layerProtocolHttp({ url: ViewerApi.path })),
  Layer.provide(ViewerApi.serialization)
);
