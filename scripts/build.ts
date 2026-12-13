import { Command } from "effect/cli";

import * as Build from "./internal/build.ts";
import * as Operate from "./internal/operate.ts";

// Makes a build and leaves it where builds are made. Nothing runs it until
// it is deployed.
Operate.run(
  Command.make("build", {}, () => Build.make()).pipe(
    Command.withDescription("Makes a build of the source as it is")
  )
);
