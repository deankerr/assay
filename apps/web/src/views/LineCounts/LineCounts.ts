import * as PackageInventory from "@module-viewer/results/PackageInventory";
import * as stylex from "@stylexjs/stylex";
import { Array, Effect, Layer, Order, Schema, pipe } from "effect";
import { Component, Head, Query } from "effect/ui";
import { Html } from "effect/ui/html";
import { Meter } from "effect/ui/kit";

import { count, plural } from "../../components/format.ts";
import { Path } from "../../components/Path.ts";
import { sx } from "../../components/sx.ts";
import * as Table from "../../components/Table.ts";
import { Tag } from "../../components/Tag.ts";
import {
  color,
  opacity,
  radius,
  size,
  space,
} from "../../components/tokens.stylex.ts";
import { serviceActions } from "../../internal/service.ts";
import * as PackagePalette from "../../parts/PackagePalette.ts";
import { paletteVars } from "../../parts/palette.stylex.ts";
import { ViewFrame } from "../../parts/ViewFrame.ts";
import { StoredTag } from "../../queries/StoredTag.ts";
import * as ViewData from "../../queries/ViewData.ts";
import * as ViewKind from "../ViewKind.ts";
import * as Counts from "./Counts.ts";

const styles = stylex.create({
  // The bars take the room the other columns leave, and never less than a
  // bar can be read in.
  bars: { inlineSize: "100%", minInlineSize: size.meter },
  indicator: {
    backgroundColor: paletteVars.category,
    borderEndEndRadius: radius.sm,
    borderStartEndRadius: radius.sm,
    position: "absolute",
  },
  key: {
    backgroundColor: color.mutedForeground,
    blockSize: space.s1,
    borderRadius: radius.sm,
    display: "inline-block",
    inlineSize: space.s3,
    marginInlineEnd: space.s1,
    verticalAlign: "middle",
  },
  legend: { marginInlineEnd: space.s3 },
  meter: { marginBlockStart: { default: space.s05, ":first-child": 0 } },
  track: { blockSize: space.s1, position: "relative" },
});

// What is counted, each drawn as a bar of its own strength.
const kinds = stylex.create({
  lines: { opacity: 1 },
  "test-lines": { opacity: opacity.recessive },
});

export const kind = ViewKind.make({
  description:
    "Lines of source and of tests in each module, grouped by package.",
  id: "line-counts",
  reads: [PackageInventory.kind],
  title: "Line counts",
});

// The counts of a project, derived from its package inventory.
export class Data extends Query.Service<Data>()("web/LineCounts", {
  args: { project: Schema.String },
  error: ViewData.Failure,
  staleTime: "10 seconds",
  success: ViewData.of(Counts.Counts),
  tags: [StoredTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const load = yield* ViewData.loader(kind);

      return ({ project }) =>
        load(project, (read) =>
          Effect.map(read(PackageInventory.kind), Counts.derive)
        );
    })
  );
}

type Package = typeof Counts.Package.Type;

type Module = typeof Counts.Module.Type;

// The longest bar: every bar on the page is measured against it, so any two
// compare. At least 1, so a project with no lines still has a range.
const largest = (counts: typeof Counts.Counts.Type): number =>
  pipe(
    Array.flatMap(counts.packages, (pkg) => pkg.modules),
    Array.flatMap((module) => [module.lines, module.testLines]),
    Array.match({
      onEmpty: () => 1,
      onNonEmpty: (lines) => Math.max(1, Array.max(lines, Order.Number)),
    })
  );

const Bar = <M>(
  h: Html.H<M>,
  options: {
    readonly key: string;
    readonly kind: keyof typeof kinds;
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
        .root(h.div.class(sx(styles.meter)))
        .children(
          meter.label(h.span.attr("hidden", "")).children(options.label),
          meter
            .track(h.div.class(sx(styles.track)))
            .children(
              meter.indicator(
                h.div.class(sx(styles.indicator, kinds[options.kind]))
              )
            )
        ),
  });

const ModuleRow = <M>(h: Html.H<M>, module: Module, max: number) =>
  Table.Row(h, { hover: true })
    .key(module.path)
    .children(
      Table.Name(h, { indent: 1 }).children(Path(h, module.name)),
      Table.Cell(h).children(module.public && Tag(h, "public")),
      Table.Count(h, module.lines),
      Table.Count(h, module.testLines),
      Table.Cell(h, { style: styles.bars }).children(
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
  options: { readonly category: PackagePalette.Category; readonly max: number }
) =>
  Table.Body(h, PackagePalette.within(options.category))
    .key(pkg.name)
    .attr("data-category", options.category)
    .children(
      Table.Row(h, { group: true }).children(
        Table.Name(h, { group: true, span: 2 }).children(
          PackagePalette.Label(h, {
            directory: pkg.directory,
            name: pkg.name,
          })
        ),
        Table.Count(h, pkg.lines),
        Table.Count(h, pkg.testLines),
        Table.Cell(h, { muted: true }).children(
          plural(pkg.modules.length, "module", "modules")
        )
      ),
      Array.map(pkg.modules, (module) => ModuleRow(h, module, options.max))
    );

const Key = <M>(h: Html.H<M>, kind: keyof typeof kinds, label: string) =>
  h.span
    .class(sx(styles.legend))
    .children(h.span.class(sx(styles.key, kinds[kind])), label);

const CountsTable = <M>(h: Html.H<M>, counts: typeof Counts.Counts.Type) => {
  const max = largest(counts);

  const palette = PackagePalette.make(
    Array.map(counts.packages, (pkg) => pkg.name)
  );

  return Table.Table(h).children(
    Table.Head(h, [
      Table.Column(h).children("Module"),
      Table.Column(h, { name: "Public" }),
      Table.Column(h, { numeric: true }).children("Lines"),
      Table.Column(h, { numeric: true }).children("Test lines"),
      Table.Column(h).children(
        Key(h, "lines", "lines"),
        Key(h, "test-lines", "test lines")
      ),
    ]),
    Array.map(counts.packages, (pkg) =>
      PackageRows(h, pkg, {
        category: PackagePalette.category(palette, pkg.name),
        max,
      })
    ),
    Table.Foot(h, [
      Table.Name(h, { span: 2 }).children("Project"),
      Table.Count(h, counts.lines),
      Table.Count(h, counts.testLines),
      Table.Cell(h),
    ])
  );
};

const summary = (counts: typeof Counts.Counts.Type): ReadonlyArray<string> => [
  plural(counts.packages.length, "package", "packages"),
  plural(
    Array.flatMap(counts.packages, (pkg) => pkg.modules).length,
    "module",
    "modules"
  ),
  plural(counts.lines, "line", "lines"),
];

export const PageNoDeps = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: "LineCountsPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: {
    counts: {
      args: ({ props }) => ({ project: props.project }),
      query: Data,
    },
  },
}).make({
  head: ({ props }) => [Head.title(`${kind.title} · ${props.project}`)],
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    ViewFrame(h, {
      content: (counts: typeof Counts.Counts.Type) => [CountsTable(h, counts)],
      kind,
      project: h.props.project,
      shown: h.queries.counts,
      summary,
    }),
});

export const Page = PageNoDeps.pipe(
  Component.provide(Data.layer.pipe(Layer.provide(serviceActions)))
);
