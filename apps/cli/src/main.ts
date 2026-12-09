#!/usr/bin/env bun
import { BunRuntime, BunServices } from "@effect/platform-bun";
import * as AnalysisPipeline from "@module-viewer/analysis-pipeline";
import * as DataStore from "@module-viewer/data-store";
import * as ProjectConfig from "@module-viewer/project-config";
import * as ProjectSource from "@module-viewer/project-source";
import { Console, Effect, Layer, Logger } from "effect";
import { Argument, Command, Flag } from "effect/cli";

const viewer = Command.make("module-viewer").pipe(
  Command.withSharedFlags({
    config: Flag.String("config").pipe(
      Flag.withAlias("c"),
      Flag.withDescription("The file that lists the projects"),
      Flag.withDefault("module-viewer.jsonc")
    ),
  }),
  Command.withDescription("Analyses the projects of a config file")
);

const analyze = Command.make(
  "analyze",
  {
    project: Argument.String("project").pipe(
      Argument.withDescription("A project named in the config file")
    ),
  },
  Effect.fn(function* ({ project }) {
    const config = yield* ProjectConfig.ProjectConfig;
    const pipeline = yield* AnalysisPipeline.AnalysisPipeline;
    const report = yield* pipeline.run(yield* config.project(project));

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

// What analysing needs: the checkout to read, and the files results are
// kept in. Log lines go to stderr, which leaves stdout to a command's result.
const services = (configPath: string) => {
  const store = Layer.unwrap(
    Effect.map(ProjectConfig.ProjectConfig, ({ dataDirectory }) =>
      DataStore.DataStore.layerFiles({ directory: dataDirectory })
    )
  );

  return AnalysisPipeline.AnalysisPipeline.layer.pipe(
    Layer.provide(ProjectSource.ProjectSource.layerCheckout),
    Layer.provide(store),
    Layer.provideMerge(ProjectConfig.ProjectConfig.layerFile(configPath)),
    Layer.provide(Layer.succeed(Logger.LogToStderr, true))
  );
};

BunRuntime.runMain(
  viewer.pipe(
    Command.withSubcommands([analyze]),
    Command.provide(({ config }) => services(config)),
    Command.run({ version: "0.0.0" }),
    Effect.provide(BunServices.layer)
  )
);
