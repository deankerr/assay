import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { GetModuleDependencies } from "../../queries/GetModuleDependencies.ts";
import * as fixtures from "../../services/ViewerClient.fixture.ts";
import { ModuleDependenciesPageNoDeps } from "./ModuleDependenciesPage.ts";

const ModuleDependenciesPageTest = ModuleDependenciesPageNoDeps.pipe(
  Component.provide(GetModuleDependencies.layer)
);

const stored = fixtures
  .viewer({
    moduleDependencies: () => Effect.succeed(fixtures.moduleDependencies),
  })
  .pipe(Layer.provideMerge(TestHost.layer()));

const nothingStored = fixtures
  .viewer()
  .pipe(Layer.provideMerge(TestHost.layer()));

const node = (name: string) =>
  HtmlLocator.role("img", { name: new RegExp(`^${name} in `, "u") });

const edges = Locator.inside(
  Locator.className("graph-edges"),
  Locator.className("graph-edge")
);

const hint = Locator.text("Point at a module");

describe("ModuleDependenciesPage", () => {
  it.effect("draws a node for each module and a curve for each import", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play
        .expect(Locator.text("3f2a9c1"))
        .toHaveAttribute("title", fixtures.revision);
      yield* play
        .expect(Locator.text("4 modules · 5 dependencies · 1 cycle"))
        .toExist();
      yield* play.expect(HtmlLocator.role("img")).toHaveCount(4);
      yield* play.expect(edges).toHaveCount(5);
      yield* play
        .expect(Locator.and(edges, Locator.attr("data-type-only")))
        .toHaveCount(2);
      yield* play.expect(node("Order/tax")).toHaveAttribute("data-cyclic");
      yield* play.expect(node("Order")).toHaveAttribute("data-cyclic", false);
    }).pipe(Effect.provide(stored))
  );

  it.effect("marks what the module pointed at imports and is imported by", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play.expect(hint).toExist();

      yield* play.fire(node("Order"), "pointerenter", { pointerType: "mouse" });

      yield* play
        .expect(Locator.className("graph-details"))
        .toHaveText(
          /Order\s*@shop\/core\s*1,200 lines\s*imports 2\s*imported by 1/u
        );
      yield* play
        .expect(node("Order"))
        .toHaveAttribute("data-relation", "active");
      yield* play
        .expect(node("Checkout"))
        .toHaveAttribute("data-relation", "importing");
      yield* play
        .expect(node("Order/pricing"))
        .toHaveAttribute("data-relation", "imported");
      yield* play
        .expect(Locator.and(edges, Locator.attr("data-relation")))
        .toHaveCount(3);

      yield* play.fire(node("Order"), "pointerleave");

      yield* play.expect(hint).toExist();
    }).pipe(Effect.provide(stored))
  );

  it.effect("shows the same for the module that has the focus", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play.focus(node("Order/tax"));

      yield* play
        .expect(Locator.className("graph-details"))
        .toHaveText(/in a cycle with Order\/pricing/u);
      yield* play
        .expect(node("Order/pricing"))
        .toHaveAttribute("data-relation", "imported");

      yield* play.blur(node("Order/tax"));

      yield* play.expect(hint).toExist();
    }).pipe(Effect.provide(stored))
  );

  it.effect("says why there is nothing to show, and how to analyse", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/No import graph is stored for shop\./u);
      yield* play.expect(Locator.text("bun run viewer analyze shop")).toExist();
      yield* play.expect(HtmlLocator.role("img")).toHaveCount(0);
    }).pipe(Effect.provide(nothingStored))
  );
});
