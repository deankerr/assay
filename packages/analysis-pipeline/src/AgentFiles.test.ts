import { BunServices } from "@effect/platform-bun";
import { assert, layer } from "@effect/vitest";
import { Array, Effect, FileSystem, Option, Path } from "effect";

import * as AgentDocsAnalysis from "./AgentDocsAnalysis/AgentDocsAnalysis.ts";
import * as AgentFiles from "./AgentFiles.ts";

// A project with packages installed as Bun keeps them: each in a store
// directory of its own, and linked from `.bun/node_modules`.
const makeProject = Effect.fn("makeProject")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped();

  const write = Effect.fn(function* (path: string, content: string) {
    const file = paths.join(root, path);

    yield* fs.makeDirectory(paths.dirname(file), { recursive: true });
    yield* fs.writeFileString(file, content);
  });

  const effect = "node_modules/.bun/effect@4.2.0/node_modules/effect";

  const tool =
    "node_modules/.bun/@scope+tool@1.0.0+abc/node_modules/@scope/tool";

  yield* write(
    `${effect}/package.json`,
    `{ "name": "effect", "version": "4.2.0" }`
  );
  yield* write(`${effect}/AGENTS.md`, "Read `ai-docs/`.\n");
  yield* write(`${effect}/ai-docs/a.md`, "aa\n");
  yield* write(`${effect}/ai-docs/b.md`, "bbbb\n");
  yield* write(
    `${tool}/package.json`,
    `{ "name": "@scope/tool", "version": "1.0.0" }`
  );
  yield* write(`${tool}/skills/use/SKILL.md`, "---\nname: use\n---\n");
  yield* write(`${tool}/skills/use/ref.md`, "ref\n");
  yield* write(
    "node_modules/.bun/plain@1.0.0/node_modules/plain/package.json",
    `{ "name": "plain", "version": "1.0.0" }`
  );
  yield* fs.makeDirectory(paths.join(root, "node_modules/.bun/node_modules"));
  yield* fs.symlink(
    "../effect@4.2.0/node_modules/effect",
    paths.join(root, "node_modules/.bun/node_modules/effect")
  );
  yield* write("docs/ignored.md", "Ignored, but imported.\n");

  return { name: "sample", root };
});

const agents = {
  content:
    "@docs/ignored.md\nSee `node_modules/.bun/node_modules/effect/ai-docs/`.\n",
  path: "AGENTS.md",
};

layer(BunServices.layer)("AgentFiles", (it) => {
  it.effect("adds what the project's documents name outside its snapshot", () =>
    Effect.gen(function* () {
      const files = yield* AgentFiles.make;
      const project = yield* makeProject();

      const tree = yield* files.project(project, {
        files: [agents],
        links: [],
        revision: "r1",
      });

      const docs = AgentDocsAnalysis.run(tree, "project");

      assert.deepStrictEqual(
        Array.map(docs.imported, ({ path }) => path),
        ["docs/ignored.md"]
      );
      assert.deepStrictEqual(
        Array.map(docs.memory[0]?.references ?? [], ({ target }) =>
          Option.map(target, ({ bytes, files: count, path }) => ({
            bytes,
            count,
            path,
          }))
        ),
        [
          Option.some({ bytes: 23, count: 1, path: "docs/ignored.md" }),
          Option.some({
            bytes: 8,
            count: 2,
            path: "node_modules/.bun/node_modules/effect/ai-docs",
          }),
        ]
      );
    })
  );

  it.effect("reads what each installed package holds for agents", () =>
    Effect.gen(function* () {
      const files = yield* AgentFiles.make;
      const project = yield* makeProject();

      const installed = yield* files.packages(project);

      assert.strictEqual(installed.count, 3);
      assert.deepStrictEqual(
        Array.map(installed.packages, ({ name, tree, version }) => ({
          files: Array.map(tree.files, ({ path }) => path),
          name,
          sized: Array.map(tree.sized, ({ path }) => path),
          version,
        })),
        [
          {
            files: ["skills/use/SKILL.md"],
            name: "@scope/tool",
            sized: ["skills/use/ref.md"],
            version: "1.0.0",
          },
          {
            files: ["AGENTS.md"],
            name: "effect",
            sized: ["ai-docs/a.md", "ai-docs/b.md"],
            version: "4.2.0",
          },
        ]
      );
    })
  );
});
