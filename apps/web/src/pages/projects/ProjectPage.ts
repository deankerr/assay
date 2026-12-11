import * as DomainRevision from "@module-viewer/domain/Revision";
import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Array, DateTime, Layer, Match, Option, Result, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AnalyzeProject } from "../../commands/AnalyzeProject.ts";
import { DeleteRevisions } from "../../commands/DeleteRevisions.ts";
import { RemoveProject } from "../../commands/RemoveProject.ts";
import { Button } from "../../components/Button.ts";
import { ConfirmDialog } from "../../components/ConfirmDialog.ts";
import { instant, plural } from "../../components/format.ts";
import { Listing } from "../../components/Listing.ts";
import {
  Empty,
  Failure,
  Loading,
  UnknownProject,
} from "../../components/Notice.ts";
import { OutcomeLine, unreachable } from "../../components/OutcomeLine.ts";
import { PageFrame } from "../../components/PageFrame.ts";
import { Revision } from "../../components/Revision.ts";
import { Section } from "../../components/Section.ts";
import * as Trail from "../../components/Trail.ts";
import { serviceActions } from "../../internal/service.ts";
import { ListProjects } from "../../queries/ListProjects.ts";
import { AppNavigation, AppRoute } from "../../routes.ts";
import * as ViewKind from "../../views/ViewKind.ts";
import * as Views from "../../views/Views.ts";

import "./ProjectPage.css";

type Project = typeof ProjectActions.ProjectSummary.Type;

type Kind = (typeof Views.kinds)[number];

// A view is a link once a revision has everything it reads. Until then it
// says which of the results it reads are not stored.
const ProjectPageMessage = UiSchema.TaggedEnum({
  ClickedAnalyze: {},
  // Every revision in the list, or the one whose row was clicked.
  ClickedDelete: { revisions: Schema.Array(Schema.String) },
  FailedAnalyze: { reason: Schema.String },
  FailedDelete: { reason: Schema.String },
  FailedRemove: { reason: Schema.String },
  // Asked to remove the project, which is done once it is confirmed.
  RemoveAsked: {},
  RemoveCancelled: {},
  RemoveConfirmed: {},
  SucceededRemove: {},
  SucceededAnalyze: { report: ProjectActions.RunReport },
  SucceededDelete: { revisions: Schema.Int },
});

type Message = typeof ProjectPageMessage.Type;

// What the last analysis or removal came to, until the next one starts.
const Outcome = Schema.Union([
  Schema.TaggedStruct("Analysed", { report: ProjectActions.RunReport }),
  Schema.TaggedStruct("Deleted", { revisions: Schema.Int }),
  Schema.TaggedStruct("Failed", { reason: Schema.String }),
]);

// The removal that is being confirmed, and why it last failed.
const Removing = Schema.Struct({ failed: Schema.NullOr(Schema.String) });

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
    h.td.class("listing-actions").children(
      Button(h, {
        disabled: h.isRunning(DeleteRevisions),
        onPress: ProjectPageMessage.ClickedDelete({ revisions: [revision] }),
        tone: "danger",
      })
        .attr("aria-label", `Delete revision ${DomainRevision.short(revision)}`)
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
    Button(h, {
      onPress: ProjectPageMessage.ClickedAnalyze(),
      pending: analysing,
    }).children(analysing ? "Analysing…" : "Analyse"),
    Array.isReadonlyArrayNonEmpty(revisions) &&
      Button(h, {
        disabled: h.isRunning(DeleteRevisions),
        onPress: ProjectPageMessage.ClickedDelete({ revisions }),
        tone: "danger",
      }).children("Delete all"),
    outcome !== null &&
      OutcomeLine(h, {
        failed: outcome._tag === "Failed",
        text: describe(outcome),
      })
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

// Where the project is read from, and the way to have the service forget it.
const Checkout = (
  h: Html.H<Message>,
  project: Project,
  removing: typeof Removing.Type | null
) =>
  Section(h, "Checkout", [
    ConfirmDialog(h, {
      ask: { label: "Remove project" },
      confirm: "Remove",
      description: `This removes ${project.name} from the service and deletes everything stored for it. Its checkout is not touched.`,
      failure: removing?.failed ?? undefined,
      key: "remove",
      onClose: ProjectPageMessage.RemoveCancelled(),
      onConfirm: ProjectPageMessage.RemoveConfirmed(),
      onOpen: ProjectPageMessage.RemoveAsked(),
      open: removing !== null,
      pending: h.isRunning(RemoveProject),
      title: `Remove ${project.name}?`,
    }),
  ]).children(h.p.class("checkout-path").children(project.root));

export const ProjectPageNoDeps = Html.component({
  message: ProjectPageMessage,
  model: Schema.Struct({
    outcome: Schema.NullOr(Outcome),
    removing: Schema.NullOr(Removing),
  }),
  name: "ProjectPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: { projects: { args: () => ({}), query: ListProjects } },
}).make({
  head: ({ props }) => [Head.title(props.project)],
  init: () => ({ outcome: null, removing: null }),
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
                    `The service has no project "${project}".`,
                  RpcClientError: ({ message }) => unreachable(message),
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
            onFailure: ({ message }) =>
              ProjectPageMessage.FailedDelete({
                reason: unreachable(message),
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
    FailedRemove: ($, { reason }) =>
      $.evolve({ removing: () => ({ failed: reason }) }),
    RemoveAsked: ($) => $.evolve({ removing: () => ({ failed: null }) }),
    RemoveCancelled: ($) => $.evolve({ removing: () => null }),
    RemoveConfirmed: ($) =>
      $.evolve({ removing: () => ({ failed: null }) }).run(
        RemoveProject.make({ project: $.props.project }).pipe(
          Command.match({
            onFailure: ({ message }) =>
              ProjectPageMessage.FailedRemove({
                reason: unreachable(message),
              }),
            onSuccess: () => ProjectPageMessage.SucceededRemove(),
          })
        )
      ),
    SucceededAnalyze: ($, { report }) =>
      $.evolve({ outcome: () => ({ _tag: "Analysed" as const, report }) }),
    SucceededDelete: ($, { revisions }) =>
      $.evolve({ outcome: () => ({ _tag: "Deleted" as const, revisions }) }),
    // There is no page for a project that is gone.
    SucceededRemove: ($) =>
      $.run(AppNavigation.Projects.push().pipe(Command.asNoop)),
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
                Checkout(h, project, model.removing),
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
      DeleteRevisions.layer,
      RemoveProject.layer
    ).pipe(Layer.provide(serviceActions))
  )
);
