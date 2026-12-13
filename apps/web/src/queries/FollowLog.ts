import * as ServiceControl from "@module-viewer/service-control/ServiceControl";
import { Array, Effect, Schedule, Stream } from "effect";
import { RpcClientError } from "effect/rpc";
import { Query } from "effect/ui";

// How many lines a page holds: the latest when it opens, and those written
// since.
const held = 300;

// The latest lines of the service's log, oldest first, with each new line
// as it is written.
export class FollowLog extends Query.StreamService<FollowLog>()(
  "web/FollowLog",
  { error: RpcClientError.RpcClientError, success: ServiceControl.LogEntries }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const control = yield* ServiceControl.Client;

      return () =>
        Stream.fromEffect(control.ReadLog({ count: held })).pipe(
          Stream.flatMap((latest) =>
            Stream.scan(
              control.FollowLog(),
              (): typeof latest => latest,
              (lines, line) => Array.takeRight([...lines, line], held)
            )
          ),
          // A service that goes away ends the lines or fails them. Either
          // way they are asked for again until it is back.
          Stream.repeat(Schedule.spaced("2 seconds")),
          Stream.retry(Schedule.spaced("2 seconds"))
        );
    })
  );
}
