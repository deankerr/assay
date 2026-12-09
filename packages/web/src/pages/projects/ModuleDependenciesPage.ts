import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import { Array, HashMap, Layer, Option, Schema, pipe } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { count, plural } from "../../components/format.ts";
import { Failure, Loading } from "../../components/Notice.ts";
import * as PackagePalette from "../../components/PackagePalette.ts";
import { PageHeader } from "../../components/PageHeader.ts";
import { GetModuleDependencies } from "../../queries/GetModuleDependencies.ts";
import * as ViewerClient from "../../services/ViewerClient.ts";
import * as GraphLayout from "./ModuleDependenciesPage/GraphLayout.ts";

import "./ModuleDependenciesPage.css";

type Graph = typeof ModuleDependencies.ModuleDependencies.Type;

type Module = typeof ModuleDependencies.Module.Type;

const ModuleDependenciesPageMessage = UiSchema.TaggedEnum({
  BlurredModule: { path: Schema.String },
  FocusedModule: { path: Schema.String },
  HoveredModule: { path: Schema.String },
  UnhoveredModule: { path: Schema.String },
});

type Message = typeof ModuleDependenciesPageMessage.Type;

// How a module stands to the one the pointer or the focus is on.
type Relation = "active" | "imported" | "importing";

const edgesAt = (
  edges: HashMap.HashMap<string, ReadonlyArray<GraphLayout.Edge>>,
  path: string
): ReadonlyArray<GraphLayout.Edge> =>
  Option.getOrElse(HashMap.get(edges, path), () => []);

const relations = (layout: GraphLayout.GraphLayout, active: string) => {
  const imported = edgesAt(layout.imported, active);
  const importing = edgesAt(layout.importing, active);

  return {
    imported,
    importing,
    of: HashMap.fromIterable<string, Relation>([
      ...Array.map(
        importing,
        (edge) => [edge.dependency.from, "importing"] as const
      ),
      ...Array.map(
        imported,
        (edge) => [edge.dependency.to, "imported"] as const
      ),
      [active, "active"],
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

const NodeMark = (
  h: Html.H<Message>,
  node: GraphLayout.Node,
  category: string,
  relation: Relation | undefined
) => {
  const { path } = node.module;

  return h.g
    .key(path)
    .class("graph-node")
    .attrs({
      "aria-label": describe(node.module, node.cyclic),
      "data-category": category,
      "data-cyclic": node.cyclic ? "" : undefined,
      "data-relation": relation,
      role: "img",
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
    .on("focus", ModuleDependenciesPageMessage.FocusedModule({ path }))
    .on("blur", ModuleDependenciesPageMessage.BlurredModule({ path }))
    .children(
      h.rect.class("graph-node-box"),
      h.rect.class("graph-node-mark"),
      h.svgText.class("graph-node-name").children(node.module.name),
      node.cyclic && h.svgText.class("graph-node-cycle").children("↻")
    );
};

const Drawing = (
  h: Html.H<Message>,
  graph: Graph,
  palette: ReadonlyArray<string>,
  active: string | null
) => {
  const layout = GraphLayout.of(graph);
  const related = active === null ? undefined : relations(layout, active);

  return h.svg
    .class("graph")
    .attrs({
      "aria-label": "Modules in columns by depth, with a curve for each import",
      "data-active": related === undefined ? undefined : "",
      role: "group",
    })
    .style({
      "--columns": `${layout.width}`,
      "--rows": `${layout.height}`,
    })
    .children(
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
          ...Array.map(related.importing, (edge) => ({
            edge,
            relation: "importing" as const,
          })),
          ...Array.map(related.imported, (edge) => ({
            edge,
            relation: "imported" as const,
          })),
        ]).class("graph-edges"),
      Array.map(layout.nodes, (node) =>
        h.lazy(
          NodeMark,
          node,
          PackagePalette.category(palette, node.module.package),
          related === undefined
            ? undefined
            : Option.getOrUndefined(HashMap.get(related.of, node.module.path))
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

// One line that always has the same height, so pointing at a module moves
// nothing else on the page.
const Details = (
  h: Html.H<Message>,
  graph: Graph,
  palette: ReadonlyArray<string>,
  active: string | null
) =>
  h.p.class("graph-details").children(
    pipe(
      Array.findFirst(graph.modules, (module) => module.path === active),
      Option.match({
        onNone: () => [
          h.span
            .class("graph-hint")
            .children(
              "Point at a module, or focus it, to see what it imports and what imports it."
            ),
        ],
        onSome: (module) => {
          const cycle = cycleOf(graph, module.path);

          return [
            h.span
              .class("graph-details-name")
              .attr(
                "data-category",
                PackagePalette.category(palette, module.package)
              )
              .children(
                PackagePalette.Swatch(
                  h,
                  PackagePalette.category(palette, module.package)
                ),
                h.strong(module.name)
              ),
            h.span(module.package),
            h.span(plural(module.lines, "line", "lines")),
            h.span
              .attr("data-relation", "imported")
              .children(`imports ${count(module.fanOut)}`),
            h.span
              .attr("data-relation", "importing")
              .children(`imported by ${count(module.fanIn)}`),
            Array.isReadonlyArrayNonEmpty(cycle) &&
              h.span
                .attr("data-cyclic", "")
                .children(`↻ in a cycle with ${Array.join(cycle, ", ")}`),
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

export const ModuleDependenciesPageNoDeps = Html.component({
  message: ModuleDependenciesPageMessage,
  model: Schema.Struct({
    focused: Schema.NullOr(Schema.String),
    hovered: Schema.NullOr(Schema.String),
  }),
  name: "ModuleDependenciesPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: {
    dependencies: {
      args: ({ props }) => ({ project: props.project }),
      query: GetModuleDependencies,
    },
  },
}).make({
  head: ({ props }) => [
    Head.title(`${ModuleDependencies.title} · ${props.project}`),
  ],
  init: () => ({ focused: null, hovered: null }),
  // A module is left only if it is still the one held: the pointer can reach
  // the next module before it is reported to have left the last.
  update: {
    BlurredModule: ($, { path }) =>
      $.evolve({ focused: (focused) => (focused === path ? null : focused) }),
    FocusedModule: ($, { path }) => $.evolve({ focused: () => path }),
    HoveredModule: ($, { path }) => $.evolve({ hovered: () => path }),
    UnhoveredModule: ($, { path }) =>
      $.evolve({ hovered: (hovered) => (hovered === path ? null : hovered) }),
  },
  view: (h, model) => {
    const heading = {
      project: h.props.project,
      title: ModuleDependencies.title,
    };

    return h.section
      .class("page")
      .attr("data-wide", "")
      .children(
        AsyncResult.match(h.queries.dependencies, {
          onFailure: (failure) => [PageHeader(h, heading), Failure(h, failure)],
          onInitial: () => [
            PageHeader(h, heading),
            Loading(h, "module dependencies"),
          ],
          onSuccess: ({ value: { data, revision } }) => {
            const palette = PackagePalette.make(
              Array.map(data.modules, (module) => module.package)
            );

            const active = model.hovered ?? model.focused;

            return [
              PageHeader(h, { ...heading, revision, summary: summary(data) }),
              Legend(h, palette),
              Details(h, data, palette, active),
              h.div
                .class("graph-scroll")
                .children(Drawing(h, data, palette, active)),
            ];
          },
        })
      );
  },
});

export const ModuleDependenciesPage = ModuleDependenciesPageNoDeps.pipe(
  Component.provide(
    GetModuleDependencies.layer.pipe(Layer.provide(ViewerClient.layerHttp))
  )
);
