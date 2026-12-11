import { BunServices } from "@effect/platform-bun";
import { assert, layer } from "@effect/vitest";
import * as ResultKind from "@module-viewer/domain/ResultKind";
import {
  Array,
  DateTime,
  Effect,
  FileSystem,
  Layer,
  Option,
  Path,
  Schema,
} from "effect";
import { TestClock } from "effect/testing";

import * as DataStore from "./DataStore.ts";

const Tally = Schema.Struct({
  countedAt: Schema.DateTimeUtcFromString,
  total: Schema.Int,
});

const tally = ResultKind.make({ id: "tally", schema: Tally, version: 1 });
const tallyNext = ResultKind.make({ ...tally, version: 2 });

// The same id and version as `tally`, after its Schema changed.
const tallyChanged = ResultKind.make({
  ...tally,
  schema: Schema.Struct({ total: Schema.String }),
});

const other = ResultKind.make({
  id: "other",
  schema: Schema.Struct({ name: Schema.String }),
  version: 1,
});

const countedAt = DateTime.makeUnsafe("2026-01-02T03:04:05Z");

const layerTemporaryFiles = Layer.unwrap(
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;

    return DataStore.DataStore.layerFiles({
      directory: yield* fs.makeTempDirectoryScoped(),
    });
  })
).pipe(Layer.provide(BunServices.layer));

// Both layers keep the same promises, so both run the same tests.
const describeStore = <E>(
  name: string,
  store: Layer.Layer<DataStore.DataStore, E>
) => {
  layer(store, { buildPerTest: true })(name, (it) => {
    it.effect("returns a result at the address it was put", () =>
      Effect.gen(function* () {
        const data = yield* DataStore.DataStore;
        const address = { project: "team/app", revision: "abc123+0f0f" };

        yield* data.put(tally, address, { countedAt, total: 3 });

        assert.deepStrictEqual(
          yield* data.get(tally, address),
          Option.some({ countedAt, total: 3 })
        );
        assert.deepStrictEqual(
          yield* Effect.all([
            data.get(tally, { ...address, revision: "abc123" }),
            data.get(tally, { ...address, project: "team" }),
            data.get(tallyNext, address),
            data.get(other, address),
            data.get(tallyChanged, address),
          ]),
          Array.makeBy(5, () => Option.none())
        );
      })
    );

    it.effect("orders what is stored for a project by when it was put", () =>
      Effect.gen(function* () {
        const data = yield* DataStore.DataStore;

        const put = (revision: string, total: number) =>
          data
            .put(tally, { project: "app", revision }, { countedAt, total })
            .pipe(Effect.andThen(TestClock.adjust("1 second")));

        yield* put("first", 1);
        yield* data.put(
          other,
          { project: "app", revision: "first" },
          { name: "" }
        );
        yield* TestClock.adjust("1 second");
        yield* put("second", 2);
        // Stored again, so it is the newest.
        yield* put("first", 3);
        yield* data.put(
          tally,
          { project: "elsewhere", revision: "apart" },
          {
            countedAt,
            total: 9,
          }
        );

        const entries = yield* data.entries("app");

        assert.deepStrictEqual(
          yield* data.get(tally, { project: "app", revision: "first" }),
          Option.some({ countedAt, total: 3 })
        );
        assert.deepStrictEqual(
          Array.map(entries, (entry) => ({
            ...entry,
            storedAt: DateTime.toEpochMillis(entry.storedAt),
          })),
          [
            {
              kind: "tally",
              project: "app",
              revision: "first",
              storedAt: 3000,
              version: 1,
            },
            {
              kind: "tally",
              project: "app",
              revision: "second",
              storedAt: 2000,
              version: 1,
            },
            {
              kind: "other",
              project: "app",
              revision: "first",
              storedAt: 1000,
              version: 1,
            },
          ]
        );
        assert.deepStrictEqual(yield* data.entries("empty"), []);
      })
    );

    it.effect("removes every result of a revision and nothing else", () =>
      Effect.gen(function* () {
        const data = yield* DataStore.DataStore;
        const old = { project: "app", revision: "old" };
        const kept = { project: "app", revision: "kept" };
        const elsewhere = { project: "elsewhere", revision: "old" };

        yield* data.put(tally, old, { countedAt, total: 1 });
        yield* data.put(tallyNext, old, { countedAt, total: 2 });
        yield* data.put(other, old, { name: "" });
        yield* data.put(tally, kept, { countedAt, total: 3 });
        yield* data.put(tally, elsewhere, { countedAt, total: 4 });

        yield* data.remove(old);
        // Removing what is not stored is not an error.
        yield* data.remove(old);
        yield* data.remove({ project: "empty", revision: "old" });

        assert.deepStrictEqual(yield* data.get(tally, old), Option.none());
        assert.deepStrictEqual(
          Array.map(yield* data.entries("app"), (entry) => entry.revision),
          ["kept"]
        );
        assert.deepStrictEqual(
          Array.map(
            yield* data.entries("elsewhere"),
            (entry) => entry.revision
          ),
          ["old"]
        );
      })
    );

    it.effect("clears everything of a project and nothing else", () =>
      Effect.gen(function* () {
        const data = yield* DataStore.DataStore;

        yield* data.put(
          tally,
          { project: "app", revision: "old" },
          { countedAt, total: 1 }
        );
        yield* data.put(
          tallyNext,
          { project: "app", revision: "new" },
          { countedAt, total: 2 }
        );
        yield* data.put(
          tally,
          { project: "app2", revision: "old" },
          { countedAt, total: 3 }
        );

        yield* data.clear("app");
        // Clearing what has nothing stored is not an error.
        yield* data.clear("app");

        assert.deepStrictEqual(yield* data.entries("app"), []);
        assert.strictEqual((yield* data.entries("app2")).length, 1);
      })
    );
  });
};

describeStore("DataStore.layerMemory", DataStore.DataStore.layerMemory);

describeStore("DataStore.layerFiles", layerTemporaryFiles);

layer(BunServices.layer)("DataStore.layerFiles on disk", (it) => {
  it.effect("keeps each result as a JSON file an agent can read", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const paths = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped();
      const address = { project: "team/app", revision: "abc123+0f0f" };

      const versionDirectory = paths.join(
        directory,
        "results/team%2fapp/tally/v1"
      );

      const file = paths.join(versionDirectory, "abc123+0f0f.json");

      const { afterDamage, stored } = yield* Effect.gen(function* () {
        const data = yield* DataStore.DataStore;

        yield* data.put(tally, address, { countedAt, total: 3 });
        const text = yield* fs.readFileString(file);
        yield* fs.writeFileString(file, `{ "entry": `);

        return {
          afterDamage: yield* Effect.all([
            data.get(tally, address),
            data.entries(address.project),
          ]),
          stored: text,
        };
      }).pipe(Effect.provide(DataStore.DataStore.layerFiles({ directory })));

      assert.strictEqual(
        stored,
        `{
  "entry": {
    "kind": "tally",
    "project": "team/app",
    "revision": "abc123+0f0f",
    "storedAt": "1970-01-01T00:00:00.000Z",
    "version": 1
  },
  "value": {
    "countedAt": "2026-01-02T03:04:05.000Z",
    "total": 3
  }
}
`
      );
      // Nothing is left behind by the write.
      assert.deepStrictEqual(yield* fs.readDirectory(versionDirectory), [
        "abc123+0f0f.json",
      ]);
      assert.deepStrictEqual(afterDamage, [Option.none(), []]);
    })
  );
});
