import { assert, describe, it } from "@effect/vitest";
import { Array } from "effect";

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
  links: [],
  revision: "r1",
};

describe("PackageInventoryAnalysis.run", () => {
  it("lists each package with its exports and source files", () => {
    assert.deepStrictEqual(PackageInventoryAnalysis.run(fixture), {
      packages: [
        {
          aliases: [],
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
          aliases: [],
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
          aliases: [],
          directory: "packages/b",
          exports: [{ path: "packages/b/src/index.tsx", subpath: "." }],
          files: [{ lines: 0, path: "packages/b/src/index.tsx" }],
          name: "packages/b",
        },
      ],
    });
  });

  it("lists the names a package's own files can import by", () => {
    const { packages } = PackageInventoryAnalysis.run({
      files: [
        {
          content: `{
            "name": "app",
            "imports": {
              "#lib/*": "./src/lib/*",
              "#settings": { "types": "./settings.d.ts", "default": "./src/settings.ts" },
              "#elsewhere": "some-package",
              "#blocked": null
            }
          }`,
          path: "apps/app/package.json",
        },
        {
          content: `{
            // Comments and trailing commas are allowed here.
            "extends": "../../tsconfig.base.json",
            "compilerOptions": {
              "paths": {
                "@/*": ["./*"],
                "shared/*": ["../shared/src/*", "./fallback/*"],
                "outside": ["../../../outside.ts"],
              },
            },
          }`,
          path: "apps/app/tsconfig.json",
        },
        {
          content: `{ "name": "based" }`,
          path: "apps/based/package.json",
        },
        {
          content: `{ "compilerOptions": { "baseUrl": "./src", "paths": { "~/*": ["*"] } } }`,
          path: "apps/based/tsconfig.json",
        },
        { content: `{ "name": "plain" }`, path: "apps/plain/package.json" },
        { content: "{ not json", path: "apps/plain/tsconfig.json" },
      ],
      links: [],
      revision: "r1",
    });

    assert.deepStrictEqual(
      Array.map(packages, ({ aliases, name }) => ({ aliases, name })),
      [
        {
          aliases: [
            { path: "apps/app/src/lib/*", pattern: "#lib/*" },
            { path: "apps/app/src/settings.ts", pattern: "#settings" },
            { path: "apps/app/*", pattern: "@/*" },
            { path: "apps/shared/src/*", pattern: "shared/*" },
            { path: "apps/app/fallback/*", pattern: "shared/*" },
          ],
          name: "app",
        },
        {
          aliases: [{ path: "apps/based/src/*", pattern: "~/*" }],
          name: "based",
        },
        { aliases: [], name: "plain" },
      ]
    );
  });
});
