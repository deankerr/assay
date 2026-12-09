import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { ListProjects } from "../queries/ListProjects.ts";
import * as fixtures from "../services/ViewerClient.fixture.ts";
import { ProjectsIndexNoDeps } from "./ProjectsIndex.ts";

const ProjectsIndexTest = ProjectsIndexNoDeps.pipe(
  Component.provide(ListProjects.layer)
);

const stored = fixtures
  .viewer({ listProjects: Effect.succeed(fixtures.projects) })
  .pipe(Layer.provideMerge(TestHost.layer()));

const nothingConfigured = fixtures
  .viewer()
  .pipe(Layer.provideMerge(TestHost.layer()));

const row = (project: string) =>
  HtmlLocator.role("row", { name: new RegExp(`^${project}`, "u") });

describe("ProjectsIndex page", () => {
  it.effect("lists each project as a link to its page", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play
        .expect(HtmlLocator.role("link", { name: "shop" }))
        .toHaveAttribute("href", "/projects/shop");
      yield* play
        .expect(HtmlLocator.role("link", { name: "blog" }))
        .toHaveAttribute("href", "/projects/blog");
    }).pipe(Effect.provide(stored))
  );

  it.effect("says how much of each project can be shown, and from when", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play
        .expect(row("shop"))
        .toHaveText(/2 views\s*2 results\s*3f2a9c1\s*2026-12-09 14:32 UTC/u);
      yield* play.expect(row("docs")).toHaveText(/1 view\s*1 result/u);
      yield* play
        .expect(row("blog"))
        .toHaveText(/0 views\s*0 results.*bun run viewer analyze blog/u);
    }).pipe(Effect.provide(stored))
  );

  it.effect("says when no project is configured", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play.expect(Locator.text("No project is configured")).toExist();
      yield* play.expect(Locator.tag("table")).toBeAbsent();
    }).pipe(Effect.provide(nothingConfigured))
  );
});
