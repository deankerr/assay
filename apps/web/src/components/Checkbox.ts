import type { Html } from "effect/ui/html";
import * as Kit from "effect/ui/kit";

import styles from "./Checkbox.module.css";

// Something that is so or is not, named by the label after it.
export const Checkbox = <M>(
  h: Html.H<M>,
  options: {
    readonly checked: boolean;
    readonly key: string;
    readonly label: string;
    readonly onToggle: (checked: boolean) => M;
  }
) =>
  Kit.Checkbox(h, {
    key: options.key,
    onEmit: { Toggled: ({ checked }) => options.onToggle(checked) },
    props: { checked: options.checked },
    view: (checkbox) =>
      h.label
        .class(styles.field)
        .children(
          checkbox
            .root(h.button.class(styles.box))
            .children(checkbox.indicator(h.span.class(styles.tick))),
          options.label
        ),
  });
