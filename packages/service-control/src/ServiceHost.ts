import { BunHttpServer } from "@effect/platform-bun";
import {
  Context,
  DateTime,
  Deferred,
  Effect,
  Layer,
  Option,
  Ref,
  Schema,
} from "effect";
import type { ByteSize } from "effect";
import { HttpMiddleware, HttpRouter, HttpServerResponse } from "effect/http";
import { RpcServer } from "effect/rpc";

import type * as Build from "./Build.ts";
import * as Instance from "./Instance.ts";
import * as ServiceControl from "./ServiceControl.ts";
import { ServiceLog } from "./ServiceLog.ts";
import { TaskBoard } from "./TaskBoard.ts";

// The service this one was to take over from is still running.
export class NotReplaced extends Schema.TaggedError<
  NotReplaced,
  { readonly brand: unique symbol }
>()("NotReplaced", { pid: Schema.Int }) {}

export interface Options<E, R> {
  readonly build: typeof Build.Build.Type;
  // How to start this service again, which is how it restarts.
  readonly command: readonly [string, ...ReadonlyArray<string>];
  readonly home: string;
  readonly hostname: string;
  // The build where the service was started from, read when it is asked.
  readonly installed: Effect.Effect<Option.Option<typeof Build.Build.Type>>;
  readonly log: {
    readonly keep: number;
    readonly maxBytes: ByteSize.ByteSize;
  };
  readonly port: number;
  // The process this one takes over from, which it waits to see gone.
  readonly replace: Option.Option<number>;
  // What the service is for, as routes. They may run tasks on the board.
  readonly routes: Layer.Layer<never, E, R | HttpRouter.HttpRouter | TaskBoard>;
}

// The flag a service is told its predecessor's process by.
export const replaceFlag = "--replace";

interface Ending {
  readonly how: "restart" | "stop";
  readonly now: boolean;
}

// Runs one instance of a service until it is asked to stop: takes the home,
// logs to it, serves the routes with the control actions beside them, and
// ends in order. A restart starts the command again and hands over to it.
export const run = Effect.fn("ServiceHost.run")(function* <E, R>(
  options: Options<E, R>
) {
  const startedAt = yield* DateTime.now;
  const asked = yield* Deferred.make<Ending>();
  const stopping = yield* Ref.make(false);

  if (
    Option.isSome(options.replace) &&
    !(yield* Instance.gone(options.replace.value, "30 seconds"))
  ) {
    return yield* new NotReplaced({ pid: options.replace.value });
  }

  const end = (ending: Ending) =>
    Effect.gen(function* () {
      yield* Ref.set(stopping, true);
      yield* Effect.logInfo("asked to end").pipe(
        Effect.annotateLogs({ ...ending })
      );
      yield* Deferred.succeed(asked, ending);
    });

  const control = ServiceControl.ServiceControl.toLayer(
    Effect.gen(function* () {
      const board = yield* TaskBoard;
      const log = yield* ServiceLog;

      return ServiceControl.ServiceControl.of({
        FollowLog: () => log.follow,
        ReadLog: ({ count }) => log.recent(count),
        ReadStatus: Effect.fn("ServiceControl.ReadStatus")(function* () {
          return {
            build: options.build,
            home: options.home,
            installed: yield* options.installed,
            pid: process.pid,
            port: options.port,
            startedAt,
            stopping: yield* Ref.get(stopping),
            tasks: yield* board.tasks,
          };
        }),
        RestartService: ({ now }) => end({ how: "restart", now }),
        StopService: ({ now }) => end({ how: "stop", now }),
        WatchTasks: () => board.changes,
      });
    })
  );

  const routes = Layer.mergeAll(
    RpcServer.layerHttp({
      group: ServiceControl.ServiceControl,
      path: ServiceControl.path,
      protocol: ServiceControl.protocol,
    }).pipe(
      Layer.provide(control),
      Layer.provide(ServiceControl.serialization)
    ),
    // Asked every few seconds by every open page, so it is left out of the
    // log.
    HttpRouter.add(
      "GET",
      ServiceControl.buildPath,
      HttpMiddleware.withLoggerDisabled(
        Effect.succeed(
          HttpServerResponse.text(options.build.id, {
            headers: { "cache-control": "no-store" },
          })
        )
      )
    ),
    options.routes
  );

  const ending = yield* Effect.gen(function* () {
    yield* Instance.claim(options.home, {
      build: options.build.id,
      pid: process.pid,
      port: options.port,
      startedAt,
    });

    const context = yield* Layer.build(
      Layer.provideMerge(
        HttpRouter.serve(routes).pipe(
          Layer.provide(
            BunHttpServer.layer({
              hostname: options.hostname,
              port: options.port,
            })
          )
        ),
        TaskBoard.layer
      )
    );

    yield* Effect.logInfo("service started").pipe(
      Effect.annotateLogs({
        build: options.build.id,
        home: options.home,
        pid: process.pid,
        port: options.port,
      })
    );

    const request = yield* Deferred.await(asked);

    if (!request.now) {
      yield* Context.get(context, TaskBoard).close;
    }

    // Long enough for the answer to whoever asked to reach them.
    yield* Effect.sleep("200 millis");
    yield* Effect.logInfo("service ended").pipe(
      Effect.annotateLogs({ how: request.how })
    );

    return request;
  }).pipe(
    Effect.scoped,
    Effect.provide(
      ServiceLog.layerFiles({
        console: process.stdout.isTTY,
        directory: Instance.logDirectory(options.home),
        keep: options.log.keep,
        maxBytes: Number(options.log.maxBytes),
      })
    )
  );

  if (ending.how === "restart") {
    yield* Instance.launch({
      command: [...options.command, replaceFlag, `${process.pid}`],
      cwd: process.cwd(),
      home: options.home,
    });
  }
});
