import * as BuildLayout from "@module-viewer/server/BuildLayout";
import * as Build from "@module-viewer/service-control/Build";
import * as WebBundle from "@module-viewer/web/WebBundle";
import {
  Array,
  Console,
  DateTime,
  Effect,
  FileSystem,
  Path,
  Schema,
  Stream,
  String,
} from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import { built } from "../instances.ts";
import { failed, fromRoot } from "./operate.ts";

const worded = (program: string, parameters: ReadonlyArray<string>) =>
  Array.join([program, ...parameters], " ");

// Runs a program at the root and gives what it printed. One that ends with
// an error fails the script, with what it printed.
const output = Effect.fn("build.output")(function* (
  program: string,
  ...parameters: ReadonlyArray<string>
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const child = yield* spawner.spawn(
    ChildProcess.make(program, parameters, { cwd: yield* fromRoot(".") })
  );

  const [printed, code] = yield* Effect.all(
    [Stream.mkString(Stream.decodeText(child.all)), child.exitCode],
    { concurrency: 2 }
  );

  if (code !== ChildProcessSpawner.ExitCode(0)) {
    return yield* failed(`${worded(program, parameters)} failed:\n${printed}`);
  }

  return String.trim(printed);
}, Effect.scoped);

// Runs a program at the root, printing as it goes.
export const shown = Effect.fn("build.shown")(function* (
  program: string,
  ...parameters: ReadonlyArray<string>
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  yield* Console.log(`\n$ ${worded(program, parameters)}`);

  const child = yield* spawner.spawn(
    ChildProcess.make(program, parameters, {
      cwd: yield* fromRoot("."),
      stderr: "inherit",
      stdout: "inherit",
    })
  );

  if ((yield* child.exitCode) !== ChildProcessSpawner.ExitCode(0)) {
    return yield* failed(`${worded(program, parameters)} failed.`);
  }
}, Effect.scoped);

// Text as the string literal that stands for it in the entry's source.
const asLiteral = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

const two = (value: number) => String.padStart(2, "0")(`${value}`);

// Sorts by when it was built, and says which commit it is of.
const idOf = (builtAt: DateTime.Utc, commit: string) => {
  const { day, hour, minute, month, second, year } =
    DateTime.toPartsUtc(builtAt);

  return `${year}${two(month)}${two(day)}-${two(hour)}${two(minute)}${two(second)}-${commit}`;
};

// Makes a build of the source as it is, in the directory builds are made in:
// the service as one file, with the app's files, the packages it does not
// hold and the description of the build beside it.
export const make = Effect.fn("build.make")(function* () {
  const files = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const directory = yield* fromRoot(built);

  const commit = yield* output("git", "rev-parse", "--short", "HEAD");
  const changes = yield* output("git", "status", "--porcelain");
  const builtAt = yield* DateTime.now;

  const build: typeof Build.Build.Type = {
    builtAt,
    commit,
    id: idOf(builtAt, commit),
    uncommitted: String.isNonEmpty(changes),
  };

  const description = yield* Build.toJson(build);

  yield* files.remove(directory, { force: true, recursive: true });
  yield* files.makeDirectory(directory, { recursive: true });

  yield* WebBundle.write(paths.join(directory, BuildLayout.web));

  // Each package the entry does not hold, with what it was installed with:
  // the directory it is installed in holds exactly that.
  yield* Effect.forEach(
    BuildLayout.unbundled,
    (name) =>
      output(
        "sh",
        "-c",
        'mkdir -p "$1" && cp -RL "$(realpath "$0")"/../. "$1"',
        `packages/analysis-pipeline/node_modules/${name}`,
        paths.join(directory, BuildLayout.modules)
      ),
    { discard: true }
  );

  yield* output(
    process.execPath,
    "build",
    "apps/server/src/deployed.ts",
    "--target",
    "bun",
    ...Array.flatMap(BuildLayout.unbundled, (name) => ["--external", name]),
    "--define",
    `MODULE_VIEWER_BUILD=${yield* asLiteral(description)}`,
    "--outfile",
    paths.join(directory, BuildLayout.entry)
  );

  yield* files.writeFileString(
    paths.join(directory, BuildLayout.build),
    description
  );

  yield* Console.log(`built ${build.id} in ${directory}`);

  return build;
});
