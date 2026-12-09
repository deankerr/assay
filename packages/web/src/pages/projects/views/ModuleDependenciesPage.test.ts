import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { GetModuleDependencies } from "../../../queries/GetModuleDependencies.ts";
import * as fixtures from "../../../services/ViewerClient.fixture.ts";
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
  HtmlLocator.role("button", { name: new RegExp(`^${name} in `, "u") });

const nodes = Locator.className("graph-node");

const edges = Locator.inside(
  Locator.className("graph-edges"),
  Locator.className("graph-edge")
);

const traced = Locator.and(edges, Locator.attr("data-relation"));
const details = Locator.className("graph-details");
const hint = Locator.text("Point at a module");
const clear = HtmlLocator.role("button", { name: "Clear selection" });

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
      yield* play.expect(nodes).toHaveCount(4);
      yield* play.expect(edges).toHaveCount(5);
      yield* play
        .expect(Locator.and(edges, Locator.attr("data-type-only")))
        .toHaveCount(2);
      yield* play.expect(node("Order/tax")).toHaveAttribute("data-cyclic");
      yield* play.expect(node("Order")).toHaveAttribute("data-cyclic", false);
    }).pipe(Effect.provide(stored))
  );

  it.effect("traces the module pointed at while nothing is selected", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play.expect(hint).toExist();

      yield* play.fire(node("Order"), "pointerenter", { pointerType: "mouse" });

      yield* play
        .expect(details)
        .toHaveText(
          /Order\s*@shop\/core\s*1,200 lines\s*imports 2\s*imported by 1/u
        );
      yield* play
        .expect(node("Order"))
        .toHaveAttribute("data-relation", "traced");
      yield* play
        .expect(node("Checkout"))
        .toHaveAttribute("data-relation", "dependent");
      yield* play
        .expect(node("Order/pricing"))
        .toHaveAttribute("data-relation", "dependency");
      yield* play.expect(traced).toHaveCount(3);
      yield* play
        .expect(node("Order"))
        .toHaveAttribute("aria-pressed", "false");
      yield* play.expect(clear).toBeAbsent();

      yield* play.fire(node("Order"), "pointerleave");

      yield* play.expect(hint).toExist();
    }).pipe(Effect.provide(stored))
  );

  it.effect("keeps a clicked module traced whatever is pointed at", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play.click(node("Order/tax"));

      yield* play
        .expect(node("Order/tax"))
        .toHaveAttribute("aria-pressed", "true");
      yield* play.expect(details).toHaveText(/in a cycle with Order\/pricing/u);

      yield* play.fire(node("Checkout"), "pointerenter", {
        pointerType: "mouse",
      });

      yield* play
        .expect(node("Order/tax"))
        .toHaveAttribute("data-relation", "traced");
      yield* play
        .expect(node("Checkout"))
        .toHaveAttribute("data-relation", false);

      yield* play.fire(node("Checkout"), "pointerleave");

      yield* play
        .expect(node("Order/tax"))
        .toHaveAttribute("data-relation", "traced");
    }).pipe(Effect.provide(stored))
  );

  it.effect("moves the selection to another module that is clicked", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play.click(node("Order/tax"));
      yield* play.click(node("Order"));

      yield* play.expect(node("Order")).toHaveAttribute("aria-pressed", "true");
      yield* play
        .expect(node("Order/tax"))
        .toHaveAttribute("aria-pressed", "false");
    }).pipe(Effect.provide(stored))
  );

  it.effect("clears the selection in each of the four ways", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play.click(node("Order"));
      yield* play.click(node("Order"));
      yield* play.expect(hint).toExist();

      yield* play.click(node("Order"));
      yield* play.click(clear);
      yield* play.expect(hint).toExist();

      yield* play.click(node("Order"));
      yield* play.click(Locator.className("graph-ground"));
      yield* play.expect(hint).toExist();

      yield* play.click(node("Order"));
      yield* play.press("Escape");
      yield* play.expect(hint).toExist();
    }).pipe(Effect.provide(stored))
  );

  it.effect("selects the module that has the focus with Enter", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play.keydown(node("Order"), "Enter");

      yield* play.expect(node("Order")).toHaveAttribute("aria-pressed", "true");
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
      yield* play.expect(nodes).toHaveCount(0);
    }).pipe(Effect.provide(nothingStored))
  );
});
