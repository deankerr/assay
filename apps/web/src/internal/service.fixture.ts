import * as AnalysisPipeline from "@module-viewer/analysis-pipeline";
import * as DataStore from "@module-viewer/data-store";
import * as ProjectActionsHandlers from "@module-viewer/project-actions/ProjectActionsHandlers";
import * as ProjectCatalog from "@module-viewer/project-catalog";
import * as AgentDocs from "@module-viewer/results/AgentDocs";
import * as DependencyDocs from "@module-viewer/results/DependencyDocs";
import * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import * as ServiceControlHandlers from "@module-viewer/service-control/ServiceControlHandlers";
import { ServiceLog } from "@module-viewer/service-control/ServiceLog";
import { TaskBoard } from "@module-viewer/service-control/TaskBoard";
import { Array, DateTime, Effect, Layer, Option } from "effect";
import { TestClock } from "effect/testing";

// The service as the app's tests have it: the real actions, called in the
// test's own process, over results held in memory, projects that are only
// names, and an analysis that reads no checkout.

export const revision = "3f2a9c1d5e6b7a8091a2b3c4d5e6f708192a3b4c";

const order = "packages/core/src/Order.ts";
const orderTest = "packages/core/src/Order.test.ts";
const pricing = "packages/core/src/Order/pricing.ts";
const tax = "packages/core/src/Order/tax.ts";
const checkout = "packages/web/src/Checkout.ts";

const inventory: typeof PackageInventory.PackageInventory.Type = {
  packages: [
    {
      aliases: [],
      directory: "packages/core",
      exports: [{ path: order, subpath: "./Order" }],
      files: [
        { lines: 300, path: orderTest },
        { lines: 1200, path: order },
        { lines: 40, path: pricing },
        { lines: 25, path: tax },
      ],
      name: "@shop/core",
    },
    {
      aliases: [],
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
  form: (typeof ImportGraph.Import.Type)["form"] = "static",
  typeOnly = form === "type"
): typeof ImportGraph.Import.Type => ({
  form,
  from,
  members: [],
  names: [name],
  specifier: to,
  target: { _tag: "File", path: to },
  typeOnly,
});

// A namespace import that reads the given names from its binding.
const reading = (
  from: string,
  to: string,
  members: ReadonlyArray<string>
): typeof ImportGraph.Import.Type => ({
  ...importing(from, to, "*"),
  members,
});

// Checkout imports Order, which imports pricing and tax; those two import
// each other. Order's test reads its error, which nothing else does.
const imports: typeof ImportGraph.ImportGraph.Type = {
  imports: [
    reading(checkout, order, ["Order", "total"]),
    reading(orderTest, order, ["OrderNotFound", "total"]),
    importing(order, pricing, "price"),
    importing(order, tax, "Tax", "type"),
    importing(pricing, tax, "rate"),
    // `import { type Price }`, which still loads pricing: a cycle.
    importing(tax, pricing, "Price", "static", true),
  ],
};

const symbol = (
  name: string,
  kind: typeof ModuleSymbols.Kind.Type,
  span: readonly [line: number, endLine: number],
  options: {
    readonly exported?: boolean;
    readonly origin?: typeof ModuleSymbols.Origin.Type;
  } = {}
): typeof ModuleSymbols.Symbol.Type => ({
  endLine: span[1],
  exportedAs: options.exported === true ? [name] : [],
  kind,
  line: span[0],
  name,
  origin: Option.fromUndefinedOr(options.origin),
});

const call = (callee: string) => ({ _tag: "Call" as const, callee });

// Order exports a schema, an error and a function and keeps two helpers.
// Checkout exports its component and keeps one.
const symbols: typeof ModuleSymbols.ModuleSymbols.Type = {
  modules: [
    {
      path: orderTest,
      symbols: [symbol("sample", "const", [5, 9], { origin: call("make") })],
    },
    {
      path: order,
      symbols: [
        symbol("Order", "const", [10, 24], {
          exported: true,
          origin: call("Schema.Struct"),
        }),
        symbol("OrderNotFound", "class", [26, 30], {
          exported: true,
          origin: call("Schema.TaggedError"),
        }),
        symbol("total", "const", [40, 90], {
          exported: true,
          origin: call("Effect.fn"),
        }),
        symbol("round", "const", [92, 95], { origin: { _tag: "Function" } }),
        symbol("defaults", "const", [97, 101], {
          origin: { _tag: "Object" },
        }),
      ],
    },
    {
      path: pricing,
      symbols: [
        symbol("price", "const", [3, 20], {
          exported: true,
          origin: { _tag: "Function" },
        }),
      ],
    },
    {
      path: tax,
      symbols: [
        symbol("Tax", "interface", [1, 4], { exported: true }),
        symbol("rate", "const", [6, 6], {
          exported: true,
          origin: { _tag: "Reference", name: "Rates.standard" },
        }),
      ],
    },
    {
      path: checkout,
      symbols: [
        symbol("Checkout", "const", [12, 200], {
          exported: true,
          origin: call("Html.component"),
        }),
        symbol("Row", "const", [202, 230], { origin: { _tag: "Function" } }),
      ],
    },
  ],
};

const document = (
  path: string,
  bytes: number,
  references: (typeof AgentDocs.Document.Type)["references"] = []
) => ({ bytes, path, references });

const target = (path: string, bytes: number, files = 1) =>
  Option.some({ bytes, directory: files > 1, files, path });

// An AGENTS.md that imports one file and points at a guide in node_modules,
// a CLAUDE.md further down, and two skills, one reached by a link as well.
export const agentDocs: typeof AgentDocs.AgentDocs.Type = {
  imported: [document("docs/rules.md", 800)],
  links: [
    {
      path: ".claude/skills",
      resolved: Option.some(".agents/skills"),
      target: "../.agents/skills",
    },
  ],
  llms: [],
  memory: [
    document("AGENTS.md", 4000, [
      {
        kind: "import",
        target: target("docs/rules.md", 800),
        written: "docs/rules.md",
      },
      {
        kind: "mention",
        target: target("node_modules/lib/docs", 50_000, 12),
        written: "node_modules/lib/docs/",
      },
      { kind: "import", target: Option.none(), written: "gone.md" },
    ]),
    document("packages/core/CLAUDE.md", 1200),
  ],
  skills: [
    {
      description: Option.some("Cuts a release."),
      directory: ".agents/skills/release",
      files: [
        { bytes: 2000, path: ".agents/skills/release/SKILL.md" },
        { bytes: 6000, path: ".agents/skills/release/references/steps.md" },
      ],
      frontmatterBytes: 60,
      name: "release",
      references: [],
    },
    {
      description: Option.none(),
      directory: ".agents/skills/plain",
      files: [{ bytes: 300, path: ".agents/skills/plain/SKILL.md" }],
      frontmatterBytes: 0,
      name: "plain",
      references: [],
    },
  ],
};

const noDocs: typeof AgentDocs.AgentDocs.Type = {
  imported: [],
  links: [],
  llms: [],
  memory: [],
  skills: [],
};

// Two of forty installed packages ship docs: one named by the project, one
// only by another package.
export const dependencyDocs: typeof DependencyDocs.DependencyDocs.Type = {
  installed: 40,
  packages: [
    {
      direct: false,
      docs: { ...noDocs, memory: [document("CLAUDE.md", 2900)] },
      name: "bun-types",
      version: "1.4.5",
    },
    {
      direct: true,
      docs: {
        ...noDocs,
        memory: [
          document("AGENTS.md", 22_000, [
            {
              kind: "mention",
              target: target("ai-docs", 300_000, 100),
              written: "ai-docs/",
            },
            {
              kind: "mention",
              target: target("ai-docs/a.ts", 1000),
              written: "ai-docs/a.ts",
            },
          ]),
        ],
        skills: [
          {
            description: Option.some("Uses lib."),
            directory: "skills/lib",
            files: [{ bytes: 3000, path: "skills/lib/SKILL.md" }],
            frontmatterBytes: 40,
            name: "lib",
            references: [],
          },
        ],
      },
      name: "lib",
      version: "4.2.0",
    },
  ],
};

// The revision an analysis finds every checkout at.
export const analysedRevision = "9c1d5e6b7a8091a2b3c4d5e6f708192a3b4c3f2a";

// Every project is at `/work/<name>`, and `/work/notes` is no checkout.
const catalog = (names: ReadonlyArray<string>) =>
  ProjectCatalog.ProjectCatalog.layerMemory({
    isCheckout: (root) => root !== "/work/notes",
    projects: Array.map(names, (name) => ({ name, root: `/work/${name}` })),
  });

// `shop` has everything stored and `docs` has a result that only some views
// read, both from the same moment.
const seeded = Layer.effectDiscard(
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;

    yield* TestClock.setTime(Date.parse("2026-12-09T14:32:05Z"));
    yield* store.put(ImportGraph.kind, { project: "shop", revision }, imports);
    yield* store.put(
      PackageInventory.kind,
      { project: "shop", revision },
      inventory
    );
    yield* store.put(
      ModuleSymbols.kind,
      { project: "shop", revision },
      symbols
    );
    yield* store.put(AgentDocs.kind, { project: "shop", revision }, agentDocs);
    yield* store.put(
      DependencyDocs.kind,
      { project: "shop", revision },
      dependencyDocs
    );
    yield* store.put(
      PackageInventory.kind,
      { project: "docs", revision },
      inventory
    );
  })
).pipe(Layer.provideMerge(DataStore.DataStore.layerMemory));

// Stores every result at `analysedRevision`, a second after whatever was
// stored last. The checkout of `docs` cannot be read.
const pipeline = Layer.effect(
  AnalysisPipeline.AnalysisPipeline,
  Effect.gen(function* () {
    const store = yield* DataStore.DataStore;

    return AnalysisPipeline.AnalysisPipeline.of({
      run: Effect.fnUntraced(function* ({ name, root }) {
        if (name === "docs") {
          return yield* new AnalysisPipeline.CheckoutError({
            project: name,
            reason: `${root} is not a git checkout`,
          });
        }

        const address = { project: name, revision: analysedRevision };

        yield* TestClock.adjust("1 second");
        yield* store.put(ImportGraph.kind, address, imports);
        yield* store.put(PackageInventory.kind, address, inventory);
        yield* store.put(ModuleSymbols.kind, address, symbols);
        yield* store.put(AgentDocs.kind, address, agentDocs);
        yield* store.put(DependencyDocs.kind, address, dependencyDocs);

        const report: AnalysisPipeline.RunReport = {
          project: name,
          results: [
            { kind: "package-inventory", outcome: "computed", version: 1 },
            { kind: "import-graph", outcome: "computed", version: 1 },
            { kind: "module-symbols", outcome: "computed", version: 2 },
            { kind: "agent-docs", outcome: "computed", version: 1 },
            { kind: "dependency-docs", outcome: "computed", version: 1 },
          ],
          revision: analysedRevision,
        };

        return report;
      }),
    });
  })
);

// What the service says of itself: a build from a commit, with a newer one
// deployed since it started.
export const build = {
  builtAt: DateTime.makeUnsafe("2026-01-02T03:04:05Z"),
  commit: "abc1234",
  id: "20260102-030405-abc1234",
  uncommitted: false,
};

export const deployed = {
  ...build,
  builtAt: DateTime.makeUnsafe("2026-01-03T03:04:05Z"),
  id: "20260103-030405-def5678",
};

const logged = [
  {
    annotations: { project: "shop" },
    cause: null,
    level: "INFO",
    message: "result stored",
    timestamp: DateTime.makeUnsafe("2026-01-02T03:05:06Z"),
  },
];

// A host that takes being asked to end and carries on.
const host = Layer.succeed(
  ServiceControlHandlers.Host,
  ServiceControlHandlers.Host.of({
    describe: Effect.succeed({
      build,
      home: "/srv/module-viewer/var/main",
      installed: Option.some(deployed),
      pid: 4242,
      port: 4400,
      startedAt: DateTime.makeUnsafe("2026-01-02T03:05:00Z"),
      stopping: false,
    }),
    end: () => Effect.void,
  })
);

// Both of the service's interfaces, over one board of tasks.
const service = (projects: ReadonlyArray<string>) =>
  Layer.mergeAll(
    ProjectActionsHandlers.layerClient.pipe(
      Layer.provide(ProjectActionsHandlers.layer),
      Layer.provide(pipeline),
      Layer.provide(seeded),
      Layer.provide(catalog(projects))
    ),
    ServiceControlHandlers.layerClient.pipe(
      Layer.provide(ServiceControlHandlers.layer),
      Layer.provide(ServiceLog.layerMemory(logged)),
      Layer.provide(host)
    )
  ).pipe(Layer.provide(TaskBoard.layer));

// A service with `shop`, `docs` and `blog`, the last of which has
// not been analysed.
export const served = service(["shop", "docs", "blog"]);

// A service with no projects.
export const withoutProjects = service([]);
