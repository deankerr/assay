import * as Instance from "@module-viewer/service-control/Instance";
import { Effect, FileSystem, Option } from "effect";
import { Command } from "effect/cli";

import { instances } from "./instances.ts";
import * as Operate from "./internal/operate.ts";

// Gives `dev` the data `main` has, in place of its own, so that a change is
// tried against what is really stored. `dev` is stopped while its data is
// replaced, and started again if it was running. `main` is only read.
Operate.run(
  Command.make("copy-data", {}, () =>
    Effect.gen(function* () {
      const files = yield* FileSystem.FileSystem;

      const from = Instance.dataDirectory(
        yield* Operate.fromRoot(instances.main.home)
      );

      const to = Instance.dataDirectory(
        yield* Operate.fromRoot(instances.dev.home)
      );

      if (!(yield* files.exists(from))) {
        return yield* Operate.failed(`main: has no data at ${from}.`);
      }

      const wasRunning = Option.isSome(yield* Operate.status("dev"));

      if (wasRunning) {
        yield* Operate.stop("dev", { now: false });
      }

      yield* files.remove(to, { force: true, recursive: true });
      yield* files.makeDirectory(to, { recursive: true });
      yield* files.copy(from, to, { overwrite: true });
      yield* Operate.say("dev", `data replaced with a copy of ${from}`);

      if (wasRunning) {
        yield* Operate.start("dev");
      }
    })
  ).pipe(Command.withDescription("Replaces dev's data with a copy of main's"))
);
