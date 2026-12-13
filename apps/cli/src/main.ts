#!/usr/bin/env bun
import { BunRuntime, BunServices } from "@effect/platform-bun";
import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Array, Console, Effect, Layer, Match, Path, Schema } from "effect";
import { Argument, CliError, Command, Flag } from "effect/cli";
import { absurd } from "effect/Function";
import { FetchHttpClient } from "effect/http";
import { RpcClientError } from "effect/rpc";

// A client of the running service: each command asks for one action and
// prints what came of it. The service keeps the projects, reads the
// checkouts and stores the results.

const service = Flag.String("service").pipe(
  Flag.withAlias("s"),
  Flag.withDescription("Where the service is listening"),
  Flag.withDefault("http://localhost:4400")
);

const project = Argument.String("project").pipe(
  Argument.withDescription("The name of a project the service has")
);

// Runs what a command asks of the service at an origin. `explain` words the
// action's own errors, and no answer at all is worded here.
const isUnanswered = Schema.is(RpcClientError.RpcClientError);

const asking =
  <E>(origin: string, explain: (error: E) => string) =>
  <A, R>(
    effect: Effect.Effect<
      A,
      E | RpcClientError.RpcClientError,
      R | ProjectActions.Client
    >
  ) =>
    effect.pipe(
      Effect.mapError(
        (error) =>
          new CliError.UserError({
            cause: error,
            userMessage: isUnanswered(error)
              ? `No service answered at ${origin}. Start one with "bun run start".`
              : explain(error),
          })
      ),
      Effect.provide(
        ProjectActions.Client.layerHttp(origin).pipe(
          Layer.provide(FetchHttpClient.layer)
        )
      )
    );

const analyze = Command.make(
  "analyze",
  { project, service },
  ({ project: name, service: origin }) =>
    Effect.gen(function* () {
      const actions = yield* ProjectActions.Client;
      const report = yield* actions.AnalyzeProject({ project: name });

      yield* Console.log(`${report.project} at ${report.revision}`);
      yield* Effect.forEach(
        report.results,
        ({ kind, outcome, version }) =>
          Console.log(`  ${kind} v${version}: ${outcome}`),
        { discard: true }
      );
    }).pipe(
      asking(origin, (error) =>
        Match.valueTags(error, {
          AnalysisFailed: ({ reason }) =>
            `The checkout of "${name}" could not be read: ${reason}`,
          ProjectUnknown: () =>
            `"${name}" is not a project the service has. Add it with "bun run project add".`,
        })
      )
    )
).pipe(
  Command.withDescription(
    "Has the service analyse a project and store the results, reusing what is stored"
  )
);

const list = Command.make("list", { service }, ({ service: origin }) =>
  Effect.gen(function* () {
    const actions = yield* ProjectActions.Client;
    const projects = yield* actions.ListProjects();

    yield* Array.match(projects, {
      onEmpty: () => Console.log("The service has no projects."),
      onNonEmpty: Effect.forEach(
        ({ name, root }) => Console.log(`${name}  ${root}`),
        { discard: true }
      ),
    });
  }).pipe(asking(origin, absurd<string>))
).pipe(Command.withDescription("Lists the projects the service has"));

const add = Command.make(
  "add",
  {
    name: Argument.String("name").pipe(
      Argument.withDescription("What to call the project")
    ),
    root: Argument.String("root").pipe(
      Argument.withDescription(
        "The project's git checkout, on the machine the service runs on"
      )
    ),
    service,
  },
  ({ name, root, service: origin }) =>
    Effect.gen(function* () {
      const actions = yield* ProjectActions.Client;
      const paths = yield* Path.Path;

      // A relative path is one from where the command is typed.
      const added = yield* actions.AddProject({
        name,
        root: paths.resolve(root),
      });

      yield* Console.log(`Added ${added.name} at ${added.root}`);
    }).pipe(
      asking(origin, (error) =>
        Match.valueTags(error, {
          ProjectExists: () => `The service already has a project "${name}".`,
          ProjectRejected: ({ reason }) => reason,
        })
      )
    )
).pipe(Command.withDescription("Has the service take on a project"));

const remove = Command.make(
  "remove",
  { project, service },
  ({ project: name, service: origin }) =>
    Effect.gen(function* () {
      const actions = yield* ProjectActions.Client;

      yield* actions.RemoveProject({ project: name });
      yield* Console.log(`Removed ${name} and everything stored for it`);
    }).pipe(asking(origin, absurd<string>))
).pipe(
  Command.withDescription(
    "Has the service forget a project and everything stored for it. The checkout is not touched"
  )
);

const projects = Command.make("project").pipe(
  Command.withDescription("The projects the service has"),
  Command.withSubcommands([list, add, remove])
);

BunRuntime.runMain(
  Command.make("module-viewer").pipe(
    Command.withSubcommands([analyze, projects]),
    Command.run({ version: "0.0.0" }),
    Effect.provide(BunServices.layer)
  )
);
