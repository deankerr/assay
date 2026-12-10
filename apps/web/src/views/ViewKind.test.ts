import { assert, describe, it } from "@effect/vitest";
import type * as ResultEntry from "@module-viewer/domain/ResultEntry";
import { DateTime, Result } from "effect";

import * as ViewKind from "./ViewKind.ts";

const inventory = { id: "package-inventory", version: 1 };
const imports = { id: "import-graph", version: 2 };

const view = ViewKind.make({
  description: "Which modules import which.",
  id: "module-dependencies",
  reads: [inventory, imports],
  title: "Module dependencies",
});

const stored = (
  kind: { readonly id: string; readonly version: number },
  revision: string,
  minute: number
): typeof ResultEntry.ResultEntry.Type => ({
  kind: kind.id,
  project: "shop",
  revision,
  storedAt: DateTime.makeUnsafe(Date.UTC(2026, 11, 9, 14, minute)),
  version: kind.version,
});

describe("ViewKind.available", () => {
  it("is the revision everything the view reads is stored for", () => {
    assert.deepStrictEqual(
      ViewKind.available(view, [
        stored(inventory, "r1", 0),
        stored(imports, "r1", 1),
      ]),
      Result.succeed("r1")
    );
  });

  it("is the newest of those revisions", () => {
    assert.deepStrictEqual(
      ViewKind.available(view, [
        stored(inventory, "r1", 0),
        stored(imports, "r1", 1),
        stored(inventory, "r2", 2),
        stored(imports, "r2", 3),
      ]),
      Result.succeed("r2")
    );
  });

  it("stays at an older revision while a newer one is incomplete", () => {
    assert.deepStrictEqual(
      ViewKind.available(view, [
        stored(inventory, "r1", 0),
        stored(imports, "r1", 1),
        stored(inventory, "r2", 2),
      ]),
      Result.succeed("r1")
    );
  });

  it("names what the newest revision lacks when no revision has it all", () => {
    assert.deepStrictEqual(
      ViewKind.available(view, [
        stored(inventory, "r1", 0),
        stored(imports, "r2", 1),
      ]),
      Result.fail([inventory])
    );
  });

  it("does not count a result of another version of a kind", () => {
    assert.deepStrictEqual(
      ViewKind.available(view, [
        stored(inventory, "r1", 0),
        stored({ ...imports, version: 1 }, "r1", 1),
      ]),
      Result.fail([imports])
    );
  });

  it("names every kind the view reads when nothing is stored", () => {
    assert.deepStrictEqual(
      ViewKind.available(view, []),
      Result.fail([inventory, imports])
    );
  });
});
