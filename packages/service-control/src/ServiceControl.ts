import { Context, Layer, Schema } from "effect";
import type { Effect } from "effect";
import { Rpc, RpcClient, RpcGroup, RpcSerialization } from "effect/rpc";

import * as Build from "./Build.ts";
import * as LogEntry from "./LogEntry.ts";
import * as Task from "./Task.ts";

// What can be asked of a running service about itself: what it is, what it
// is doing, what it has logged, and to stop or start again. It knows
// nothing of what the service is for.

export const Status = Schema.Struct({
  build: Build.Build,
  home: Schema.String,
  // The build where the service was started from, which is a newer one once
  // a build is deployed and until the service starts again. None for a
  // service that runs from source.
  installed: Schema.Option(Build.Build),
  pid: Schema.Int,
  port: Schema.Int,
  startedAt: Schema.DateTimeUtcFromString,
  // Asked to stop, and waiting for its tasks.
  stopping: Schema.Boolean,
  tasks: Task.Tasks,
});

// Whether to wait for the tasks that are running.
const Ending = { now: Schema.Boolean };

export const LogEntries = Schema.Array(LogEntry.LogEntry);

export const ServiceControl = RpcGroup.make(
  Rpc.make("ReadStatus", { success: Status }),
  // Both answer at once. The service then takes no more tasks, and ends
  // when those that are running have, or straight away.
  Rpc.make("StopService", { payload: Ending }),
  // The service that takes over is the installed build.
  Rpc.make("RestartService", { payload: Ending }),
  // The tasks now, and again each time one starts or ends.
  Rpc.make("WatchTasks", { stream: true, success: Task.Tasks }),
  // The latest lines of the log, oldest first.
  Rpc.make("ReadLog", {
    payload: { count: Schema.Int },
    success: LogEntries,
  }),
  // Each line as it is written.
  Rpc.make("FollowLog", { stream: true, success: LogEntry.LogEntry })
);

export const path = "/control";
export const protocol = "http";
export const serialization = RpcSerialization.layerNdjson;

// Answers with the id of the build that is running, as text. A page asks it
// to learn whether it is still the one the service would serve.
export const buildPath = "/build";

const makeClient = RpcClient.make(ServiceControl);

export class Client extends Context.Service<
  Client,
  Effect.Success<typeof makeClient>
>()("@module-viewer/service-control/Client") {
  // Over HTTP, to the service at an origin. The empty origin is the one a
  // web page was served from.
  static readonly layerHttp = (origin: string) =>
    Layer.effect(Client, makeClient).pipe(
      Layer.provide(RpcClient.layerProtocolHttp({ url: `${origin}${path}` })),
      Layer.provide(serialization)
    );
}
