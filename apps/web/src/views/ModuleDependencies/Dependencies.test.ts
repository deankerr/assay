import { assert, describe, it } from "@effect/vitest";
import type * as ImportGraph from "@module-viewer/results/ImportGraph";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array } from "effect";

import * as Dependencies from "./Dependencies.ts";

const file = (path: string) => ({ lines: 10, path });

const inventory: typeof PackageInventory.PackageInventory.Type = {
  packages: [
    {
      aliases: [],
      directory: "packages/shop",
      exports: [],
      files: Array.map(
        [
          "packages/shop/src/App.ts",
          "packages/shop/src/Cart.ts",
          "packages/shop/src/Order.ts",
          "packages/shop/src/Order.test.ts",
          "packages/shop/src/Order/pricing.ts",
          "packages/shop/src/Money.ts",
          "packages/shop/src/env.d.ts",
        ],
        file
      ),
      name: "@acme/shop",
    },
    {
      aliases: [],
      directory: "packages/kit",
      exports: [],
      files: [file("packages/kit/src/Lonely.ts")],
      name: "@acme/kit",
    },
  ],
};

const importing = (
  from: string,
  to: string,
  names: ReadonlyArray<string>,
  form: (typeof ImportGraph.Import.Type)["form"] = "static",
  typeOnly = form === "type"
): typeof ImportGraph.Import.Type => ({
  form,
  from: `packages/shop/src/${from}`,
  members: [],
  names,
  specifier: `./${to}`,
  target: { _tag: "File", path: `packages/shop/src/${to}` },
  typeOnly,
});

// App -> Cart <-> Order -> Order/pricing -> Money: a cycle on top of a chain.
// Order imports only a type from Cart, but as `import { type Cart }`, which
// still loads it. Money imports back, but only by `import type` and
// `import()`, which load nothing before it runs.
// What a test or a declaration file imports, or is imported by, is no edge.
const imports: typeof ImportGraph.ImportGraph.Type = {
  imports: [
    importing("App.ts", "Cart.ts", ["*"]),
    importing("Cart.ts", "Order.ts", ["total"]),
    importing("Cart.ts", "Order.ts", ["Order", "total"], "type"),
    importing("Order.ts", "Cart.ts", ["Cart"], "static", true),
    importing("Order.ts", "Cart.ts", ["Cart"], "static", true),
    importing("Order.ts", "Order/pricing.ts", ["price"]),
    importing("Order/pricing.ts", "Money.ts", ["default"]),
    importing("Money.ts", "Order/pricing.ts", ["Price"], "type"),
    importing("Money.ts", "App.ts", [], "dynamic"),
    importing("Order.ts", "Order.ts", ["self"]),
    importing("Order.test.ts", "App.ts", ["App"]),
    importing("Money.ts", "Order.test.ts", ["fixture"]),
    importing("env.d.ts", "Money.ts", ["*"]),
    importing("Money.ts", "env.d.ts", ["Env"], "type"),
    {
      form: "static",
      from: "packages/shop/src/Money.ts",
      members: [],
      names: ["Schema"],
      specifier: "effect",
      target: { _tag: "External", package: "effect" },
      typeOnly: false,
    },
    {
      form: "static",
      from: "packages/shop/src/Money.ts",
      members: [],
      names: [],
      specifier: "./missing.ts",
      target: { _tag: "Unresolved" },
      typeOnly: false,
    },
  ],
};

const view = Dependencies.derive(inventory, imports);

describe("Dependencies.derive", () => {
  it("merges the imports between two modules into one dependency", () => {
    assert.deepStrictEqual(view.dependencies, [
      {
        from: "packages/shop/src/App.ts",
        loads: true,
        names: ["*"],
        to: "packages/shop/src/Cart.ts",
      },
      {
        from: "packages/shop/src/Cart.ts",
        loads: true,
        names: ["Order", "total"],
        to: "packages/shop/src/Order.ts",
      },
      {
        from: "packages/shop/src/Money.ts",
        loads: false,
        names: [],
        to: "packages/shop/src/App.ts",
      },
      {
        from: "packages/shop/src/Money.ts",
        loads: false,
        names: ["Price"],
        to: "packages/shop/src/Order/pricing.ts",
      },
      {
        from: "packages/shop/src/Order.ts",
        loads: true,
        names: ["Cart"],
        to: "packages/shop/src/Cart.ts",
      },
      {
        from: "packages/shop/src/Order.ts",
        loads: true,
        names: ["price"],
        to: "packages/shop/src/Order/pricing.ts",
      },
      {
        from: "packages/shop/src/Order/pricing.ts",
        loads: true,
        names: ["default"],
        to: "packages/shop/src/Money.ts",
      },
    ]);
  });

  it("gives each module its fan-in, fan-out and depth", () => {
    assert.deepStrictEqual(
      Array.map(
        view.modules,
        ({ depth, fanIn, fanOut, name, package: pkg }) => [
          `${pkg}:${name}`,
          { depth, fanIn, fanOut },
        ]
      ),
      [
        ["@acme/kit:Lonely.ts", { depth: 0, fanIn: 0, fanOut: 0 }],
        ["@acme/shop:App.ts", { depth: 3, fanIn: 1, fanOut: 1 }],
        ["@acme/shop:Cart.ts", { depth: 2, fanIn: 2, fanOut: 1 }],
        ["@acme/shop:Money.ts", { depth: 0, fanIn: 1, fanOut: 2 }],
        ["@acme/shop:Order.ts", { depth: 2, fanIn: 1, fanOut: 2 }],
        ["@acme/shop:Order/pricing.ts", { depth: 1, fanIn: 2, fanOut: 1 }],
      ]
    );
  });

  // Money's imports back would close a cycle through every module, but load
  // nothing.
  it("reports the modules that load each other as a cycle", () => {
    assert.deepStrictEqual(view.cycles, [
      ["packages/shop/src/Cart.ts", "packages/shop/src/Order.ts"],
    ]);
  });
});
