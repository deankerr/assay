import type * as ResultEntry from "@module-viewer/domain/ResultEntry";
import * as stylex from "@stylexjs/stylex";
import { DateTime } from "effect";
import type { Html } from "effect/ui/html";

import { instant } from "../components/format.ts";
import { sx } from "../components/sx.ts";
import { color, space } from "../components/tokens.stylex.ts";
import { Revision } from "./Revision.ts";

const styles = stylex.create({
  root: {
    alignItems: "baseline",
    color: color.mutedForeground,
    display: "inline-flex",
    gap: space.s2,
    whiteSpace: "nowrap",
  },
});

// The revision a stored result was computed from, and when it was stored.
export const Stored = <M>(
  h: Html.H<M>,
  result: typeof ResultEntry.ResultEntry.Type
) =>
  h.span
    .class(sx(styles.root))
    .children(
      Revision(h, result.revision),
      h.time
        .attr("datetime", DateTime.formatIso(result.storedAt))
        .children(instant(result.storedAt))
    );
