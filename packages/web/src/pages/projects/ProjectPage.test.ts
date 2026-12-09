import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { ListProjects } from "../../queries/ListProjects.ts";
import * as fixtures from "../../services/ViewerClient.fixture.ts";
import { ProjectPageNoDeps } from "./ProjectPage.ts";

const ProjectPageTest = ProjectPageNoDeps.pipe(
  Component.provide(ListProjects.layer)
);

const stored = fixtures
  .viewer({ listProjects: Effect.succeed(fixtures.projects) })
  .pipe(Layer.provideMerge(TestHost.layer()));

const crumb = (name: string) =>
  Locator.inside(
    HtmlLocator.role("navigation", { name: "Breadcrumb" }),
    HtmlLocator.role("link", { name })
  );

const view = (title: string) => HtmlLocator.role("link", { name: title });

describe("ProjectPage", () => {
  it.effect("names the project under a link back to the projects", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "shop" });

      yield* play.expect(crumb("module-viewer")).toHaveAttribute("href", "/");
      yield* play
        .expect(HtmlLocator.role("heading", { level: 1, name: "shop" }))
        .toHaveAttribute("aria-current", "page");
    }).pipe(Effect.provide(stored))
  );

  it.effect("lists every view as a link, with what it shows and reads", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "shop" });

      yield* play
        .expect(view("Line counts"))
        .toHaveAttribute("href", "/projects/shop/views/line-counts");
      yield* play
        .expect(view("Module dependencies"))
        .toHaveAttribute("href", "/projects/shop/views/module-dependencies");
      yield* play
        .expect(HtmlLocator.role("row", { name: /^Module dependencies/u }))
        .toHaveText(
          /Which modules import which.*package-inventory\s*import-graph/u
        );
      yield* play.expect(Locator.attr("data-missing")).toHaveCount(0);
    }).pipe(Effect.provide(stored))
  );

  it.effect("lists what is stored, with its revision and when", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "shop" });

      yield* play
        .expect(HtmlLocator.role("row", { name: /^import-graph/u }))
        .toHaveText(/v1\s*3f2a9c1\s*2026-12-09 14:32 UTC/u);
      yield* play.expect(Locator.text("3f2a9c1")).toHaveCount(2);
    }).pipe(Effect.provide(stored))
  );

  it.effect("does not link a view until everything it reads is stored", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "docs" });

      yield* play.expect(view("Line counts")).toExist();
      yield* play.expect(view("Module dependencies")).toBeAbsent();
      yield* play
        .expect(Locator.attr("data-missing"))
        .toHaveText("import-graph");
    }).pipe(Effect.provide(stored))
  );

  it.effect("says how to analyse a project with nothing stored", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "blog" });

      yield* play.expect(Locator.text("bun run viewer analyze blog")).toExist();
      yield* play.expect(view("Line counts")).toBeAbsent();
      yield* play.expect(Locator.attr("data-missing")).toHaveCount(3);
    }).pipe(Effect.provide(stored))
  );

  it.effect("says when the project is not one that is configured", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "nope" });

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/"nope" is not a project/u);
    }).pipe(Effect.provide(stored))
  );
});
