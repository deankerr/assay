import * as ModuleSymbols from "@module-viewer/results/ModuleSymbols";
import * as PackageInventory from "@module-viewer/results/PackageInventory";
import { Array, Effect, Layer, Schema } from "effect";
import { Component, Head, Query, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Button } from "../components/Button.ts";
import { count, plural } from "../components/format.ts";
import * as PackagePalette from "../components/PackagePalette.ts";
import { ViewFrame } from "../components/ViewFrame.ts";
import { serviceActions } from "../internal/service.ts";
import { StoredTag } from "../queries/StoredTag.ts";
import * as ViewData from "../queries/ViewData.ts";
import * as Interfaces from "./ModuleInterfaces/Interfaces.ts";
import * as ViewKind from "./ViewKind.ts";

import "./ModuleInterfaces.css";

export const kind = ViewKind.make({
  description:
    "What each module exports and what it keeps to itself, symbol by symbol.",
  id: "module-interfaces",
  reads: [PackageInventory.kind, ModuleSymbols.kind],
  title: "Module interfaces",
});

// Every module's symbols on each side of its interface, derived from the
// package inventory and the module symbols.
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

            return Interfaces.derive(inventory, symbols);
          })
        );
    })
  );
}

const ModuleInterfacesPageMessage = UiSchema.TaggedEnum({
  // A click on a module's count of local symbols.
  ToggledLocal: { path: Schema.String },
});

type Message = typeof ModuleInterfacesPageMessage.Type;

type Package = typeof Interfaces.Package.Type;

type Module = typeof Interfaces.Module.Type;

type Declared = typeof Interfaces.Declared.Type;

const sides = (counts: {
  readonly exported: number;
  readonly local: number;
}): string =>
  `${count(counts.exported)} exported · ${count(counts.local)} local`;

const SymbolRow = (
  h: Html.H<Message>,
  module: Module,
  symbol: Declared,
  side: "exported" | "local"
) =>
  h.tr
    .key(`${module.path}:${symbol.kind}:${symbol.name}:${symbol.line}`)
    .class("interfaces-symbol")
    .attr("data-side", side)
    .children(
      h.th.attr("scope", "row").children(symbol.name),
      h.td
        .class("interfaces-kind")
        .attr("data-kind", symbol.kind)
        .children(symbol.kind),
      h.td
        .class("interfaces-made")
        .attr("data-written", symbol.madeWith.asWritten ? "" : undefined)
        .children(symbol.madeWith.text),
      // A place in the file, not an amount, so it is not grouped by thousands.
      h.td.class("number").children(`${symbol.line}`),
      h.td.class("number").children(count(symbol.lines))
    );

// The module, what it exports, and what it keeps to itself once that is
// asked for.
const ModuleRows = (h: Html.H<Message>, module: Module, open: boolean) => [
  h.tr
    .key(module.path)
    .class("interfaces-module")
    .children(
      h.th
        .attr("scope", "row")
        .children(
          h.span.class("interfaces-module-name").children(module.name),
          module.public && h.span.class("tag").children("public")
        ),
      h.td
        .attr("colspan", "3")
        .class("interfaces-sides")
        .children(
          h.span.children(`${count(module.exported.length)} exported`),
          Array.isReadonlyArrayNonEmpty(module.local)
            ? Button(h)
                .attrs({
                  "aria-expanded": open ? "true" : "false",
                  "aria-label": `${count(module.local.length)} local in ${module.name}`,
                })
                .on(
                  "click",
                  ModuleInterfacesPageMessage.ToggledLocal({
                    path: module.path,
                  })
                )
                .children(`${count(module.local.length)} local`)
            : h.span.class("interfaces-none").children("0 local")
        ),
      h.td.class("number").children(count(module.lines))
    ),
  ...Array.map(module.exported, (symbol) =>
    SymbolRow(h, module, symbol, "exported")
  ),
  ...Array.map(open ? module.local : [], (symbol) =>
    SymbolRow(h, module, symbol, "local")
  ),
];

const PackageRows = (
  h: Html.H<Message>,
  pkg: Package,
  options: { readonly category: string; readonly open: ReadonlyArray<string> }
) =>
  h.tbody
    .key(pkg.name)
    .attr("data-category", options.category)
    .children(
      h.tr
        .class("interfaces-package")
        .children(
          h.th
            .attr("scope", "rowgroup")
            .children(
              PackagePalette.Swatch(h, options.category),
              h.span.class("interfaces-package-name").children(pkg.name),
              h.span
                .class("interfaces-package-directory")
                .children(pkg.directory)
            ),
          h.td.attr("colspan", "3").children(sides(pkg)),
          h.td
            .class("interfaces-modules")
            .children(plural(pkg.modules.length, "module", "modules"))
        ),
      Array.flatMap(pkg.modules, (module) =>
        ModuleRows(h, module, Array.contains(options.open, module.path))
      )
    );

const InterfacesTable = (
  h: Html.H<Message>,
  interfaces: typeof Interfaces.Interfaces.Type,
  open: ReadonlyArray<string>
) => {
  const palette = PackagePalette.make(
    Array.map(interfaces.packages, (pkg) => pkg.name)
  );

  return h.table.class("interfaces").children(
    h.thead(
      h.tr(
        h.th.attr("scope", "col").children("Symbol"),
        h.th.attr("scope", "col").children("Kind"),
        h.th.attr("scope", "col").children("Made with"),
        h.th.attr("scope", "col").class("number").children("Line"),
        h.th.attr("scope", "col").class("number").children("Lines")
      )
    ),
    Array.map(interfaces.packages, (pkg) =>
      PackageRows(h, pkg, {
        category: PackagePalette.category(palette, pkg.name),
        open,
      })
    ),
    h.tfoot(
      h.tr(
        h.th.attr("scope", "row").children("Project"),
        h.td.attr("colspan", "3").children(sides(interfaces)),
        h.td
      )
    )
  );
};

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
  // The paths of the modules whose local symbols are shown.
  model: Schema.Struct({ open: Schema.Array(Schema.String) }),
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
  init: () => ({ open: [] }),
  update: {
    ToggledLocal: ($, { path }) =>
      $.evolve({
        open: (open) =>
          Array.contains(open, path)
            ? Array.filter(open, (other) => other !== path)
            : Array.append(open, path),
      }),
  },
  view: (h, model) =>
    ViewFrame(h, {
      content: (interfaces: typeof Interfaces.Interfaces.Type) => [
        InterfacesTable(h, interfaces, model.open),
      ],
      kind,
      project: h.props.project,
      shown: h.queries.interfaces,
      summary,
    }),
});

export const Page = PageNoDeps.pipe(
  Component.provide(Data.layer.pipe(Layer.provide(serviceActions)))
);
