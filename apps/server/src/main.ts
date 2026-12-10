#!/usr/bin/env bun
import { BunHttpServer, BunRuntime, BunServices } from "@effect/platform-bun";
import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import * as ProjectActionsHandlers from "@module-viewer/project-actions/ProjectActionsHandlers";
import * as WebAssets from "@module-viewer/web/WebAssets";
import { Effect, Layer } from "effect";
import { Command, Flag } from "effect/cli";
import { HttpRouter } from "effect/http";
import { RpcServer } from "effect/rpc";

// The one long-running process. It performs the actions for every client,
// and serves the web app, which is one of them.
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
  ({ config, hostname, port }) => {
    // The actions at their own path, and the web app at every other address.
    const routes = Layer.mergeAll(
      RpcServer.layerHttp({
        group: ProjectActions.ProjectActions,
        path: ProjectActions.path,
        protocol: ProjectActions.protocol,
      }).pipe(
        Layer.provide(ProjectActionsHandlers.layerConfigured(config)),
        Layer.provide(ProjectActions.serialization)
      ),
      WebAssets.layer
    );

    return Layer.launch(
      HttpRouter.serve(routes).pipe(
        Layer.provide(BunHttpServer.layer({ hostname, port }))
      )
    );
  }
).pipe(
  Command.withDescription(
    "Performs the actions on the projects of a config file, and serves the web app"
  )
);

BunRuntime.runMain(
  server.pipe(
    Command.run({ version: "0.0.0" }),
    Effect.provide(BunServices.layer)
  )
);
