import * as LineCounts from "@module-viewer/domain/LineCounts";
import { Array, Layer, Order, Schema, pipe } from "effect";
import { Component, Head } from "effect/ui";
import { Html } from "effect/ui/html";
import { Meter } from "effect/ui/kit";

import { count, plural } from "../../../components/format.ts";
import * as PackagePalette from "../../../components/PackagePalette.ts";
import { ViewFrame } from "../../../components/ViewFrame.ts";
import { GetLineCounts } from "../../../queries/GetLineCounts.ts";
import * as ViewerClient from "../../../services/ViewerClient.ts";

import "./LineCountsPage.css";

type Counts = typeof LineCounts.LineCounts.Type;

type Package = typeof LineCounts.Package.Type;

type Module = typeof LineCounts.Module.Type;

// The longest bar: every bar on the page is measured against it, so any two
// compare. At least 1, so a project with no lines still has a range.
const largest = (counts: Counts): number =>
  pipe(
    Array.flatMap(counts.packages, (pkg) => pkg.modules),
    Array.flatMap((module) => [module.lines, module.testLines]),
    Array.match({
      onEmpty: () => 1,
      onNonEmpty: (lines) => Math.max(1, Array.max(lines, Order.Number)),
    })
  );

const Lines = <M>(h: Html.H<M>, lines: number) =>
  h.td.class("number", lines === 0 && "number-zero").children(count(lines));

const Bar = <M>(
  h: Html.H<M>,
  options: {
    readonly key: string;
    readonly kind: "lines" | "test-lines";
    readonly label: string;
    readonly max: number;
    readonly value: number;
  }
) =>
  Meter(h, {
    key: options.key,
    props: {
      max: options.max,
      value: options.value,
      valueText: count(options.value),
    },
    view: (meter) =>
      meter
        .root(h.div.class("meter").attr("data-kind", options.kind))
        .children(
          meter.label(h.span.attr("hidden", "")).children(options.label),
          meter
            .track(h.div.class("meter-track"))
            .children(meter.indicator(h.div.class("meter-indicator")))
        ),
  });

const ModuleRow = <M>(h: Html.H<M>, module: Module, max: number) =>
  h.tr
    .key(module.path)
    .class("counts-module")
    .children(
      h.th.attrs({ scope: "row", title: module.path }).children(module.name),
      h.td(module.public && h.span.class("tag").children("public")),
      Lines(h, module.lines),
      Lines(h, module.testLines),
      h.td.class("counts-bars").children(
        Bar(h, {
          key: `${module.path}:lines`,
          kind: "lines",
          label: `Lines of ${module.name}`,
          max,
          value: module.lines,
        }),
        Bar(h, {
          key: `${module.path}:test-lines`,
          kind: "test-lines",
          label: `Test lines of ${module.name}`,
          max,
          value: module.testLines,
        })
      )
    );

const PackageRows = <M>(
  h: Html.H<M>,
  pkg: Package,
  options: { readonly category: string; readonly max: number }
) =>
  h.tbody
    .key(pkg.name)
    .attr("data-category", options.category)
    .children(
      h.tr
        .class("counts-package")
        .children(
          h.th
            .attrs({ colspan: "2", scope: "rowgroup" })
            .children(
              PackagePalette.Swatch(h, options.category),
              h.span.class("counts-package-name").children(pkg.name),
              h.span.class("counts-package-directory").children(pkg.directory)
            ),
          Lines(h, pkg.lines),
          Lines(h, pkg.testLines),
          h.td
            .class("counts-modules")
            .children(plural(pkg.modules.length, "module", "modules"))
        ),
      Array.map(pkg.modules, (module) => ModuleRow(h, module, options.max))
    );

const CountsTable = <M>(h: Html.H<M>, counts: Counts) => {
  const max = largest(counts);

  const palette = PackagePalette.make(
    Array.map(counts.packages, (pkg) => pkg.name)
  );

  return h.table.class("counts").children(
    h.thead(
      h.tr(
        h.th.attr("scope", "col").children("Module"),
        h.th.attrs({ "aria-label": "Public", scope: "col" }),
        h.th.attr("scope", "col").class("number").children("Lines"),
        h.th.attr("scope", "col").class("number").children("Test lines"),
        h.th
          .attr("scope", "col")
          .class("counts-legend")
          .children(
            h.span.attr("data-kind", "lines").children("lines"),
            h.span.attr("data-kind", "test-lines").children("test lines")
          )
      )
    ),
    Array.map(counts.packages, (pkg) =>
      PackageRows(h, pkg, {
        category: PackagePalette.category(palette, pkg.name),
        max,
      })
    ),
    h.tfoot(
      h.tr(
        h.th.attrs({ colspan: "2", scope: "row" }).children("Project"),
        Lines(h, counts.lines),
        Lines(h, counts.testLines),
        h.td
      )
    )
  );
};

const summary = (counts: Counts): ReadonlyArray<string> => [
  plural(counts.packages.length, "package", "packages"),
  plural(
    Array.flatMap(counts.packages, (pkg) => pkg.modules).length,
    "module",
    "modules"
  ),
  plural(counts.lines, "line", "lines"),
];

export const LineCountsPageNoDeps = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: "LineCountsPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: {
    counts: {
      args: ({ props }) => ({ project: props.project }),
      query: GetLineCounts,
    },
  },
}).make({
  head: ({ props }) => [
    Head.title(`${LineCounts.kind.title} · ${props.project}`),
  ],
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    ViewFrame(h, {
      content: (counts: Counts) => [CountsTable(h, counts)],
      kind: LineCounts.kind,
      project: h.props.project,
      shown: h.queries.counts,
      summary,
    }),
});

export const LineCountsPage = LineCountsPageNoDeps.pipe(
  Component.provide(
    GetLineCounts.layer.pipe(Layer.provide(ViewerClient.layerHttp))
  )
);
