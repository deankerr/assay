import { assert, describe, it } from "@effect/vitest";

import * as fixtures from "../../internal/service.fixture.ts";
import * as Installed from "./Installed.ts";

describe("Installed.derive", () => {
  it("lists direct packages first, and counts what a file points at once", () => {
    assert.deepStrictEqual(Installed.derive(fixtures.dependencyDocs), {
      installed: 40,
      packages: [
        {
          bytes: 25_000,
          direct: true,
          docs: [
            {
              bytes: 22_000,
              files: 1,
              kind: "instructions",
              name: "AGENTS.md",
              pointsAt: 300_000,
              pointsAtFiles: 100,
            },
            {
              bytes: 3000,
              files: 1,
              kind: "skill",
              name: "lib",
              pointsAt: 0,
              pointsAtFiles: 0,
            },
          ],
          name: "lib",
          version: "4.2.0",
        },
        {
          bytes: 2900,
          direct: false,
          docs: [
            {
              bytes: 2900,
              files: 1,
              kind: "instructions",
              name: "CLAUDE.md",
              pointsAt: 0,
              pointsAtFiles: 0,
            },
          ],
          name: "bun-types",
          version: "1.4.5",
        },
      ],
    });
  });
});
