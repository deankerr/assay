import { Effect, Option } from "effect";
import { Command } from "effect/cli";

import { instances, names } from "./instances.ts";
import * as Operate from "./internal/operate.ts";

Operate.run(
  Command.make("status", {}, () =>
    Effect.forEach(
      names,
      (name) =>
        Effect.flatMap(Operate.status(name), (running) =>
          Operate.say(
            name,
            Option.match(running, {
              onNone: () => `not running (port ${instances[name].port})`,
              onSome: (status) => Operate.describe(name, status),
            })
          )
        ),
      { discard: true }
    )
  ).pipe(Command.withDescription("Says what each instance is doing"))
);
