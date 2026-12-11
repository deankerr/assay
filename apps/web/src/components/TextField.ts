import * as stylex from "@stylexjs/stylex";
import type { Html } from "effect/ui/html";
import { Field, Input } from "effect/ui/kit";

import { control } from "./Control.ts";
import { sx } from "./sx.ts";
import { color, size } from "./tokens.stylex.ts";

const styles = stylex.create({
  fill: { flexBasis: 0, flexGrow: 1, flexShrink: 1 },
  input: {
    inlineSize: size.columnLg,
    "::placeholder": { color: color.mutedForeground },
  },
  inputFill: {
    flexBasis: 0,
    flexGrow: 1,
    flexShrink: 1,
    inlineSize: "auto",
  },
});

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
) => {
  const fill = options.fill === true;

  return Field(h, {
    key: options.key,
    view: (field) =>
      field.root(h.div.class(sx(control.field, fill && styles.fill))).children(
        field.label(h.label.class(sx(control.label))).children(options.label),
        Input(h, {
          element: field.control(
            h.input.class(
              sx(control.box, styles.input, fill && styles.inputFill)
            )
          ),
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
};
