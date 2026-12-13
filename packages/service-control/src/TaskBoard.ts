import {
  Array,
  Cause,
  Context,
  DateTime,
  Effect,
  Exit,
  Fiber,
  Layer,
  Option,
  Schema,
  Stream,
  SubscriptionRef,
} from "effect";

import * as Task from "./Task.ts";

type TaskValue = typeof Task.Task.Type;

// The board takes no more work, because the service is stopping.
export class TaskBoardClosed extends Schema.TaggedError<
  TaskBoardClosed,
  { readonly brand: unique symbol }
>()("TaskBoardClosed", {}) {}

// What a task is, and how to say what it came to.
export interface About<A, E> {
  readonly failure: (error: E) => string;
  readonly kind: string;
  readonly subject: string;
  readonly success: (value: A) => string;
}

// How many ended tasks stay on the board.
const kept = 30;

interface Board {
  readonly closed: boolean;
  readonly next: number;
  // Newest first.
  readonly tasks: ReadonlyArray<TaskValue>;
}

const trimmed = (tasks: ReadonlyArray<TaskValue>) => {
  const lasting = Array.take(
    Array.filter(tasks, (task) => !Task.isRunning(task)),
    kept
  );

  return Array.filter(
    tasks,
    (task) => Task.isRunning(task) || lasting.includes(task)
  );
};

const reasonOf = <E>(cause: Cause.Cause<E>, failure: (error: E) => string) =>
  Option.match(Cause.findErrorOption(cause), {
    onNone: () =>
      Cause.hasInterruptsOnly(cause) ? "Interrupted." : Cause.pretty(cause),
    onSome: failure,
  });

// The work the service does in the background, where every client can see
// it. Work that is run here carries on when whoever asked for it goes away,
// and the service can wait for it before it stops.
export class TaskBoard extends Context.Service<
  TaskBoard,
  {
    // The tasks now, and again each time one starts or ends. Newest first.
    readonly changes: Stream.Stream<ReadonlyArray<TaskValue>>;
    // Takes no more work, and waits for what is running.
    readonly close: Effect.Effect<void>;
    // Runs the work as a task and waits for what it comes to.
    readonly run: <A, E, R>(
      about: About<A, E>,
      work: Effect.Effect<A, E, R>
    ) => Effect.Effect<A, E | TaskBoardClosed, R>;
    readonly tasks: Effect.Effect<ReadonlyArray<TaskValue>>;
  }
>()("@module-viewer/service-control/TaskBoard") {
  static readonly layer = Layer.effect(
    TaskBoard,
    Effect.gen(function* () {
      const scope = yield* Effect.scope;

      const board = yield* SubscriptionRef.make<Board>({
        closed: false,
        next: 1,
        tasks: [],
      });

      const end = (id: string, state: TaskValue["state"]) =>
        SubscriptionRef.update(board, (current) => ({
          ...current,
          tasks: trimmed(
            Array.map(current.tasks, (task) =>
              task.id === id ? { ...task, state } : task
            )
          ),
        }));

      const tasks = Effect.map(
        SubscriptionRef.get(board),
        (current) => current.tasks
      );

      return TaskBoard.of({
        changes: Stream.map(
          SubscriptionRef.changes(board),
          (current) => current.tasks
        ),
        close: Effect.gen(function* () {
          yield* SubscriptionRef.update(board, (current) => ({
            ...current,
            closed: true,
          }));
          yield* SubscriptionRef.changes(board).pipe(
            Stream.filter(
              (current) => !Array.some(current.tasks, Task.isRunning)
            ),
            Stream.runHead
          );
        }),
        run: Effect.fn("TaskBoard.run")(function* <A, E, R>(
          about: About<A, E>,
          work: Effect.Effect<A, E, R>
        ) {
          const startedAt = yield* DateTime.now;

          const accepted = yield* SubscriptionRef.modify(board, (current) =>
            current.closed
              ? [Option.none<string>(), current]
              : [
                  Option.some(`${current.next}`),
                  {
                    ...current,
                    next: current.next + 1,
                    tasks: [
                      {
                        id: `${current.next}`,
                        kind: about.kind,
                        startedAt,
                        state: { _tag: "Running" as const },
                        subject: about.subject,
                      },
                      ...current.tasks,
                    ],
                  },
                ]
          );

          if (Option.isNone(accepted)) {
            return yield* new TaskBoardClosed();
          }

          const id = accepted.value;

          const fiber = yield* work.pipe(
            Effect.onExit((exit) =>
              Effect.flatMap(DateTime.now, (endedAt) =>
                end(
                  id,
                  Exit.match(exit, {
                    onFailure: (cause) => ({
                      _tag: "Failed" as const,
                      endedAt,
                      reason: reasonOf(cause, about.failure),
                    }),
                    onSuccess: (value) => ({
                      _tag: "Succeeded" as const,
                      endedAt,
                      summary: about.success(value),
                    }),
                  })
                )
              )
            ),
            Effect.annotateLogs({ task: id }),
            Effect.forkIn(scope)
          );

          return yield* Fiber.join(fiber);
        }),
        tasks,
      });
    })
  );
}
