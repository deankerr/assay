import { assert, describe, it } from "@effect/vitest";
import type * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Option } from "effect";

import * as Interfaces from "./Interfaces.ts";

const inventory: typeof PackageInventory.PackageInventory.Type = {
  packages: [
    {
      directory: "packages/shop",
      exports: [{ path: "packages/shop/src/Order.ts", subpath: "./Order" }],
      files: [
        { lines: 40, path: "packages/shop/src/Order/pricing.ts" },
        { lines: 100, path: "packages/shop/src/Order.ts" },
        { lines: 30, path: "packages/shop/src/Order.test.ts" },
        { lines: 3, path: "packages/shop/src/main.ts" },
      ],
      name: "@acme/shop",
    },
    {
      directory: "packages/empty",
      exports: [],
      files: [],
      name: "@acme/empty",
    },
  ],
};

const symbol = (
  name: string,
  lines: readonly [number, number],
  options: {
    readonly exported?: boolean;
    readonly kind?: typeof ModuleSymbols.Kind.Type;
    readonly origin?: typeof ModuleSymbols.Origin.Type;
  } = {}
): typeof ModuleSymbols.Symbol.Type => ({
  endLine: lines[1],
  exported: options.exported ?? false,
  kind: options.kind ?? "const",
  line: lines[0],
  name,
  origin: Option.fromUndefinedOr(options.origin),
});

const symbols: typeof ModuleSymbols.ModuleSymbols.Type = {
  modules: [
    {
      path: "packages/shop/src/Order.test.ts",
      symbols: [symbol("sample", [3, 4])],
    },
    {
      path: "packages/shop/src/Order.ts",
      symbols: [
        symbol("helper", [5, 9], { origin: { _tag: "Function" } }),
        symbol("Order", [10, 24], {
          exported: true,
          origin: { _tag: "Call", callee: "Schema.Struct" },
        }),
        symbol("Order", [25, 25], { exported: true, kind: "type" }),
        symbol("NotFound", [27, 30], {
          exported: true,
          kind: "class",
          origin: { _tag: "Reference", name: "Base" },
        }),
        symbol("limit", [32, 32], {
          origin: { _tag: "Literal", type: "number" },
        }),
        symbol("defaults", [34, 36], { origin: { _tag: "Object" } }),
        symbol("odd", [38, 38], { origin: { _tag: "Other" } }),
      ],
    },
    {
      path: "packages/shop/src/Order/pricing.ts",
      symbols: [symbol("price", [1, 40], { exported: true, kind: "function" })],
    },
  ],
};

const interfaces = Interfaces.derive(inventory, symbols);

const written = (declared: ReadonlyArray<typeof Interfaces.Declared.Type>) =>
  Array.map(
    declared,
    ({ kind, line, lines, madeWith, name }) =>
      `${kind} ${name} @${line} ${lines} [${madeWith.asWritten ? "=" : ""}${madeWith.text}]`
  );

describe("Interfaces.derive", () => {
  it("lists the modules of each package that has files, tests left out", () => {
    assert.deepStrictEqual(
      Array.map(interfaces.packages, (pkg) => [
        pkg.name,
        Array.map(pkg.modules, (module) => module.name),
      ]),
      [["@acme/shop", ["Order", "Order/pricing", "main"]]]
    );
  });

  it("puts each symbol on its side of the module's interface, in order", () => {
    const [order] = Array.flatMap(interfaces.packages, (pkg) => pkg.modules);

    assert.deepStrictEqual(written(order?.exported ?? []), [
      "const Order @10 15 [=Schema.Struct]",
      "type Order @25 1 []",
      "class NotFound @27 4 [=Base]",
    ]);
    assert.deepStrictEqual(written(order?.local ?? []), [
      "const helper @5 5 [function]",
      "const limit @32 1 [number]",
      "const defaults @34 3 [object]",
      "const odd @38 1 []",
    ]);
  });

  it("says which modules are public, and how long each is", () => {
    assert.deepStrictEqual(
      Array.map(
        Array.flatMap(interfaces.packages, (pkg) => pkg.modules),
        (module) => [module.name, module.public, module.lines]
      ),
      [
        ["Order", true, 100],
        ["Order/pricing", false, 40],
        ["main", false, 3],
      ]
    );
  });

  it("has a module with nothing declared, with nothing on either side", () => {
    const main = Array.findFirst(
      Array.flatMap(interfaces.packages, (pkg) => pkg.modules),
      (module) => module.name === "main"
    );

    assert.deepStrictEqual(
      Option.map(main, ({ exported, local }) => [exported, local]),
      Option.some([[], []])
    );
  });

  it("counts both sides for each package and for the project", () => {
    assert.deepStrictEqual(
      Array.map(interfaces.packages, ({ exported, local }) => [
        exported,
        local,
      ]),
      [[4, 4]]
    );
    assert.deepStrictEqual([interfaces.exported, interfaces.local], [4, 4]);
  });
});
