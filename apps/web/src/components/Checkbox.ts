import * as stylex from "@stylexjs/stylex";
import type { Html } from "effect/ui/html";
import * as Kit from "effect/ui/kit";

import { control } from "./Control.ts";
import { sx } from "./sx.ts";
import { color, line, radius, size, space } from "./tokens.stylex.ts";

const styles = stylex.create({
  box: {
    backgroundColor: {
      default: color.surface,
      ":is([data-checked])": color.accent,
    },
    blockSize: size.check,
    borderColor: {
      default: color.borderStrong,
      ":is([data-checked])": color.accent,
    },
    borderRadius: radius.sm,
    borderStyle: "solid",
    borderWidth: line.hairline,
    display: "inline-grid",
    inlineSize: size.check,
    padding: 0,
    placeItems: "center",
  },
  field: { gap: space.s1, whiteSpace: "nowrap" },
  // A tick, drawn as two sides of a turned box.
  tick: {
    blockSize: `calc(${size.check} / 2)`,
    borderBlockEndWidth: line.emphasis,
    borderBlockStartWidth: 0,
    borderColor: color.surface,
    borderInlineEndWidth: line.emphasis,
    borderInlineStartWidth: 0,
    borderStyle: "solid",
    inlineSize: `calc(${size.check} / 4)`,
    marginBlockEnd: line.emphasis,
    transform: "rotate(45deg)",
    visibility: { default: "visible", ":is([data-unchecked])": "hidden" },
  },
});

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
        .class(sx(control.field, styles.field))
        .children(
          checkbox
            .root(h.button.class(sx(styles.box)))
            .children(checkbox.indicator(h.span.class(sx(styles.tick)))),
          options.label
        ),
  });
