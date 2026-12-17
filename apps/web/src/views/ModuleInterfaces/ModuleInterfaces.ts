import * as ImportGraph from "@module-viewer/results/ImportGraph";
import * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import * as stylex from "@stylexjs/stylex";
import { Array, Effect, Layer, Option, Schema } from "effect";
import { Component, Head, Query, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Checkbox } from "../../components/Checkbox.ts";
import { count, plural } from "../../components/format.ts";
import { Path } from "../../components/Path.ts";
import { Select } from "../../components/Select.ts";
import { sx } from "../../components/sx.ts";
import * as Table from "../../components/Table.ts";
import { Tag } from "../../components/Tag.ts";
import { TextField } from "../../components/TextField.ts";
import { color, symbol, type } from "../../components/tokens.stylex.ts";
import { serviceActions } from "../../internal/service.ts";
import * as PackagePalette from "../../parts/PackagePalette.ts";
import { ViewFrame } from "../../parts/ViewFrame.ts";
import { StoredTag } from "../../queries/StoredTag.ts";
import * as ViewData from "../../queries/ViewData.ts";
import * as ViewKind from "../ViewKind.ts";
import * as Interfaces from "./Interfaces.ts";

const styles = stylex.create({
  moduleName: { fontWeight: type.weightStrong },
  muted: { color: color.mutedForeground },
  // At the far end of the tools from the first of them.
  shown: {
    color: color.mutedForeground,
    fontVariantNumeric: "tabular-nums",
    margin: 0,
    marginInlineStart: "auto",
  },
});

// A variable is most of what there is, so it recedes and every other kind
// takes its own colour. A local symbol keeps the colour of its kind.
const kindColors = stylex.create({
  class: { color: symbol.class },
  const: { color: color.mutedForeground },
  enum: { color: symbol.enum },
  function: { color: symbol.function },
  interface: { color: symbol.interface },
  let: { color: color.mutedForeground },
  namespace: { color: symbol.namespace },
  type: { color: symbol.type },
  using: { color: color.mutedForeground },
  var: { color: color.mutedForeground },
});

// Use inside its own package is the usual case and recedes. Use from another
// package stands, and none at all is what to look at.
const reachColors = stylex.create({
  directory: { color: color.mutedForeground },
  nowhere: { color: color.warning },
  package: { color: color.mutedForeground },
  project: { color: color.foreground },
  tests: { color: color.mutedForeground },
});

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
  Table.Count(h, usage.modules),
  Table.Cell(h, { style: reachColors[usage.reach] })
    .attr("data-reach", usage.reach)
    .children(reachLabel(usage.reach)),
];

// What the module keeps to itself is told apart from what it exports.
const SymbolRow = (
  h: Html.H<Message>,
  path: string,
  symbol: typeof Interfaces.Declared.Type,
  usage: Option.Option<Usage>
) =>
  Table.Row(h, { hover: true })
    .key(`${path}:${symbol.kind}:${symbol.name}:${symbol.line}`)
    .attrs({
      "data-row": "symbol",
      "data-side": Option.isSome(usage) ? "exported" : "local",
    })
    .children(
      Table.Name(h, {
        indent: 2,
        style: Option.isNone(usage) && styles.muted,
      }).children(symbol.name),
      Table.Cell(h, { style: kindColors[symbol.kind] })
        .attr("data-kind", symbol.kind)
        .children(symbol.kind),
      // A word of ours recedes beside what is copied from the source.
      Table.Cell(h, { muted: !symbol.madeWith.asWritten })
        .attr("data-written", symbol.madeWith.asWritten ? "" : undefined)
        .children(symbol.madeWith.text),
      Option.match(usage, {
        onNone: () => [Table.Cell(h), Table.Cell(h)],
        onSome: (used) => UsageCells(h, used),
      }),
      Table.Count(h, symbol.lines)
    );

// The module, then the symbols of it that are asked for. A module's row
// stands a little apart from the symbols of the one above.
const ModuleRows = (
  h: Html.H<Message>,
  { exported, local, module }: Selection["packages"][number]["modules"][number]
) => [
  Table.Row(h, { ruled: true })
    .key(module.path)
    .attr("data-row", "module")
    .children(
      Table.Name(h, { indent: 1, span: 3 }).children(
        Path(h, module.name, { style: styles.moduleName }),
        module.public && Tag(h, "public"),
        Table.Note(h).children(
          sides({
            exported: module.exported.length,
            local: module.local.length,
          })
        )
      ),
      UsageCells(h, module.usage),
      Table.Count(h, module.lines)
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
  category: PackagePalette.Category
) =>
  Table.Body(h, PackagePalette.within(category))
    .key(pkg.name)
    .attr("data-category", category)
    .children(
      Table.Row(h, { group: true }).children(
        Table.Name(h, { group: true, span: 5 }).children(
          PackagePalette.Label(h, {
            directory: pkg.directory,
            name: pkg.name,
          }),
          Table.Note(h).children(
            `${plural(pkg.modules.length, "module", "modules")} · ${sides(pkg)}`
          )
        ),
        Table.Count(h, pkg.lines)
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

  return Table.Table(h, {
    columns: [undefined, "sm", "lg", "xs", "md", "xs"],
  }).children(
    Table.Head(h, [
      Table.Column(h).children("Symbol"),
      Table.Column(h).children("Kind"),
      Table.Column(h).children("Made with"),
      Table.Column(h, { numeric: true }).children("Used by"),
      Table.Column(h).children("Used from"),
      Table.Column(h, { numeric: true }).children("Lines"),
    ]),
    Array.map(selection.packages, (pkg) =>
      PackageRows(h, pkg, PackagePalette.category(palette, pkg.package.name))
    ),
    Table.Foot(h, [
      Table.Name(h, { span: 5 }).children(
        "Project",
        Table.Note(h).children(sides(interfaces))
      ),
      Table.Count(h, interfaces.lines),
    ])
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
    .class(sx(styles.shown))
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
