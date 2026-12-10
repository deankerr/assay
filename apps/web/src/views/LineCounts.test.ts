import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import * as fixtures from "../internal/service.fixture.ts";
import * as LineCounts from "./LineCounts.ts";

const LineCountsPageTest = LineCounts.PageNoDeps.pipe(
  Component.provide(LineCounts.Data.layer)
);

// The page over what a server holds: it reads the inventory stored for the
// project and counts from that.
const analysed = fixtures.served.pipe(Layer.provideMerge(TestHost.layer()));

describe("LineCounts page", () => {
  it.effect("names the view, its project and revision, and the totals", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(LineCountsPageTest, {
        project: "shop",
      });

      yield* play
        .expect(HtmlLocator.role("heading", { level: 1, name: "Line counts" }))
        .toHaveAttribute("aria-current", "page");
      yield* play
        .expect(HtmlLocator.role("link", { name: "shop" }))
        .toHaveAttribute("href", "/projects/shop");
      yield* play
        .expect(Locator.text("3f2a9c1"))
        .toHaveAttribute("data-revision", fixtures.revision);
      yield* play
        .expect(Locator.text("2 packages · 4 modules · 1,505 lines"))
        .toExist();
      yield* play
        .expect(Locator.tag("tfoot"))
        .toHaveText(/Project\s*1,505\s*360/u);
    }).pipe(Effect.provide(analysed))
  );

  it.effect("lists each package's modules with their lines and a bar", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(LineCountsPageTest, {
        project: "shop",
      });

      yield* play.expect(Locator.className("table-group")).toHaveCount(2);
      yield* play
        .expect(
          Locator.and(Locator.tag("tbody"), Locator.attr("data-category", "1"))
        )
        .toHaveText(/@shop\/core\s*packages\/core\s*1,265\s*300\s*3 modules/u);
      yield* play
        .expect(HtmlLocator.role("rowheader", { name: "Order/pricing.ts" }))
        .toExist();
      yield* play.expect(Locator.attr("title")).toBeAbsent();
      yield* play
        .expect(Locator.text("public", { exact: true }))
        .toHaveCount(2);
      yield* play
        .expect(HtmlLocator.role("meter", { name: "Lines of Order.ts" }))
        .toHaveAttribute("aria-valuetext", "1,200");
      yield* play
        .expect(
          HtmlLocator.role("meter", { name: "Test lines of Checkout.ts" })
        )
        .toHaveAttribute("aria-valuetext", "60");
    }).pipe(Effect.provide(analysed))
  );

  it.effect("says why there is nothing to show, and how to analyse", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(LineCountsPageTest, {
        project: "blog",
      });

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/not stored: package-inventory\./u);
      yield* play
        .expect(HtmlLocator.role("link", { name: "Analyse blog on its page" }))
        .toHaveAttribute("href", "/projects/blog");
      yield* play.expect(Locator.tag("table")).toBeAbsent();
    }).pipe(Effect.provide(analysed))
  );

  it.effect("says when the project is not one that is configured", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(LineCountsPageTest, {
        project: "nope",
      });

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/No such project/u);
      yield* play.expect(Locator.tag("table")).toBeAbsent();
    }).pipe(Effect.provide(analysed))
  );
});
