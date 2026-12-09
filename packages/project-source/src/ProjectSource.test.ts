import { BunServices } from "@effect/platform-bun";
import { assert, layer } from "@effect/vitest";
import { Array, Effect, FileSystem, Layer, Path, String } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import * as ProjectSource from "./ProjectSource.ts";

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

// A checkout with one commit, holding text files and every kind of file a
// snapshot leaves out.
const makeCheckout = Effect.fn("makeCheckout")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped();

  const write = (path: string, content: string) =>
    fs.writeFileString(paths.join(root, path), content);

  yield* git(root, ["init", "--quiet"]);
  yield* fs.makeDirectory(paths.join(root, "src"));
  yield* write(".gitignore", "ignored.log\n");
  yield* write("src/b.ts", "export const b = 1;\n");
  yield* write("a.txt", "first\n");
  yield* write("gone.txt", "soon deleted\n");
  yield* write("ignored.log", "ignored\n");
  yield* write("large.txt", String.repeat(1024 * 1024 + 1)("a"));
  yield* fs.writeFile(
    paths.join(root, "image.bin"),
    Uint8Array.of(0x89, 0x50, 0x00, 0x0a)
  );
  yield* fs.writeFile(
    paths.join(root, "latin1.txt"),
    Uint8Array.of(0x63, 0x61, 0x66, 0xe9)
  );
  yield* git(root, ["add", "--all"]);
  yield* git(root, ["commit", "--quiet", "--message", "first"]);

  return {
    head: yield* git(root, ["rev-parse", "HEAD"]),
    project: { name: "sample", root },
    write,
  };
});

layer(
  Layer.provideMerge(
    ProjectSource.ProjectSource.layerCheckout,
    BunServices.layer
  )
)("ProjectSource.layerCheckout", (it) => {
  it.effect("reads the text files of a clean tree at its commit", () =>
    Effect.gen(function* () {
      const source = yield* ProjectSource.ProjectSource;
      const { head, project } = yield* makeCheckout();

      const snapshot = yield* source.snapshot(project);

      assert.strictEqual(snapshot.revision, head);
      assert.deepStrictEqual(snapshot.files, [
        { content: "ignored.log\n", path: ".gitignore" },
        { content: "first\n", path: "a.txt" },
        { content: "soon deleted\n", path: "gone.txt" },
        { content: "export const b = 1;\n", path: "src/b.ts" },
      ]);
    })
  );

  it.effect("names a tree with uncommitted changes by what it holds", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const paths = yield* Path.Path;
      const source = yield* ProjectSource.ProjectSource;
      const { head, project, write } = yield* makeCheckout();

      yield* write("a.txt", "second\n");
      yield* write("src/new.ts", "export const fresh = 1;\n");
      yield* fs.remove(paths.join(project.root, "gone.txt"));
      const changed = yield* source.snapshot(project);
      const again = yield* source.snapshot(project);
      yield* write("a.txt", "third\n");
      const changedAgain = yield* source.snapshot(project);

      assert.deepStrictEqual(
        Array.map(changed.files, ({ path }) => path),
        [".gitignore", "a.txt", "src/b.ts", "src/new.ts"]
      );
      assert.match(changed.revision, /^[0-9a-f]+\+[0-9a-f]{12}$/u);
      assert.isTrue(String.startsWith(`${head}+`)(changed.revision));
      assert.strictEqual(again.revision, changed.revision);
      assert.notStrictEqual(changedAgain.revision, changed.revision);
    })
  );

  it.effect("fails for a directory that is not a git checkout", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const source = yield* ProjectSource.ProjectSource;
      const root = yield* fs.makeTempDirectoryScoped();

      const error = yield* Effect.flip(
        source.snapshot({ name: "plain", root })
      );

      assert.strictEqual(error._tag, "ProjectSourceError");
      assert.strictEqual(error.project, "plain");
    })
  );
});
