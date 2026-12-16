import { assert, describe, it } from "@effect/vitest";

import * as fixtures from "../../internal/service.fixture.ts";
import * as Context from "./Context.ts";

describe("Context.derive", () => {
  const context = Context.derive(fixtures.agentDocs);

  it("brings each instruction file's imports in, and lists what it points at", () => {
    assert.deepStrictEqual(context.instructions, [
      {
        bytes: 4000,
        directory: "",
        loaded: 4800,
        path: "AGENTS.md",
        references: [
          { bytes: 800, files: 1, kind: "import", path: "docs/rules.md" },
          {
            bytes: 50_000,
            files: 12,
            kind: "mention",
            path: "node_modules/lib/docs/",
          },
          { bytes: 0, files: 0, kind: "broken", path: "gone.md" },
        ],
      },
      {
        bytes: 1200,
        directory: "packages/core",
        loaded: 1200,
        path: "packages/core/CLAUDE.md",
        references: [],
      },
    ]);
  });

  it("sizes skills by what is read at the start, largest first", () => {
    assert.deepStrictEqual(context.skills, [
      {
        description: 22,
        directory: ".agents/skills/release",
        files: 2,
        name: "release",
        skillFile: 2000,
        total: 8000,
      },
      {
        description: 5,
        directory: ".agents/skills/plain",
        files: 1,
        name: "plain",
        skillFile: 300,
        total: 300,
      },
    ]);
  });

  it("adds up what is read at the start of every session", () => {
    assert.strictEqual(context.atStart, 4000 + 800 + 22 + 5);
    assert.deepStrictEqual(context.links, [".claude/skills → .agents/skills"]);
  });
});
