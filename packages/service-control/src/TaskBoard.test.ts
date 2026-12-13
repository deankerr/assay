import { assert, describe, it } from "@effect/vitest";
import { Array, Deferred, Effect, Fiber, Result, Schema } from "effect";

import { TaskBoard } from "./TaskBoard.ts";

class Broken extends Schema.TaggedError<
  Broken,
  { readonly brand: unique symbol }
>()("Broken", { part: Schema.String }) {}

const about = {
  failure: (error: Broken) => `The ${error.part} broke.`,
  kind: "count",
  subject: "shop",
  success: (total: number) => `${total} counted`,
};

const states = Effect.gen(function* () {
  const board = yield* TaskBoard;

  return Array.map(yield* board.tasks, (task) => task.state);
});

describe("TaskBoard.run", () => {
  it.effect("gives what the work comes to, and keeps what it says of it", () =>
    Effect.gen(function* () {
      const board = yield* TaskBoard;

      const total = yield* board.run(about, Effect.succeed(3));
      const [task] = yield* board.tasks;

      assert.strictEqual(total, 3);
      assert.strictEqual(task?.kind, "count");
      assert.strictEqual(task?.subject, "shop");
      assert.deepInclude(task?.state, {
        _tag: "Succeeded",
        summary: "3 counted",
      });
    }).pipe(Effect.provide(TaskBoard.layer))
  );

  it.effect("fails as the work does, and keeps why", () =>
    Effect.gen(function* () {
      const board = yield* TaskBoard;

      const outcome = yield* board
        .run(about, Effect.fail(new Broken({ part: "tally" })))
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(outcome));
      assert.deepInclude((yield* states)[0], {
        _tag: "Failed",
        reason: "The tally broke.",
      });
    }).pipe(Effect.provide(TaskBoard.layer))
  );

  it.effect("carries on when whoever asked goes away", () =>
    Effect.gen(function* () {
      const board = yield* TaskBoard;
      const gate = yield* Deferred.make<number>();

      const asking = yield* board
        .run(about, Deferred.await(gate))
        .pipe(Effect.forkChild);

      yield* Effect.yieldNow;
      yield* Fiber.interrupt(asking);

      assert.deepStrictEqual(yield* states, [{ _tag: "Running" }]);

      yield* Deferred.succeed(gate, 5);
      yield* board.close;

      assert.deepInclude((yield* states)[0], { summary: "5 counted" });
    }).pipe(Effect.provide(TaskBoard.layer))
  );
});

describe("TaskBoard.close", () => {
  it.effect("waits for what is running, and takes no more", () =>
    Effect.gen(function* () {
      const board = yield* TaskBoard;
      const gate = yield* Deferred.make<number>();

      yield* board.run(about, Deferred.await(gate)).pipe(Effect.forkChild);
      yield* Effect.yieldNow;

      const closing = yield* Effect.forkChild(board.close);

      yield* Effect.yieldNow;

      const refused = yield* board
        .run(about, Effect.succeed(1))
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(refused));
      assert.isUndefined(closing.pollUnsafe());

      yield* Deferred.succeed(gate, 2);
      yield* Fiber.join(closing);

      assert.deepInclude((yield* states)[0], { summary: "2 counted" });
    }).pipe(Effect.provide(TaskBoard.layer))
  );
});
