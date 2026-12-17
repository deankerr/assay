import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import * as fixtures from "../../internal/service.fixture.ts";
import * as AgentContext from "./AgentContext.ts";

const AgentContextPageTest = AgentContext.PageNoDeps.pipe(
  Component.provide(AgentContext.Data.layer)
);

const analysed = fixtures.served.pipe(Layer.provideMerge(TestHost.layer()));

describe("AgentContext page", () => {
  it.effect("sums up what is read at the start", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(AgentContextPageTest, {
        project: "shop",
      });

      yield* play
        .expect(
          HtmlLocator.role("heading", { level: 1, name: "Agent context" })
        )
        .toHaveAttribute("aria-current", "page");
      yield* play
        .expect(
          Locator.text("4.71 KiB at start · 2 instruction files · 2 skills")
        )
        .toExist();
    }).pipe(Effect.provide(analysed))
  );

  it.effect(
    "lists each instruction file with when it is read and what it brings",
    () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(AgentContextPageTest, {
          project: "shop",
        });

        yield* play
          .expect(HtmlLocator.role("row", { name: /^AGENTS\.md/u }))
          .toHaveText(/at start\s*2\s*4\.69 KiB/u);
        yield* play
          .expect(
            HtmlLocator.role("row", { name: /^packages\/core\/CLAUDE\.md/u })
          )
          .toHaveText(/in packages\/core\//u);
        yield* play
          .expect(
            HtmlLocator.role("row", { name: /^node_modules\/lib\/docs\//u })
          )
          .toHaveText(/pointed at\s*12\s*48\.83 KiB/u);
        yield* play
          .expect(HtmlLocator.role("row", { name: /^gone\.md/u }))
          .toHaveText(/not found/u);
      }).pipe(Effect.provide(analysed))
  );

  it.effect(
    "lists skills by the size of their description, and their links",
    () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(AgentContextPageTest, {
          project: "shop",
        });

        yield* play
          .expect(HtmlLocator.role("row", { name: /^release/u }))
          .toHaveText(/22 B\s*1.95 KiB\s*2\s*7.81 KiB/u);
        yield* play
          .expect(HtmlLocator.role("meter", { name: "Description of plain" }))
          .toHaveAttribute("aria-valuetext", "5 B");
        yield* play
          .expect(Locator.text(".claude/skills → .agents/skills"))
          .toExist();
      }).pipe(Effect.provide(analysed))
  );
});
