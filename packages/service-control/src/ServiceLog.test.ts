import { BunServices } from "@effect/platform-bun";
import { assert, describe, it } from "@effect/vitest";
import { Array, Effect, FileSystem, Order, String } from "effect";

import * as ServiceLog from "./ServiceLog.ts";

// Logs to a directory with small files, so that a few lines fill one. What
// is still held is written when the effect ends.
const logging = <A, E, R>(directory: string, effect: Effect.Effect<A, E, R>) =>
  Effect.provide(
    effect,
    ServiceLog.ServiceLog.layerFiles({
      console: false,
      directory,
      keep: 2,
      maxBytes: 300,
    })
  );

// A directory that is removed with the test.
const temporary = Effect.gen(function* () {
  const files = yield* FileSystem.FileSystem;

  return yield* files.makeTempDirectoryScoped();
});

describe("ServiceLog.layerFiles", () => {
  it.effect("keeps what is logged, with its annotations, to be read", () =>
    Effect.gen(function* () {
      const directory = yield* temporary;

      yield* logging(
        directory,
        Effect.logWarning("result missed").pipe(
          Effect.annotateLogs({ project: "shop", version: 2 })
        )
      );

      const [entry] = yield* ServiceLog.read(directory, 10);

      assert.strictEqual(entry?.message, "result missed");
      assert.strictEqual(entry?.level, "WARN");
      assert.deepStrictEqual(entry?.annotations, {
        project: "shop",
        version: "2",
      });
    }).pipe(Effect.provide(BunServices.layer))
  );

  it.effect("sets a full file aside, and drops the oldest", () =>
    Effect.gen(function* () {
      const directory = yield* temporary;
      const files = yield* FileSystem.FileSystem;

      // Each line is a file's worth, so each write sets the file aside.
      yield* Effect.forEach(
        Array.range(1, 5),
        (index) =>
          logging(
            directory,
            Effect.logInfo(`line ${index} ${String.repeat(300)("x")}`)
          ),
        { discard: true }
      );

      assert.deepStrictEqual(
        Array.sort(yield* files.readDirectory(directory), Order.String),
        ["service.1.log", "service.2.log"]
      );

      const [latest] = yield* ServiceLog.read(directory, 1);

      assert.match(latest?.message ?? "", /^line 5 /u);
    }).pipe(Effect.provide(BunServices.layer))
  );
});
