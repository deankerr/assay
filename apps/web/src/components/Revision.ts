import * as DomainRevision from "@module-viewer/domain/Revision";
import type { Html } from "effect/ui/html";

import "./Revision.css";

// A revision in short, with the whole of it on hover.
export const Revision = <M>(
  h: Html.H<M>,
  revision: typeof DomainRevision.Revision.Type
) =>
  h.code
    .class("revision")
    .attr("title", revision)
    .children(DomainRevision.short(revision));
