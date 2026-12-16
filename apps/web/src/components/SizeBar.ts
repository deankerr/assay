import * as stylex from "@stylexjs/stylex";
import { Array, Order } from "effect";
import type { Html } from "effect/ui/html";
import { Meter } from "effect/ui/kit";

import { size } from "./format.ts";
import { sx } from "./sx.ts";
import { color, radius, space } from "./tokens.stylex.ts";

const styles = stylex.create({
  indicator: {
    backgroundColor: color.mutedForeground,
    borderEndEndRadius: radius.sm,
    borderStartEndRadius: radius.sm,
    position: "absolute",
  },
  track: { blockSize: space.s1, position: "relative" },
});

// What every bar of a table is measured against, so that any two compare:
// the largest of the values, and at least 1.
export const largest = (values: ReadonlyArray<number>): number =>
  Array.match(values, {
    onEmpty: () => 1,
    onNonEmpty: (all) => Math.max(1, Array.max(all, Order.Number)),
  });

// A size in bytes as a bar, read out as the size.
export const SizeBar = <M>(
  h: Html.H<M>,
  options: {
    readonly key: string;
    readonly label: string;
    readonly max: number;
    readonly value: number;
  }
) =>
  Meter(h, {
    key: options.key,
    props: {
      max: options.max,
      value: options.value,
      valueText: size(options.value),
    },
    view: (meter) =>
      meter
        .root(h.div)
        .children(
          meter.label(h.span.attr("hidden", "")).children(options.label),
          meter
            .track(h.div.class(sx(styles.track)))
            .children(meter.indicator(h.div.class(sx(styles.indicator))))
        ),
  });
