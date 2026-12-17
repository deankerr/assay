import * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import * as stylex from "@stylexjs/stylex";
import { Array, Effect, HashMap, Layer, Option, Schema, pipe } from "effect";
import { Component, Head, Query, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";

import { Button } from "../../components/Button.ts";
import { count, plural } from "../../components/format.ts";
import { sx } from "../../components/sx.ts";
import {
  color,
  duration,
  line,
  opacity,
  radius,
  size,
  space,
  type,
} from "../../components/tokens.stylex.ts";
import { serviceActions } from "../../internal/service.ts";
import * as PackagePalette from "../../parts/PackagePalette.ts";
import { paletteVars } from "../../parts/palette.stylex.ts";
import { ViewFrame } from "../../parts/ViewFrame.ts";
import { StoredTag } from "../../queries/StoredTag.ts";
import * as ViewData from "../../queries/ViewData.ts";
import * as ViewKind from "../ViewKind.ts";
import * as Dependencies from "./Dependencies.ts";
import { graph as cell, graphVars } from "./graph.stylex.ts";
import * as GraphLayout from "./GraphLayout.ts";

const styles = stylex.create({
  clear: { marginInlineStart: "auto" },
  cyclic: { color: color.warning },
  // One line that always has the same height, so tracing a module moves
  // nothing else on the page.
  details: {
    alignItems: "center",
    backgroundColor: color.surface,
    blockSize: `calc(${size.row} + ${space.s2})`,
    borderBlockEndWidth: 0,
    borderColor: color.border,
    borderStartEndRadius: radius.md,
    borderStartStartRadius: radius.md,
    borderStyle: "solid",
    borderWidth: line.hairline,
    display: "flex",
    fontSize: type.textXs,
    fontVariantNumeric: "tabular-nums",
    gap: space.s4,
    insetBlockStart: 0,
    margin: 0,
    overflow: "hidden",
    paddingInline: space.s3,
    position: "sticky",
    whiteSpace: "nowrap",
    zIndex: 1,
  },
  detailsName: {
    alignItems: "center",
    display: "flex",
    fontFamily: type.mono,
    gap: space.s2,
  },
  note: { color: color.mutedForeground },
  legend: {
    color: color.mutedForeground,
    columnGap: space.s4,
    display: "flex",
    flexWrap: "wrap",
    fontSize: type.textXs,
    listStyleType: "none",
    marginBlockEnd: space.s3,
    marginBlockStart: 0,
    marginInline: 0,
    padding: 0,
    rowGap: space.s1,
  },
  legendItem: { alignItems: "center", display: "flex", gap: space.s1 },
  legendLine: {
    borderBlockStartColor: color.foreground,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: line.hairline,
    inlineSize: space.s6,
  },
  legendLineLoadsNothing: { borderBlockStartStyle: "dashed" },
  // The line a relation is drawn with, beside the count of it.
  relationMark: {
    borderBlockStartColor: color.foreground,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: line.emphasis,
    display: "inline-block",
    inlineSize: space.s3,
    marginInlineEnd: space.s1,
    verticalAlign: "middle",
  },
  relationMarkDependency: { borderBlockStartColor: color.accent },
  scroll: {
    backgroundColor: color.surface,
    borderColor: color.border,
    borderEndEndRadius: radius.md,
    borderEndStartRadius: radius.md,
    borderStyle: "solid",
    borderWidth: line.hairline,
    overflow: "auto",
    // Sideways only: the drawing scrolls sideways in here and down with the
    // page, and stopping chaining on both axes keeps the page from scrolling
    // while the pointer is over it.
    overscrollBehaviorX: "none",
    padding: space.s3,
  },
});

const drawing = stylex.create({
  depth: {
    dominantBaseline: "central",
    fill: color.mutedForeground,
    pointerEvents: "none",
    transform: `translate(calc(var(--x) * 1ch), calc(${cell.row} / 2))`,
  },
  edge: {
    fill: "none",
    opacity: graphVars.edgeRest,
    stroke: color.borderStrong,
    strokeWidth: line.hairline,
    transitionDuration: duration.fast,
    transitionProperty: "opacity",
    vectorEffect: "non-scaling-stroke",
  },
  edgeLoadsNothing: { strokeDasharray: line.dash },
  edges: { overflow: "visible", pointerEvents: "none" },
  // Behind everything, so a click that misses every module lands on it.
  ground: { fill: "transparent", height: "100%", width: "100%" },
  root: {
    blockSize: `calc(var(--rows) * ${cell.row})`,
    display: "block",
    fontFamily: type.mono,
    fontSize: type.textXs,
    inlineSize: "calc(var(--columns) * 1ch)",
    overflow: "visible",
  },
  // While a module is traced, what is not part of the trace recedes.
  traced: {
    [graphVars.edgeRest]: opacity.dimmed,
    [graphVars.nodeRest]: opacity.recessive,
  },
});

// A curve of the trace, by how the module at its other end stands to the
// traced one.
const edgeRelations = stylex.create({
  dependency: {
    opacity: 1,
    stroke: color.accent,
    strokeWidth: line.emphasis,
  },
  dependent: {
    opacity: 1,
    stroke: color.foreground,
    strokeWidth: line.emphasis,
  },
  traced: {
    opacity: 1,
    stroke: color.foreground,
    strokeWidth: line.emphasis,
  },
});

const nodeStyles = stylex.create({
  box: {
    fill: graphVars.boxFill,
    height: cell.box,
    rx: radius.sm,
    stroke: graphVars.boxStroke,
    strokeWidth: graphVars.boxStrokeWidth,
    width: "calc(var(--width) * 1ch)",
    y: `calc((${cell.row} - ${cell.box}) / 2)`,
  },
  cycle: {
    dominantBaseline: "central",
    fill: color.warning,
    transform: `translate(calc((var(--width) - 2) * 1ch), calc(${cell.row} / 2))`,
  },
  cyclic: {
    [graphVars.boxStroke]: {
      default: color.warning,
      ":hover": color.foreground,
      ":focus-visible": color.accent,
    },
  },
  // The whole row, gap included, so the pointer is always over one module of
  // a column or the next and never between two.
  hit: {
    fill: "transparent",
    height: cell.row,
    width: "calc(var(--width) * 1ch)",
  },
  mark: {
    fill: paletteVars.category,
    height: size.mark,
    rx: radius.sm,
    width: size.mark,
    x: "1ch",
    y: `calc((${cell.row} - ${size.mark}) / 2)`,
  },
  name: {
    dominantBaseline: "central",
    fill: graphVars.nameFill,
    transform: `translate(3ch, calc(${cell.row} / 2))`,
  },
  root: {
    opacity: graphVars.nodeRest,
    outlineStyle: "none",
    transform: `translate(calc(var(--x) * 1ch), calc(var(--y) * ${cell.row}))`,
    transitionDuration: duration.fast,
    transitionProperty: "opacity",
    [graphVars.boxStroke]: {
      default: color.borderStrong,
      ":hover": color.foreground,
      ":focus-visible": color.accent,
    },
    [graphVars.boxStrokeWidth]: {
      default: line.hairline,
      ":focus-visible": line.emphasis,
    },
  },
  // Selected reads as pressed: filled, where a module only pointed at is
  // not.
  selected: {
    [graphVars.boxFill]: color.foreground,
    [graphVars.nameFill]: color.background,
  },
});

// A module of the trace, by how it stands to the traced one.
const nodeRelations = stylex.create({
  dependency: {
    opacity: 1,
    [graphVars.boxStroke]: {
      default: color.accent,
      ":focus-visible": color.accent,
    },
  },
  dependent: {
    opacity: 1,
    [graphVars.boxStroke]: {
      default: color.foreground,
      ":focus-visible": color.accent,
    },
  },
  traced: {
    opacity: 1,
    [graphVars.boxFill]: color.muted,
    [graphVars.boxStroke]: {
      default: color.foreground,
      ":focus-visible": color.accent,
    },
    [graphVars.boxStrokeWidth]: line.emphasis,
  },
});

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
type Relation = keyof typeof nodeRelations;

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
    .class(
      sx(
        drawing.edge,
        !edge.dependency.loads && drawing.edgeLoadsNothing,
        relation !== undefined && edgeRelations[relation]
      )
    )
    .attrs({
      d: edge.path,
      "data-relation": relation,
      "data-loads-nothing": edge.dependency.loads ? undefined : "",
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
    .class(sx(drawing.edges))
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
  );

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
  category: PackagePalette.Category,
  relation: Relation | undefined,
  selected: boolean
) => {
  const { path } = node.module;

  return h.g
    .key(path)
    .class(
      sx(
        nodeStyles.root,
        PackagePalette.within(category),
        node.cyclic && nodeStyles.cyclic,
        relation !== undefined && nodeRelations[relation],
        selected && nodeStyles.selected
      )
    )
    .attrs({
      "aria-label": describe(node.module, node.cyclic),
      "aria-pressed": selected ? "true" : "false",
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
      h.rect.class(sx(nodeStyles.hit)),
      h.rect.class(sx(nodeStyles.box)),
      h.rect.class(sx(nodeStyles.mark)),
      h.svgText.class(sx(nodeStyles.name)).children(node.module.name),
      node.cyclic && h.svgText.class(sx(nodeStyles.cycle)).children("↻")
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
    .class(sx(drawing.root, related !== undefined && drawing.traced))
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
        .class(sx(drawing.ground))
        .attr("data-ground", "")
        .on("click", ModuleDependenciesPageMessage.RequestedClear()),
      Array.map(layout.columns, (column) =>
        h.svgText
          .key(`depth:${column.depth}`)
          .class(sx(drawing.depth))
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
        ]),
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

// How the drawing is laid out, shown while no module is traced.
const note =
  "A module sits right of every module it loads. Dashed imports load nothing up front, so they count toward neither columns nor cycles.";

// One line that always has the same height, so tracing a module moves
// nothing else on the page.
const Details = (
  h: Html.H<Message>,
  graph: Graph,
  palette: ReadonlyArray<string>,
  { path, selected }: Traced
) =>
  h.p
    .class(sx(styles.details))
    .attr("data-details", "")
    .children(
      pipe(
        Array.findFirst(graph.modules, (module) => module.path === path),
        Option.match({
          onNone: () => [h.span.class(sx(styles.note)).children(note)],
          onSome: (module) => {
            const cycle = cycleOf(graph, module.path);
            const category = PackagePalette.category(palette, module.package);

            return [
              h.span
                .class(sx(styles.detailsName, PackagePalette.within(category)))
                .children(PackagePalette.Swatch(h), h.strong(module.name)),
              h.span(module.package),
              h.span(plural(module.lines, "line", "lines")),
              h.span(
                h.span.class(
                  sx(styles.relationMark, styles.relationMarkDependency)
                ),
                `imports ${count(module.fanOut)}`
              ),
              h.span(
                h.span.class(sx(styles.relationMark)),
                `imported by ${count(module.fanIn)}`
              ),
              Array.isReadonlyArrayNonEmpty(cycle) &&
                h.span
                  .class(sx(styles.cyclic))
                  .children(`↻ in a cycle with ${Array.join(cycle, ", ")}`),
              selected &&
                h.span.class(sx(styles.clear)).children(
                  Button(h, {
                    onPress: ModuleDependenciesPageMessage.RequestedClear(),
                  }).children("Clear selection")
                ),
            ];
          },
        })
      )
    );

const Legend = (h: Html.H<Message>, palette: ReadonlyArray<string>) =>
  h.ul
    .class(sx(styles.legend))
    .attr("aria-label", "Legend")
    .children(
      Array.map(palette, (name) =>
        h.li
          .key(`package:${name}`)
          .class(
            sx(
              styles.legendItem,
              PackagePalette.within(PackagePalette.category(palette, name))
            )
          )
          .children(PackagePalette.Swatch(h), name)
      ),
      h.li
        .key("import")
        .class(sx(styles.legendItem))
        .children(h.span.class(sx(styles.legendLine)), "import"),
      h.li
        .key("loads-nothing")
        .class(sx(styles.legendItem))
        .children(
          h.span.class(sx(styles.legendLine, styles.legendLineLoadsNothing)),
          "import type, import()"
        ),
      h.li
        .key("cycle")
        .class(sx(styles.legendItem, styles.cyclic))
        .children("↻ in a cycle")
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
            .class(sx(styles.scroll))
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
  Component.provide(Data.layer.pipe(Layer.provide(serviceActions)))
);
