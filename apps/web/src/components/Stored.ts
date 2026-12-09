import type * as ResultEntry from "@module-viewer/domain/ResultEntry";
import { DateTime } from "effect";
import type { Html } from "effect/ui/html";

import { instant } from "./format.ts";
import { Revision } from "./Revision.ts";

import "./Stored.css";

// The revision a stored result was computed from, and when it was stored.
export const Stored = <M>(
  h: Html.H<M>,
  result: typeof ResultEntry.ResultEntry.Type
) =>
  h.span
    .class("stored")
    .children(
      Revision(h, result.revision),
      h.time
        .attr("datetime", DateTime.formatIso(result.storedAt))
        .children(instant(result.storedAt))
    );
