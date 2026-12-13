import {
  Array,
  Context,
  DateTime,
  Effect,
  FileSystem,
  Formatter,
  Layer,
  Logger,
  Option,
  Path,
  PubSub,
  Record,
  Schema,
  Stream,
  String,
} from "effect";

import * as LogEntry from "./LogEntry.ts";

type Entry = typeof LogEntry.LogEntry.Type;

const Line = Schema.fromJsonString(LogEntry.LogEntry);
const encodeLine = Schema.encodeEffect(Line);
const decodeLine = Schema.decodeOption(Line);

const asText = Schema.decodeUnknownOption(Schema.String);

// One line as the log keeps it: whatever was logged, as text.
const entries = Logger.map(
  Logger.formatStructured,
  ({ annotations, cause, level, message, timestamp }): Entry => ({
    annotations: Record.map(annotations, (value) =>
      Option.getOrElse(asText(value), () => Formatter.formatJson(value))
    ),
    cause: cause ?? null,
    level,
    message: Option.getOrElse(asText(message), () =>
      Formatter.formatJson(message)
    ),
    timestamp: DateTime.makeUnsafe(timestamp),
  })
);

const current = "service.log";
const rolled = (index: number) => `service.${index}.log`;

// The latest entries in a directory of log files, oldest first. This reads
// the files, so it works whether or not a service is writing them.
export const read = Effect.fn("ServiceLog.read")(function* (
  directory: string,
  count: number
) {
  const files = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;

  const entriesOf = (name: string) =>
    files.readFileString(paths.join(directory, name)).pipe(
      Effect.map((content) =>
        Array.getSomes(
          Array.map(String.split(content, "\n"), (line) => decodeLine(line))
        )
      ),
      Effect.orElseSucceed((): ReadonlyArray<Entry> => [])
    );

  const latest = yield* entriesOf(current);

  // One file back is enough for a screen of lines.
  const before = latest.length < count ? yield* entriesOf(rolled(1)) : [];

  return Array.takeRight([...before, ...latest], count);
});

export interface Options {
  // Whether the lines also go to the terminal, as Effect prints them.
  readonly console: boolean;
  readonly directory: string;
  // How many full files are kept beside the one being written.
  readonly keep: number;
  // The size at which the file being written is set aside for a new one.
  readonly maxBytes: number;
}

// The service's log: one JSON line per entry in `service.log`, which is set
// aside as `service.1.log` once it is full, with the oldest file dropped.
// Everything the service logs goes here, so the files can be read at any
// time, and a client can ask for the latest lines and follow new ones.
export class ServiceLog extends Context.Service<
  ServiceLog,
  {
    // Each entry as it is written.
    readonly follow: Stream.Stream<Entry>;
    // The latest entries, oldest first.
    readonly recent: (count: number) => Effect.Effect<ReadonlyArray<Entry>>;
  }
>()("@module-viewer/service-control/ServiceLog") {
  // A log that holds the entries it is given and is never written to.
  static readonly layerMemory = (entries: ReadonlyArray<Entry>) =>
    Layer.succeed(
      ServiceLog,
      ServiceLog.of({
        follow: Stream.never,
        recent: (count) => Effect.succeed(Array.takeRight(entries, count)),
      })
    );

  static readonly layerFiles = (options: Options) =>
    Layer.unwrap(
      Effect.gen(function* () {
        const files = yield* FileSystem.FileSystem;
        const paths = yield* Path.Path;
        const written = yield* PubSub.sliding<Entry>(1024);

        const at = (name: string) => paths.join(options.directory, name);

        yield* files.makeDirectory(options.directory, { recursive: true });

        // The oldest file is written over, and each of the others moves up
        // one.
        const roll = Effect.forEach(
          Array.reverse(Array.range(0, options.keep - 1)),
          (index) =>
            files
              .rename(
                at(index === 0 ? current : rolled(index)),
                at(rolled(index + 1))
              )
              .pipe(Effect.ignore),
          { discard: true }
        );

        const write = (batch: ReadonlyArray<Entry>) =>
          Effect.gen(function* () {
            const lines = yield* Effect.forEach(batch, (entry) =>
              encodeLine(entry)
            );

            yield* files.writeFileString(
              at(current),
              Array.join(
                Array.map(lines, (line) => `${line}\n`),
                ""
              ),
              { flag: "a" }
            );

            const { size } = yield* files.stat(at(current));

            if (Number(size) >= options.maxBytes) {
              yield* roll;
            }
          }).pipe(
            // A log that cannot be written has nowhere to say so.
            Effect.ignore,
            Effect.andThen(PubSub.publishAll(written, batch))
          );

        const logger = yield* Logger.batched(entries, {
          flush: write,
          window: "200 millis",
        });

        return Layer.merge(
          Layer.succeed(
            ServiceLog,
            ServiceLog.of({
              follow: Stream.fromPubSub(written),
              recent: (count) =>
                Effect.provideService(
                  Effect.provideService(
                    read(options.directory, count),
                    FileSystem.FileSystem,
                    files
                  ),
                  Path.Path,
                  paths
                ),
            })
          ),
          Logger.layer([logger], { mergeWithExisting: options.console })
        );
      })
    );
}
