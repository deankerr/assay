import * as ViewerApi from "@module-viewer/domain/ViewerApi";
import * as ViewKind from "@module-viewer/domain/ViewKind";
import { Array, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { Command, analyzeCommand } from "../components/Command.ts";
import { plural } from "../components/format.ts";
import { Listing } from "../components/Listing.ts";
import { Empty, Failure, Loading } from "../components/Notice.ts";
import { PageFrame } from "../components/PageFrame.ts";
import { Section } from "../components/Section.ts";
import { Stored } from "../components/Stored.ts";
import * as Trail from "../components/Trail.ts";
import { ListProjects } from "../queries/ListProjects.ts";
import { AppRoute } from "../routes.ts";
import * as ViewerClient from "../services/ViewerClient.ts";

const title = "Projects";

type Project = typeof ViewerApi.ProjectSummary.Type;

// How many of the views can be shown from what is stored for a project.
const viewsShown = (project: Project): number => {
  const stored = Array.map(project.results, (result) => result.kind);

  return Array.filter(ViewerApi.views, (kind) =>
    Array.isReadonlyArrayEmpty(ViewKind.missing(kind, stored))
  ).length;
};

const ProjectRow = <M>(h: Html.H<M>, project: Project) =>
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
    h.td(plural(viewsShown(project), "view", "views")),
    h.td(plural(project.results.length, "result", "results")),
    h.td(
      Array.match(project.results, {
        onEmpty: () => [
          "Not yet. Run ",
          Command(h, analyzeCommand(project.name)),
        ],
        onNonEmpty: (results) => Stored(h, Array.headNonEmpty(results)),
      })
    )
  );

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
    PageFrame(h, {
      children: [
        Section(h, title).children(
          AsyncResult.match(h.queries.projects, {
            onFailure: (failure) => Failure(h, failure),
            onInitial: () => Loading(h, "projects"),
            onSuccess: ({ value: projects }) =>
              Array.match(projects, {
                onEmpty: () =>
                  Empty(h).children(
                    "No project is configured. Add one to module-viewer.jsonc."
                  ),
                onNonEmpty: (projects) =>
                  Listing(h, ["Project", "Views", "Data", "Analysed"]).children(
                    h.tbody(
                      Array.map(projects, (project) => ProjectRow(h, project))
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
    ListProjects.layer.pipe(Layer.provide(ViewerClient.layerHttp))
  )
);
