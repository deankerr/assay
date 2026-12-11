import * as DomainRevision from "@module-viewer/domain/Revision";
import * as stylex from "@stylexjs/stylex";
import type { Html } from "effect/ui/html";

import { sx } from "../components/sx.ts";
import {
  color,
  line,
  radius,
  space,
  type,
} from "../components/tokens.stylex.ts";

const styles = stylex.create({
  root: {
    backgroundColor: color.muted,
    borderColor: color.border,
    borderRadius: radius.sm,
    borderStyle: "solid",
    borderWidth: line.hairline,
    color: color.foreground,
    fontFamily: type.mono,
    fontSize: type.textXs,
    paddingBlock: 0,
    paddingInline: space.s1,
  },
});

// A revision in short. The whole of it is in `data-revision`, for whoever
// reads the page and not the screen.
export const Revision = <M>(
  h: Html.H<M>,
  revision: typeof DomainRevision.Revision.Type
) =>
  h.code
    .class(sx(styles.root))
    .attr("data-revision", revision)
    .children(DomainRevision.short(revision));
