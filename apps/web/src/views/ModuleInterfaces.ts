import * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Effect, Layer, Option, Schema } from "effect";
import { Component, Head, Query, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Checkbox } from "../components/Checkbox.ts";
import { count, plural } from "../components/format.ts";
import * as PackagePalette from "../components/PackagePalette.ts";
import { Select } from "../components/Select.ts";
import { PackageLabel, Table } from "../components/Table.ts";
import { TextField } from "../components/TextField.ts";
import { ViewFrame } from "../components/ViewFrame.ts";
import { serviceActions } from "../internal/service.ts";
import { StoredTag } from "../queries/StoredTag.ts";
import * as ViewData from "../queries/ViewData.ts";
import * as Interfaces from "./ModuleInterfaces/Interfaces.ts";
import * as ViewKind from "./ViewKind.ts";

import "./ModuleInterfaces.css";

export const kind = ViewKind.make({
  description:
    "What each module exports, who imports it, and what it keeps to itself.",
  id: "module-interfaces",
  reads: [PackageInventory.kind, ModuleSymbols.kind, ImportGraph.kind],
  title: "Module interfaces",
});

// Every module's symbols on each side of its interface, and who imports what
// it exports, derived from the package inventory, the module symbols and the
// import graph.
export class Data extends Query.Service<Data>()("web/ModuleInterfaces", {
  args: { project: Schema.String },
  error: ViewData.Failure,
  staleTime: "10 seconds",
  success: ViewData.of(Interfaces.Interfaces),
  tags: [StoredTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const load = yield* ViewData.loader(kind);

      return ({ project }) =>
        load(
          project,
          Effect.fnUntraced(function* (read) {
            const inventory = yield* read(PackageInventory.kind);
            const symbols = yield* read(ModuleSymbols.kind);
            const graph = yield* read(ImportGraph.kind);

            return Interfaces.derive(inventory, symbols, graph);
          })
        );
    })
  );
}

const ModuleInterfacesPageMessage = UiSchema.TaggedEnum({
  // A choice of kind, or of every kind.
  ChoseKind: { kind: Schema.OptionFromNullOr(ModuleSymbols.Kind) },
  // A choice of where a symbol is used from, or of anywhere.
  ChoseReach: { reach: Schema.OptionFromNullOr(Interfaces.Reach) },
  // A change to the text a name has to hold.
  EditedText: { text: Schema.String },
  // A change to whether what modules keep to themselves is shown.
  ToggledLocal: { local: Schema.Boolean },
});

type Message = typeof ModuleInterfacesPageMessage.Type;

type Usage = typeof Interfaces.Usage.Type;

type Selection = ReturnType<typeof Interfaces.select>;

// What a choice holds when it is of every kind or of anywhere, which no kind
// and no reach is called.
const any = "any";

const decodeKind = Schema.decodeUnknownOption(ModuleSymbols.Kind);
const decodeReach = Schema.decodeUnknownOption(Interfaces.Reach);

const sides = (counts: {
  readonly exported: number;
  readonly local: number;
}): string =>
  `${count(counts.exported)} exported · ${count(counts.local)} local`;

// Where something is used from, as the table and the choice of it say it.
const reaches: ReadonlyArray<{
  readonly label: string;
  readonly reach: typeof Interfaces.Reach.Type;
}> = [
  { label: "nowhere", reach: "nowhere" },
  { label: "tests only", reach: "tests" },
  { label: "own directory", reach: "directory" },
  { label: "own package", reach: "package" },
  { label: "other packages", reach: "project" },
];

const reachLabel = (reach: typeof Interfaces.Reach.Type): string =>
  Option.match(
    Array.findFirst(reaches, (entry) => entry.reach === reach),
    { onNone: () => reach, onSome: ({ label }) => label }
  );

// How many modules use something, and where the furthest of them is.
const UsageCells = (h: Html.H<Message>, usage: Usage) => [
  h.td
    .class("number", usage.modules === 0 && "number-zero")
    .children(count(usage.modules)),
  h.td
    .class("interfaces-reach")
    .attr("data-reach", usage.reach)
    .children(reachLabel(usage.reach)),
];

const SymbolRow = (
  h: Html.H<Message>,
  path: string,
  symbol: typeof Interfaces.Declared.Type,
  usage: Option.Option<Usage>
) =>
  h.tr
    .key(`${path}:${symbol.kind}:${symbol.name}:${symbol.line}`)
    .class("table-row", "interfaces-symbol")
    .attr("data-side", Option.isSome(usage) ? "exported" : "local")
    .children(
      h.th.attrs({ "data-indent": "2", scope: "row" }).children(symbol.name),
      h.td
        .class("interfaces-kind")
        .attr("data-kind", symbol.kind)
        .children(symbol.kind),
      h.td
        .class("interfaces-made")
        .attr("data-written", symbol.madeWith.asWritten ? "" : undefined)
        .children(symbol.madeWith.text),
      Option.match(usage, {
        onNone: () => [h.td, h.td],
        onSome: (used) => UsageCells(h, used),
      }),
      h.td.class("number").children(count(symbol.lines))
    );

// The module, then the symbols of it that are asked for.
const ModuleRows = (
  h: Html.H<Message>,
  { exported, local, module }: Selection["packages"][number]["modules"][number]
) => [
  h.tr
    .key(module.path)
    .class("interfaces-module")
    .children(
      h.th.attrs({ colspan: "3", "data-indent": "1", scope: "row" }).children(
        h.span.class("interfaces-module-name").children(module.name),
        module.public && h.span.class("tag").children("public"),
        h.span.class("table-note").children(
          sides({
            exported: module.exported.length,
            local: module.local.length,
          })
        )
      ),
      UsageCells(h, module.usage),
      h.td.class("number").children(count(module.lines))
    ),
  ...Array.map(exported, (symbol) =>
    SymbolRow(h, module.path, symbol, Option.some(symbol.usage))
  ),
  ...Array.map(local, (symbol) =>
    SymbolRow(h, module.path, symbol, Option.none())
  ),
];

const PackageRows = (
  h: Html.H<Message>,
  { modules, package: pkg }: Selection["packages"][number],
  category: string
) =>
  h.tbody
    .key(pkg.name)
    .attr("data-category", category)
    .children(
      h.tr.class("table-group").children(
        h.th.attrs({ colspan: "5", scope: "rowgroup" }).children(
          PackageLabel(h, {
            category,
            directory: pkg.directory,
            name: pkg.name,
          }),
          h.span
            .class("table-note", "interfaces-counts")
            .children(
              `${plural(pkg.modules.length, "module", "modules")} · ${sides(pkg)}`
            )
        ),
        h.td.class("number").children(count(pkg.lines))
      ),
      Array.flatMap(modules, (module) => ModuleRows(h, module))
    );

const InterfacesTable = (
  h: Html.H<Message>,
  interfaces: typeof Interfaces.Interfaces.Type,
  selection: Selection
) => {
  const palette = PackagePalette.make(
    Array.map(interfaces.packages, (pkg) => pkg.name)
  );

  // The columns keep their widths whatever the rows hold, so choosing what
  // is shown moves nothing sideways.
  return Table(h)
    .class("interfaces")
    .children(
      h.colgroup(
        h.col,
        h.col.class("interfaces-column-kind"),
        h.col.class("interfaces-column-made"),
        h.col.class("interfaces-column-used"),
        h.col.class("interfaces-column-reach"),
        h.col.class("interfaces-column-lines")
      ),
      h.thead(
        h.tr(
          h.th.attr("scope", "col").children("Symbol"),
          h.th.attr("scope", "col").children("Kind"),
          h.th.attr("scope", "col").children("Made with"),
          h.th.attr("scope", "col").class("number").children("Used by"),
          h.th.attr("scope", "col").children("Used from"),
          h.th.attr("scope", "col").class("number").children("Lines")
        )
      ),
      Array.map(selection.packages, (pkg) =>
        PackageRows(h, pkg, PackagePalette.category(palette, pkg.package.name))
      ),
      h.tfoot(
        h.tr(
          h.th
            .attrs({ colspan: "5", scope: "row" })
            .children(
              "Project",
              h.span
                .class("table-note", "interfaces-counts")
                .children(sides(interfaces))
            ),
          h.td.class("number").children(count(interfaces.lines))
        )
      )
    );
};

// What is asked of the symbols, and how many meet it.
const Filter = (
  h: Html.H<Message>,
  interfaces: typeof Interfaces.Interfaces.Type,
  criteria: typeof Interfaces.Criteria.Type,
  selection: Selection
) => [
  TextField(h, {
    key: "name",
    label: "Name",
    onUpdate: (text) => ModuleInterfacesPageMessage.EditedText({ text }),
    type: "search",
    value: criteria.text,
  }),
  Select(h, {
    key: "kind",
    onEmit: {
      Picked: ({ value }) =>
        ModuleInterfacesPageMessage.ChoseKind({ kind: decodeKind(value) }),
    },
    props: {
      items: [
        { label: "every kind", value: any },
        ...Array.map(Interfaces.kinds(interfaces), (kind) => ({
          label: kind,
          value: kind,
        })),
      ],
      label: "Kind",
      value: Option.getOrElse(criteria.kind, () => any),
    },
  }),
  Select(h, {
    key: "reach",
    onEmit: {
      Picked: ({ value }) =>
        ModuleInterfacesPageMessage.ChoseReach({ reach: decodeReach(value) }),
    },
    props: {
      items: [
        { label: "anywhere", value: any },
        ...Array.map(reaches, ({ label, reach }) => ({ label, value: reach })),
      ],
      label: "Used from",
      value: Option.getOrElse(criteria.reach, () => any),
    },
  }),
  Checkbox(h, {
    checked: criteria.local,
    key: "local",
    label: "Local symbols",
    onToggle: (local) => ModuleInterfacesPageMessage.ToggledLocal({ local }),
  }),
  h.p
    .class("interfaces-shown")
    .attr("role", "status")
    .children(plural(selection.symbols, "symbol", "symbols")),
];

const summary = (
  interfaces: typeof Interfaces.Interfaces.Type
): ReadonlyArray<string> => [
  plural(
    Array.flatMap(interfaces.packages, (pkg) => pkg.modules).length,
    "module",
    "modules"
  ),
  `${count(interfaces.exported)} exported`,
  `${count(interfaces.local)} local`,
];

export const PageNoDeps = Html.component({
  message: ModuleInterfacesPageMessage,
  // What is asked of the symbols.
  model: Interfaces.Criteria,
  name: "ModuleInterfacesPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: {
    interfaces: {
      args: ({ props }) => ({ project: props.project }),
      query: Data,
    },
  },
}).make({
  head: ({ props }) => [Head.title(`${kind.title} · ${props.project}`)],
  init: () => Interfaces.everything,
  update: {
    ChoseKind: ($, { kind: chosen }) => $.evolve({ kind: chosen }),
    ChoseReach: ($, { reach }) => $.evolve({ reach }),
    EditedText: ($, { text }) => $.evolve({ text }),
    ToggledLocal: ($, { local }) => $.evolve({ local }),
  },
  view: (h, model) =>
    ViewFrame(h, {
      content: (interfaces: typeof Interfaces.Interfaces.Type) => [
        InterfacesTable(h, interfaces, Interfaces.select(interfaces, model)),
      ],
      kind,
      project: h.props.project,
      shown: h.queries.interfaces,
      summary,
      tools: (interfaces: typeof Interfaces.Interfaces.Type) =>
        Filter(h, interfaces, model, Interfaces.select(interfaces, model)),
    }),
});

export const Page = PageNoDeps.pipe(
  Component.provide(Data.layer.pipe(Layer.provide(serviceActions)))
);
