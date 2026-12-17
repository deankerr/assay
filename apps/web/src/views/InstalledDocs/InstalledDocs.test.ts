import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import * as fixtures from "../../internal/service.fixture.ts";
import * as InstalledDocs from "./InstalledDocs.ts";

const InstalledDocsPageTest = InstalledDocs.PageNoDeps.pipe(
  Component.provide(InstalledDocs.Data.layer)
);

const analysed = fixtures.served.pipe(Layer.provideMerge(TestHost.layer()));

describe("InstalledDocs page", () => {
  it.effect("lists each package with its docs and what they point at", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(InstalledDocsPageTest, {
        project: "shop",
      });

      yield* play.expect(Locator.text("2 packages of 40 · 1 direct")).toExist();
      yield* play.expect(Locator.attr("data-row", "group")).toHaveCount(2);
      yield* play
        .expect(HtmlLocator.role("row", { name: /^lib\s*4\.2\.0/u }))
        .toHaveText(/^lib\s*4\.2\.0\s*direct\s*2\s*24\.41 KiB/u);
      yield* play
        .expect(HtmlLocator.role("row", { name: /^AGENTS\.md/u }))
        .toHaveText(/instructions\s*1\s*21\.48 KiB\s*100\s*292\.97 KiB/u);
      yield* play
        .expect(HtmlLocator.role("meter", { name: "Size of lib in lib" }))
        .toHaveAttribute("aria-valuetext", "2.93 KiB");
    }).pipe(Effect.provide(analysed))
  );
});
