import type { Duration } from "effect";
import { Effect, FileSystem, Option, Path, Schedule, Schema } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

// One running service is one instance: a home directory it alone writes to,
// and a port it listens on. The home holds its data, its logs and a record
// of the process that has it.

export const dataDirectory = (home: string) => `${home}/data`;
export const logDirectory = (home: string) => `${home}/logs`;

// Whatever the process prints outside its log, such as a crash at startup.
// Written over each time the instance starts.
export const outputFile = (home: string) => `${logDirectory(home)}/output.log`;

const recordFile = (home: string) => `${home}/instance.json`;

// The process that has a home. It says where to find a service that does
// not answer. Whether one is running is asked of its port.
export const Holder = Schema.Struct({
  build: Schema.String,
  pid: Schema.Int,
  port: Schema.Int,
  startedAt: Schema.DateTimeUtcFromString,
});

const HolderJson = Schema.fromJsonString(Holder, { space: 2 });

// A live process already has the home.
export class HomeInUse extends Schema.TaggedError<
  HomeInUse,
  { readonly brand: unique symbol }
>()("HomeInUse", {
  home: Schema.String,
  pid: Schema.Int,
  port: Schema.Int,
}) {}

// Signal 0 delivers nothing, and fails when there is no such process.
export const isAlive = (pid: number): Effect.Effect<boolean> =>
  Effect.try(() => process.kill(pid, 0)).pipe(Effect.isSuccess);

// The process that has the home, if it is still alive.
export const holder = Effect.fn("Instance.holder")(function* (home: string) {
  const files = yield* FileSystem.FileSystem;

  const recorded = yield* files
    .readFileString(recordFile(home))
    .pipe(Effect.flatMap(Schema.decodeEffect(HolderJson)), Effect.option);

  if (Option.isNone(recorded) || !(yield* isAlive(recorded.value.pid))) {
    return Option.none<typeof Holder.Type>();
  }

  return recorded;
});

// Takes the home for this process, until the scope closes.
export const claim = Effect.fn("Instance.claim")(function* (
  home: string,
  record: typeof Holder.Type
) {
  const files = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const held = yield* holder(home);

  if (Option.isSome(held) && held.value.pid !== record.pid) {
    return yield* new HomeInUse({
      home,
      pid: held.value.pid,
      port: held.value.port,
    });
  }

  yield* files.makeDirectory(paths.resolve(home), { recursive: true });

  yield* Effect.acquireRelease(
    Effect.flatMap(Schema.encodeEffect(HolderJson)(record), (text) =>
      files.writeFileString(recordFile(home), text)
    ),
    () => Effect.ignore(files.remove(recordFile(home)))
  );
});

// Waits for a process to be gone, and says whether it is.
export const gone = (pid: number, within: Duration.Input) =>
  isAlive(pid).pipe(
    Effect.repeat({
      schedule: Schedule.spaced("50 millis"),
      until: (alive) => !alive,
    }),
    Effect.timeoutOption(within),
    Effect.map(Option.isSome)
  );

// Starts a service that belongs to no terminal and outlives this process,
// and gives its process id. What it prints goes to the home's output file.
export const launch = Effect.fn("Instance.launch")(function* (options: {
  readonly command: readonly [string, ...ReadonlyArray<string>];
  // Where the service runs.
  readonly cwd: string;
  readonly home: string;
}) {
  const files = yield* FileSystem.FileSystem;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  yield* files.makeDirectory(logDirectory(options.home), {
    recursive: true,
  });

  // The shell opens the output file and then becomes the service, so the
  // process id is the service's own.
  const child = yield* spawner.spawn(
    ChildProcess.make(
      "sh",
      [
        "-c",
        'exec "$@" > "$0" 2>&1',
        outputFile(options.home),
        ...options.command,
      ],
      {
        cwd: options.cwd,
        detached: true,
        stderr: "ignore",
        stdin: "ignore",
        stdout: "ignore",
      }
    )
  );

  // Unreferenced, the child is no longer ended with the scope.
  yield* Effect.asVoid(child.unref);

  return child.pid;
}, Effect.scoped);
