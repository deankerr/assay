import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import * as fixtures from "../internal/service.fixture.ts";
import * as ModuleInterfaces from "./ModuleInterfaces.ts";

const ModuleInterfacesPageTest = ModuleInterfaces.PageNoDeps.pipe(
  Component.provide(ModuleInterfaces.Data.layer)
);

// The page over what the service holds: it reads the inventory and the
// symbols stored for the project.
const analysed = fixtures.served.pipe(Layer.provideMerge(TestHost.layer()));

const row = (name: RegExp) => HtmlLocator.role("row", { name });

// What in a symbol's row carries an attribute.
const within = (name: RegExp, attribute: string, value?: string) =>
  Locator.inside(row(name), Locator.attr(attribute, value));

const local = (module: string, count: number) =>
  HtmlLocator.role("button", { name: `${count} local in ${module}` });

describe("ModuleInterfaces page", () => {
  it.effect("names the view, its project and revision, and the totals", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleInterfacesPageTest, {
        project: "shop",
      });

      yield* play
        .expect(
          HtmlLocator.role("heading", { level: 1, name: "Module interfaces" })
        )
        .toHaveAttribute("aria-current", "page");
      yield* play
        .expect(Locator.text("3f2a9c1"))
        .toHaveAttribute("data-revision", fixtures.revision);
      yield* play
        .expect(Locator.text("4 modules · 7 exported · 3 local"))
        .toExist();
      yield* play
        .expect(Locator.tag("tfoot"))
        .toHaveText(/Project\s*7 exported · 3 local/u);
    }).pipe(Effect.provide(analysed))
  );

  it.effect("lists each package's modules with what each exports", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleInterfacesPageTest, {
        project: "shop",
      });

      yield* play
        .expect(
          Locator.and(Locator.tag("tbody"), Locator.attr("data-category", "1"))
        )
        .toHaveText(
          /@shop\/core\s*packages\/core\s*6 exported · 2 local\s*3 modules/u
        );
      yield* play
        .expect(HtmlLocator.role("rowheader", { name: /^Order\/pricing/u }))
        .toExist();
      yield* play.expect(Locator.attr("title")).toBeAbsent();
      yield* play.expect(Locator.className("interfaces-module")).toHaveCount(4);
      yield* play
        .expect(row(/^Order\s*public/u))
        .toHaveText(/3 exported\s*2 local\s*1,200/u);
      yield* play
        .expect(row(/^OrderNotFound/u))
        .toHaveText(/class\s*Schema\.TaggedError\s*26\s*5/u);
      yield* play
        .expect(row(/^total/u))
        .toHaveText(/const\s*Effect\.fn\s*40\s*51/u);
      yield* play.expect(row(/^Tax/u)).toHaveText(/interface\s*1\s*4/u);
      yield* play.expect(row(/^rate/u)).toHaveText(/const\s*Rates\.standard/u);
      yield* play.expect(row(/^price/u)).toHaveText(/const\s*function/u);
    }).pipe(Effect.provide(analysed))
  );

  it.effect("tells the kinds apart, and what is written from our words", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleInterfacesPageTest, {
        project: "shop",
      });

      yield* play
        .expect(within(/^OrderNotFound/u, "data-kind", "class"))
        .toHaveText("class");
      yield* play
        .expect(within(/^Tax/u, "data-kind", "interface"))
        .toHaveText("interface");
      yield* play
        .expect(within(/^total/u, "data-written"))
        .toHaveText("Effect.fn");
      yield* play.expect(within(/^price/u, "data-written")).toBeAbsent();
    }).pipe(Effect.provide(analysed))
  );

  it.effect("keeps what a module does not export until it is asked for", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleInterfacesPageTest, {
        project: "shop",
      });

      yield* play.expect(row(/^round/u)).toBeAbsent();
      yield* play
        .expect(local("Order", 2))
        .toHaveAttribute("aria-expanded", "false");
      yield* play
        .expect(row(/^Order\/pricing/u))
        .toHaveText(/1 exported\s*0 local/u);

      yield* play.click(local("Order", 2));

      yield* play
        .expect(local("Order", 2))
        .toHaveAttribute("aria-expanded", "true");
      yield* play
        .expect(row(/^round/u))
        .toHaveText(/const\s*function\s*92\s*4/u);
      yield* play
        .expect(row(/^defaults/u))
        .toHaveAttribute("data-side", "local");
      yield* play.expect(row(/^defaults/u)).toHaveText(/object\s*1097\s*5/u);
      yield* play.expect(row(/^Row/u)).toBeAbsent();

      yield* play.click(local("Order", 2));

      yield* play.expect(row(/^round/u)).toBeAbsent();
    }).pipe(Effect.provide(analysed))
  );

  it.effect("leaves out the symbols of tests", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleInterfacesPageTest, {
        project: "shop",
      });

      yield* play.click(local("Order", 2));

      yield* play.expect(row(/^sample/u)).toBeAbsent();
    }).pipe(Effect.provide(analysed))
  );

  it.effect("says why there is nothing to show, and how to analyse", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleInterfacesPageTest, {
        project: "docs",
      });

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/results that are not stored: module-symbols\./u);
      yield* play
        .expect(HtmlLocator.role("link", { name: "Analyse docs on its page" }))
        .toHaveAttribute("href", "/projects/docs");
    }).pipe(Effect.provide(analysed))
  );
});
