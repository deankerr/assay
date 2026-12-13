import * as Instance from "@module-viewer/service-control/Instance";
import type * as LogEntry from "@module-viewer/service-control/LogEntry";
import * as ServiceControl from "@module-viewer/service-control/ServiceControl";
import * as ServiceLog from "@module-viewer/service-control/ServiceLog";
import {
  Array,
  Console,
  DateTime,
  Effect,
  Record,
  Stream,
  String,
} from "effect";
import { Command, Flag } from "effect/cli";

import { instances } from "./instances.ts";
import * as Operate from "./internal/operate.ts";

const line = (entry: typeof LogEntry.LogEntry.Type): string =>
  Array.join(
    [
      DateTime.formatIso(entry.timestamp),
      String.padEnd(5)(entry.level),
      entry.message,
      ...Array.map(
        Record.toEntries(entry.annotations),
        ([key, value]) => `${key}=${value}`
      ),
      ...(entry.cause === null ? [] : [`\n${entry.cause}`]),
    ],
    " "
  );

const print = (entry: typeof LogEntry.LogEntry.Type) =>
  Console.log(line(entry));

// The latest lines are read from the instance's files, so they are there
// whether or not it is running. Following asks the running service.
Operate.run(
  Command.make(
    "logs",
    {
      count: Flag.Int("lines").pipe(
        Flag.withAlias("n"),
        Flag.withDescription("How many of the latest lines to print"),
        Flag.withDefault(40)
      ),
      follow: Flag.Boolean("follow").pipe(
        Flag.withAlias("f"),
        Flag.withDescription("Carry on printing lines as they are written"),
        Flag.withDefault(false)
      ),
      instance: Operate.instanceArgument,
    },
    ({ count, follow, instance }) =>
      Effect.gen(function* () {
        const home = yield* Operate.fromRoot(instances[instance].home);

        yield* Effect.forEach(
          yield* ServiceLog.read(Instance.logDirectory(home), count),
          print,
          { discard: true }
        );

        if (follow) {
          yield* Effect.gen(function* () {
            const control = yield* ServiceControl.Client;

            yield* Stream.runForEach(control.FollowLog(), print);
          }).pipe(
            Operate.asking(instance),
            Effect.mapError(() =>
              Operate.failed(`${instance}: not running, so no more lines.`)
            )
          );
        }
      })
  ).pipe(Command.withDescription("Prints the log of an instance"))
);
