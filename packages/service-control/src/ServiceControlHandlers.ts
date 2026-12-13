import { Context, Effect, Layer } from "effect";
import { RpcTest } from "effect/rpc";

import * as ServiceControl from "./ServiceControl.ts";
import { ServiceLog } from "./ServiceLog.ts";
import { TaskBoard } from "./TaskBoard.ts";

// How a running service is to end.
export interface Ending {
  readonly how: "restart" | "stop";
  // Without waiting for the tasks that are running.
  readonly now: boolean;
}

// The process that is the service: what it says of itself, and the way to
// have it end. `ServiceHost` is the one that is real.
export class Host extends Context.Service<
  Host,
  {
    readonly describe: Effect.Effect<
      Omit<typeof ServiceControl.Status.Type, "tasks">
    >;
    readonly end: (ending: Ending) => Effect.Effect<void>;
  }
>()("@module-viewer/service-control/Host") {}

// What each control action does, over the host, its tasks and its log.
export const layer = ServiceControl.ServiceControl.toLayer(
  Effect.gen(function* () {
    const board = yield* TaskBoard;
    const host = yield* Host;
    const log = yield* ServiceLog;

    return ServiceControl.ServiceControl.of({
      FollowLog: () => log.follow,
      ReadLog: ({ count }) => log.recent(count),
      ReadStatus: Effect.fn("ServiceControl.ReadStatus")(function* () {
        return { ...(yield* host.describe), tasks: yield* board.tasks };
      }),
      RestartService: ({ now }) => host.end({ how: "restart", now }),
      StopService: ({ now }) => host.end({ how: "stop", now }),
      WatchTasks: () => board.changes,
    });
  })
);

// The actions called in the process that has the handlers, with no transport
// between them.
export const layerClient = Layer.effect(
  ServiceControl.Client,
  RpcTest.makeClient(ServiceControl.ServiceControl)
);
