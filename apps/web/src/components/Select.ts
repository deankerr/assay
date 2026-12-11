import * as stylex from "@stylexjs/stylex";
import { Array, Function, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import * as Kit from "effect/ui/kit";

import { control } from "./Control.ts";
import { sx } from "./sx.ts";
import { color, line, radius, size, space } from "./tokens.stylex.ts";
import { topLayer } from "./TopLayer.ts";

const styles = stylex.create({
  caret: {
    borderBlockStartColor: color.mutedForeground,
    borderBlockStartStyle: "solid",
    borderBlockStartWidth: size.caret,
    borderInlineColor: "transparent",
    borderInlineStyle: "solid",
    borderInlineWidth: size.caret,
  },
  chosen: { color: color.mutedForeground },
  // Every label is laid in the one cell and only the chosen one shows, so the
  // trigger is as wide as its widest label whichever is chosen.
  cell: { gridColumnStart: "1", gridRowStart: "1" },
  item: {
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":is([data-highlighted])": color.muted,
    },
    blockSize: size.row,
    cursor: "pointer",
    display: "flex",
    gap: space.s3,
    justifyContent: "space-between",
    outlineStyle: "none",
    paddingInline: space.s2,
    whiteSpace: "nowrap",
  },
  measure: { blockSize: 0, visibility: "hidden" },
  popup: {
    backgroundColor: color.surface,
    borderColor: color.borderStrong,
    borderRadius: radius.sm,
    borderStyle: "solid",
    borderWidth: line.hairline,
    maxBlockSize: "var(--available-height)",
    minInlineSize: "var(--anchor-width)",
    overflowY: "auto",
    overscrollBehavior: "contain",
    paddingBlock: space.s1,
  },
  text: { display: "grid", whiteSpace: "nowrap" },
  trigger: {
    alignItems: "center",
    cursor: "pointer",
    display: "inline-flex",
    gap: space.s2,
    textAlign: "start",
  },
});

const SelectMessage = UiSchema.TaggedEnum({
  PickedItem: { value: Schema.String },
  RequestedCloseList: {},
  RequestedOpenList: {},
});

// One value, where a list that takes several holds an array of them.
const isOne = Schema.is(Schema.String);

const SelectEvents = UiSchema.TaggedEnum({
  Picked: { value: Schema.String },
});

// One of a few things to choose, named by the label beside it. Whoever places
// it holds what is chosen. Whether its list is open is its own.
export const Select = Html.component({
  events: SelectEvents,
  message: SelectMessage,
  model: Schema.Struct({ open: Schema.Boolean }),
  name: "Select",
  props: Schema.Struct({
    // Every choice. A value is never empty, which would read as no choice.
    items: Schema.Array(Kit.SelectItem),
    label: Schema.String,
    value: Schema.String,
  }),
}).make({
  init: () => ({ open: false }),
  update: {
    PickedItem: ($, { value }) =>
      $.evolve({ open: false }).emit(SelectEvents.Picked({ value })),
    RequestedCloseList: ($) => $.evolve({ open: false }),
    RequestedOpenList: ($) => $.evolve({ open: true }),
  },
  view: (h, model) => {
    const { items, label, value } = h.props;

    return Kit.Select(h, {
      onEmit: {
        Picked: ({ value: picked }) =>
          isOne(picked)
            ? SelectMessage.PickedItem({ value: picked })
            : undefined,
        RequestedClose: () => SelectMessage.RequestedCloseList(),
        RequestedOpen: () => SelectMessage.RequestedOpenList(),
        Settled: Function.constUndefined,
      },
      props: {
        align: "start",
        alignItemWithTrigger: false,
        items,
        modal: false,
        open: model.open,
        sideOffset: 2,
        value,
      },
      view: (select) =>
        h.div.class(sx(control.field)).children(
          select.label(h.div.class(sx(control.label))).children(label),
          select
            .trigger(h.button.class(sx(control.box, styles.trigger)))
            .children(
              h.span.class(sx(styles.text)).children(
                select.value(h.span.class(sx(styles.cell))),
                Array.map(items, (item) =>
                  h.span
                    .key(item.value)
                    .class(sx(styles.cell, styles.measure))
                    .attr("aria-hidden", "true")
                    .children(item.label)
                )
              ),
              select.icon(h.span.class(sx(styles.caret)))
            ),
          select.positioner(h.div.class(sx(topLayer.place))).children(
            select
              .popup(h.div.class(sx(topLayer.content, styles.popup)))
              .children(
                Array.map(items, (item) =>
                  select
                    .item({
                      element: h.div.class(sx(styles.item)),
                      value: item.value,
                    })
                    .children(
                      select.itemText(h.div).children(item.label),
                      select
                        .itemIndicator({
                          element: h.span.class(sx(styles.chosen)),
                          value: item.value,
                        })
                        ?.children("✓")
                    )
                )
              )
          )
        ),
    });
  },
});
