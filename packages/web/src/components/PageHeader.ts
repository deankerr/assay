import { Array } from "effect";
import type { Html } from "effect/ui/html";

import { Revision } from "./Revision.ts";

import "./PageHeader.css";

// What a page is about. A view's page names the project and, once its data
// has arrived, the revision that data came from.
export const PageHeader = <M>(
  h: Html.H<M>,
  options: {
    readonly project?: string;
    readonly revision?: string;
    readonly summary?: ReadonlyArray<string>;
    readonly title: string;
  }
) =>
  h.header
    .class("page-header")
    .children(
      h.h1.class("page-title").children(options.title),
      options.project !== undefined &&
        h.span.class("page-subject").children(options.project),
      options.revision !== undefined &&
        h.span
          .class("page-revision")
          .children("at ", Revision(h, options.revision)),
      options.summary !== undefined &&
        h.p.class("page-summary").children(Array.join(options.summary, " · "))
    );
