import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { GetModuleSizes } from "../../queries/GetModuleSizes.ts";
import * as fixtures from "../../services/ViewerClient.fixture.ts";
import { ModuleSizesPageNoDeps } from "./ModuleSizesPage.ts";

const ModuleSizesPageTest = ModuleSizesPageNoDeps.pipe(
  Component.provide(GetModuleSizes.layer)
);

const stored = fixtures
  .viewer({ moduleSizes: () => Effect.succeed(fixtures.moduleSizes) })
  .pipe(Layer.provideMerge(TestHost.layer()));

const nothingStored = fixtures
  .viewer()
  .pipe(Layer.provideMerge(TestHost.layer()));

describe("ModuleSizesPage", () => {
  it.effect("shows the revision the sizes were read at, and the totals", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleSizesPageTest, {
        project: "shop",
      });

      yield* play
        .expect(HtmlLocator.role("heading", { name: "Module sizes" }))
        .toExist();
      yield* play
        .expect(Locator.text("3f2a9c1"))
        .toHaveAttribute("title", fixtures.revision);
      yield* play
        .expect(Locator.text("2 packages · 3 modules · 1,480 lines"))
        .toExist();
      yield* play
        .expect(Locator.tag("tfoot"))
        .toHaveText(/Project\s*1,480\s*360/u);
    }).pipe(Effect.provide(stored))
  );

  it.effect("lists each package's modules with their lines and a bar", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleSizesPageTest, {
        project: "shop",
      });

      yield* play.expect(Locator.className("sizes-package")).toHaveCount(2);
      yield* play
        .expect(
          Locator.and(Locator.tag("tbody"), Locator.attr("data-category", "1"))
        )
        .toHaveText(/@shop\/core\s*packages\/core\s*1,240\s*300\s*2 modules/u);
      yield* play
        .expect(HtmlLocator.role("rowheader", { name: "Order/pricing" }))
        .toHaveAttribute("title", "packages/core/src/Order/pricing.ts");
      yield* play
        .expect(Locator.text("public", { exact: true }))
        .toHaveCount(2);
      yield* play
        .expect(HtmlLocator.role("meter", { name: "Lines of Order" }))
        .toHaveAttribute("aria-valuetext", "1,200");
      yield* play
        .expect(HtmlLocator.role("meter", { name: "Test lines of Checkout" }))
        .toHaveAttribute("aria-valuetext", "60");
    }).pipe(Effect.provide(stored))
  );

  it.effect("says why there is nothing to show, and how to analyse", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleSizesPageTest, {
        project: "shop",
      });

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/No import graph is stored for shop\./u);
      yield* play.expect(Locator.text("bun run viewer analyze shop")).toExist();
      yield* play.expect(Locator.tag("table")).toBeAbsent();
    }).pipe(Effect.provide(nothingStored))
  );
});
