import { Command } from "effect/cli";

import * as Operate from "./internal/operate.ts";

// Starts an instance in the background, where it belongs to no terminal.
Operate.run(
  Command.make(
    "start",
    { instance: Operate.instanceArgument },
    ({ instance }) => Operate.start(instance)
  ).pipe(Command.withDescription("Starts an instance, unless it is running"))
);
