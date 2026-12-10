import { assert, describe, it } from "@effect/vitest";

import * as ImportGraphAnalysis from "./ImportGraphAnalysis.ts";
import * as PackageInventoryAnalysis from "./PackageInventoryAnalysis.ts";

const fixture = {
  files: [
    { content: `{ "name": "fixture" }`, path: "package.json" },
    {
      content: `{
        "name": "@fixture/a",
        "exports": { "./Thing": "./src/Thing.ts", "./parts/*": "./src/Thing/*.ts" }
      }`,
      path: "packages/a/package.json",
    },
    {
      content: `import type { Part } from "./Thing/part.ts";
import { make, type Options } from "./Thing/part";

export * from "./Thing/part.js";
export const thing = (options: Options): Part => make(options);
`,
      path: "packages/a/src/Thing.ts",
    },
    {
      content: `import { it } from "@effect/vitest";

import * as Thing from "./Thing.ts";

it("exists", () => Thing.thing({}));
`,
      path: "packages/a/src/Thing.test.ts",
    },
    {
      content: `export interface Part {}
export interface Options {}
export const make = (_: Options): Part => ({});
`,
      path: "packages/a/src/Thing/part.ts",
    },
    { content: `{ "name": "@fixture/b" }`, path: "packages/b/package.json" },
    {
      content: `import "./setup.ts";
import { Effect } from "effect/unstable";
import { readFileSync } from "node:fs";
import * as Thing from "@fixture/a/Thing";
import type * as Part from "@fixture/a/parts/part";
import hidden from "@fixture/a/Hidden";
import missing, { type Gone, type Lost } from "./missing.ts";
import internal from "#internal";

export { type Options, make as default } from "../../a/src/Thing/part.ts";
export const lazy = () => import("./lazy");
export const dynamic = (name: string) => import(name);
`,
      path: "packages/b/src/main.ts",
    },
    { content: "", path: "packages/b/src/setup.ts" },
    { content: "", path: "packages/b/src/lazy/index.ts" },
    {
      content: `import { before } from "./setup.ts";
const = ;
`,
      path: "packages/b/src/broken.ts",
    },
  ],
  revision: "r1",
};

const file = (path: string) => ({ _tag: "File" as const, path });

const external = (name: string) => ({
  _tag: "External" as const,
  package: name,
});

const unresolved = { _tag: "Unresolved" as const };

describe("ImportGraphAnalysis.run", () => {
  it("lists each import and re-export with its resolved target", () => {
    const graph = ImportGraphAnalysis.run(
      fixture,
      PackageInventoryAnalysis.run(fixture)
    );

    assert.deepStrictEqual(graph, {
      imports: [
        {
          from: "packages/a/src/Thing.test.ts",
          names: ["it"],
          specifier: "@effect/vitest",
          target: external("@effect/vitest"),
          typeOnly: false,
        },
        {
          from: "packages/a/src/Thing.test.ts",
          names: ["*"],
          specifier: "./Thing.ts",
          target: file("packages/a/src/Thing.ts"),
          typeOnly: false,
        },
        {
          from: "packages/a/src/Thing.ts",
          names: ["Part"],
          specifier: "./Thing/part.ts",
          target: file("packages/a/src/Thing/part.ts"),
          typeOnly: true,
        },
        {
          from: "packages/a/src/Thing.ts",
          names: ["make", "Options"],
          specifier: "./Thing/part",
          target: file("packages/a/src/Thing/part.ts"),
          typeOnly: false,
        },
        {
          from: "packages/a/src/Thing.ts",
          names: ["*"],
          specifier: "./Thing/part.js",
          target: file("packages/a/src/Thing/part.ts"),
          typeOnly: false,
        },
        {
          from: "packages/b/src/main.ts",
          names: [],
          specifier: "./setup.ts",
          target: file("packages/b/src/setup.ts"),
          typeOnly: false,
        },
        {
          from: "packages/b/src/main.ts",
          names: ["Effect"],
          specifier: "effect/unstable",
          target: external("effect"),
          typeOnly: false,
        },
        {
          from: "packages/b/src/main.ts",
          names: ["readFileSync"],
          specifier: "node:fs",
          target: external("node:fs"),
          typeOnly: false,
        },
        {
          from: "packages/b/src/main.ts",
          names: ["*"],
          specifier: "@fixture/a/Thing",
          target: file("packages/a/src/Thing.ts"),
          typeOnly: false,
        },
        {
          from: "packages/b/src/main.ts",
          names: ["*"],
          specifier: "@fixture/a/parts/part",
          target: file("packages/a/src/Thing/part.ts"),
          typeOnly: true,
        },
        {
          from: "packages/b/src/main.ts",
          names: ["default"],
          specifier: "@fixture/a/Hidden",
          target: unresolved,
          typeOnly: false,
        },
        {
          from: "packages/b/src/main.ts",
          names: ["default", "Gone", "Lost"],
          specifier: "./missing.ts",
          target: unresolved,
          typeOnly: false,
        },
        {
          from: "packages/b/src/main.ts",
          names: ["default"],
          specifier: "#internal",
          target: unresolved,
          typeOnly: false,
        },
        {
          from: "packages/b/src/main.ts",
          names: ["Options", "make"],
          specifier: "../../a/src/Thing/part.ts",
          target: file("packages/a/src/Thing/part.ts"),
          typeOnly: false,
        },
        {
          from: "packages/b/src/main.ts",
          names: [],
          specifier: "./lazy",
          target: file("packages/b/src/lazy/index.ts"),
          typeOnly: false,
        },
      ],
    });
  });
});
