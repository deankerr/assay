import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import * as fixtures from "../../internal/service.fixture.ts";
import * as ModuleDependencies from "./ModuleDependencies.ts";

const ModuleDependenciesPageTest = ModuleDependencies.PageNoDeps.pipe(
  Component.provide(ModuleDependencies.Data.layer)
);

// The page over what a server holds: it reads the inventory and the import
// graph stored for the project and derives the dependencies from them.
const analysed = fixtures.served.pipe(Layer.provideMerge(TestHost.layer()));

const node = (name: string) =>
  HtmlLocator.role("button", { name: new RegExp(`^${name}\\.ts in `, "u") });

const nodes = Locator.attr("aria-pressed");

const edges = Locator.tag("path");

const traced = Locator.and(edges, Locator.attr("data-relation"));
const details = Locator.attr("data-details");
const note = Locator.text("A module sits right of every module it loads.");
const legend = HtmlLocator.role("list", { name: "Legend" });
const clear = HtmlLocator.role("button", { name: "Clear selection" });

describe("ModuleDependencies page", () => {
  it.effect("draws a node for each module and a curve for each import", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play
        .expect(Locator.text("3f2a9c1"))
        .toHaveAttribute("data-revision", fixtures.revision);
      yield* play
        .expect(Locator.text("4 modules · 5 dependencies · 1 cycle"))
        .toExist();
      yield* play.expect(nodes).toHaveCount(4);
      yield* play.expect(edges).toHaveCount(5);
      yield* play
        .expect(Locator.and(edges, Locator.attr("data-loads-nothing")))
        .toHaveCount(1);
      yield* play.expect(node("Order/tax")).toHaveAttribute("data-cyclic");
      yield* play.expect(node("Order")).toHaveAttribute("data-cyclic", false);
    }).pipe(Effect.provide(analysed))
  );

  it.effect("traces the module pointed at while nothing is selected", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play.expect(note).toExist();

      yield* play.fire(node("Order"), "pointerenter", { pointerType: "mouse" });

      yield* play
        .expect(details)
        .toHaveText(
          /Order\.ts\s*@shop\/core\s*1,200 lines\s*imports 2\s*imported by 1/u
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

      yield* play.expect(note).toExist();
    }).pipe(Effect.provide(analysed))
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
      yield* play
        .expect(details)
        .toHaveText(/in a cycle with Order\/pricing\.ts/u);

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
    }).pipe(Effect.provide(analysed))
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
    }).pipe(Effect.provide(analysed))
  );

  it.effect("clears the selection in each of the four ways", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play.click(node("Order"));
      yield* play.click(node("Order"));
      yield* play.expect(note).toExist();

      yield* play.click(node("Order"));
      yield* play.click(clear);
      yield* play.expect(note).toExist();

      yield* play.click(node("Order"));
      yield* play.click(Locator.attr("data-ground"));
      yield* play.expect(note).toExist();

      yield* play.click(node("Order"));
      yield* play.press("Escape");
      yield* play.expect(note).toExist();
    }).pipe(Effect.provide(analysed))
  );

  it.effect("says how imports are drawn while no module is traced", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play
        .expect(note)
        .toHaveText(/count toward neither columns nor cycles/u);
      yield* play
        .expect(legend)
        .toHaveText(/import\s*import type, import\(\)\s*↻ in a cycle$/u);

      yield* play.click(node("Order"));

      yield* play.expect(note).toHaveCount(0);
    }).pipe(Effect.provide(analysed))
  );

  it.effect("selects the module that has the focus with Enter", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "shop",
      });

      yield* play.keydown(node("Order"), "Enter");

      yield* play.expect(node("Order")).toHaveAttribute("aria-pressed", "true");
    }).pipe(Effect.provide(analysed))
  );

  it.effect("says why there is nothing to show, and how to analyse", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleDependenciesPageTest, {
        project: "docs",
      });

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/not stored: import-graph\./u);
      yield* play
        .expect(HtmlLocator.role("link", { name: "Analyse docs on its page" }))
        .toHaveAttribute("href", "/projects/docs");
      yield* play.expect(nodes).toHaveCount(0);
    }).pipe(Effect.provide(analysed))
  );
});
