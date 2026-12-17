import * as DependencyDocs from "@module-viewer/results/DependencyDocs";
import * as stylex from "@stylexjs/stylex";
import { Array, Effect, Layer, Match, Schema } from "effect";
import { Component, Head, Query } from "effect/ui";
import { Html } from "effect/ui/html";

import { plural, size } from "../../components/format.ts";
import { Empty } from "../../components/Notice.ts";
import { Path } from "../../components/Path.ts";
import { SizeBar, largest } from "../../components/SizeBar.ts";
import * as Table from "../../components/Table.ts";
import { Tag } from "../../components/Tag.ts";
import { size as sizes } from "../../components/tokens.stylex.ts";
import { serviceActions } from "../../internal/service.ts";
import { ViewFrame } from "../../parts/ViewFrame.ts";
import { StoredTag } from "../../queries/StoredTag.ts";
import * as ViewData from "../../queries/ViewData.ts";
import * as ViewKind from "../ViewKind.ts";
import * as Installed from "./Installed.ts";

const styles = stylex.create({
  // The bars take the room the other columns leave, and never less than a
  // bar can be read in.
  bars: { inlineSize: "100%", minInlineSize: sizes.meter },
});

export const kind = ViewKind.make({
  description:
    "The instruction files, llms.txt and skills that installed packages ship, and what they point at.",
  id: "installed-docs",
  reads: [DependencyDocs.kind],
  title: "Installed agent docs",
});

export class Data extends Query.Service<Data>()("web/InstalledDocs", {
  args: { project: Schema.String },
  error: ViewData.Failure,
  staleTime: "10 seconds",
  success: ViewData.of(Installed.Installed),
  tags: [StoredTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const load = yield* ViewData.loader(kind);

      return ({ project }) =>
        load(project, (read) =>
          Effect.map(read(DependencyDocs.kind), Installed.derive)
        );
    })
  );
}

type Package = typeof Installed.Package.Type;

type Doc = typeof Installed.Doc.Type;

const Size = <M>(h: Html.H<M>, bytes: number) =>
  Table.Cell(h, { muted: bytes === 0, numeric: true }).children(size(bytes));

const kindName = (doc: Doc): string =>
  Match.value(doc.kind).pipe(
    Match.when("instructions", () => "instructions"),
    Match.when("llms", () => "llms.txt"),
    Match.when("skill", () => "skill"),
    Match.exhaustive
  );

const DocRow = <M>(h: Html.H<M>, pkg: Package, doc: Doc, max: number) =>
  Table.Row(h, { hover: true })
    .key(`${doc.kind}:${doc.name}`)
    .children(
      Table.Name(h, { indent: 1 }).children(
        doc.kind === "skill" ? doc.name : Path(h, doc.name)
      ),
      Table.Cell(h, { muted: true }).children(kindName(doc)),
      Table.Count(h, doc.files),
      Size(h, doc.bytes),
      Table.Count(h, doc.pointsAtFiles),
      Size(h, doc.pointsAt),
      Table.Cell(h, { style: styles.bars }).children(
        SizeBar(h, {
          key: `${pkg.name}:${doc.kind}:${doc.name}`,
          label: `Size of ${doc.name} in ${pkg.name}`,
          max,
          value: doc.bytes,
        })
      )
    );

const PackageRows = <M>(h: Html.H<M>, pkg: Package, max: number) =>
  Table.Body(h)
    .key(pkg.name)
    .children(
      Table.Row(h, { group: true }).children(
        Table.Name(h, { group: true, span: 2 }).children(
          pkg.name,
          Table.Note(h).children(pkg.version),
          pkg.direct && Tag(h, "direct")
        ),
        Table.Count(
          h,
          Array.reduce(pkg.docs, 0, (sum, doc) => sum + doc.files)
        ),
        Size(h, pkg.bytes),
        Table.Cell(h),
        Table.Cell(h),
        Table.Cell(h)
      ),
      Array.map(pkg.docs, (doc) => DocRow(h, pkg, doc, max))
    );

const PackagesTable = <M>(h: Html.H<M>, packages: ReadonlyArray<Package>) => {
  const max = largest(
    Array.flatMap(packages, ({ docs }) => Array.map(docs, ({ bytes }) => bytes))
  );

  return Table.Table(h, {
    columns: [undefined, "sm", "xs", "sm", "xs", "sm", "lg"],
  }).children(
    Table.Head(h, [
      Table.Column(h).children("Package"),
      Table.Column(h).children("Kind"),
      Table.Column(h, { numeric: true }).children("Files"),
      Table.Column(h, { numeric: true }).children("Size"),
      Table.Column(h, { numeric: true }).children("Points at"),
      Table.Column(h, { numeric: true }).children("Their size"),
      Table.Column(h, { name: "Size as a bar" }),
    ]),
    Array.map(packages, (pkg) => PackageRows(h, pkg, max))
  );
};

const summary = (
  installed: typeof Installed.Installed.Type
): ReadonlyArray<string> => [
  `${plural(installed.packages.length, "package", "packages")} of ${installed.installed}`,
  `${Array.filter(installed.packages, ({ direct }) => direct).length} direct`,
];

export const PageNoDeps = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: "InstalledDocsPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: {
    installed: {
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
      content: (installed: typeof Installed.Installed.Type) => [
        Array.isReadonlyArrayNonEmpty(installed.packages)
          ? PackagesTable(h, installed.packages)
          : Empty(h, "No installed package ships docs for agents."),
      ],
      kind,
      project: h.props.project,
      shown: h.queries.installed,
      summary,
    }),
});

export const Page = PageNoDeps.pipe(
  Component.provide(Data.layer.pipe(Layer.provide(serviceActions)))
);
