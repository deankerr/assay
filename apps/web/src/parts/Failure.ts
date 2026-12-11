import { Array, Match, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import { Problem } from "../components/Notice.ts";
import type * as ViewData from "../queries/ViewData.ts";
import { AppRoute } from "../routes.ts";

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
        ProjectUnknown: ({ project }) => UnknownProject(h, project),
        RpcClientError: ({ message }) =>
          Problem(h, {
            detail: message,
            title: "The service could not be reached",
            tone: "danger",
          }),
        ViewUnavailable: ({ missing, project }) =>
          Problem(h, {
            detail: `The view reads results that are not stored: ${Array.join(missing, ", ")}.`,
            link: {
              href: AppRoute.Project.href({ params: { project } }),
              label: `Analyse ${project} on its page`,
            },
            title: "Nothing to show yet",
            tone: "warning",
          }),
      }),
  });
