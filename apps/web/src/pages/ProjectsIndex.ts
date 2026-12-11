import type * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import { Array, Layer, Match, Result, Schema, String } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AddProject } from "../commands/AddProject.ts";
import { FormDialog } from "../components/FormDialog.ts";
import * as LinkList from "../components/LinkList.ts";
import { Empty, Loading } from "../components/Notice.ts";
import { unreachable } from "../components/OutcomeLine.ts";
import { Path } from "../components/Path.ts";
import { Section } from "../components/Section.ts";
import { TextField } from "../components/TextField.ts";
import { serviceActions } from "../internal/service.ts";
import { Failure } from "../parts/Failure.ts";
import { PageFrame } from "../parts/PageFrame.ts";
import { Stored } from "../parts/Stored.ts";
import * as Trail from "../parts/Trail.ts";
import { ListProjects } from "../queries/ListProjects.ts";
import { AppNavigation, AppRoute } from "../routes.ts";
import * as ViewKind from "../views/ViewKind.ts";
import * as Views from "../views/Views.ts";

const title = "Projects";

type Project = typeof ProjectActions.ProjectSummary.Type;

// How many of the views can be shown from what is stored for a project.
const viewsShown = (project: Project): number =>
  Array.filter(Views.kinds, (kind) =>
    Result.isSuccess(ViewKind.available(kind, project.results))
  ).length;

const ProjectsIndexMessage = UiSchema.TaggedEnum({
  ClosedAdd: {},
  EditedName: { value: Schema.String },
  EditedRoot: { value: Schema.String },
  FailedAdd: { reason: Schema.String },
  OpenedAdd: {},
  SubmittedAdd: {},
  SucceededAdd: { project: Schema.String },
});

type Message = typeof ProjectsIndexMessage.Type;

// What is typed for a project to add, and why the service last refused it.
const Offer = Schema.Struct({
  name: Schema.String,
  refused: Schema.NullOr(Schema.String),
  root: Schema.String,
});

// The offer being filled in, while the dialog for it is open.
const Model = Schema.Struct({ adding: Schema.NullOr(Offer) });

const blank: typeof Offer.Type = { name: "", refused: null, root: "" };

// What is said of a project in short: when it was last analysed, and how
// many of the views that leaves out, if any.
const Analysed = (h: Html.H<Message>, project: Project) =>
  Array.match(project.results, {
    onEmpty: () => [h.span("Not analysed")],
    onNonEmpty: (results) => {
      const shown = viewsShown(project);

      return [
        shown < Views.kinds.length &&
          h.span(`${shown} of ${Views.kinds.length} views`),
        Stored(h, Array.headNonEmpty(results)),
      ];
    },
  });

// A project is a name and the path of its checkout, which the service
// takes or refuses.
const AddProjectDialog = (
  h: Html.H<Message>,
  adding: (typeof Model.Type)["adding"]
) => {
  const offer = adding ?? blank;

  return FormDialog(h, {
    failure: offer.refused ?? undefined,
    fields: [
      TextField(h, {
        key: "name",
        label: "Name",
        onUpdate: (value) => ProjectsIndexMessage.EditedName({ value }),
        stacked: true,
        value: offer.name,
      }),
      TextField(h, {
        key: "root",
        label: "Checkout",
        onUpdate: (value) => ProjectsIndexMessage.EditedRoot({ value }),
        placeholder: "Path of its git checkout, on the service's machine",
        stacked: true,
        value: offer.root,
      }),
    ],
    key: "add",
    label: "Add project",
    onClose: ProjectsIndexMessage.ClosedAdd(),
    onOpen: ProjectsIndexMessage.OpenedAdd(),
    onSubmit: ProjectsIndexMessage.SubmittedAdd(),
    open: adding !== null,
    pending: h.isRunning(AddProject),
    submit: "Add project",
    title: "Add a project",
  });
};

export const ProjectsIndexNoDeps = Html.component({
  message: ProjectsIndexMessage,
  model: Model,
  name: "ProjectsIndex",
  queries: { projects: { args: () => ({}), query: ListProjects } },
}).make({
  head: () => [Head.title(title)],
  init: () => ({ adding: null }),
  update: {
    ClosedAdd: () => ({ adding: null }),
    EditedName: ($, { value }) => ({
      adding: { ...($.model.adding ?? blank), name: value },
    }),
    EditedRoot: ($, { value }) => ({
      adding: { ...($.model.adding ?? blank), root: value },
    }),
    FailedAdd: ($, { reason }) => ({
      adding: { ...($.model.adding ?? blank), refused: reason },
    }),
    OpenedAdd: () => ({ adding: blank }),
    SubmittedAdd: ($) => {
      const offer = $.model.adding ?? blank;

      return $.evolve({ adding: () => ({ ...offer, refused: null }) }).run(
        AddProject.make({
          name: String.trim(offer.name),
          root: String.trim(offer.root),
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
      );
    },
    // A project that was added is analysed next, which is done on its page.
    SucceededAdd: ($, { project }) =>
      $.evolve({ adding: () => null }).run(
        AppNavigation.Project.push({ params: { project } }).pipe(Command.asNoop)
      ),
  },
  view: (h, model) =>
    PageFrame(h, {
      children: [
        Section(h, title, [AddProjectDialog(h, model.adding)]).children(
          AsyncResult.match(h.queries.projects, {
            onFailure: (failure) => Failure(h, failure),
            onInitial: () => Loading(h, "projects"),
            onSuccess: ({ value: projects }) =>
              Array.match(projects, {
                onEmpty: () => Empty(h, "There are no projects yet."),
                onNonEmpty: (listed) =>
                  LinkList.LinkList(h).children(
                    Array.map(listed, (project) =>
                      LinkList.Item(h, {
                        aside: Analysed(h, project),
                        detail: [Path(h, project.root, { block: true })],
                        href: AppRoute.Project.href({
                          params: { project: project.name },
                        }),
                        key: project.name,
                        title: project.name,
                      })
                    )
                  ),
              }),
          })
        ),
      ],
      trail: Trail.projects,
    }),
});

export const ProjectsIndex = ProjectsIndexNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(ListProjects.layer, AddProject.layer).pipe(
      Layer.provide(serviceActions)
    )
  )
);
