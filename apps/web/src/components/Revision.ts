import * as DomainRevision from "@module-viewer/domain/Revision";
import type { Html } from "effect/ui/html";

import "./Revision.css";

// A revision in short. The whole of it is in `data-revision`, for whoever
// reads the page and not the screen.
export const Revision = <M>(
  h: Html.H<M>,
  revision: typeof DomainRevision.Revision.Type
) =>
  h.code
    .class("revision")
    .attr("data-revision", revision)
    .children(DomainRevision.short(revision));
