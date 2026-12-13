import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Console, Effect, FileSystem, Formatter, Layer, Result } from "effect";
import { Command, Flag } from "effect/cli";
import { FetchHttpClient } from "effect/http";

import { built, deployed, instances } from "./instances.ts";
import * as Build from "./internal/build.ts";
import * as Operate from "./internal/operate.ts";

const step = (text: string) => Console.log(`\n== ${text}`);

// Starts the new build as the `smoke` instance, with a home of its own that
// is thrown away, and has it analyse this repository, to see that it runs,
// that it is the build it says it is, and that it does what it is for.
const smoke = Effect.fn("deploy.smoke")(function* (id: string) {
  const files = yield* FileSystem.FileSystem;
  const home = yield* Operate.fromRoot(instances.smoke.home);

  yield* files.remove(home, { force: true, recursive: true });

  const started = yield* Operate.start("smoke");

  const analysed = yield* Effect.gen(function* () {
    const actions = yield* ProjectActions.Client;

    yield* actions.AddProject({
      name: "smoke",
      root: yield* Operate.fromRoot("."),
    });

    return yield* actions.AnalyzeProject({ project: "smoke" });
  }).pipe(
    Effect.provide(
      ProjectActions.Client.layerHttp(Operate.origin("smoke")).pipe(
        Layer.provide(FetchHttpClient.layer)
      )
    ),
    Effect.result
  );

  yield* Operate.stop("smoke", { now: true });
  yield* files.remove(home, { force: true, recursive: true });

  if (started.build.id !== id) {
    return yield* Operate.failed(
      `smoke: ran build ${started.build.id}, not ${id}.`
    );
  }

  if (Result.isFailure(analysed)) {
    return yield* Operate.failed(
      `smoke: could not analyse this repository: ${Formatter.format(analysed.failure)}`
    );
  }

  yield* Operate.say(
    "smoke",
    `analysed this repository: ${analysed.success.results.length} results`
  );
});

// Puts the build where `main` runs from. The directory is replaced whole,
// and a service that is running keeps the files it started with.
const install = Effect.fn("deploy.install")(function* () {
  const files = yield* FileSystem.FileSystem;
  const from = yield* Operate.fromRoot(built);
  const to = yield* Operate.fromRoot(deployed);
  const next = `${to}.next`;
  const last = `${to}.last`;

  yield* files.remove(next, { force: true, recursive: true });
  yield* files.remove(last, { force: true, recursive: true });
  yield* files.makeDirectory(next, { recursive: true });
  yield* files.copy(from, next, { overwrite: true });
  yield* Effect.ignore(files.rename(to, last));
  yield* files.rename(next, to);
  yield* files.remove(last, { force: true, recursive: true });
});

// How the source as it is becomes what `main` runs: it is checked, built,
// run once on its own, put in place, and `main` starts again as it.
Operate.run(
  Command.make(
    "deploy",
    {
      now: Operate.nowFlag,
      unchecked: Flag.Boolean("unchecked").pipe(
        Flag.withDescription("Leave out the checks and the tests"),
        Flag.withDefault(false)
      ),
    },
    ({ now, unchecked }) =>
      Effect.gen(function* () {
        if (!unchecked) {
          yield* step("checks");
          yield* Build.shown(process.execPath, "run", "check");
          yield* Build.shown(process.execPath, "run", "knip");
          yield* Build.shown(process.execPath, "--bun", "vitest", "run");
        }

        yield* step("build");

        const build = yield* Build.make();

        yield* step("smoke run");
        yield* smoke(build.id);

        yield* step("install");
        yield* install();
        yield* Console.log(`installed ${build.id} in ${deployed}`);

        yield* step("restart");
        yield* Operate.restart("main", { now });
      })
  ).pipe(
    Command.withDescription(
      "Checks, builds and installs the source as it is, and restarts main as it"
    )
  )
);
