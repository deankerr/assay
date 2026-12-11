import type { Html } from "effect/ui/html";
import { Field, Input } from "effect/ui/kit";

import styles from "./TextField.module.css";

// A line of text to type, named by the label beside it.
export const TextField = <M>(
  h: Html.H<M>,
  options: {
    // Takes the room left on its line, where it is otherwise a fixed width.
    readonly fill?: boolean;
    readonly key: string;
    readonly label: string;
    readonly onUpdate: (value: string) => M;
    readonly placeholder?: string;
    readonly type?: "search" | "text";
    readonly value: string;
  }
) =>
  Field(h, {
    key: options.key,
    view: (field) =>
      field
        .root(
          h.div
            .class(styles.field)
            .attr("data-fill", options.fill === true ? "" : undefined)
        )
        .children(
          field.label(h.label.class(styles.label)).children(options.label),
          Input(h, {
            element: field.control(h.input.class(styles.input)),
            onUpdate: ({ value }) => options.onUpdate(value),
            props: { value: options.value },
          }).attrs({
            autocomplete: "off",
            placeholder: options.placeholder,
            spellcheck: "false",
            type: options.type ?? "text",
          })
        ),
  });
