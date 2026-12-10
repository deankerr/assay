import * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Effect, HashMap, Layer, Option, Schema, pipe } from "effect";
import { Component, Head, Query, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";

import { count, plural } from "../components/format.ts";
import * as PackagePalette from "../components/PackagePalette.ts";
import { ViewFrame } from "../components/ViewFrame.ts";
import { StoredTag } from "../queries/StoredTag.ts";
import * as ViewData from "../queries/ViewData.ts";
import * as ViewerClient from "../services/ViewerClient.ts";
import * as Dependencies from "./ModuleDependencies/Dependencies.ts";
import * as GraphLayout from "./ModuleDependencies/GraphLayout.ts";
import * as ViewKind from "./ViewKind.ts";

import "./ModuleDependencies.css";

export const kind = ViewKind.make({
  description:
    "Which modules import which, in columns by depth, with import cycles marked.",
  id: "module-dependencies",
  reads: [PackageInventory.kind, ImportGraph.kind],
  title: "Module dependencies",
});

// The dependencies of a project, derived from its package inventory and its
// import graph at the same revision.
export class Data extends Query.Service<Data>()("web/ModuleDependencies", {
  args: { project: Schema.String },
  error: ViewData.Failure,
  staleTime: "10 seconds",
  success: ViewData.of(Dependencies.Dependencies),
  tags: [StoredTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const load = yield* ViewData.loader(kind);

      return ({ project }) =>
        load(project, (read) =>
          Effect.zipWith(
            read(PackageInventory.kind),
            read(ImportGraph.kind),
            Dependencies.derive
          )
        );
    })
  );
}

type Graph = typeof Dependencies.Dependencies.Type;

type Module = typeof Dependencies.Module.Type;

const ModuleDependenciesPageMessage = UiSchema.TaggedEnum({
  HoveredModule: { path: Schema.String },
  // A click on a module, or Enter or Space while it has the focus.
  PickedModule: { path: Schema.String },
  // A click on the clear button or on the drawing behind the modules, or
  // Escape.
  RequestedClear: {},
  UnhoveredModule: { path: Schema.String },
});

type Message = typeof ModuleDependenciesPageMessage.Type;

// How a module stands to the traced one: it is the traced module, the traced
// module imports it, or it imports the traced module.
type Relation = "traced" | "dependency" | "dependent";

const edgesAt = (
  edges: HashMap.HashMap<string, ReadonlyArray<GraphLayout.Edge>>,
  path: string
): ReadonlyArray<GraphLayout.Edge> =>
  Option.getOrElse(HashMap.get(edges, path), () => []);

// The traced module's edges, and the relation of each module they reach.
const trace = (layout: GraphLayout.GraphLayout, traced: string) => {
  const dependencies = edgesAt(layout.dependencies, traced);
  const dependents = edgesAt(layout.dependents, traced);

  return {
    dependencies,
    dependents,
    relationOf: HashMap.fromIterable<string, Relation>([
      ...Array.map(
        dependents,
        (edge) => [edge.dependency.from, "dependent"] as const
      ),
      ...Array.map(
        dependencies,
        (edge) => [edge.dependency.to, "dependency"] as const
      ),
      [traced, "traced"],
    ]),
  };
};

const EdgePath = (
  h: Html.H<Message>,
  edge: GraphLayout.Edge,
  relation?: Relation
) =>
  h.path
    .key(`${edge.dependency.from}>${edge.dependency.to}`)
    .class("graph-edge")
    .attrs({
      d: edge.path,
      "data-relation": relation,
      "data-type-only": edge.dependency.typeOnly ? "" : undefined,
    });

// The curves are drawn in the layout's grid and stretched over the drawing,
// which is the only place a character and a row have a size.
const Edges = (
  h: Html.H<Message>,
  layout: GraphLayout.GraphLayout,
  edges: ReadonlyArray<{
    readonly edge: GraphLayout.Edge;
    readonly relation?: Relation;
  }>
) =>
  h.svg
    .attrs({
      "aria-hidden": "true",
      preserveAspectRatio: "none",
      viewBox: `0 0 ${layout.width} ${layout.height}`,
    })
    .children(
      Array.map(edges, ({ edge, relation }) => EdgePath(h, edge, relation))
    );

const AllEdges = (h: Html.H<Message>, layout: GraphLayout.GraphLayout) =>
  Edges(
    h,
    layout,
    Array.map(layout.edges, (edge) => ({ edge }))
  ).class("graph-edges");

const describe = (module: Module, cyclic: boolean): string =>
  Array.join(
    [
      `${module.name} in ${module.package}`,
      plural(module.lines, "line", "lines"),
      `imports ${count(module.fanOut)}`,
      `imported by ${count(module.fanIn)}`,
      ...(cyclic ? ["in a cycle"] : []),
    ],
    ", "
  );

// A module is a button that is pressed while it is selected. The pointer
// reports only a mouse or a pen, since a finger has nothing to hover with.
const NodeMark = (
  h: Html.H<Message>,
  node: GraphLayout.Node,
  category: string,
  relation: Relation | undefined,
  selected: boolean
) => {
  const { path } = node.module;

  return h.g
    .key(path)
    .class("graph-node")
    .attrs({
      "aria-label": describe(node.module, node.cyclic),
      "aria-pressed": selected ? "true" : "false",
      "data-category": category,
      "data-cyclic": node.cyclic ? "" : undefined,
      "data-relation": relation,
      "data-selected": selected ? "" : undefined,
      role: "button",
      tabindex: "0",
    })
    .style({
      "--width": `${node.width}`,
      "--x": `${node.x}`,
      "--y": `${node.y}`,
    })
    .on("pointerenter", ({ pointerType }) =>
      pointerType === "touch"
        ? undefined
        : ModuleDependenciesPageMessage.HoveredModule({ path })
    )
    .on("pointerleave", ModuleDependenciesPageMessage.UnhoveredModule({ path }))
    .on("click", ModuleDependenciesPageMessage.PickedModule({ path }))
    .on(
      "keydown",
      ({ key }) =>
        key === "Enter" || key === " "
          ? ModuleDependenciesPageMessage.PickedModule({ path })
          : undefined,
      { preventDefault: true }
    )
    .children(
      h.rect.class("graph-node-hit"),
      h.rect.class("graph-node-box"),
      h.rect.class("graph-node-mark"),
      h.svgText.class("graph-node-name").children(node.module.name),
      node.cyclic && h.svgText.class("graph-node-cycle").children("↻")
    );
};

// The module that is traced, and whether a click chose it. A selected module
// stays traced whatever the pointer is over, so the drawing holds still while
// it is read. Only with nothing selected does pointing at a module trace it.
const traced = (model: {
  readonly hovered: string | null;
  readonly selected: string | null;
}) => ({
  path: model.selected ?? model.hovered,
  selected: model.selected !== null,
});

type Traced = ReturnType<typeof traced>;

const Drawing = (
  h: Html.H<Message>,
  graph: Graph,
  palette: ReadonlyArray<string>,
  { path, selected }: Traced
) => {
  const layout = GraphLayout.of(graph);
  const related = path === null ? undefined : trace(layout, path);

  return h.svg
    .class("graph")
    .attrs({
      "aria-label": "Modules in columns by depth, with a curve for each import",
      "data-traced": related === undefined ? undefined : "",
      role: "group",
    })
    .style({
      "--columns": `${layout.width}`,
      "--rows": `${layout.height}`,
    })
    .children(
      h.rect
        .class("graph-ground")
        .on("click", ModuleDependenciesPageMessage.RequestedClear()),
      Array.map(layout.columns, (column) =>
        h.svgText
          .key(`depth:${column.depth}`)
          .class("graph-depth")
          .style({ "--x": `${column.x}` })
          .children(`depth ${column.depth}`)
      ),
      h.lazy(AllEdges, layout),
      related !== undefined &&
        Edges(h, layout, [
          ...Array.map(related.dependents, (edge) => ({
            edge,
            relation: "dependent" as const,
          })),
          ...Array.map(related.dependencies, (edge) => ({
            edge,
            relation: "dependency" as const,
          })),
        ]).class("graph-edges"),
      Array.map(layout.nodes, (node) =>
        h.lazy(
          NodeMark,
          node,
          PackagePalette.category(palette, node.module.package),
          related === undefined
            ? undefined
            : Option.getOrUndefined(
                HashMap.get(related.relationOf, node.module.path)
              ),
          selected && node.module.path === path
        )
      )
    );
};

const cycleOf = (graph: Graph, path: string): ReadonlyArray<string> => {
  const names = HashMap.fromIterable(
    Array.map(graph.modules, (module) => [module.path, module.name] as const)
  );

  return pipe(
    Array.findFirst(graph.cycles, Array.contains(path)),
    Option.getOrElse((): ReadonlyArray<string> => []),
    Array.filter((other) => other !== path),
    Array.map((other) =>
      Option.getOrElse(HashMap.get(names, other), () => other)
    )
  );
};

const hint =
  "Point at a module to see what it imports and what imports it. Click it to keep it selected.";

// One line that always has the same height, so tracing a module moves
// nothing else on the page.
const Details = (
  h: Html.H<Message>,
  graph: Graph,
  palette: ReadonlyArray<string>,
  { path, selected }: Traced
) =>
  h.p.class("graph-details").children(
    pipe(
      Array.findFirst(graph.modules, (module) => module.path === path),
      Option.match({
        onNone: () => [h.span.class("graph-hint").children(hint)],
        onSome: (module) => {
          const cycle = cycleOf(graph, module.path);
          const category = PackagePalette.category(palette, module.package);

          return [
            h.span
              .class("graph-details-name")
              .attr("data-category", category)
              .children(
                PackagePalette.Swatch(h, category),
                h.strong(module.name)
              ),
            h.span(module.package),
            h.span(plural(module.lines, "line", "lines")),
            h.span
              .attr("data-relation", "dependency")
              .children(`imports ${count(module.fanOut)}`),
            h.span
              .attr("data-relation", "dependent")
              .children(`imported by ${count(module.fanIn)}`),
            Array.isReadonlyArrayNonEmpty(cycle) &&
              h.span
                .attr("data-cyclic", "")
                .children(`↻ in a cycle with ${Array.join(cycle, ", ")}`),
            selected
              ? h.button
                  .class("graph-clear")
                  .attrs({ title: "Escape", type: "button" })
                  .on("click", ModuleDependenciesPageMessage.RequestedClear())
                  .children("Clear selection")
              : h.span
                  .class("graph-hint", "graph-details-end")
                  .children("Click to keep it selected"),
          ];
        },
      })
    )
  );

const Legend = (h: Html.H<Message>, palette: ReadonlyArray<string>) =>
  h.ul
    .class("graph-legend")
    .attr("aria-label", "Legend")
    .children(
      Array.map(palette, (name) =>
        h.li
          .key(`package:${name}`)
          .attr("data-category", PackagePalette.category(palette, name))
          .children(
            PackagePalette.Swatch(h, PackagePalette.category(palette, name)),
            name
          )
      ),
      h.li
        .key("import")
        .children(h.span.class("graph-legend-line"), "imports, right to left"),
      h.li
        .key("type-only")
        .children(
          h.span.class("graph-legend-line").attr("data-type-only", ""),
          "type-only import"
        ),
      h.li.key("cycle").attr("data-cyclic", "").children("↻ in a cycle")
    );

const summary = (graph: Graph): ReadonlyArray<string> => [
  plural(graph.modules.length, "module", "modules"),
  plural(graph.dependencies.length, "dependency", "dependencies"),
  plural(graph.cycles.length, "cycle", "cycles"),
];

export const PageNoDeps = Html.component({
  message: ModuleDependenciesPageMessage,
  model: Schema.Struct({
    hovered: Schema.NullOr(Schema.String),
    selected: Schema.NullOr(Schema.String),
  }),
  name: "ModuleDependenciesPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: {
    dependencies: {
      args: ({ props }) => ({ project: props.project }),
      query: Data,
    },
  },
}).make({
  head: ({ props }) => [Head.title(`${kind.title} · ${props.project}`)],
  init: () => ({ hovered: null, selected: null }),
  subscriptions: ({ model }) => [
    HtmlSubscription.keySequences(
      model.selected === null
        ? []
        : [
            {
              key: "Escape",
              message: ModuleDependenciesPageMessage.RequestedClear(),
            },
          ]
    ),
  ],
  update: {
    HoveredModule: ($, { path }) => $.evolve({ hovered: () => path }),
    // Picking the selected module again clears the selection.
    PickedModule: ($, { path }) =>
      $.evolve({ selected: (selected) => (selected === path ? null : path) }),
    RequestedClear: ($) => $.evolve({ selected: () => null }),
    // A module is left only if it is still the one hovered: the pointer can
    // reach the next module before it is reported to have left the last.
    UnhoveredModule: ($, { path }) =>
      $.evolve({ hovered: (hovered) => (hovered === path ? null : hovered) }),
  },
  view: (h, model) => {
    const tracing = traced(model);

    return ViewFrame(h, {
      content: (graph: Graph) => {
        const palette = PackagePalette.make(
          Array.map(graph.modules, (module) => module.package)
        );

        return [
          Legend(h, palette),
          Details(h, graph, palette, tracing),
          h.div
            .class("graph-scroll")
            .children(Drawing(h, graph, palette, tracing)),
        ];
      },
      kind,
      project: h.props.project,
      shown: h.queries.dependencies,
      summary,
      wide: true,
    });
  },
});

export const Page = PageNoDeps.pipe(
  Component.provide(Data.layer.pipe(Layer.provide(ViewerClient.layerHttp)))
);
