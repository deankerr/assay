import * as DomainRevision from "@module-viewer/domain/Revision";
import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import * as Task from "@module-viewer/service-control/Task";
import * as stylex from "@stylexjs/stylex";
import { Array, DateTime, Layer, Match, Option, Result, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AnalyzeProject } from "../../commands/AnalyzeProject.ts";
import { DeleteRevisions } from "../../commands/DeleteRevisions.ts";
import { RefreshStored } from "../../commands/RefreshStored.ts";
import { RemoveProject } from "../../commands/RemoveProject.ts";
import { Button } from "../../components/Button.ts";
import { ConfirmDialog } from "../../components/ConfirmDialog.ts";
import { instant, plural } from "../../components/format.ts";
import * as LinkList from "../../components/LinkList.ts";
import { Empty, Loading } from "../../components/Notice.ts";
import { OutcomeLine, unreachable } from "../../components/OutcomeLine.ts";
import { Path } from "../../components/Path.ts";
import { Section } from "../../components/Section.ts";
import { sx } from "../../components/sx.ts";
import * as Table from "../../components/Table.ts";
import { color, space } from "../../components/tokens.stylex.ts";
import { serviceActions, serviceControl } from "../../internal/service.ts";
import { Failure, UnknownProject } from "../../parts/Failure.ts";
import { PageFrame } from "../../parts/PageFrame.ts";
import { Revision } from "../../parts/Revision.ts";
import * as Trail from "../../parts/Trail.ts";
import { ListProjects } from "../../queries/ListProjects.ts";
import { WatchTasks } from "../../queries/WatchTasks.ts";
import { AppNavigation, AppRoute } from "../../routes.ts";
import * as ViewKind from "../../views/ViewKind.ts";
import * as Views from "../../views/Views.ts";

const styles = stylex.create({
  checkout: { color: color.mutedForeground },
  missing: { color: color.warning },
  outcome: { marginBlockEnd: space.s2 },
  // Wide enough for a revision, what is stored for it and when.
  revisions: { minInlineSize: "36rem" },
});

type Project = typeof ProjectActions.ProjectSummary.Type;

type Kind = (typeof Views.kinds)[number];

const ProjectPageMessage = UiSchema.TaggedEnum({
  ClickedAnalyze: {},
  // The service's tasks changed, so what is stored may have.
  TasksChanged: {},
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

// A view is a link once a revision has everything it reads. Until then it
// says which of the results it reads are not stored.
const ViewItem = (h: Html.H<Message>, project: Project, kind: Kind) => {
  const missing = Result.match(ViewKind.available(kind, project.results), {
    onFailure: Array.map((read) => read.id),
    onSuccess: () => [],
  });

  const shown = Array.isReadonlyArrayEmpty(missing);

  return LinkList.Item(h, {
    aside: [
      !shown &&
        h.span
          .class(sx(styles.missing))
          .attr("data-missing", "")
          .children(`Not stored: ${Array.join(missing, ", ")}`),
    ],
    detail: [kind.description],
    href: shown
      ? AppRoute.View.href({
          params: { project: project.name, view: kind.id },
        })
      : undefined,
    key: kind.id,
    title: kind.title,
  });
};

const ViewList = (h: Html.H<Message>, project: Project) =>
  Section(h, "Views").children(
    LinkList.LinkList(h).children(
      Array.map(Views.kinds, (kind) => ViewItem(h, project, kind))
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
  Table.Row(h, { ruled: true })
    .key(revision)
    .children(
      Table.Name(h).children(Revision(h, revision)),
      Table.Cell(h, { muted: true }).children(
        Array.match(results, {
          onEmpty: () => [],
          onNonEmpty: (stored) => [
            h.time
              .attr("datetime", DateTime.formatIso(stored[0].storedAt))
              .children(instant(stored[0].storedAt)),
          ],
        })
      ),
      Table.Cell(h).children(
        Array.join(
          Array.map(results, (result) => `${result.kind} v${result.version}`),
          " · "
        )
      ),
      Table.Cell(h, { shrink: true }).children(
        Button(h, {
          disabled: h.isRunning(DeleteRevisions),
          onPress: ProjectPageMessage.ClickedDelete({ revisions: [revision] }),
          tone: "danger",
        })
          .attr(
            "aria-label",
            `Delete revision ${DomainRevision.short(revision)}`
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

// What is stored for a project, what can be done to it, and what the last of
// that came to.
const Data = (
  h: Html.H<Message>,
  project: Project,
  outcome: typeof Outcome.Type | null,
  // The service is analysing the project, whoever asked.
  busy: boolean
) => {
  const analysing = h.isRunning(AnalyzeProject) || busy;
  const stored = storedRevisions(project);

  return Section(h, "Data", [
    Array.isReadonlyArrayNonEmpty(stored) &&
      Button(h, {
        disabled: h.isRunning(DeleteRevisions),
        onPress: ProjectPageMessage.ClickedDelete({
          revisions: Array.map(stored, ({ revision }) => revision),
        }),
        tone: "danger",
      }).children("Delete all"),
    Button(h, {
      onPress: ProjectPageMessage.ClickedAnalyze(),
      pending: analysing,
    }).children(analysing ? "Analysing…" : "Analyse"),
  ]).children(
    outcome !== null &&
      h.div.class(sx(styles.outcome)).children(
        OutcomeLine(h, {
          failed: outcome._tag === "Failed",
          text: describe(outcome),
        })
      ),
    Array.match(stored, {
      onEmpty: () => Empty(h, "Nothing is stored for this project yet."),
      onNonEmpty: (revisions) =>
        Table.Table(h, { style: styles.revisions }).children(
          Table.Head(h, [
            Table.Column(h).children("Revision"),
            Table.Column(h).children("Stored"),
            Table.Column(h).children("Results"),
            Table.Column(h, { name: "Delete" }),
          ]),
          Table.Body(h).children(
            Array.map(revisions, (revision) => RevisionRow(h, revision))
          )
        ),
    })
  );
};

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
  ]).children(Path(h, project.root, { block: true, style: styles.checkout }));

export const ProjectPageNoDeps = Html.component({
  message: ProjectPageMessage,
  model: Schema.Struct({
    outcome: Schema.NullOr(Outcome),
    removing: Schema.NullOr(Removing),
  }),
  name: "ProjectPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: {
    projects: { args: () => ({}), query: ListProjects },
    tasks: {
      args: () => ({}),
      onChange: () => ProjectPageMessage.TasksChanged(),
      query: WatchTasks,
    },
  },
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
    TasksChanged: ($) => $.run(RefreshStored.make({}).pipe(Command.asNoop)),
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
                Data(
                  h,
                  project,
                  model.outcome,
                  Array.some(
                    AsyncResult.getOrElse(h.queries.tasks, () => []),
                    (task) =>
                      Task.isRunning(task) &&
                      task.kind === "analysis" &&
                      task.subject === project.name
                  )
                ),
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
      RemoveProject.layer,
      RefreshStored.layer,
      WatchTasks.layer
    ).pipe(Layer.provide([serviceActions, serviceControl]))
  )
);
