import type { Html } from "effect/ui/html";

import styles from "./OutcomeLine.module.css";

// What the last thing asked of the service came to. A failure is announced
// at once, anything else when the reader is next idle.
export const OutcomeLine = <M>(
  h: Html.H<M>,
  options: { readonly failed: boolean; readonly text: string }
) =>
  h.p
    .class(styles.outcome)
    .attrs({
      "data-tone": options.failed ? "danger" : undefined,
      role: options.failed ? "alert" : "status",
    })
    .children(options.text);

export const unreachable = (message: string): string =>
  `The service could not be reached: ${message}`;
