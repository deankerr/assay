#!/usr/bin/env bun
import { BunHttpServer, BunRuntime, BunServices } from "@effect/platform-bun";
import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import * as ProjectActionsHandlers from "@module-viewer/project-actions/ProjectActionsHandlers";
import * as WebAssets from "@module-viewer/web/WebAssets";
import { Config, Effect, Layer, Path } from "effect";
import { Command, Flag } from "effect/cli";
import { HttpRouter } from "effect/http";
import { RpcServer } from "effect/rpc";

// Where the projects and their results are kept, relative to where the
// service is started. It is in the working directory for now, where it is
// easy to look at. A place of the user's own is the likely default later.
const dataDirectory = Config.String("MODULE_VIEWER_DATA").pipe(
  Config.withDefault("data")
);

// The one long-running process. It performs the actions for every client,
// and serves the web app, which is one of them.
const server = Command.make(
  "module-viewer-server",
  {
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
  ({ hostname, port }) =>
    Effect.gen(function* () {
      const paths = yield* Path.Path;
      const directory = paths.resolve(yield* dataDirectory);

      // The actions at their own path, and the web app at every other address.
      const routes = Layer.mergeAll(
        RpcServer.layerHttp({
          group: ProjectActions.ProjectActions,
          path: ProjectActions.path,
          protocol: ProjectActions.protocol,
        }).pipe(
          Layer.provide(ProjectActionsHandlers.layerFiles({ directory })),
          Layer.provide(ProjectActions.serialization)
        ),
        WebAssets.layer
      );

      yield* Effect.logInfo("data directory").pipe(
        Effect.annotateLogs({ path: directory })
      );

      return yield* Layer.launch(
        HttpRouter.serve(routes).pipe(
          Layer.provide(BunHttpServer.layer({ hostname, port }))
        )
      );
    })
).pipe(
  Command.withDescription(
    "Performs the actions on the projects in its data directory, and serves the web app"
  )
);

BunRuntime.runMain(
  server.pipe(
    Command.run({ version: "0.0.0" }),
    Effect.provide(BunServices.layer)
  )
);
