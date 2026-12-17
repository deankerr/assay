import { assert, describe, it } from "@effect/vitest";
import { Array, Option } from "effect";

import * as AgentDocsAnalysis from "./AgentDocsAnalysis.ts";

const skill = `---
name: release
description: >-
  Cuts a release.
---

# Release

Read [the checklist](references/checklist.md) first, then \`docs/rules.md\`.
`;

const tree: AgentDocsAnalysis.Tree = {
  files: [
    {
      content: Array.join(
        [
          "# Project",
          "",
          "@docs/rules.md",
          "See `docs/` and [the vision](VISION.md#goals).",
          "Not paths: `Effect.fn`, `@effect/vitest`, `./`, https://x.dev/a.md.",
          "@missing.md and @effect/vitest",
          "",
          "```",
          "@docs/fenced.md `docs/fenced.md`",
          "```",
        ],
        "\n"
      ),
      path: "AGENTS.md",
    },
    { content: "@AGENTS.md\n", path: "CLAUDE.md" },
    { content: "Rules. @docs/more.md\n", path: "docs/rules.md" },
    { content: "More.\n", path: "docs/more.md" },
    { content: "Vision.\n", path: "VISION.md" },
    { content: "Web rules, see `src/`.\n", path: "apps/web/AGENTS.md" },
    { content: "export {};\n", path: "apps/web/src/main.ts" },
    { content: skill, path: ".agents/skills/release/SKILL.md" },
    {
      content: "- [ ] tag\n",
      path: ".agents/skills/release/references/checklist.md",
    },
    { content: "Skill rules.\n", path: ".agents/skills/release/AGENTS.md" },
    { content: "no frontmatter\n", path: ".agents/skills/plain/SKILL.md" },
    { content: "not a skill\n", path: "skills/other/SKILL.md" },
    { content: "# Index\n", path: "llms.txt" },
  ],
  links: [
    { path: ".claude/skills", target: "../.agents/skills" },
    { path: "src/elsewhere", target: "../lib" },
  ],
  sized: [{ bytes: 1000, path: ".agents/skills/release/assets/icon.png" }],
};

const skillNames = (layout: AgentDocsAnalysis.Layout) =>
  Array.map(AgentDocsAnalysis.run(tree, layout).skills, ({ name }) => name);

describe("AgentDocsAnalysis.run", () => {
  const docs = AgentDocsAnalysis.run(tree, "project");

  it("lists instruction files by name, outside skills", () => {
    assert.deepStrictEqual(
      Array.map(docs.memory, ({ bytes, path }) => ({ bytes, path })),
      [
        { bytes: 213, path: "AGENTS.md" },
        { bytes: 11, path: "CLAUDE.md" },
        { bytes: 23, path: "apps/web/AGENTS.md" },
      ]
    );
    assert.deepStrictEqual(
      Array.map(docs.llms, ({ path }) => path),
      ["llms.txt"]
    );
  });

  it("keeps imports and the mentions that lead somewhere, outside fences", () => {
    const [root] = docs.memory;

    assert.deepStrictEqual(root?.references, [
      {
        kind: "import",
        target: Option.some({
          bytes: 21,
          directory: false,
          files: 1,
          path: "docs/rules.md",
        }),
        written: "docs/rules.md",
      },
      {
        kind: "mention",
        target: Option.some({
          bytes: 27,
          directory: true,
          files: 2,
          path: "docs",
        }),
        written: "docs/",
      },
      {
        kind: "mention",
        target: Option.some({
          bytes: 8,
          directory: false,
          files: 1,
          path: "VISION.md",
        }),
        written: "VISION.md",
      },
      { kind: "import", target: Option.none(), written: "missing.md" },
    ]);
  });

  it("resolves a mention from the file's directory before the root", () => {
    assert.deepStrictEqual(
      Array.map(docs.memory[2]?.references ?? [], ({ target }) =>
        Option.map(target, ({ path }) => path)
      ),
      [Option.some("apps/web/src")]
    );
  });

  it("follows imports at any depth to the files that are not instruction files", () => {
    assert.deepStrictEqual(
      Array.map(docs.imported, ({ path }) => path),
      ["docs/more.md", "docs/rules.md"]
    );
  });

  it("reads each skill's frontmatter and lists every file under it", () => {
    assert.deepStrictEqual(
      Array.map(docs.skills, (found) => ({
        description: found.description,
        directory: found.directory,
        files: Array.map(found.files, ({ path }) => path),
        frontmatterBytes: found.frontmatterBytes,
        name: found.name,
        references: Array.map(found.references, ({ written }) => written),
      })),
      [
        {
          description: Option.none(),
          directory: ".agents/skills/plain",
          files: [".agents/skills/plain/SKILL.md"],
          frontmatterBytes: 0,
          name: "plain",
          references: [],
        },
        {
          description: Option.some("Cuts a release."),
          directory: ".agents/skills/release",
          files: [
            ".agents/skills/release/AGENTS.md",
            ".agents/skills/release/SKILL.md",
            ".agents/skills/release/assets/icon.png",
            ".agents/skills/release/references/checklist.md",
          ],
          frontmatterBytes: 56,
          name: "release",
          references: ["references/checklist.md", "docs/rules.md"],
        },
      ]
    );
  });

  it("keeps the links of the skills, resolved", () => {
    assert.deepStrictEqual(docs.links, [
      {
        path: ".claude/skills",
        resolved: Option.some(".agents/skills"),
        target: "../.agents/skills",
      },
    ]);
  });

  it("takes `skills/` as a package's skills, and not a project's", () => {
    assert.deepStrictEqual(skillNames("project"), ["plain", "release"]);
    assert.deepStrictEqual(skillNames("package"), [
      "plain",
      "release",
      "other",
    ]);
  });
});

describe("AgentDocsAnalysis.wanted", () => {
  it("asks for what the documents name that the tree does not hold", () => {
    const wanted = AgentDocsAnalysis.wanted(
      {
        files: [
          {
            content:
              "@node_modules/lib/AGENTS.md\nSee `node_modules/lib/docs/` and `docs/a.md`.\n",
            path: "AGENTS.md",
          },
          { content: "", path: "docs/a.md" },
        ],
        links: [],
        sized: [],
      },
      "project"
    );

    assert.deepStrictEqual(wanted, {
      read: ["node_modules/lib/AGENTS.md"],
      size: ["node_modules/lib/docs"],
    });
  });
});
