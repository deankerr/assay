import { Array, Match, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import type * as ViewData from "../queries/ViewData.ts";
import { AppRoute } from "../routes.ts";

import "./Notice.css";

// What a page says in place of what it would show.

export const Loading = <M>(h: Html.H<M>, what: string) =>
  h.p.class("notice").attr("role", "status").children(`Loading ${what}…`);

// There are none of something. What to say about it is added to what it
// returns.
export const Empty = <M>(h: Html.H<M>) => h.p.class("notice");

export const Problem = <M>(
  h: Html.H<M>,
  options: {
    readonly detail: string;
    readonly title: string;
    readonly tone: "danger" | "warning";
  }
) =>
  h.section
    .class("notice")
    .attrs({ "data-tone": options.tone, role: "alert" })
    .children(
      h.h2.class("notice-title").children(options.title),
      h.p.class("notice-detail").children(options.detail)
    );

export const UnknownProject = <M>(h: Html.H<M>, project: string) =>
  Problem(h, {
    detail: `The service has no project "${project}". Projects are added on the projects page.`,
    title: "No such project",
    tone: "warning",
  });

// A view that cannot be shown says what is not stored, and where to have it
// analysed.
// Only a request that could not be answered is a failure.
export const Failure = <M, A>(
  h: Html.H<M>,
  failure: AsyncResult.Failure<A, typeof ViewData.Failure.Type>
) =>
  Option.match(AsyncResult.error(failure), {
    onNone: () =>
      Problem(h, {
        detail: "The viewer stopped on an error it did not expect.",
        title: "Something went wrong",
        tone: "danger",
      }),
    onSome: (error) =>
      Match.valueTags(error, {
        RpcClientError: ({ message }) =>
          Problem(h, {
            detail: message,
            title: "The service could not be reached",
            tone: "danger",
          }),
        ProjectUnknown: ({ project }) => UnknownProject(h, project),
        ViewUnavailable: ({ missing, project }) =>
          Problem(h, {
            detail: `The view reads results that are not stored: ${Array.join(missing, ", ")}.`,
            title: "Nothing to show yet",
            tone: "warning",
          }).children(
            h.p
              .class("notice-detail")
              .children(
                h.a
                  .attr("href", AppRoute.Project.href({ params: { project } }))
                  .children(`Analyse ${project} on its page`)
              )
          ),
      }),
  });
