import type * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Array, Layer, Match, Result, Schema, String } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AddProject } from "../commands/AddProject.ts";
import { RemoveProject } from "../commands/RemoveProject.ts";
import { Button } from "../components/Button.ts";
import { ConfirmDialog } from "../components/ConfirmDialog.ts";
import { plural } from "../components/format.ts";
import { Listing } from "../components/Listing.ts";
import { Empty, Failure, Loading } from "../components/Notice.ts";
import { OutcomeLine, unreachable } from "../components/OutcomeLine.ts";
import { PageFrame } from "../components/PageFrame.ts";
import { Section } from "../components/Section.ts";
import { Stored } from "../components/Stored.ts";
import { TextField } from "../components/TextField.ts";
import * as Trail from "../components/Trail.ts";
import { serviceActions } from "../internal/service.ts";
import { ListProjects } from "../queries/ListProjects.ts";
import { AppRoute } from "../routes.ts";
import * as ViewKind from "../views/ViewKind.ts";
import * as Views from "../views/Views.ts";

import "./ProjectsIndex.css";

const title = "Projects";

type Project = typeof ProjectActions.ProjectSummary.Type;

// How many of the views can be shown from what is stored for a project.
const viewsShown = (project: Project): number =>
  Array.filter(Views.kinds, (kind) =>
    Result.isSuccess(ViewKind.available(kind, project.results))
  ).length;

const ProjectsIndexMessage = UiSchema.TaggedEnum({
  // Asked to remove a project, which is done once it is confirmed.
  AskedRemove: { project: Schema.String },
  CancelledRemove: {},
  ConfirmedRemove: { project: Schema.String },
  EditedName: { value: Schema.String },
  EditedRoot: { value: Schema.String },
  FailedAdd: { reason: Schema.String },
  FailedRemove: { reason: Schema.String },
  SubmittedAdd: {},
  SucceededAdd: { project: Schema.String },
  SucceededRemove: { project: Schema.String },
});

type Message = typeof ProjectsIndexMessage.Type;

// What the last adding or removing came to, until the next one starts.
const Outcome = Schema.Union([
  Schema.TaggedStruct("Added", { project: Schema.String }),
  Schema.TaggedStruct("Removed", { project: Schema.String }),
  Schema.TaggedStruct("Failed", { reason: Schema.String }),
]);

const Model = Schema.Struct({
  // What is typed for the project to add.
  name: Schema.String,
  outcome: Schema.NullOr(Outcome),
  // The project asked to be removed, until that is confirmed or cancelled.
  removing: Schema.NullOr(Schema.String),
  root: Schema.String,
});

const describe = (outcome: typeof Outcome.Type): string =>
  Match.valueTags(outcome, {
    Added: ({ project }) => `Added ${project}. Analyse it on its page.`,
    Failed: ({ reason }) => reason,
    Removed: ({ project }) =>
      `Removed ${project} and everything stored for it.`,
  });

const ProjectRow = (h: Html.H<Message>, project: Project, removing: boolean) =>
  h.tr.key(project.name).children(
    h.th.attr("scope", "row").children(
      h.a
        .class("listing-code")
        .attr(
          "href",
          AppRoute.Project.href({ params: { project: project.name } })
        )
        .children(project.name)
    ),
    h.td.class("listing-muted").children(project.root),
    h.td(plural(viewsShown(project), "view", "views")),
    h.td(plural(project.results.length, "result", "results")),
    h.td(
      Array.match(project.results, {
        onEmpty: () => h.span.class("listing-muted").children("Not yet"),
        onNonEmpty: (results) => Stored(h, Array.headNonEmpty(results)),
      })
    ),
    h.td.class("listing-actions").children(
      ConfirmDialog(h, {
        ask: { label: "Remove", name: `Remove ${project.name}` },
        confirm: "Remove",
        description: `This removes ${project.name} from the service and deletes everything stored for it. Its checkout is not touched.`,
        key: `remove:${project.name}`,
        onClose: ProjectsIndexMessage.CancelledRemove(),
        onConfirm: ProjectsIndexMessage.ConfirmedRemove({
          project: project.name,
        }),
        onOpen: ProjectsIndexMessage.AskedRemove({ project: project.name }),
        open: removing,
        pending: h.isRunning(RemoveProject),
        title: `Remove ${project.name}?`,
      })
    )
  );

// A project is a name and the path of its checkout, which the service
// takes or refuses.
const AddForm = (h: Html.H<Message>, model: typeof Model.Type) => {
  const adding = h.isRunning(AddProject);

  return h.form
    .class("project-add")
    .attr("novalidate", "")
    .on("submit", ProjectsIndexMessage.SubmittedAdd())
    .children(
      TextField(h, {
        key: "name",
        label: "Name",
        onUpdate: (value) => ProjectsIndexMessage.EditedName({ value }),
        value: model.name,
      }),
      TextField(h, {
        fill: true,
        key: "root",
        label: "Checkout",
        onUpdate: (value) => ProjectsIndexMessage.EditedRoot({ value }),
        placeholder: "Path of its git checkout, on the service's machine",
        value: model.root,
      }),
      Button(h, { pending: adding, type: "submit" }).children(
        adding ? "Adding…" : "Add project"
      ),
      model.outcome !== null &&
        h.div.class("project-outcome").children(
          OutcomeLine(h, {
            failed: model.outcome._tag === "Failed",
            text: describe(model.outcome),
          })
        )
    );
};

export const ProjectsIndexNoDeps = Html.component({
  message: ProjectsIndexMessage,
  model: Model,
  name: "ProjectsIndex",
  queries: { projects: { args: () => ({}), query: ListProjects } },
}).make({
  head: () => [Head.title(title)],
  init: () => ({ name: "", outcome: null, removing: null, root: "" }),
  update: {
    AskedRemove: ($, { project }) => $.evolve({ removing: () => project }),
    CancelledRemove: ($) => $.evolve({ removing: () => null }),
    ConfirmedRemove: ($, { project }) =>
      $.evolve({ outcome: () => null }).run(
        RemoveProject.make({ project }).pipe(
          Command.match({
            onFailure: ({ message }) =>
              ProjectsIndexMessage.FailedRemove({
                reason: unreachable(message),
              }),
            onSuccess: () => ProjectsIndexMessage.SucceededRemove({ project }),
          })
        )
      ),
    EditedName: ($, { value }) => $.evolve({ name: () => value }),
    EditedRoot: ($, { value }) => $.evolve({ root: () => value }),
    FailedAdd: ($, { reason }) =>
      $.evolve({ outcome: () => ({ _tag: "Failed" as const, reason }) }),
    FailedRemove: ($, { reason }) =>
      $.evolve({
        outcome: () => ({ _tag: "Failed" as const, reason }),
        removing: () => null,
      }),
    SubmittedAdd: ($) =>
      $.evolve({ outcome: () => null }).run(
        AddProject.make({
          name: String.trim($.model.name),
          root: String.trim($.model.root),
        }).pipe(
          Command.match({
            onFailure: (error) =>
              ProjectsIndexMessage.FailedAdd({
                reason: Match.valueTags(error, {
                  ProjectExists: ({ project }) =>
                    `There is already a project "${project}".`,
                  ProjectRejected: ({ reason }) => reason,
                  RpcClientError: ({ message }) => unreachable(message),
                }),
              }),
            onSuccess: ({ name }) =>
              ProjectsIndexMessage.SucceededAdd({ project: name }),
          })
        )
      ),
    SucceededAdd: ($, { project }) =>
      $.evolve({
        name: () => "",
        outcome: () => ({ _tag: "Added" as const, project }),
        root: () => "",
      }),
    SucceededRemove: ($, { project }) =>
      $.evolve({
        outcome: () => ({ _tag: "Removed" as const, project }),
        removing: () => null,
      }),
  },
  view: (h, model) =>
    PageFrame(h, {
      children: [
        Section(h, title).children(
          AsyncResult.match(h.queries.projects, {
            onFailure: (failure) => Failure(h, failure),
            onInitial: () => Loading(h, "projects"),
            onSuccess: ({ value: projects }) => [
              Array.match(projects, {
                onEmpty: () =>
                  Empty(h).children("There are no projects yet. Add one."),
                onNonEmpty: (listed) =>
                  Listing(h, [
                    "Project",
                    "Checkout",
                    "Views",
                    "Data",
                    "Analysed",
                    "",
                  ]).children(
                    h.tbody(
                      Array.map(listed, (project) =>
                        ProjectRow(h, project, model.removing === project.name)
                      )
                    )
                  ),
              }),
              AddForm(h, model),
            ],
          })
        ),
      ],
      trail: Trail.projects,
    }),
});

export const ProjectsIndex = ProjectsIndexNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ListProjects.layer,
      AddProject.layer,
      RemoveProject.layer
    ).pipe(Layer.provide(serviceActions))
  )
);
