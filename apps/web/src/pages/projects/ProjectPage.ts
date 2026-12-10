import * as DomainRevision from "@module-viewer/domain/Revision";
import * as RunReport from "@module-viewer/domain/RunReport";
import type * as ViewerApi from "@module-viewer/viewer-api";
import { Array, DateTime, Layer, Match, Option, Result, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AnalyzeProject } from "../../commands/AnalyzeProject.ts";
import { DeleteRevisions } from "../../commands/DeleteRevisions.ts";
import { Button } from "../../components/Button.ts";
import { instant, plural } from "../../components/format.ts";
import { Listing } from "../../components/Listing.ts";
import {
  Empty,
  Failure,
  Loading,
  UnknownProject,
} from "../../components/Notice.ts";
import { PageFrame } from "../../components/PageFrame.ts";
import { Revision } from "../../components/Revision.ts";
import { Section } from "../../components/Section.ts";
import * as Trail from "../../components/Trail.ts";
import { ListProjects } from "../../queries/ListProjects.ts";
import { AppRoute } from "../../routes.ts";
import * as ViewerClient from "../../services/ViewerClient.ts";
import * as ViewKind from "../../views/ViewKind.ts";
import * as Views from "../../views/Views.ts";

import "./ProjectPage.css";

type Project = typeof ViewerApi.ProjectSummary.Type;

type Kind = (typeof Views.kinds)[number];

// A view is a link once a revision has everything it reads. Until then it
// says which of the results it reads are not stored.
const ProjectPageMessage = UiSchema.TaggedEnum({
  ClickedAnalyze: {},
  // Every revision in the list, or the one whose row was clicked.
  ClickedDelete: { revisions: Schema.Array(Schema.String) },
  FailedAnalyze: { reason: Schema.String },
  FailedDelete: { reason: Schema.String },
  SucceededAnalyze: { report: RunReport.RunReport },
  SucceededDelete: { revisions: Schema.Int },
});

type Message = typeof ProjectPageMessage.Type;

// What the last analysis or removal came to, until the next one starts.
const Outcome = Schema.Union([
  Schema.TaggedStruct("Analysed", { report: RunReport.RunReport }),
  Schema.TaggedStruct("Deleted", { revisions: Schema.Int }),
  Schema.TaggedStruct("Failed", { reason: Schema.String }),
]);

const ViewRow = (h: Html.H<Message>, project: Project, kind: Kind) => {
  const missing = Result.match(ViewKind.available(kind, project.results), {
    onFailure: Array.map((read) => read.id),
    onSuccess: () => [],
  });

  return h.tr.key(kind.id).children(
    h.th.attr("scope", "row").children(
      Array.match(missing, {
        onEmpty: () =>
          h.a
            .attr(
              "href",
              AppRoute.View.href({
                params: { project: project.name, view: kind.id },
              })
            )
            .children(kind.title),
        onNonEmpty: () => h.span.class("listing-muted").children(kind.title),
      })
    ),
    h.td(kind.description),
    h.td.class("view-reads").children(
      Array.map(kind.reads, ({ id }) =>
        h.span
          .key(id)
          .class("listing-code")
          .attr("data-missing", Array.contains(missing, id) ? "" : undefined)
          .children(id)
      )
    )
  );
};

const ViewList = (h: Html.H<Message>, project: Project) =>
  Section(h, "Views").children(
    Listing(h, ["View", "Shows", "Reads"]).children(
      h.tbody(Array.map(Views.kinds, (kind) => ViewRow(h, project, kind)))
    )
  );

// What is stored for a project at one revision, as the Data table lists it.
interface StoredRevision {
  readonly results: ReadonlyArray<Project["results"][number]>;
  readonly revision: string;
}

// Newest first, as the results are.
const storedRevisions = (project: Project): ReadonlyArray<StoredRevision> =>
  Array.map(
    Array.dedupe(Array.map(project.results, (result) => result.revision)),
    (revision) => ({
      results: Array.filter(
        project.results,
        (result) => result.revision === revision
      ),
      revision,
    })
  );

const RevisionRow = (
  h: Html.H<Message>,
  { results, revision }: StoredRevision
) =>
  h.tr.key(revision).children(
    h.th.attr("scope", "row").children(Revision(h, revision)),
    h.td
      .class("stored-results")
      .children(
        Array.map(results, (result) =>
          h.span
            .key(`${result.kind}@${result.version}`)
            .class("listing-code")
            .children(`${result.kind} v${result.version}`)
        )
      ),
    h.td(
      Array.match(results, {
        onEmpty: () => [],
        onNonEmpty: (stored) => [
          h.time
            .attr("datetime", DateTime.formatIso(stored[0].storedAt))
            .children(instant(stored[0].storedAt)),
        ],
      })
    ),
    h.td.class("stored-actions").children(
      Button(h, { tone: "danger" })
        .attr("aria-label", `Delete revision ${DomainRevision.short(revision)}`)
        .disabled(h.isRunning(DeleteRevisions))
        .on(
          "click",
          ProjectPageMessage.ClickedDelete({ revisions: [revision] })
        )
        .children("Delete")
    )
  );

const describe = (outcome: typeof Outcome.Type): string =>
  Match.valueTags(outcome, {
    Analysed: ({ report }) => {
      const computed = Array.filter(
        report.results,
        (result) => result.outcome === "computed"
      ).length;

      return computed === 0
        ? `Already analysed at ${DomainRevision.short(report.revision)}: nothing to compute.`
        : `Analysed at ${DomainRevision.short(report.revision)}: ${plural(computed, "result", "results")} computed.`;
    },
    Deleted: ({ revisions }) =>
      `Deleted ${plural(revisions, "revision", "revisions")}.`,
    Failed: ({ reason }) => reason,
  });

// What can be done to a project's data, and what the last of it came to.
const Actions = (
  h: Html.H<Message>,
  project: Project,
  outcome: typeof Outcome.Type | null
) => {
  const analysing = h.isRunning(AnalyzeProject);

  const revisions = Array.map(
    storedRevisions(project),
    (stored) => stored.revision
  );

  return h.div.class("data-actions").children(
    Button(h)
      .disabled(analysing)
      .on("click", ProjectPageMessage.ClickedAnalyze())
      .children(analysing ? "Analysing…" : "Analyse"),
    Array.isReadonlyArrayNonEmpty(revisions) &&
      Button(h, { tone: "danger" })
        .disabled(h.isRunning(DeleteRevisions))
        .on("click", ProjectPageMessage.ClickedDelete({ revisions }))
        .children("Delete all"),
    outcome !== null &&
      h.p
        .class("data-outcome")
        .attrs({
          "data-tone": outcome._tag === "Failed" ? "danger" : undefined,
          role: outcome._tag === "Failed" ? "alert" : "status",
        })
        .children(describe(outcome))
  );
};

const Data = (
  h: Html.H<Message>,
  project: Project,
  outcome: typeof Outcome.Type | null
) =>
  Section(h, "Data").children(
    Actions(h, project, outcome),
    Array.match(storedRevisions(project), {
      onEmpty: () =>
        Empty(h).children("Nothing is stored for this project yet."),
      onNonEmpty: (revisions) =>
        Listing(h, ["Revision", "Results", "Stored", ""]).children(
          h.tbody(Array.map(revisions, (stored) => RevisionRow(h, stored)))
        ),
    })
  );

export const ProjectPageNoDeps = Html.component({
  message: ProjectPageMessage,
  model: Schema.Struct({ outcome: Schema.NullOr(Outcome) }),
  name: "ProjectPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: { projects: { args: () => ({}), query: ListProjects } },
}).make({
  head: ({ props }) => [Head.title(props.project)],
  init: () => ({ outcome: null }),
  update: {
    ClickedAnalyze: ($) =>
      $.evolve({ outcome: () => null }).run(
        AnalyzeProject.make({ project: $.props.project }).pipe(
          Command.match({
            onFailure: (error) =>
              ProjectPageMessage.FailedAnalyze({
                reason: Match.valueTags(error, {
                  AnalysisFailed: ({ reason }) =>
                    `The checkout could not be read: ${reason}`,
                  ProjectUnknown: ({ project }) =>
                    `"${project}" is not a project in module-viewer.jsonc.`,
                  RequestFailed: ({ reason }) =>
                    `The viewer server could not be reached: ${reason}`,
                }),
              }),
            onSuccess: (report) =>
              ProjectPageMessage.SucceededAnalyze({ report }),
          })
        )
      ),
    ClickedDelete: ($, { revisions }) =>
      $.evolve({ outcome: () => null }).run(
        DeleteRevisions.make({ project: $.props.project, revisions }).pipe(
          Command.match({
            onFailure: ({ reason }) =>
              ProjectPageMessage.FailedDelete({
                reason: `The viewer server could not be reached: ${reason}`,
              }),
            onSuccess: () =>
              ProjectPageMessage.SucceededDelete({
                revisions: revisions.length,
              }),
          })
        )
      ),
    FailedAnalyze: ($, { reason }) =>
      $.evolve({ outcome: () => ({ _tag: "Failed" as const, reason }) }),
    FailedDelete: ($, { reason }) =>
      $.evolve({ outcome: () => ({ _tag: "Failed" as const, reason }) }),
    SucceededAnalyze: ($, { report }) =>
      $.evolve({ outcome: () => ({ _tag: "Analysed" as const, report }) }),
    SucceededDelete: ($, { revisions }) =>
      $.evolve({ outcome: () => ({ _tag: "Deleted" as const, revisions }) }),
  },
  view: (h, model) => {
    const name = h.props.project;

    return PageFrame(h, {
      children: AsyncResult.match(h.queries.projects, {
        onFailure: (failure) => [Failure(h, failure)],
        onInitial: () => [Loading(h, name)],
        onSuccess: ({ value: projects }) =>
          Option.match(
            Array.findFirst(projects, (project) => project.name === name),
            {
              onNone: () => [UnknownProject(h, name)],
              onSome: (project) => [
                ViewList(h, project),
                Data(h, project, model.outcome),
              ],
            }
          ),
      }),
      trail: Trail.project(name),
    });
  },
});

export const ProjectPage = ProjectPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ListProjects.layer,
      AnalyzeProject.layer,
      DeleteRevisions.layer
    ).pipe(Layer.provide(ViewerClient.layerHttp))
  )
);
