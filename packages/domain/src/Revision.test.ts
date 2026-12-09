import { assert, describe, it } from "@effect/vitest";

import * as Revision from "./Revision.ts";

const commit = "3f2a9c1d5e6b7a8091a2b3c4d5e6f708192a3b4c";
const contentHash = "9b74c9897bac770ffc029102a200c5de";

describe("Revision.short", () => {
  it("shortens the commit of a clean checkout", () => {
    assert.strictEqual(Revision.short(Revision.clean(commit)), "3f2a9c1");
  });

  it("keeps a dirty checkout apart from its commit", () => {
    const revision = Revision.dirty(commit, contentHash);

    assert.strictEqual(revision, `${commit}+9b74c9897bac`);
    assert.strictEqual(Revision.short(revision), "3f2a9c1+9b74c98");
  });
});
