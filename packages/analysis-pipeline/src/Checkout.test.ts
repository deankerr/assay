import { BunServices } from "@effect/platform-bun";
import { assert, layer } from "@effect/vitest";
import { Array, Effect, FileSystem, Path, String } from "effect";

import * as Fixture from "./Checkout.fixture.ts";
import * as Checkout from "./Checkout.ts";

// A checkout with one commit, holding text files and every kind of file a
// snapshot leaves out.
const makeCheckout = Effect.fn("makeCheckout")(function* () {
  const { commit, project, write, writeBytes } = yield* Fixture.empty("sample");

  yield* write(".gitignore", "ignored.log\n");
  yield* write("src/b.ts", "export const b = 1;\n");
  yield* write("a.txt", "first\n");
  yield* write("gone.txt", "soon deleted\n");
  yield* write("ignored.log", "ignored\n");
  yield* write("large.txt", String.repeat(1024 * 1024 + 1)("a"));
  yield* writeBytes("image.bin", Uint8Array.of(0x89, 0x50, 0x00, 0x0a));
  yield* writeBytes("latin1.txt", Uint8Array.of(0x63, 0x61, 0x66, 0xe9));

  return { head: yield* commit("first"), project, write };
});

layer(BunServices.layer)("Checkout.snapshot", (it) => {
  it.effect("reads the text files of a clean tree at its commit", () =>
    Effect.gen(function* () {
      const checkout = yield* Checkout.make;
      const { head, project } = yield* makeCheckout();

      const snapshot = yield* checkout.snapshot(project);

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
      const checkout = yield* Checkout.make;
      const { head, project, write } = yield* makeCheckout();

      yield* write("a.txt", "second\n");
      yield* write("src/new.ts", "export const fresh = 1;\n");
      yield* fs.remove(paths.join(project.root, "gone.txt"));
      const changed = yield* checkout.snapshot(project);
      const again = yield* checkout.snapshot(project);
      yield* write("a.txt", "third\n");
      const changedAgain = yield* checkout.snapshot(project);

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

  it.effect("lists links, and reads what a link to a file leads to", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const paths = yield* Path.Path;
      const checkout = yield* Checkout.make;
      const { commit, project, write } = yield* Fixture.empty("linked");

      yield* write("AGENTS.md", "Rules.\n");
      yield* write(".agents/skills/a/SKILL.md", "A skill.\n");
      yield* fs.makeDirectory(paths.join(project.root, ".claude"));
      yield* fs.symlink(
        "../.agents/skills",
        paths.join(project.root, ".claude/skills")
      );
      yield* fs.symlink("AGENTS.md", paths.join(project.root, "CLAUDE.md"));
      yield* commit("first");

      const snapshot = yield* checkout.snapshot(project);

      assert.deepStrictEqual(snapshot.links, [
        { path: ".claude/skills", target: "../.agents/skills" },
        { path: "CLAUDE.md", target: "AGENTS.md" },
      ]);
      assert.deepStrictEqual(
        Array.map(snapshot.files, ({ path }) => path),
        [".agents/skills/a/SKILL.md", "AGENTS.md", "CLAUDE.md"]
      );
    })
  );

  it.effect("fails for a directory that is not a git checkout", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const checkout = yield* Checkout.make;
      const root = yield* fs.makeTempDirectoryScoped();

      const error = yield* Effect.flip(
        checkout.snapshot({ name: "plain", root })
      );

      assert.strictEqual(error._tag, "CheckoutError");
      assert.strictEqual(error.project, "plain");
    })
  );
});
