#!/usr/bin/env bun
import { BunHttpServer, BunRuntime, BunServices } from "@effect/platform-bun";
import * as AnalysisPipeline from "@module-viewer/analysis-pipeline";
import * as DataStore from "@module-viewer/data-store";
import * as ProjectConfig from "@module-viewer/project-config";
import * as ViewerApi from "@module-viewer/viewer-api";
import * as WebAssets from "@module-viewer/web/WebAssets";
import { Effect, Layer } from "effect";
import { Command, Flag } from "effect/cli";
import { HttpRouter } from "effect/http";
import { RpcServer } from "effect/rpc";

import * as ViewerApiHandlers from "./ViewerApiHandlers.ts";

// What serving needs: the projects there are, the files their results are
// kept in, and the pipeline that analyses a project when the web app asks.
const services = (configPath: string) => {
  const store = Layer.unwrap(
    Effect.map(ProjectConfig.ProjectConfig, ({ dataDirectory }) =>
      DataStore.DataStore.layerFiles({ directory: dataDirectory })
    )
  );

  return AnalysisPipeline.AnalysisPipeline.layer.pipe(
    Layer.provideMerge(store),
    Layer.provideMerge(ProjectConfig.ProjectConfig.layerFile(configPath))
  );
};

// `ViewerApi` at its own path, and the web app at every other address.
const routes = Layer.mergeAll(
  RpcServer.layerHttp({
    group: ViewerApi.ViewerApi,
    path: ViewerApi.path,
    protocol: ViewerApi.protocol,
  }).pipe(
    Layer.provide(ViewerApiHandlers.layer),
    Layer.provide(ViewerApi.serialization)
  ),
  WebAssets.layer
);

const server = Command.make(
  "module-viewer-server",
  {
    config: Flag.String("config").pipe(
      Flag.withAlias("c"),
      Flag.withDescription("The file that lists the projects"),
      Flag.withDefault("module-viewer.jsonc")
    ),
    hostname: Flag.String("hostname").pipe(
      Flag.withDescription("The address to listen on"),
      Flag.withDefault("0.0.0.0")
    ),
    port: Flag.Int("port").pipe(
      Flag.withAlias("p"),
      Flag.withDescription("The port to listen on"),
      Flag.withDefault(4400)
    ),
  },
  ({ config, hostname, port }) =>
    Layer.launch(
      HttpRouter.serve(routes).pipe(
        Layer.provide(services(config)),
        Layer.provide(BunHttpServer.layer({ hostname, port }))
      )
    )
).pipe(Command.withDescription("Serves the web app over the stored results"));

BunRuntime.runMain(
  server.pipe(
    Command.run({ version: "0.0.0" }),
    Effect.provide(BunServices.layer)
  )
);
