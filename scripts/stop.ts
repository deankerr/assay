import { Command } from "effect/cli";

import * as Operate from "./internal/operate.ts";

Operate.run(
  Command.make(
    "stop",
    { instance: Operate.instanceArgument, now: Operate.nowFlag },
    ({ instance, now }) => Operate.stop(instance, { now })
  ).pipe(
    Command.withDescription(
      "Stops an instance, once the tasks it is running have ended"
    )
  )
);
