import { Array, Function, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import * as Kit from "effect/ui/kit";

import styles from "./Select.module.css";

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
        h.div.class(styles.field).children(
          select.label(h.div.class(styles.label)).children(label),
          select.trigger(h.button.class(styles.trigger)).children(
            h.span.class(styles.text).children(
              select.value(h.span),
              Array.map(items, (item) =>
                h.span
                  .key(item.value)
                  .class(styles.measure)
                  .attr("aria-hidden", "true")
                  .children(item.label)
              )
            ),
            select.icon(h.span.class(styles.caret))
          ),
          select.positioner(h.div.class(styles.positioner)).children(
            select.popup(h.div.class(styles.popup)).children(
              Array.map(items, (item) =>
                select
                  .item({
                    element: h.div.class(styles.item),
                    value: item.value,
                  })
                  .children(
                    select.itemText(h.div).children(item.label),
                    select
                      .itemIndicator({
                        element: h.span.class(styles.chosen),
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
