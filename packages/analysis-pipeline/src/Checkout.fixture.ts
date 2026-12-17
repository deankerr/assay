import { Effect, FileSystem, Path, String } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

const git = Effect.fn("git")(function* (
  root: string,
  args: ReadonlyArray<string>
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const output = yield* spawner.string(
    ChildProcess.make(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.com",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: root }
    )
  );

  return String.trim(output);
});

// A git checkout with no commits, in a directory that lasts for the scope.
// `commit` commits everything written since and gives the new head.
export const empty = Effect.fn("Checkout.fixture.empty")(function* (
  name: string
) {
  const fs = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped();

  // Where a path of the checkout is, once its directory exists.
  const place = Effect.fn(function* (path: string) {
    const file = paths.join(root, path);

    yield* fs.makeDirectory(paths.dirname(file), { recursive: true });

    return file;
  });

  yield* git(root, ["init", "--quiet"]);

  return {
    commit: Effect.fn(function* (message: string) {
      yield* git(root, ["add", "--all"]);
      yield* git(root, ["commit", "--quiet", "--message", message]);

      return yield* git(root, ["rev-parse", "HEAD"]);
    }),
    project: { name, root },
    write: (path: string, content: string) =>
      Effect.flatMap(place(path), (file) => fs.writeFileString(file, content)),
    writeBytes: (path: string, content: Uint8Array) =>
      Effect.flatMap(place(path), (file) => fs.writeFile(file, content)),
  };
});
