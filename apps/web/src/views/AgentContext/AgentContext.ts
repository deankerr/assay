import * as AgentDocs from "@module-viewer/results/AgentDocs";
import * as stylex from "@stylexjs/stylex";
import { Array, Effect, Layer, Match, Schema } from "effect";
import { Component, Head, Query } from "effect/ui";
import { Html } from "effect/ui/html";

import { plural, size } from "../../components/format.ts";
import { Empty } from "../../components/Notice.ts";
import { Path } from "../../components/Path.ts";
import { Section } from "../../components/Section.ts";
import { SizeBar, largest } from "../../components/SizeBar.ts";
import * as Table from "../../components/Table.ts";
import { Tag } from "../../components/Tag.ts";
import { size as sizes } from "../../components/tokens.stylex.ts";
import { serviceActions } from "../../internal/service.ts";
import { ViewFrame } from "../../parts/ViewFrame.ts";
import { StoredTag } from "../../queries/StoredTag.ts";
import * as ViewData from "../../queries/ViewData.ts";
import * as ViewKind from "../ViewKind.ts";
import * as Context from "./Context.ts";

const styles = stylex.create({
  // The bars take the room the other columns leave, and never less than a
  // bar can be read in.
  bars: { inlineSize: "100%", minInlineSize: sizes.meter },
});

export const kind = ViewKind.make({
  description:
    "The instruction files and skills agents read, by size and by when they read them.",
  id: "agent-context",
  reads: [AgentDocs.kind],
  title: "Agent context",
});

export class Data extends Query.Service<Data>()("web/AgentContext", {
  args: { project: Schema.String },
  error: ViewData.Failure,
  staleTime: "10 seconds",
  success: ViewData.of(Context.Context),
  tags: [StoredTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const load = yield* ViewData.loader(kind);

      return ({ project }) =>
        load(project, (read) =>
          Effect.map(read(AgentDocs.kind), Context.derive)
        );
    })
  );
}

type Instructions = typeof Context.Instructions.Type;

type Reference = typeof Context.Reference.Type;

type Skill = typeof Context.Skill.Type;

const Bar = <M>(h: Html.H<M>, options: Parameters<typeof SizeBar>[1]) =>
  Table.Cell(h, { style: styles.bars }).children(SizeBar(h, options));

const Size = <M>(h: Html.H<M>, bytes: number) =>
  Table.Cell(h, { muted: bytes === 0, numeric: true }).children(size(bytes));

const whenRead = (directory: string): string =>
  directory === "" ? "at start" : `in ${directory}/`;

const referenceRead = (reference: Reference): string =>
  Match.value(reference.kind).pipe(
    Match.when("import", () => "imported"),
    Match.when("mention", () => "pointed at"),
    Match.when("broken", () => "not found"),
    Match.exhaustive
  );

const ReferenceRow = <M>(h: Html.H<M>, reference: Reference, max: number) =>
  Table.Row(h, { hover: true })
    .key(reference.path)
    .children(
      Table.Name(h, { indent: 1 }).children(Path(h, reference.path)),
      Table.Cell(h, { muted: true }).children(referenceRead(reference)),
      Table.Count(h, reference.files),
      Size(h, reference.bytes),
      reference.kind === "import"
        ? Bar(h, {
            key: `import:${reference.path}`,
            label: `Size of ${reference.path}`,
            max,
            value: reference.bytes,
          })
        : Table.Cell(h)
    );

const InstructionRows = <M>(
  h: Html.H<M>,
  instructions: Instructions,
  max: number
) =>
  Table.Body(h)
    .key(instructions.path)
    .children(
      Table.Row(h, { group: true }).children(
        Table.Name(h, { group: true }).children(Path(h, instructions.path)),
        Table.Cell(h).children(whenRead(instructions.directory)),
        Table.Count(
          h,
          1 +
            Array.filter(
              instructions.references,
              ({ kind }) => kind === "import"
            ).length
        ),
        Size(h, instructions.loaded),
        Bar(h, {
          key: `instructions:${instructions.path}`,
          label: `Size of ${instructions.path}`,
          max,
          value: instructions.loaded,
        })
      ),
      Array.map(instructions.references, (reference) =>
        ReferenceRow(h, reference, max)
      )
    );

const InstructionsTable = <M>(
  h: Html.H<M>,
  instructions: ReadonlyArray<Instructions>
) => {
  const max = largest(Array.map(instructions, ({ loaded }) => loaded));

  return Table.Table(h, {
    columns: [undefined, "sm", "xs", "sm", "lg"],
  }).children(
    Table.Head(h, [
      Table.Column(h).children("File"),
      Table.Column(h).children("Read"),
      Table.Column(h, { numeric: true }).children("Files"),
      Table.Column(h, { numeric: true }).children("Size"),
      Table.Column(h, { name: "Size as a bar" }),
    ]),
    Array.map(instructions, (each) => InstructionRows(h, each, max))
  );
};

const SkillRow = <M>(h: Html.H<M>, skill: Skill, max: number) =>
  Table.Row(h, { hover: true })
    .key(skill.directory)
    .children(
      Table.Name(h).children(
        skill.name,
        Table.Note(h).children(Path(h, skill.directory))
      ),
      Size(h, skill.description),
      Size(h, skill.skillFile),
      Table.Count(h, skill.files),
      Size(h, skill.total),
      Bar(h, {
        key: `skill:${skill.directory}`,
        label: `Description of ${skill.name}`,
        max,
        value: skill.description,
      })
    );

const total = (skills: ReadonlyArray<Skill>, of: (skill: Skill) => number) =>
  Array.reduce(skills, 0, (sum, skill) => sum + of(skill));

const SkillsTable = <M>(h: Html.H<M>, skills: ReadonlyArray<Skill>) => {
  const max = largest(Array.map(skills, ({ description }) => description));

  return Table.Table(h, {
    columns: [undefined, "sm", "sm", "xs", "sm", "lg"],
  }).children(
    Table.Head(h, [
      Table.Column(h).children("Skill"),
      Table.Column(h, { numeric: true }).children("Description"),
      Table.Column(h, { numeric: true }).children("SKILL.md"),
      Table.Column(h, { numeric: true }).children("Files"),
      Table.Column(h, { numeric: true }).children("All files"),
      Table.Column(h, { name: "Description as a bar" }),
    ]),
    Table.Body(h).children(
      Array.map(skills, (skill) => SkillRow(h, skill, max))
    ),
    Table.Foot(h, [
      Table.Name(h).children(plural(skills.length, "skill", "skills")),
      Size(
        h,
        total(skills, ({ description }) => description)
      ),
      Size(
        h,
        total(skills, ({ skillFile }) => skillFile)
      ),
      Table.Count(
        h,
        total(skills, ({ files }) => files)
      ),
      Size(
        h,
        total(skills, ({ total: all }) => all)
      ),
      Table.Cell(h),
    ])
  );
};

const Content = <M>(h: Html.H<M>, context: typeof Context.Context.Type) => [
  Section(h, "Instructions").children(
    Array.isReadonlyArrayNonEmpty(context.instructions)
      ? InstructionsTable(h, context.instructions)
      : Empty(h, "No AGENTS.md or CLAUDE.md.")
  ),
  Section(
    h,
    "Skills",
    Array.map(context.links, (link) => Tag(h, link))
  ).children(
    Array.isReadonlyArrayNonEmpty(context.skills)
      ? SkillsTable(h, context.skills)
      : Empty(h, "No skills in .agents/skills or .claude/skills.")
  ),
];

const summary = (
  context: typeof Context.Context.Type
): ReadonlyArray<string> => [
  `${size(context.atStart)} at start`,
  plural(context.instructions.length, "instruction file", "instruction files"),
  plural(context.skills.length, "skill", "skills"),
];

export const PageNoDeps = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: "AgentContextPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: {
    context: {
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
      content: (context: typeof Context.Context.Type) => Content(h, context),
      kind,
      project: h.props.project,
      shown: h.queries.context,
      summary,
    }),
});

export const Page = PageNoDeps.pipe(
  Component.provide(Data.layer.pipe(Layer.provide(serviceActions)))
);
