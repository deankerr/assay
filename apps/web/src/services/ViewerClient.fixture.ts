import * as ResultKind from "@module-viewer/domain/ResultKind";
import * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import * as ViewerApi from "@module-viewer/viewer-api";
import { Array, DateTime, Effect, Layer, Option, Ref, Schema } from "effect";

import * as ViewerClient from "./ViewerClient.ts";

export const revision = "3f2a9c1d5e6b7a8091a2b3c4d5e6f708192a3b4c";

const order = "packages/core/src/Order.ts";
const pricing = "packages/core/src/Order/pricing.ts";
const tax = "packages/core/src/Order/tax.ts";
const checkout = "packages/web/src/Checkout.ts";

const inventory: typeof PackageInventory.PackageInventory.Type = {
  packages: [
    {
      directory: "packages/core",
      exports: [{ path: order, subpath: "./Order" }],
      files: [
        { lines: 300, path: "packages/core/src/Order.test.ts" },
        { lines: 1200, path: order },
        { lines: 40, path: pricing },
        { lines: 25, path: tax },
      ],
      name: "@shop/core",
    },
    {
      directory: "packages/web",
      exports: [{ path: checkout, subpath: "./Checkout" }],
      files: [
        { lines: 60, path: "packages/web/src/Checkout.test.ts" },
        { lines: 240, path: checkout },
      ],
      name: "@shop/web",
    },
  ],
};

const importing = (
  from: string,
  to: string,
  name: string,
  typeOnly = false
): typeof ImportGraph.Import.Type => ({
  from,
  names: [name],
  specifier: to,
  target: { _tag: "File", path: to },
  typeOnly,
});

// Checkout imports Order, which imports pricing and tax; those two import
// each other.
const imports: typeof ImportGraph.ImportGraph.Type = {
  imports: [
    importing(checkout, order, "Order"),
    importing(order, pricing, "price"),
    importing(order, tax, "Tax", true),
    importing(pricing, tax, "rate"),
    importing(tax, pricing, "Price", true),
  ],
};

// One result as the server holds it: what lists it, and the JSON it is
// stored as.
const stored = <A, I>(
  kind: ResultKind.ResultKind<A, I>,
  value: A,
  address: { readonly project: string; readonly revision: string },
  storedAt = "2026-12-09T14:32:05Z"
) => ({
  entry: {
    kind: kind.id,
    project: address.project,
    revision: address.revision,
    storedAt: DateTime.makeUnsafe(storedAt),
    version: kind.version,
  },
  json: Effect.orDie(Schema.encodeEffect(ResultKind.json(kind))(value)),
});

type Stored = ReturnType<typeof stored>;

// `shop` has everything stored, `docs` has a result that only some views
// read, and `blog` has not been analysed.
const names = ["shop", "docs", "blog"];

const results: ReadonlyArray<Stored> = [
  stored(ImportGraph.kind, imports, { project: "shop", revision }),
  stored(PackageInventory.kind, inventory, { project: "shop", revision }),
  stored(PackageInventory.kind, inventory, { project: "docs", revision }),
];

const projectsOf = (
  held: ReadonlyArray<Stored>
): typeof ViewerApi.Projects.Type =>
  Array.map(names, (name) => ({
    name,
    results: Array.map(
      Array.filter(held, ({ entry }) => entry.project === name),
      ({ entry }) => entry
    ),
  }));

export const projects = projectsOf(results);

// A `ViewerClient` that answers as a server with no project configured
// would, except where a test says otherwise.
export const viewer = (
  answers: Partial<ViewerClient.ViewerClient["Service"]> = {}
) =>
  Layer.succeed(
    ViewerClient.ViewerClient,
    ViewerClient.ViewerClient.of({
      analyze: (project) =>
        Effect.fail(new ViewerApi.ProjectUnknown({ project })),
      deleteRevision: () => Effect.void,
      listProjects: Effect.succeed([]),
      readResult: () => Effect.succeedNone,
      ...answers,
    })
  );

// The revision an analysis by `analysed` finds every checkout at.
export const analysedRevision = "9c1d5e6b7a8091a2b3c4d5e6f708192a3b4c3f2a";

// A `ViewerClient` that answers as a server with `projects` configured and
// their results stored, and that holds what is analysed and deleted since.
// The checkout of `docs` cannot be read.
export const analysed = Layer.effect(
  ViewerClient.ViewerClient,
  Effect.gen(function* () {
    const held = yield* Ref.make(results);

    return ViewerClient.ViewerClient.of({
      analyze: Effect.fnUntraced(function* (project) {
        if (!Array.contains(names, project)) {
          return yield* new ViewerApi.ProjectUnknown({ project });
        }

        if (project === "docs") {
          return yield* new ViewerApi.AnalysisFailed({
            project,
            reason: "/work/docs is not a git checkout",
          });
        }

        const address = { project, revision: analysedRevision };
        const at = "2026-12-10T09:00:00Z";

        yield* Ref.update(held, (before) => [
          stored(ImportGraph.kind, imports, address, at),
          stored(PackageInventory.kind, inventory, address, at),
          ...before,
        ]);

        return {
          project,
          results: [
            { kind: "package-inventory", outcome: "computed", version: 1 },
            { kind: "import-graph", outcome: "computed", version: 1 },
          ],
          revision: analysedRevision,
        };
      }),
      deleteRevision: (request) =>
        Ref.update(
          held,
          Array.filter(
            ({ entry }) =>
              entry.project !== request.project ||
              entry.revision !== request.revision
          )
        ),
      listProjects: Effect.map(Ref.get(held), projectsOf),
      readResult: (request) =>
        Effect.flatMap(Ref.get(held), (current) =>
          Option.match(
            Array.findFirst(
              current,
              ({ entry }) =>
                entry.kind === request.kind &&
                entry.project === request.project &&
                entry.revision === request.revision &&
                entry.version === request.version
            ),
            {
              onNone: () => Effect.succeedNone,
              onSome: ({ json }) => Effect.asSome(json),
            }
          )
        ),
    });
  })
);
