import { Command } from "effect/cli";

import * as Operate from "./internal/operate.ts";

// How a change to the source reaches `dev`, and how a deployed build reaches
// `main`.
Operate.run(
  Command.make(
    "restart",
    { instance: Operate.instanceArgument, now: Operate.nowFlag },
    ({ instance, now }) => Operate.restart(instance, { now })
  ).pipe(
    Command.withDescription(
      "Has an instance start again as its command now is, or starts it"
    )
  )
);
