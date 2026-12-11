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

const field = (name: string) => HtmlLocator.label(name);
const local = HtmlLocator.role("checkbox", { name: "Local symbols" });
const list = (name: string) => HtmlLocator.role("listbox", { name });

const shown = (text: string) =>
  Locator.and(HtmlLocator.role("status"), Locator.text(text));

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
        .toHaveText(/Project\s*7 exported · 3 local\s*1,505$/u);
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
          /@shop\/core\s*packages\/core\s*3 modules · 6 exported · 2 local\s*1,265/u
        );
      yield* play
        .expect(HtmlLocator.role("rowheader", { name: /^Order\/pricing\.ts/u }))
        .toExist();
      yield* play.expect(Locator.attr("title")).toBeAbsent();
      yield* play.expect(Locator.className("interfaces-module")).toHaveCount(4);
      yield* play
        .expect(row(/^Order\.ts\s*public/u))
        .toHaveText(/3 exported · 2 local\s*1\s*other packages\s*1,200$/u);
      yield* play
        .expect(row(/^OrderNotFound/u))
        .toHaveText(/class\s*Schema\.TaggedError/u);
      yield* play.expect(row(/^total/u)).toHaveText(/const\s*Effect\.fn/u);
      yield* play.expect(row(/^Tax/u)).toHaveText(/interface\s*1\s*own/u);
      yield* play.expect(row(/^rate/u)).toHaveText(/const\s*Rates\.standard/u);
      yield* play.expect(row(/^price/u)).toHaveText(/const\s*function/u);
      yield* play.expect(shown("7 symbols")).toExist();
    }).pipe(Effect.provide(analysed))
  );

  it.effect("says how many modules import each export, and from where", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleInterfacesPageTest, {
        project: "shop",
      });

      yield* play
        .expect(row(/^total/u))
        .toHaveText(/1\s*other packages\s*51$/u);
      yield* play
        .expect(within(/^total/u, "data-reach"))
        .toHaveAttribute("data-reach", "project");
      // Only its test imports it, which is no module.
      yield* play
        .expect(row(/^OrderNotFound/u))
        .toHaveText(/0\s*tests only\s*5$/u);
      yield* play.expect(row(/^price/u)).toHaveText(/1\s*own package\s*18$/u);
      yield* play.expect(row(/^rate/u)).toHaveText(/1\s*own directory\s*1$/u);
      yield* play
        .expect(row(/^Checkout\s*const/u))
        .toHaveText(/0\s*nowhere\s*189$/u);
      yield* play
        .expect(row(/^Order\/tax\.ts/u))
        .toHaveText(/2 exported · 0 local\s*2\s*own package\s*25$/u);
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

      yield* play.click(local);

      yield* play.expect(row(/^round/u)).toHaveText(/const\s*function\s*4$/u);
      yield* play
        .expect(row(/^defaults/u))
        .toHaveAttribute("data-side", "local");
      yield* play.expect(row(/^defaults/u)).toHaveText(/object\s*5$/u);
      yield* play.expect(row(/^Row/u)).toHaveText(/const\s*function\s*29$/u);
      // What a test declares is no part of any module.
      yield* play.expect(row(/^sample/u)).toBeAbsent();
      yield* play.expect(shown("10 symbols")).toExist();

      yield* play.click(local);

      yield* play.expect(row(/^round/u)).toBeAbsent();
    }).pipe(Effect.provide(analysed))
  );

  it.effect("keeps the symbols a name is found in", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleInterfacesPageTest, {
        project: "shop",
      });

      yield* play.type(field("Name"), "tax");

      // The module's name holds it, so everything it exports is kept.
      yield* play.expect(Locator.className("interfaces-module")).toHaveCount(1);
      yield* play.expect(row(/^Tax/u)).toExist();
      yield* play.expect(row(/^rate/u)).toExist();
      yield* play.expect(row(/^total/u)).toBeAbsent();
      yield* play.expect(Locator.tag("tbody")).toHaveCount(1);
      yield* play.expect(shown("2 symbols")).toExist();
      // What is counted beside a name is the whole module, whatever is shown.
      yield* play
        .expect(
          Locator.and(Locator.tag("tbody"), Locator.attr("data-category", "1"))
        )
        .toHaveText(/3 modules · 6 exported · 2 local/u);

      yield* play.type(field("Name"), "no such name");

      yield* play.expect(Locator.tag("tbody")).toBeAbsent();
      yield* play.expect(shown("0 symbols")).toExist();
    }).pipe(Effect.provide(analysed))
  );

  it.effect("keeps one kind, and what is used from one place", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleInterfacesPageTest, {
        project: "shop",
      });

      const open = (name: string) =>
        play.click(HtmlLocator.role("combobox", { name }));

      const pick = (name: string, option: string) =>
        play.click(
          Locator.inside(
            list(name),
            HtmlLocator.role("option", { name: option })
          )
        );

      // Opens a choice and picks one of what it lists.
      const choose = (name: string, option: string) =>
        Effect.andThen(open(name), pick(name, option));

      yield* open("Kind");
      yield* play
        .expect(Locator.inside(list("Kind"), HtmlLocator.role("option")))
        .toHaveCount(4);
      yield* pick("Kind", "class");

      yield* play.expect(Locator.className("interfaces-symbol")).toHaveCount(1);
      yield* play.expect(row(/^OrderNotFound/u)).toExist();

      yield* choose("Kind", "every kind");
      yield* choose("Used from", "nowhere");

      yield* play.expect(Locator.className("interfaces-symbol")).toHaveCount(1);
      yield* play.expect(row(/^Checkout\s*const/u)).toExist();
      yield* play.expect(Locator.className("interfaces-module")).toHaveCount(1);

      yield* choose("Used from", "anywhere");

      yield* play.expect(Locator.className("interfaces-symbol")).toHaveCount(7);
    }).pipe(Effect.provide(analysed))
  );

  it.effect("says why there is nothing to show, and how to analyse", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ModuleInterfacesPageTest, {
        project: "docs",
      });

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(
          /results that are not stored: module-symbols, import-graph\./u
        );
      yield* play
        .expect(HtmlLocator.role("link", { name: "Analyse docs on its page" }))
        .toHaveAttribute("href", "/projects/docs");
      yield* play.expect(field("Name")).toBeAbsent();
    }).pipe(Effect.provide(analysed))
  );
});
