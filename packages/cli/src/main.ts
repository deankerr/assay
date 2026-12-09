#!/usr/bin/env bun
import { BunHttpServer, BunRuntime, BunServices } from "@effect/platform-bun";
import * as AnalysisPipeline from "@module-viewer/analysis/AnalysisPipeline";
import * as DataStore from "@module-viewer/analysis/DataStore";
import * as ProjectConfig from "@module-viewer/analysis/ProjectConfig";
import * as ProjectSource from "@module-viewer/analysis/ProjectSource";
import * as ViewerApi from "@module-viewer/domain/ViewerApi";
import * as WebAssets from "@module-viewer/web/WebAssets";
import { Console, Effect, Layer } from "effect";
import { Argument, Command, Flag } from "effect/cli";
import { HttpRouter } from "effect/http";
import { RpcServer } from "effect/rpc";

import * as ActionLog from "./ActionLog.ts";
import * as ViewerApiHandlers from "./ViewerApiHandlers.ts";

const viewer = Command.make("module-viewer").pipe(
  Command.withSharedFlags({
    config: Flag.String("config").pipe(
      Flag.withAlias("c"),
      Flag.withDescription("The file that lists the projects"),
      Flag.withDefault("module-viewer.jsonc")
    ),
  }),
  Command.withDescription("Shows what a TypeScript codebase is made of")
);

const analyze = Command.make(
  "analyze",
  {
    project: Argument.String("project").pipe(
      Argument.withDescription("A project named in the config file")
    ),
  },
  Effect.fn(function* ({ project }) {
    const pipeline = yield* AnalysisPipeline.AnalysisPipeline;
    const report = yield* pipeline.run(project);

    yield* Console.log(`${report.project} at ${report.revision}`);
    yield* Effect.forEach(
      report.results,
      ({ kind, outcome, version }) =>
        Console.log(`  ${kind} v${version}: ${outcome}`),
      { discard: true }
    );
  })
).pipe(
  Command.withDescription(
    "Analyses a project and stores the results, reusing what is stored"
  )
);

const serve = Command.make(
  "serve",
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
    Layer.launch(
      HttpRouter.serve(
        Layer.mergeAll(
          RpcServer.layerHttp({
            group: ViewerApi.ViewerApi,
            path: ViewerApi.path,
            protocol: ViewerApi.protocol,
          }).pipe(
            Layer.provide(ViewerApiHandlers.layer),
            Layer.provide(ViewerApi.serialization)
          ),
          WebAssets.layer
        )
      ).pipe(Layer.provide(BunHttpServer.layer({ hostname, port })))
    )
).pipe(Command.withDescription("Serves the web app over the stored results"));

const services = (configPath: string) => {
  const store = Layer.unwrap(
    Effect.map(ProjectConfig.ProjectConfig, ({ dataDirectory }) =>
      DataStore.DataStore.layerFiles({ directory: dataDirectory })
    )
  );

  return Layer.mergeAll(
    AnalysisPipeline.AnalysisPipeline.layer.pipe(
      Layer.provide(ProjectSource.ProjectSource.layerCheckout)
    ),
    ActionLog.layer
  ).pipe(
    Layer.provideMerge(store),
    Layer.provideMerge(ProjectConfig.ProjectConfig.layerFile(configPath))
  );
};

BunRuntime.runMain(
  viewer.pipe(
    Command.withSubcommands([analyze, serve]),
    Command.provide(({ config }) => services(config)),
    Command.run({ version: "0.0.0" }),
    Effect.provide(BunServices.layer)
  )
);
