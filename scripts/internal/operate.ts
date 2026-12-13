import { BunRuntime, BunServices } from "@effect/platform-bun";
import * as Instance from "@module-viewer/service-control/Instance";
import * as ServiceControl from "@module-viewer/service-control/ServiceControl";
import {
  Array,
  Console,
  DateTime,
  Effect,
  FileSystem,
  Layer,
  Option,
  Path,
  Schedule,
} from "effect";
import { Argument, CliError, Command, Flag } from "effect/cli";
import { FetchHttpClient } from "effect/http";

import { instances, names } from "../instances.ts";
import type { Name } from "../instances.ts";

// What the scripts do to an instance, and how they say what came of it.
// Starting is theirs alone. Everything else is asked of the running service
// through `ServiceControl`, as the web app asks.

type Status = typeof ServiceControl.Status.Type;

// The instance a script is about. With none named it is `dev`, so that
// nothing reaches the one in use without saying so.
export const instanceArgument = Argument.Literals("instance", names).pipe(
  Argument.withDescription("The instance, as scripts/instances.ts lists them"),
  Argument.withDefault<Name>("dev")
);

export const nowFlag = Flag.Boolean("now").pipe(
  Flag.withDescription("Do not wait for the tasks that are running"),
  Flag.withDefault(false)
);

// The root of the repository, which every path in the instances is from.
const root = Effect.gen(function* () {
  const paths = yield* Path.Path;

  return paths.resolve(import.meta.dirname, "../..");
});

export const fromRoot = Effect.fn(function* (path: string) {
  const paths = yield* Path.Path;

  return paths.resolve(yield* root, path);
});

export const origin = (name: Name) =>
  `http://localhost:${instances[name].port}`;

// Runs what is asked of an instance's service.
export const asking =
  (name: Name) =>
  <A, E, R>(effect: Effect.Effect<A, E, R | ServiceControl.Client>) =>
    Effect.provide(
      effect,
      ServiceControl.Client.layerHttp(origin(name)).pipe(
        Layer.provide(FetchHttpClient.layer)
      )
    );

// The status of the service that answers at the instance's port. None when
// nothing answers, or when what answers has another home and so is not this
// instance.
export const status = Effect.fn("operate.status")(function* (name: Name) {
  const home = yield* fromRoot(instances[name].home);

  return yield* Effect.gen(function* () {
    const control = yield* ServiceControl.Client;

    return yield* control.ReadStatus();
  }).pipe(
    asking(name),
    Effect.timeout("3 seconds"),
    Effect.option,
    Effect.map(Option.filter((answered) => answered.home === home))
  );
});

export const say = (name: Name, text: string) =>
  Console.log(`${name}: ${text}`);

const describeBuild = (build: Status["build"]) =>
  build.commit === ""
    ? build.id
    : `${build.id}${build.uncommitted ? " (with uncommitted changes)" : ""}`;

export const describe = (name: Name, running: Status): string =>
  Array.join(
    [
      `running at ${origin(name)}`,
      `  build    ${describeBuild(running.build)}`,
      ...Option.match(running.installed, {
        onNone: () => [],
        onSome: (installed) =>
          installed.id === running.build.id
            ? []
            : [
                `  deployed ${describeBuild(installed)}, which a restart takes up`,
              ],
      }),
      `  process  ${running.pid}, since ${DateTime.formatIso(running.startedAt)}`,
      `  home     ${running.home}`,
      `  tasks    ${Array.filter(running.tasks, (task) => task.state._tag === "Running").length} running${running.stopping ? ", and stopping" : ""}`,
    ],
    "\n"
  );

// An operation did not come to what it was for. The message is the whole of
// what is said.
export const failed = (message: string) =>
  new CliError.UserError({ cause: message, userMessage: message });

const every = Schedule.spaced("100 millis");

// What the service printed outside its log, which is where a failure to
// start is.
const output = Effect.fn(function* (name: Name) {
  const files = yield* FileSystem.FileSystem;
  const home = yield* fromRoot(instances[name].home);

  return yield* files
    .readFileString(Instance.outputFile(home))
    .pipe(Effect.orElseSucceed(() => ""));
});

// Waits for the instance to answer as a process other than `before`.
const answered = (name: Name, before: Option.Option<number>) =>
  status(name).pipe(
    Effect.repeat({
      schedule: every,
      until: (found) =>
        Option.isSome(found) && !Option.contains(before, found.value.pid),
    }),
    Effect.flatMap(Effect.fromOption),
    Effect.timeout("30 seconds"),
    Effect.catch(() =>
      Effect.flatMap(output(name), (printed) =>
        Effect.fail(
          failed(
            `${name}: did not start within 30 seconds. It printed:\n${printed}`
          )
        )
      )
    )
  );

// Starts the instance, unless it is running. Gives its status either way.
export const start = Effect.fn("operate.start")(function* (name: Name) {
  const running = yield* status(name);

  if (Option.isSome(running)) {
    yield* say(name, `already ${describe(name, running.value)}`);

    return running.value;
  }

  const instance = instances[name];
  const home = yield* fromRoot(instance.home);
  const held = yield* Instance.holder(home);

  if (Option.isSome(held)) {
    return yield* failed(
      `${name}: process ${held.value.pid} has ${home} but does not answer at port ${instance.port}. End it before starting again.`
    );
  }

  yield* Instance.launch({
    command: [
      ...instance.command,
      "--home",
      home,
      "--port",
      `${instance.port}`,
    ],
    cwd: yield* root,
    home,
  });

  const started = yield* answered(name, Option.none());

  yield* say(name, `started, ${describe(name, started)}`);

  return started;
});

// Asks the instance to stop, and waits for its process to be gone.
export const stop = Effect.fn("operate.stop")(function* (
  name: Name,
  options: { readonly now: boolean }
) {
  const running = yield* status(name);

  if (Option.isNone(running)) {
    yield* say(name, "not running");

    return;
  }

  yield* Effect.gen(function* () {
    const control = yield* ServiceControl.Client;

    yield* control.StopService(options);
  }).pipe(asking(name), Effect.orDie);

  yield* say(
    name,
    options.now ? "stopping" : "stopping, once its tasks have ended"
  );

  if (!(yield* Instance.gone(running.value.pid, "5 minutes"))) {
    return yield* failed(
      `${name}: process ${running.value.pid} has not ended after 5 minutes.`
    );
  }

  yield* say(name, "stopped");
});

// Has the instance hand over to a new process of whatever its command now
// is, or starts it when it is not running.
export const restart = Effect.fn("operate.restart")(function* (
  name: Name,
  options: { readonly now: boolean }
) {
  const running = yield* status(name);

  if (Option.isNone(running)) {
    return yield* start(name);
  }

  yield* Effect.gen(function* () {
    const control = yield* ServiceControl.Client;

    yield* control.RestartService(options);
  }).pipe(asking(name), Effect.orDie);

  yield* say(
    name,
    options.now ? "restarting" : "restarting, once its tasks have ended"
  );

  const started = yield* answered(name, Option.some(running.value.pid));

  yield* say(name, `restarted, ${describe(name, started)}`);

  return started;
});

// Runs a script, which is one command.
export const run = <Name extends string, Input, Context, E>(
  command: Command.Command<Name, Input, Context, E, BunServices.BunServices>
) => {
  BunRuntime.runMain(
    command.pipe(
      Command.run({ version: "0.0.0" }),
      Effect.provide(BunServices.layer)
    )
  );
};
