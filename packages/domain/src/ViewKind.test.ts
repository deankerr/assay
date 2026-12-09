import { assert, describe, it } from "@effect/vitest";

import * as ViewKind from "./ViewKind.ts";

const kind = ViewKind.make({
  description: "Which modules import which.",
  id: "module-dependencies",
  reads: ["package-inventory", "import-graph"],
  title: "Module dependencies",
});

describe("ViewKind.missing", () => {
  it("is empty once a result of every kind the view reads is stored", () => {
    assert.deepStrictEqual(
      ViewKind.missing(kind, ["import-graph", "package-inventory", "other"]),
      []
    );
  });

  it("names each kind the view reads that is not stored", () => {
    assert.deepStrictEqual(ViewKind.missing(kind, ["package-inventory"]), [
      "import-graph",
    ]);
    assert.deepStrictEqual(ViewKind.missing(kind, []), [
      "package-inventory",
      "import-graph",
    ]);
  });
});
