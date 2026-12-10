import type * as ViewerApi from "@module-viewer/viewer-api";
import { Array, Layer, Option, Result, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { Command, analyzeCommand } from "../../components/Command.ts";
import { Listing } from "../../components/Listing.ts";
import {
  Empty,
  Failure,
  Loading,
  UnknownProject,
} from "../../components/Notice.ts";
import { PageFrame } from "../../components/PageFrame.ts";
import { Section } from "../../components/Section.ts";
import { Stored } from "../../components/Stored.ts";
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
const ViewRow = <M>(h: Html.H<M>, project: Project, kind: Kind) => {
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

const ViewList = <M>(h: Html.H<M>, project: Project) =>
  Section(h, "Views").children(
    Listing(h, ["View", "Shows", "Reads"]).children(
      h.tbody(Array.map(Views.kinds, (kind) => ViewRow(h, project, kind)))
    )
  );

const Data = <M>(h: Html.H<M>, project: Project) =>
  Section(h, "Data").children(
    Array.match(project.results, {
      onEmpty: () =>
        Empty(h).children(
          "Nothing is stored for this project. Analyse it with ",
          Command(h, analyzeCommand(project.name))
        ),
      onNonEmpty: (results) =>
        Listing(h, ["Result", "Version", "Stored"]).children(
          h.tbody(
            Array.map(results, (result) =>
              h.tr
                .key(`${result.kind}@${result.version}:${result.revision}`)
                .children(
                  h.th
                    .attr("scope", "row")
                    .class("listing-code")
                    .children(result.kind),
                  h.td(`v${result.version}`),
                  h.td(Stored(h, result))
                )
            )
          )
        ),
    })
  );

export const ProjectPageNoDeps = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: "ProjectPage",
  props: Schema.Struct({ project: Schema.String }),
  queries: { projects: { args: () => ({}), query: ListProjects } },
}).make({
  head: ({ props }) => [Head.title(props.project)],
  init: () => ({}),
  update: ($) => $.model,
  view: (h) => {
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
              onSome: (project) => [ViewList(h, project), Data(h, project)],
            }
          ),
      }),
      trail: Trail.project(name),
    });
  },
});

export const ProjectPage = ProjectPageNoDeps.pipe(
  Component.provide(
    ListProjects.layer.pipe(Layer.provide(ViewerClient.layerHttp))
  )
);
