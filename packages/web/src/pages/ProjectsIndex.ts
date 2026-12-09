import * as ModuleDependencies from "@module-viewer/domain/ModuleDependencies";
import * as ModuleSizes from "@module-viewer/domain/ModuleSizes";
import type * as ViewerApi from "@module-viewer/domain/ViewerApi";
import { Array, DateTime, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { instant } from "../components/format.ts";
import {
  Command,
  Failure,
  Loading,
  analyzeCommand,
} from "../components/Notice.ts";
import { PageHeader } from "../components/PageHeader.ts";
import { Revision } from "../components/Revision.ts";
import { ListProjects } from "../queries/ListProjects.ts";
import { AppRoute } from "../routes.ts";
import * as ViewerClient from "../services/ViewerClient.ts";

import "./ProjectsIndex.css";

const title = "Projects";

const Results = <M>(
  h: Html.H<M>,
  project: typeof ViewerApi.ProjectSummary.Type
) =>
  h.table
    .class("results")
    .children(
      h.thead(
        h.tr(
          h.th.attr("scope", "col").children("Stored"),
          h.th.attr("scope", "col").children("Revision"),
          h.th.attr("scope", "col").children("When")
        )
      ),
      h.tbody(
        Array.map(project.results, (result) =>
          h.tr
            .key(`${result.kind}@${result.version}:${result.input}`)
            .children(
              h.td.class("results-kind").children(result.kind),
              h.td(Revision(h, result.input)),
              h.td(
                h.time
                  .attr("datetime", DateTime.formatIso(result.storedAt))
                  .children(instant(result.storedAt))
              )
            )
        )
      )
    );

const Project = <M>(
  h: Html.H<M>,
  project: typeof ViewerApi.ProjectSummary.Type
) => {
  const params = { project: project.name };

  return h.li
    .key(project.name)
    .class("project")
    .children(
      h.h2.class("project-name").children(project.name),
      Array.match(project.results, {
        onEmpty: () =>
          h.p
            .class("project-empty")
            .children(
              "Nothing is stored for this project. Analyse it with ",
              Command(h, analyzeCommand(project.name))
            ),
        onNonEmpty: () => [
          h.nav
            .class("project-views")
            .attr("aria-label", `Views of ${project.name}`)
            .children(
              h.a
                .attr("href", AppRoute.ModuleSizes.href({ params }))
                .children(ModuleSizes.title),
              h.a
                .attr("href", AppRoute.ModuleDependencies.href({ params }))
                .children(ModuleDependencies.title)
            ),
          Results(h, project),
        ],
      })
    );
};

export const ProjectsIndexNoDeps = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: "ProjectsIndex",
  queries: { projects: { args: () => ({}), query: ListProjects } },
}).make({
  head: () => [Head.title(title)],
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.section.class("page").children(
      PageHeader(h, { title }),
      AsyncResult.match(h.queries.projects, {
        onFailure: (failure) => Failure(h, failure),
        onInitial: () => Loading(h, "projects"),
        onSuccess: ({ value: projects }) =>
          Array.match(projects, {
            onEmpty: () =>
              h.p
                .class("project-empty")
                .children(
                  "No project is configured. Add one to module-viewer.jsonc."
                ),
            onNonEmpty: (projects) =>
              h.ul
                .class("projects")
                .children(
                  Array.map(projects, (project) => Project(h, project))
                ),
          }),
      })
    ),
});

export const ProjectsIndex = ProjectsIndexNoDeps.pipe(
  Component.provide(
    ListProjects.layer.pipe(Layer.provide(ViewerClient.layerHttp))
  )
);
