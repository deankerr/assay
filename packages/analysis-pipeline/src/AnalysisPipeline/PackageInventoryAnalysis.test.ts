import { assert, describe, it } from "@effect/vitest";

import * as PackageInventoryAnalysis from "./PackageInventoryAnalysis.ts";

const fixture = {
  files: [
    { content: `{ "name": "fixture", "private": true }`, path: "package.json" },
    { content: "export default {};\n", path: "vitest.config.ts" },
    { content: "# Fixture\n", path: "README.md" },
    {
      content: `{
        "name": "@fixture/a",
        "exports": {
          "./Thing": "./src/Thing.ts",
          "./conditions": {
            "types": "./dist/conditions.d.ts",
            "import": "./src/conditions.ts",
            "default": "./src/conditions.cjs"
          },
          "./first": { "require": "./src/first.cjs" },
          "./blocked": null,
          "./outside": "../b/src/index.ts"
        }
      }`,
      path: "packages/a/package.json",
    },
    {
      content: "export const one = 1;\nexport const two = 2;\n",
      path: "packages/a/src/Thing.ts",
    },
    {
      content: "export const part = 1;",
      path: "packages/a/src/Thing/part.ts",
    },
    { content: "\n\n\n", path: "packages/a/src/Thing.test.ts" },
    { content: "body {}\n", path: "packages/a/src/style.css" },
    {
      content: `{ "exports": "./src/index.tsx" }`,
      path: "packages/b/package.json",
    },
    { content: "", path: "packages/b/src/index.tsx" },
    { content: "{ not json", path: "packages/broken/package.json" },
    { content: "export {};\n", path: "packages/broken/src/orphan.mjs" },
  ],
  revision: "r1",
};

describe("PackageInventoryAnalysis.run", () => {
  it("lists each package with its exports and source files", () => {
    assert.deepStrictEqual(PackageInventoryAnalysis.run(fixture), {
      packages: [
        {
          directory: "",
          exports: [],
          files: [
            // Its package.json does not decode, so the root is its nearest
            // package.
            { lines: 1, path: "packages/broken/src/orphan.mjs" },
            { lines: 1, path: "vitest.config.ts" },
          ],
          name: "fixture",
        },
        {
          directory: "packages/a",
          exports: [
            { path: "packages/a/src/Thing.ts", subpath: "./Thing" },
            { path: "packages/a/src/conditions.ts", subpath: "./conditions" },
            { path: "packages/a/src/first.cjs", subpath: "./first" },
          ],
          files: [
            { lines: 3, path: "packages/a/src/Thing.test.ts" },
            { lines: 2, path: "packages/a/src/Thing.ts" },
            { lines: 1, path: "packages/a/src/Thing/part.ts" },
          ],
          name: "@fixture/a",
        },
        {
          directory: "packages/b",
          exports: [{ path: "packages/b/src/index.tsx", subpath: "." }],
          files: [{ lines: 0, path: "packages/b/src/index.tsx" }],
          name: "packages/b",
        },
      ],
    });
  });
});
