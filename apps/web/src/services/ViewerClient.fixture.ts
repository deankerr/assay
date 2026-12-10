import * as ResultKind from "@module-viewer/domain/ResultKind";
import * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import type * as ViewerApi from "@module-viewer/viewer-api";
import { Array, DateTime, Effect, Layer, Option, Schema } from "effect";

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
  project: string,
  kind: ResultKind.ResultKind<A, I>,
  value: A
) => ({
  entry: {
    kind: kind.id,
    project,
    revision,
    storedAt: DateTime.makeUnsafe("2026-12-09T14:32:05Z"),
    version: kind.version,
  },
  json: Effect.orDie(Schema.encodeEffect(ResultKind.json(kind))(value)),
});

// `shop` has everything stored, `docs` has a result that only some views
// read, and `blog` has not been analysed.
const results = [
  stored("shop", ImportGraph.kind, imports),
  stored("shop", PackageInventory.kind, inventory),
  stored("docs", PackageInventory.kind, inventory),
];

export const projects: typeof ViewerApi.Projects.Type = Array.map(
  ["shop", "docs", "blog"],
  (name) => ({
    name,
    results: Array.map(
      Array.filter(results, ({ entry }) => entry.project === name),
      ({ entry }) => entry
    ),
  })
);

// A `ViewerClient` that answers as a server with no project configured
// would, except where a test says otherwise.
export const viewer = (
  answers: Partial<ViewerClient.ViewerClient["Service"]> = {}
) =>
  Layer.succeed(
    ViewerClient.ViewerClient,
    ViewerClient.ViewerClient.of({
      listProjects: Effect.succeed([]),
      readResult: () => Effect.succeedNone,
      ...answers,
    })
  );

// A `ViewerClient` that answers as a server with `projects` configured and
// their results stored.
export const analysed = viewer({
  listProjects: Effect.succeed(projects),
  readResult: (request) =>
    Option.match(
      Array.findFirst(
        results,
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
    ),
});
