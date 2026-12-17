import { assert, describe, it } from "@effect/vitest";
import { Array } from "effect";

import * as DependencyDocsAnalysis from "./DependencyDocsAnalysis.ts";

const tree = (path: string) => ({
  files: [{ content: "Rules.\n", path }],
  links: [],
  sized: [],
});

describe("DependencyDocsAnalysis.run", () => {
  it("keeps the packages with something for agents, and which are direct", () => {
    const docs = DependencyDocsAnalysis.run(
      {
        files: [
          {
            content: `{ "devDependencies": { "lib": "1" } }`,
            path: "package.json",
          },
          {
            content: `{ "dependencies": { "@scope/app-lib": "1" } }`,
            path: "packages/app/package.json",
          },
        ],
        links: [],
        revision: "r1",
      },
      {
        count: 4,
        packages: [
          { name: "@scope/app-lib", tree: tree("AGENTS.md"), version: "2.0.0" },
          { name: "lib", tree: tree("llms.txt"), version: "1.0.0" },
          { name: "deep", tree: tree("CLAUDE.md"), version: "1.0.0" },
          { name: "none", tree: tree("README.md"), version: "1.0.0" },
        ],
      }
    );

    assert.strictEqual(docs.installed, 4);
    assert.deepStrictEqual(
      Array.map(docs.packages, ({ direct, name }) => ({ direct, name })),
      [
        { direct: true, name: "@scope/app-lib" },
        { direct: true, name: "lib" },
        { direct: false, name: "deep" },
      ]
    );
  });
});
