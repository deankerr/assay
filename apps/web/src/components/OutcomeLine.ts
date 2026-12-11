import * as stylex from "@stylexjs/stylex";
import type { Html } from "effect/ui/html";

import { sx } from "./sx.ts";
import { color } from "./tokens.stylex.ts";

const styles = stylex.create({
  base: { color: color.mutedForeground, margin: 0 },
  failed: { color: color.danger },
});

// What the last thing asked of the service came to. A failure is announced
// at once, anything else when the reader is next idle.
export const OutcomeLine = <M>(
  h: Html.H<M>,
  options: { readonly failed: boolean; readonly text: string }
) =>
  h.p
    .class(sx(styles.base, options.failed && styles.failed))
    .attr("role", options.failed ? "alert" : "status")
    .children(options.text);

export const unreachable = (message: string): string =>
  `The service could not be reached: ${message}`;
