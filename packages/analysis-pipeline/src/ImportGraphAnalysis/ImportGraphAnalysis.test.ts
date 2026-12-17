import { assert, describe, it } from "@effect/vitest";
import { Array } from "effect";

import * as PackageInventoryAnalysis from "../PackageInventoryAnalysis.ts";
import * as ImportGraphAnalysis from "./ImportGraphAnalysis.ts";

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
  links: [],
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
          form: "static",
          from: "packages/a/src/Thing.test.ts",
          members: [],
          names: ["it"],
          specifier: "@effect/vitest",
          target: external("@effect/vitest"),
          typeOnly: false,
        },
        {
          form: "static",
          from: "packages/a/src/Thing.test.ts",
          members: ["thing"],
          names: ["*"],
          specifier: "./Thing.ts",
          target: file("packages/a/src/Thing.ts"),
          typeOnly: false,
        },
        {
          form: "type",
          from: "packages/a/src/Thing.ts",
          members: [],
          names: ["Part"],
          specifier: "./Thing/part.ts",
          target: file("packages/a/src/Thing/part.ts"),
          typeOnly: true,
        },
        {
          form: "static",
          from: "packages/a/src/Thing.ts",
          members: [],
          names: ["make", "Options"],
          specifier: "./Thing/part",
          target: file("packages/a/src/Thing/part.ts"),
          typeOnly: false,
        },
        {
          form: "static",
          from: "packages/a/src/Thing.ts",
          members: [],
          names: ["*"],
          specifier: "./Thing/part.js",
          target: file("packages/a/src/Thing/part.ts"),
          typeOnly: false,
        },
        {
          form: "static",
          from: "packages/b/src/main.ts",
          members: [],
          names: [],
          specifier: "./setup.ts",
          target: file("packages/b/src/setup.ts"),
          typeOnly: false,
        },
        {
          form: "static",
          from: "packages/b/src/main.ts",
          members: [],
          names: ["Effect"],
          specifier: "effect/unstable",
          target: external("effect"),
          typeOnly: false,
        },
        {
          form: "static",
          from: "packages/b/src/main.ts",
          members: [],
          names: ["readFileSync"],
          specifier: "node:fs",
          target: external("node:fs"),
          typeOnly: false,
        },
        {
          form: "static",
          from: "packages/b/src/main.ts",
          members: [],
          names: ["*"],
          specifier: "@fixture/a/Thing",
          target: file("packages/a/src/Thing.ts"),
          typeOnly: false,
        },
        {
          form: "type",
          from: "packages/b/src/main.ts",
          members: [],
          names: ["*"],
          specifier: "@fixture/a/parts/part",
          target: file("packages/a/src/Thing/part.ts"),
          typeOnly: true,
        },
        {
          form: "static",
          from: "packages/b/src/main.ts",
          members: [],
          names: ["default"],
          specifier: "@fixture/a/Hidden",
          target: unresolved,
          typeOnly: false,
        },
        {
          form: "static",
          from: "packages/b/src/main.ts",
          members: [],
          names: ["default", "Gone", "Lost"],
          specifier: "./missing.ts",
          target: unresolved,
          typeOnly: false,
        },
        {
          form: "static",
          from: "packages/b/src/main.ts",
          members: [],
          names: ["default"],
          specifier: "#internal",
          target: unresolved,
          typeOnly: false,
        },
        {
          form: "static",
          from: "packages/b/src/main.ts",
          members: [],
          names: ["Options", "make"],
          specifier: "../../a/src/Thing/part.ts",
          target: file("packages/a/src/Thing/part.ts"),
          typeOnly: false,
        },
        {
          form: "dynamic",
          from: "packages/b/src/main.ts",
          members: [],
          names: [],
          specifier: "./lazy",
          target: file("packages/b/src/lazy/index.ts"),
          typeOnly: false,
        },
      ],
    });
  });

  it("follows the names a package gives its own files", () => {
    const snapshot = {
      files: [
        {
          content: `{
            "name": "app",
            "imports": { "#lib/*": "./src/lib/*", "#generated/*": "./generated/*.js" }
          }`,
          path: "apps/app/package.json",
        },
        {
          content: `{ "compilerOptions": { "paths": { "@/*": ["./*"] } } }`,
          path: "apps/app/tsconfig.json",
        },
        {
          content: `import { format } from "#lib/format";
import { api } from "#generated/api";
import { Button } from "@/components/button";
import type { Doc } from "#generated/model";
import { gone } from "#lib/gone";
import { scoped } from "@/missing";
`,
          path: "apps/app/src/main.ts",
        },
        { content: "", path: "apps/app/src/lib/format.ts" },
        { content: "", path: "apps/app/generated/api.js" },
        { content: "", path: "apps/app/generated/model.d.ts" },
        { content: "", path: "apps/app/components/button/index.tsx" },
        { content: `{ "name": "other" }`, path: "apps/other/package.json" },
        {
          content: `import { format } from "#lib/format";
`,
          path: "apps/other/src/main.ts",
        },
      ],
      links: [],
      revision: "r1",
    };

    const { imports } = ImportGraphAnalysis.run(
      snapshot,
      PackageInventoryAnalysis.run(snapshot)
    );

    assert.deepStrictEqual(
      Array.map(imports, ({ from, specifier, target }) => ({
        from,
        specifier,
        target,
      })),
      [
        {
          from: "apps/app/src/main.ts",
          specifier: "#lib/format",
          target: file("apps/app/src/lib/format.ts"),
        },
        {
          from: "apps/app/src/main.ts",
          specifier: "#generated/api",
          target: file("apps/app/generated/api.js"),
        },
        {
          from: "apps/app/src/main.ts",
          specifier: "@/components/button",
          target: file("apps/app/components/button/index.tsx"),
        },
        {
          from: "apps/app/src/main.ts",
          specifier: "#generated/model",
          target: file("apps/app/generated/model.d.ts"),
        },
        {
          from: "apps/app/src/main.ts",
          specifier: "#lib/gone",
          target: unresolved,
        },
        // A name that leads nowhere is looked for as a package's.
        {
          from: "apps/app/src/main.ts",
          specifier: "@/missing",
          target: external("@/missing"),
        },
        // The names of one package are not another's.
        {
          from: "apps/other/src/main.ts",
          specifier: "#lib/format",
          target: unresolved,
        },
      ]
    );
  });

  it("lists the names read from a namespace import", () => {
    const snapshot = {
      files: [
        { content: `{ "name": "fixture" }`, path: "package.json" },
        {
          content: `import * as Order from "./Order.ts";
import type * as Shapes from "./Shapes.ts";
import * as Parts from "./Parts.tsx";
import * as Whole from "./Whole.ts";
import { named } from "./Order.ts";

export const total = (order: Order.Order): Shapes.Size =>
  Order.total(order) + Order["tax"](order) + Order.total(order);

export const view = <Parts.Row size={typeof Parts.Cell} />;
export const passed = [Whole, named, Other.unknown];
`,
          path: "src/main.tsx",
        },
        { content: "", path: "src/Order.ts" },
        { content: "", path: "src/Shapes.ts" },
        { content: "", path: "src/Parts.tsx" },
        { content: "", path: "src/Whole.ts" },
      ],
      links: [],
      revision: "r1",
    };

    const { imports } = ImportGraphAnalysis.run(
      snapshot,
      PackageInventoryAnalysis.run(snapshot)
    );

    assert.deepStrictEqual(
      Array.map(imports, ({ members, names, specifier }) => ({
        members,
        names,
        specifier,
      })),
      [
        {
          members: ["Order", "tax", "total"],
          names: ["*"],
          specifier: "./Order.ts",
        },
        { members: ["Size"], names: ["*"], specifier: "./Shapes.ts" },
        { members: ["Cell", "Row"], names: ["*"], specifier: "./Parts.tsx" },
        { members: [], names: ["*"], specifier: "./Whole.ts" },
        { members: [], names: ["named"], specifier: "./Order.ts" },
      ]
    );
  });

  it("tells a statement the compiler removes from one that loads its target", () => {
    const snapshot = {
      files: [
        { content: `{ "name": "app" }`, path: "package.json" },
        {
          content: `import type { A } from "./a.ts";
import { type B } from "./b.ts";
import type * as C from "./c.ts";
import { D, type E } from "./d.ts";
export type { F } from "./f.ts";
export type * from "./g.ts";
export { type H } from "./h.ts";
export const later = () => import("./i.ts");
`,
          path: "src/main.ts",
        },
      ],
      links: [],
      revision: "r1",
    };

    const { imports } = ImportGraphAnalysis.run(
      snapshot,
      PackageInventoryAnalysis.run(snapshot)
    );

    assert.deepStrictEqual(
      Array.map(imports, ({ form, specifier, typeOnly }) => ({
        form,
        specifier,
        typeOnly,
      })),
      [
        { form: "type", specifier: "./a.ts", typeOnly: true },
        { form: "static", specifier: "./b.ts", typeOnly: true },
        { form: "type", specifier: "./c.ts", typeOnly: true },
        { form: "static", specifier: "./d.ts", typeOnly: false },
        { form: "type", specifier: "./f.ts", typeOnly: true },
        { form: "type", specifier: "./g.ts", typeOnly: true },
        { form: "static", specifier: "./h.ts", typeOnly: true },
        { form: "dynamic", specifier: "./i.ts", typeOnly: false },
      ]
    );
  });
});
