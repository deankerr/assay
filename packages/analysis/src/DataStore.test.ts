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
        const address = { input: "abc123+0f0f", project: "team/app" };

        yield* data.put(tally, address, { countedAt, total: 3 });

        assert.deepStrictEqual(
          yield* data.get(tally, address),
          Option.some({ countedAt, total: 3 })
        );
        assert.deepStrictEqual(
          yield* Effect.all([
            data.get(tally, { ...address, input: "abc123" }),
            data.get(tally, { ...address, project: "team" }),
            data.get(tallyNext, address),
            data.get(other, address),
            data.get(tallyChanged, address),
            data.latest(tallyChanged, address.project),
          ]),
          Array.makeBy(6, () => Option.none())
        );
      })
    );

    it.effect("orders what is stored for a project by when it was put", () =>
      Effect.gen(function* () {
        const data = yield* DataStore.DataStore;

        const put = (input: string, total: number) =>
          data
            .put(tally, { input, project: "app" }, { countedAt, total })
            .pipe(Effect.andThen(TestClock.adjust("1 second")));

        yield* put("first", 1);
        yield* data.put(
          other,
          { input: "first", project: "app" },
          { name: "" }
        );
        yield* TestClock.adjust("1 second");
        yield* put("second", 2);
        // Stored again, so it is the newest.
        yield* put("first", 3);
        yield* data.put(
          tally,
          { input: "apart", project: "elsewhere" },
          {
            countedAt,
            total: 9,
          }
        );

        const latest = yield* data.latest(tally, "app");
        const entries = yield* data.entries("app");

        assert.deepStrictEqual(
          Option.map(latest, ({ entry, value }) => [entry.input, value.total]),
          Option.some(["first", 3])
        );
        assert.deepStrictEqual(
          Array.map(entries, (entry) => ({
            ...entry,
            storedAt: DateTime.toEpochMillis(entry.storedAt),
          })),
          [
            {
              input: "first",
              kind: "tally",
              project: "app",
              storedAt: 3000,
              version: 1,
            },
            {
              input: "second",
              kind: "tally",
              project: "app",
              storedAt: 2000,
              version: 1,
            },
            {
              input: "first",
              kind: "other",
              project: "app",
              storedAt: 1000,
              version: 1,
            },
          ]
        );
        assert.deepStrictEqual(yield* data.entries("empty"), []);
        assert.deepStrictEqual(
          yield* data.latest(tally, "empty"),
          Option.none()
        );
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
      const address = { input: "abc123+0f0f", project: "team/app" };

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
            data.latest(tally, address.project),
            data.entries(address.project),
          ]),
          stored: text,
        };
      }).pipe(Effect.provide(DataStore.DataStore.layerFiles({ directory })));

      assert.strictEqual(
        stored,
        `{
  "entry": {
    "input": "abc123+0f0f",
    "kind": "tally",
    "project": "team/app",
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
      assert.deepStrictEqual(afterDamage, [Option.none(), Option.none(), []]);
    })
  );
});
