import { assert, describe, it } from "@effect/vitest";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";

import * as Counts from "./Counts.ts";

const inventory: typeof PackageInventory.PackageInventory.Type = {
  packages: [
    {
      aliases: [],
      directory: "packages/shop",
      exports: [{ path: "packages/shop/src/Order.ts", subpath: "./Order" }],
      files: [
        { lines: 40, path: "packages/shop/src/Order/pricing.ts" },
        { lines: 100, path: "packages/shop/src/Order.ts" },
        { lines: 30, path: "packages/shop/src/Order.test.ts" },
        { lines: 7, path: "packages/shop/src/Cart.spec.tsx" },
        { lines: 20, path: "packages/shop/src/Cart.tsx" },
        { lines: 5, path: "packages/shop/src/checkout.test.ts" },
        { lines: 12, path: "packages/shop/scripts/seed.ts" },
        { lines: 9, path: "packages/shop/src/env.d.ts" },
      ],
      name: "@acme/shop",
    },
    {
      aliases: [],
      directory: "packages/empty",
      exports: [],
      files: [],
      name: "@acme/empty",
    },
    {
      aliases: [],
      directory: "packages/tools",
      exports: [],
      files: [{ lines: 3, path: "packages/tools/src/main.ts" }],
      name: "@acme/tools",
    },
  ],
};

describe("Counts.derive", () => {
  it("counts the lines of each module and of the test beside it", () => {
    assert.deepStrictEqual(Counts.derive(inventory), {
      lines: 175,
      packages: [
        {
          directory: "packages/shop",
          lines: 172,
          modules: [
            {
              lines: 20,
              name: "Cart.tsx",
              path: "packages/shop/src/Cart.tsx",
              public: false,
              testLines: 7,
            },
            {
              lines: 100,
              name: "Order.ts",
              path: "packages/shop/src/Order.ts",
              public: true,
              testLines: 30,
            },
            {
              lines: 40,
              name: "Order/pricing.ts",
              path: "packages/shop/src/Order/pricing.ts",
              public: false,
              testLines: 0,
            },
            {
              lines: 12,
              name: "scripts/seed.ts",
              path: "packages/shop/scripts/seed.ts",
              public: false,
              testLines: 0,
            },
          ],
          name: "@acme/shop",
          // The unpaired `checkout.test.ts` counts for the package.
          testLines: 42,
        },
        {
          directory: "packages/tools",
          lines: 3,
          modules: [
            {
              lines: 3,
              name: "main.ts",
              path: "packages/tools/src/main.ts",
              public: false,
              testLines: 0,
            },
          ],
          name: "@acme/tools",
          testLines: 0,
        },
      ],
      testLines: 42,
    });
  });
});
