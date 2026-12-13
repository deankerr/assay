import * as ServiceControl from "@module-viewer/service-control/ServiceControl";
import * as Task from "@module-viewer/service-control/Task";
import { Effect, Schedule, Stream } from "effect";
import { RpcClientError } from "effect/rpc";
import { Query } from "effect/ui";

// The service's tasks, as it pushes them: now, and again each time one
// starts or ends. A service that goes away is asked again until it is back,
// so a page lives through a restart.
export class WatchTasks extends Query.StreamService<WatchTasks>()(
  "web/WatchTasks",
  { error: RpcClientError.RpcClientError, success: Task.Tasks }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const control = yield* ServiceControl.Client;

      return () =>
        control
          .WatchTasks()
          .pipe(
            Stream.repeat(Schedule.spaced("2 seconds")),
            Stream.retry(Schedule.spaced("2 seconds"))
          );
    })
  );
}
