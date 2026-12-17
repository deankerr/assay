import { assert, describe, it } from "@effect/vitest";
import type * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import { Array, Match, Option } from "effect";

import * as PackageInventoryAnalysis from "../PackageInventoryAnalysis.ts";
import * as ModuleSymbolsAnalysis from "./ModuleSymbolsAnalysis.ts";

const written = (origin: typeof ModuleSymbols.Origin.Type) =>
  Match.value(origin).pipe(
    Match.tag("Call", ({ callee }) => `Call ${callee}`),
    Match.tag("Reference", ({ name }) => `Reference ${name}`),
    Match.tag("Literal", ({ type }) => `Literal ${type}`),
    Match.orElse(({ _tag }) => _tag)
  );

// How a symbol is exported: `-` when it is not, `+` under its own name, and
// otherwise the names it is exported under.
const side = ({ exportedAs, name }: typeof ModuleSymbols.Symbol.Type) => {
  if (Array.isReadonlyArrayEmpty(exportedAs)) {
    return "-";
  }

  return Array.every(exportedAs, (as) => as === name)
    ? "+"
    : `+${Array.join(exportedAs, ",")}`;
};

// The symbols of one file of a package, as one line each: how it is
// exported, then the kind, the name, the lines and the origin.
const symbolsOf = (content: string, beside: ReadonlyArray<string> = []) => {
  const snapshot = {
    files: [
      { content: `{ "name": "fixture" }`, path: "package.json" },
      { content, path: "src/Thing.ts" },
      ...Array.map(beside, (path) => ({
        content: "export const x = 1;",
        path,
      })),
    ],
    links: [],
    revision: "r1",
  };

  const { modules } = ModuleSymbolsAnalysis.run(
    snapshot,
    PackageInventoryAnalysis.run(snapshot)
  );

  const symbols = Array.flatMap(modules, (module) =>
    module.path === "src/Thing.ts" ? module.symbols : []
  );

  return Array.map(symbols, (symbol) =>
    Array.join(
      [
        side(symbol),
        symbol.kind,
        symbol.name,
        `${symbol.line}-${symbol.endLine}`,
        ...Array.fromOption(Option.map(symbol.origin, written)),
      ],
      " "
    )
  );
};

describe("ModuleSymbolsAnalysis.run", () => {
  it("lists each kind of declaration with its lines, exported or not", () => {
    assert.deepStrictEqual(
      symbolsOf(`// é A comment is not part of what follows it.
export const limit = 10;
let count: number;

export function total(
  items: ReadonlyArray<number>
): number {
  return items.length;
}
class Local {}
export interface Shape {
  readonly size: number;
}
type Size = Shape["size"];
export enum Unit { Metre }
namespace Internal {
  export const hidden = 1;
}
declare module "elsewhere" {}
`),
      [
        "+ const limit 2-2 Literal number",
        "- let count 3-3",
        "+ function total 5-9",
        "- class Local 10-10",
        "+ interface Shape 11-13",
        "- type Size 14-14",
        "+ enum Unit 15-15",
        "- namespace Internal 16-18",
        `- namespace "elsewhere" 19-19`,
      ]
    );
  });

  it("says what a variable is initialised with, as it is written", () => {
    assert.deepStrictEqual(
      symbolsOf(`export const Order = Schema.Struct({ id: Schema.String });
export const make = Effect.fn("Order.make")(function* () {});
export const layer = Layer.effect(Orders, build).pipe(
  Layer.provide(Clock.layer)
) as const;
const cache = new Map<string, number>();
const first = (await load())!;
const sql = SQL\`select 1\`;
const add = (a: number, b: number) => a + b;
const named = function () {};
const defaults = { size: 1 } satisfies Options;
const pattern = /x/u;
const label = \`order\`;
const name = "order";
const offset = -1;
const big = 10n;
const on = true;
const nothing = null;
const not = !on;
const alias = Order;
const empty = Orders.empty;
const list = [1, 2];
const picked = registry[key]();
const chained = start(1).then.done();
`),
      [
        "+ const Order 1-1 Call Schema.Struct",
        "+ const make 2-2 Call Effect.fn",
        "+ const layer 3-5 Call Layer.effect",
        "- const cache 6-6 Call Map",
        "- const first 7-7 Call load",
        "- const sql 8-8 Call SQL",
        "- const add 9-9 Function",
        "- const named 10-10 Function",
        "- const defaults 11-11 Object",
        "- const pattern 12-12 Literal regexp",
        "- const label 13-13 Literal string",
        "- const name 14-14 Literal string",
        "- const offset 15-15 Literal number",
        "- const big 16-16 Literal bigint",
        "- const on 17-17 Literal boolean",
        "- const nothing 18-18 Literal null",
        "- const not 19-19 Other",
        "- const alias 20-20 Reference Order",
        "- const empty 21-21 Reference Orders.empty",
        "- const list 22-22 Other",
        "- const picked 23-23 Other",
        "- const chained 24-24 Call start",
      ]
    );
  });

  it("says what a class extends", () => {
    assert.deepStrictEqual(
      symbolsOf(`export class Orders extends Context.Service<Orders, {}>()("Orders") {}
export class NotFound extends Schema.TaggedError<NotFound>()("NotFound", {}) {}
class Special extends Base {}
`),
      [
        "+ class Orders 1-1 Call Context.Service",
        "+ class NotFound 2-2 Call Schema.TaggedError",
        "- class Special 3-3 Reference Base",
      ]
    );
  });

  it("lists every name of one statement, and of a pattern", () => {
    assert.deepStrictEqual(
      symbolsOf(`export const a = 1,
  b = make();
const { c, d: [e, ...f], ...g } = source;
`),
      [
        "+ const a 1-2 Literal number",
        "+ const b 1-2 Call make",
        "- const c 3-3",
        "- const e 3-3",
        "- const f 3-3",
        "- const g 3-3",
      ]
    );
  });

  it("counts what is exported after it is declared, under any name", () => {
    assert.deepStrictEqual(
      symbolsOf(
        `const a = 1;
const b = 2;
const c = 3;
type T = string;
export { a, b as renamed, type T };
export { x } from "./other.ts";
export * from "./other.ts";
`,
        ["src/other.ts"]
      ),
      [
        "+ const a 1-1 Literal number",
        "+renamed const b 2-2 Literal number",
        "- const c 3-3 Literal number",
        "+ type T 4-4",
      ]
    );
  });

  it("names a default export, and leaves out one that declares nothing", () => {
    assert.deepStrictEqual(
      symbolsOf(`export default function () {}
`),
      ["+ function default 1-1"]
    );
    assert.deepStrictEqual(
      symbolsOf(`export default class Thing {}
`),
      ["+default class Thing 1-1"]
    );
    assert.deepStrictEqual(
      symbolsOf(`const thing = 1;
export default thing;
`),
      ["+default const thing 1-1 Literal number"]
    );
  });

  it("counts an overloaded function once, as its implementation", () => {
    assert.deepStrictEqual(
      symbolsOf(`export function parse(input: string): number;
export function parse(input: number): number;
export function parse(input: unknown): number {
  return 0;
}
declare function ambient(): void;
`),
      ["+ function parse 3-5", "- function ambient 6-6"]
    );
  });

  it("covers every source file of every package, tests included", () => {
    const snapshot = {
      files: [
        { content: `{ "name": "fixture" }`, path: "package.json" },
        { content: "export const b = 1;", path: "src/b.ts" },
        { content: "const a = 1;", path: "src/a.test.ts" },
        { content: "const broken = ;", path: "src/broken.ts" },
        { content: "# Notes", path: "README.md" },
      ],
      links: [],
      revision: "r1",
    };

    const { modules } = ModuleSymbolsAnalysis.run(
      snapshot,
      PackageInventoryAnalysis.run(snapshot)
    );

    assert.deepStrictEqual(
      Array.map(modules, ({ path, symbols }) => [path, symbols.length]),
      [
        ["src/a.test.ts", 1],
        ["src/b.ts", 1],
        ["src/broken.ts", 0],
      ]
    );
  });
});
