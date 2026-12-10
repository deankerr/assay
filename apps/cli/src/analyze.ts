#!/usr/bin/env bun
import { BunRuntime, BunServices } from "@effect/platform-bun";
import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Console, Effect, Layer, Match } from "effect";
import { Argument, CliError, Command, Flag } from "effect/cli";
import { FetchHttpClient } from "effect/http";

// A client of the running service: it asks for the analysis and prints the
// report. The service reads the checkout and stores the results.
const analyze = Command.make(
  "analyze",
  {
    project: Argument.String("project").pipe(
      Argument.withDescription("A project the service is configured with")
    ),
    service: Flag.String("service").pipe(
      Flag.withAlias("s"),
      Flag.withDescription("Where the service is listening"),
      Flag.withDefault("http://localhost:4400")
    ),
  },
  ({ project, service }) =>
    Effect.gen(function* () {
      const actions = yield* ProjectActions.Client;
      const report = yield* actions.AnalyzeProject({ project });

      yield* Console.log(`${report.project} at ${report.revision}`);
      yield* Effect.forEach(
        report.results,
        ({ kind, outcome, version }) =>
          Console.log(`  ${kind} v${version}: ${outcome}`),
        { discard: true }
      );
    }).pipe(
      Effect.mapError(
        (error) =>
          new CliError.UserError({
            cause: error,
            userMessage: Match.valueTags(error, {
              AnalysisFailed: ({ reason }) =>
                `The checkout of "${project}" could not be read: ${reason}`,
              ProjectUnknown: () =>
                `"${project}" is not a project the service is configured with.`,
              RpcClientError: () =>
                `No service answered at ${service}. Start one with "bun run serve".`,
            }),
          })
      ),
      Effect.provide(
        ProjectActions.Client.layerHttp(service).pipe(
          Layer.provide(FetchHttpClient.layer)
        )
      )
    )
).pipe(
  Command.withDescription(
    "Has the service analyse a project and store the results, reusing what is stored"
  )
);

BunRuntime.runMain(
  analyze.pipe(
    Command.run({ version: "0.0.0" }),
    Effect.provide(BunServices.layer)
  )
);
