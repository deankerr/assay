import { assert, describe, it } from "@effect/vitest";
import type * as ImportGraph from "@module-viewer/results/ImportGraph";
import type * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import type * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Option } from "effect";

import * as Interfaces from "./Interfaces.ts";

const inventory: typeof PackageInventory.PackageInventory.Type = {
  packages: [
    {
      aliases: [],
      directory: "packages/shop",
      exports: [{ path: "packages/shop/src/Order.ts", subpath: "./Order" }],
      files: [
        { lines: 40, path: "packages/shop/src/Order/pricing.ts" },
        { lines: 10, path: "packages/shop/src/Order/tax.ts" },
        { lines: 100, path: "packages/shop/src/Order.ts" },
        { lines: 30, path: "packages/shop/src/Order.test.ts" },
        { lines: 8, path: "packages/shop/src/Whole.ts" },
        { lines: 3, path: "packages/shop/src/main.ts" },
        { lines: 20, path: "packages/shop/src/generated.d.ts" },
      ],
      name: "@acme/shop",
    },
    {
      aliases: [],
      directory: "packages/web",
      exports: [],
      files: [{ lines: 50, path: "packages/web/src/App.ts" }],
      name: "@acme/web",
    },
    {
      aliases: [],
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
    readonly exportedAs?: ReadonlyArray<string>;
    readonly kind?: typeof ModuleSymbols.Kind.Type;
    readonly origin?: typeof ModuleSymbols.Origin.Type;
  } = {}
): typeof ModuleSymbols.Symbol.Type => ({
  endLine: lines[1],
  exportedAs: options.exportedAs ?? [],
  kind: options.kind ?? "const",
  line: lines[0],
  name,
  origin: Option.fromUndefinedOr(options.origin),
});

const exported = (
  name: string,
  lines: readonly [number, number],
  options: {
    readonly kind?: typeof ModuleSymbols.Kind.Type;
    readonly origin?: typeof ModuleSymbols.Origin.Type;
  } = {}
) => symbol(name, lines, { ...options, exportedAs: [name] });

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
        exported("Order", [10, 24], {
          origin: { _tag: "Call", callee: "Schema.Struct" },
        }),
        exported("Order", [25, 25], { kind: "type" }),
        exported("NotFound", [27, 30], {
          kind: "class",
          origin: { _tag: "Reference", name: "Base" },
        }),
        symbol("limit", [32, 32], {
          origin: { _tag: "Literal", type: "number" },
        }),
        symbol("defaults", [34, 36], { origin: { _tag: "Object" } }),
        symbol("odd", [38, 38], { origin: { _tag: "Other" } }),
        symbol("renamed", [40, 40], { exportedAs: ["alias"] }),
      ],
    },
    {
      path: "packages/shop/src/Order/pricing.ts",
      symbols: [
        exported("price", [1, 30], { kind: "function" }),
        exported("spare", [32, 40]),
      ],
    },
    {
      path: "packages/shop/src/Order/tax.ts",
      symbols: [exported("rate", [1, 10])],
    },
    {
      path: "packages/shop/src/Whole.ts",
      symbols: [exported("part", [1, 8])],
    },
  ],
};

const importing = (
  from: string,
  to: string,
  names: ReadonlyArray<string>,
  members: ReadonlyArray<string> = []
): typeof ImportGraph.Import.Type => ({
  form: "static",
  from: `packages/${from}`,
  members,
  names,
  specifier: to,
  target: { _tag: "File", path: `packages/shop/src/${to}` },
  typeOnly: false,
});

const graph: typeof ImportGraph.ImportGraph.Type = {
  imports: [
    // Another package reads two names from the namespace, one by its alias.
    importing("web/src/App.ts", "Order.ts", ["*"], ["Order", "alias"]),
    importing("shop/src/Order.test.ts", "Order.ts", ["NotFound", "Order"]),
    importing("shop/src/Order.ts", "Order/pricing.ts", ["price"]),
    importing("shop/src/Order/pricing.ts", "Order/tax.ts", ["rate"]),
    // Nothing is read from the namespace, so all of it is handed on.
    importing("shop/src/main.ts", "Whole.ts", ["*"]),
    // An import of the file itself, and one by a name it is not exported as.
    importing("shop/src/Order.ts", "Order.ts", ["NotFound"]),
    importing("shop/src/main.ts", "Order.ts", ["renamed"]),
    // A declaration file takes all of a module, which is no use of it.
    importing("shop/src/generated.d.ts", "Order/pricing.ts", ["*"]),
    {
      form: "static",
      from: "packages/shop/src/Order/tax.ts",
      members: [],
      names: ["Schema"],
      specifier: "effect",
      target: { _tag: "External", package: "effect" },
      typeOnly: false,
    },
  ],
};

const interfaces = Interfaces.derive(inventory, symbols, graph);

const modules = Array.flatMap(interfaces.packages, (pkg) => pkg.modules);

const written = (declared: ReadonlyArray<typeof Interfaces.Declared.Type>) =>
  Array.map(
    declared,
    ({ kind, line, lines, madeWith, name }) =>
      `${kind} ${name} @${line} ${lines} [${madeWith.asWritten ? "=" : ""}${madeWith.text}]`
  );

describe("Interfaces.derive", () => {
  it("lists the modules of each package, tests and declarations left out", () => {
    assert.deepStrictEqual(
      Array.map(interfaces.packages, (pkg) => [
        pkg.name,
        Array.map(pkg.modules, (module) => module.name),
      ]),
      [
        [
          "@acme/shop",
          [
            "Order.ts",
            "Order/pricing.ts",
            "Order/tax.ts",
            "Whole.ts",
            "main.ts",
          ],
        ],
        ["@acme/web", ["App.ts"]],
      ]
    );
  });

  it("puts each symbol on its side of the module's interface, in order", () => {
    const [order] = modules;

    assert.deepStrictEqual(written(order?.exported ?? []), [
      "const Order @10 15 [=Schema.Struct]",
      "type Order @25 1 []",
      "class NotFound @27 4 [=Base]",
      "const renamed @40 1 []",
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
      Array.map(modules, (module) => [
        module.name,
        module.public,
        module.lines,
      ]),
      [
        ["Order.ts", true, 100],
        ["Order/pricing.ts", false, 40],
        ["Order/tax.ts", false, 10],
        ["Whole.ts", false, 8],
        ["main.ts", false, 3],
        ["App.ts", false, 50],
      ]
    );
  });

  it("has a module with nothing declared, with nothing on either side", () => {
    const main = Array.findFirst(
      modules,
      (module) => module.name === "main.ts"
    );

    assert.deepStrictEqual(
      Option.map(main, ({ exported: on, local }) => [on, local]),
      Option.some([[], []])
    );
  });

  it("counts both sides and the lines of each package and the project", () => {
    assert.deepStrictEqual(
      Array.map(interfaces.packages, ({ exported: on, lines, local }) => [
        on,
        local,
        lines,
      ]),
      [
        [8, 4, 161],
        [0, 0, 50],
      ]
    );
    assert.deepStrictEqual(
      [interfaces.exported, interfaces.local, interfaces.lines],
      [8, 4, 211]
    );
  });

  it("says how many modules import each export, and from how far", () => {
    assert.deepStrictEqual(
      Array.flatMap(modules, (module) =>
        Array.map(
          module.exported,
          ({ kind, name, usage }) =>
            `${kind} ${name}: ${usage.modules} ${usage.reach}`
        )
      ),
      [
        "const Order: 1 project",
        "type Order: 1 project",
        // Only its test imports it, which is no module.
        "class NotFound: 0 tests",
        "const renamed: 1 project",
        "function price: 1 package",
        "const spare: 0 nowhere",
        "const rate: 1 directory",
        "const part: 1 directory",
      ]
    );
  });

  it("says how many modules import each module at all", () => {
    assert.deepStrictEqual(
      Array.map(
        modules,
        ({ name, usage }) => `${name}: ${usage.modules} ${usage.reach}`
      ),
      [
        "Order.ts: 2 project",
        "Order/pricing.ts: 1 package",
        "Order/tax.ts: 1 directory",
        "Whole.ts: 1 directory",
        "main.ts: 0 nowhere",
        "App.ts: 0 nowhere",
      ]
    );
  });
});

// The modules a selection shows, each with the names of its symbols, the
// local ones in brackets.
const shown = (criteria: Partial<typeof Interfaces.Criteria.Type>) => {
  const selection = Interfaces.select(interfaces, {
    ...Interfaces.everything,
    ...criteria,
  });

  return {
    modules: Array.flatMap(selection.packages, (pkg) =>
      Array.map(
        pkg.modules,
        ({ exported: on, local, module }) =>
          `${module.name}: ${Array.join(
            [
              ...Array.map(on, ({ name }) => name),
              ...Array.map(local, ({ name }) => `(${name})`),
            ],
            " "
          )}`
      )
    ),
    symbols: selection.symbols,
  };
};

describe("Interfaces.select", () => {
  it("shows every module with what it exports when nothing is asked", () => {
    assert.deepStrictEqual(shown({}), {
      modules: [
        "Order.ts: Order Order NotFound renamed",
        "Order/pricing.ts: price spare",
        "Order/tax.ts: rate",
        "Whole.ts: part",
        "main.ts: ",
        "App.ts: ",
      ],
      symbols: 8,
    });
  });

  it("adds what modules keep to themselves when that is asked", () => {
    assert.deepStrictEqual(shown({ local: true }).modules.slice(0, 1), [
      "Order.ts: Order Order NotFound renamed (helper) (limit) (defaults) (odd)",
    ]);
  });

  it("keeps the symbols a name is found in, or in their module's", () => {
    assert.deepStrictEqual(shown({ text: " PRIC " }), {
      modules: ["Order/pricing.ts: price spare"],
      symbols: 2,
    });
    assert.deepStrictEqual(shown({ local: true, text: "o" }).modules, [
      "Order.ts: Order Order NotFound renamed (helper) (limit) (defaults) (odd)",
      "Order/pricing.ts: price spare",
      "Order/tax.ts: rate",
      "Whole.ts: part",
    ]);
    assert.deepStrictEqual(shown({ text: "nothing has this" }), {
      modules: [],
      symbols: 0,
    });
  });

  it("keeps one kind", () => {
    assert.deepStrictEqual(shown({ kind: Option.some("class") }), {
      modules: ["Order.ts: NotFound"],
      symbols: 1,
    });
  });

  it("keeps what is used from one place, which nothing local is", () => {
    assert.deepStrictEqual(
      shown({ local: true, reach: Option.some("nowhere") }),
      { modules: ["Order/pricing.ts: spare"], symbols: 1 }
    );
    assert.deepStrictEqual(shown({ reach: Option.some("tests") }).modules, [
      "Order.ts: NotFound",
    ]);
  });

  it("lists the kinds there are", () => {
    assert.deepStrictEqual(Interfaces.kinds(interfaces), [
      "class",
      "const",
      "function",
      "type",
    ]);
  });
});
