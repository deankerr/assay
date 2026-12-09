import * as ModuleSizes from "@module-viewer/domain/ModuleSizes";
import { Array, Layer, Order, Schema, pipe } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Head } from "effect/ui";
import { Html } from "effect/ui/html";
import { Meter } from "effect/ui/kit";

import { count, plural } from "../../components/format.ts";
import { Failure, Loading } from "../../components/Notice.ts";
import * as PackagePalette from "../../components/PackagePalette.ts";
import { PageHeader } from "../../components/PageHeader.ts";
import { GetModuleSizes } from "../../queries/GetModuleSizes.ts";
import * as ViewerClient from "../../services/ViewerClient.ts";

import "./ModuleSizesPage.css";

type Sizes = typeof ModuleSizes.ModuleSizes.Type;

type Package = typeof ModuleSizes.Package.Type;

type Module = typeof ModuleSizes.Module.Type;

// The longest bar: every bar on the page is measured against it, so any two
// compare. At least 1, so a project with no lines still has a range.
const largest = (sizes: Sizes): number =>
  pipe(
    Array.flatMap(sizes.packages, (pkg) => pkg.modules),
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
    .class("sizes-module")
    .children(
      h.th.attrs({ scope: "row", title: module.path }).children(module.name),
      h.td(module.public && h.span.class("tag").children("public")),
      Lines(h, module.lines),
      Lines(h, module.testLines),
      h.td.class("sizes-bars").children(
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
        .class("sizes-package")
        .children(
          h.th
            .attrs({ colspan: "2", scope: "rowgroup" })
            .children(
              PackagePalette.Swatch(h, options.category),
              h.span.class("sizes-package-name").children(pkg.name),
              h.span.class("sizes-package-directory").children(pkg.directory)
            ),
          Lines(h, pkg.lines),
          Lines(h, pkg.testLines),
          h.td
            .class("sizes-count")
            .children(plural(pkg.modules.length, "module", "modules"))
        ),
      Array.map(pkg.modules, (module) => ModuleRow(h, module, options.max))
    );

const SizesTable = <M>(h: Html.H<M>, sizes: Sizes) => {
  const max = largest(sizes);

  const palette = PackagePalette.make(
    Array.map(sizes.packages, (pkg) => pkg.name)
  );

  return h.table.class("sizes").children(
    h.thead(
      h.tr(
        h.th.attr("scope", "col").children("Module"),
        h.th.attrs({ "aria-label": "Public", scope: "col" }),
        h.th.attr("scope", "col").class("number").children("Lines"),
        h.th.attr("scope", "col").class("number").children("Test lines"),
        h.th
          .attr("scope", "col")
          .class("sizes-legend")
          .children(
            h.span.attr("data-kind", "lines").children("lines"),
            h.span.attr("data-kind", "test-lines").children("test lines")
          )
      )
    ),
    Array.map(sizes.packages, (pkg) =>
      PackageRows(h, pkg, {
        category: PackagePalette.category(palette, pkg.name),
        max,
      })
    ),
    h.tfoot(
      h.tr(
        h.th.attrs({ colspan: "2", scope: "row" }).children("Project"),
        Lines(h, sizes.lines),
        Lines(h, sizes.testLines),
        h.td
      )
    )
  );
};

const summary = (sizes: Sizes): ReadonlyArray<string> => [
  plural(sizes.packages.length, "package", "packages"),
  plural(
    Array.flatMap(sizes.packages, (pkg) => pkg.modules).length,
    "module",
    "modules"
  ),
  plural(sizes.lines, "line", "lines"),
];

export const ModuleSizesPageNoDeps = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: "ModuleSizesPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: {
    sizes: {
      args: ({ props }) => ({ project: props.project }),
      query: GetModuleSizes,
    },
  },
}).make({
  head: ({ props }) => [Head.title(`${ModuleSizes.title} · ${props.project}`)],
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
    const heading = { project: h.props.project, title: ModuleSizes.title };

    return h.section.class("page").children(
      AsyncResult.match(h.queries.sizes, {
        onFailure: (failure) => [PageHeader(h, heading), Failure(h, failure)],
        onInitial: () => [PageHeader(h, heading), Loading(h, "module sizes")],
        onSuccess: ({ value: { data, revision } }) => [
          PageHeader(h, { ...heading, revision, summary: summary(data) }),
          SizesTable(h, data),
        ],
      })
    );
  },
});

export const ModuleSizesPage = ModuleSizesPageNoDeps.pipe(
  Component.provide(
    GetModuleSizes.layer.pipe(Layer.provide(ViewerClient.layerHttp))
  )
);
