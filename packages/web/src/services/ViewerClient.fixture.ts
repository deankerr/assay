import * as LineCounts from "@module-viewer/domain/LineCounts";
import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import * as ViewerApi from "@module-viewer/domain/ViewerApi";
import { DateTime, Effect, Layer } from "effect";

import * as ViewerClient from "./ViewerClient.ts";

export const revision = "3f2a9c1d5e6b7a8091a2b3c4d5e6f708192a3b4c";

const result = (project: string, kind: string) => ({
  input: revision,
  kind,
  project,
  storedAt: DateTime.makeUnsafe("2026-12-09T14:32:05Z"),
  version: 1,
});

// A project with everything stored, one with a result that only some views
// read, and one that has not been analysed.
export const projects: typeof ViewerApi.Projects.Type = [
  {
    name: "shop",
    results: [
      result("shop", "import-graph"),
      result("shop", "package-inventory"),
    ],
  },
  { name: "docs", results: [result("docs", "package-inventory")] },
  { name: "blog", results: [] },
];

export const lineCounts: typeof ViewerApi.ShownLineCounts.Type = {
  data: {
    lines: 1480,
    packages: [
      {
        directory: "packages/core",
        lines: 1240,
        modules: [
          {
            lines: 1200,
            name: "Order",
            path: "packages/core/src/Order.ts",
            public: true,
            testLines: 300,
          },
          {
            lines: 40,
            name: "Order/pricing",
            path: "packages/core/src/Order/pricing.ts",
            public: false,
            testLines: 0,
          },
        ],
        name: "@shop/core",
        testLines: 300,
      },
      {
        directory: "packages/web",
        lines: 240,
        modules: [
          {
            lines: 240,
            name: "Checkout",
            path: "packages/web/src/Checkout.ts",
            public: true,
            testLines: 60,
          },
        ],
        name: "@shop/web",
        testLines: 60,
      },
    ],
    testLines: 360,
  },
  revision,
};

const order = "packages/core/src/Order.ts";
const pricing = "packages/core/src/Order/pricing.ts";
const tax = "packages/core/src/Order/tax.ts";
const checkout = "packages/web/src/Checkout.ts";

// Checkout imports Order, which imports pricing and tax; those two import
// each other.
export const moduleDependencies: typeof ViewerApi.ShownModuleDependencies.Type =
  {
    data: {
      cycles: [[pricing, tax]],
      dependencies: [
        { from: checkout, names: ["Order"], to: order, typeOnly: false },
        { from: order, names: ["price"], to: pricing, typeOnly: false },
        { from: order, names: ["Tax"], to: tax, typeOnly: true },
        { from: pricing, names: ["rate"], to: tax, typeOnly: false },
        { from: tax, names: ["Price"], to: pricing, typeOnly: true },
      ],
      modules: [
        {
          depth: 2,
          fanIn: 0,
          fanOut: 1,
          lines: 240,
          name: "Checkout",
          package: "@shop/web",
          path: checkout,
        },
        {
          depth: 1,
          fanIn: 1,
          fanOut: 2,
          lines: 1200,
          name: "Order",
          package: "@shop/core",
          path: order,
        },
        {
          depth: 0,
          fanIn: 2,
          fanOut: 1,
          lines: 40,
          name: "Order/pricing",
          package: "@shop/core",
          path: pricing,
        },
        {
          depth: 0,
          fanIn: 2,
          fanOut: 1,
          lines: 25,
          name: "Order/tax",
          package: "@shop/core",
          path: tax,
        },
      ],
    },
    revision,
  };

const unavailable = (view: string) => (project: string) =>
  Effect.fail(
    new ViewerApi.ViewUnavailable({
      project,
      reason: `No import graph is stored for ${project}.`,
      view,
    })
  );

// A `ViewerClient` that answers as a server with nothing stored would,
// except where a test says otherwise.
export const viewer = (
  answers: Partial<ViewerClient.ViewerClient["Service"]> = {}
) =>
  Layer.succeed(
    ViewerClient.ViewerClient,
    ViewerClient.ViewerClient.of({
      listProjects: Effect.succeed([]),
      moduleDependencies: unavailable(ModuleDependencies.kind.id),
      lineCounts: unavailable(LineCounts.kind.id),
      ...answers,
    })
  );
