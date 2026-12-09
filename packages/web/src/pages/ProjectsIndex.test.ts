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

describe("ProjectsIndex", () => {
  it.effect("lists what is stored for a project, with links to its views", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play
        .expect(HtmlLocator.role("heading", { name: "shop" }))
        .toExist();
      yield* play.expect(Locator.text("import-graph")).toExist();
      yield* play
        .expect(Locator.text("3f2a9c1"))
        .toHaveAttribute("title", fixtures.revision);
      yield* play.expect(Locator.text("2026-12-09 14:32 UTC")).toExist();
      yield* play
        .expect(HtmlLocator.role("link", { name: "Module sizes" }))
        .toHaveAttribute("href", "/projects/shop/module-sizes");
      yield* play
        .expect(HtmlLocator.role("link", { name: "Module dependencies" }))
        .toHaveAttribute("href", "/projects/shop/module-dependencies");
    }).pipe(Effect.provide(stored))
  );

  it.effect("says when nothing is stored, and how to analyse the project", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play
        .expect(HtmlLocator.role("heading", { name: "blog" }))
        .toExist();
      yield* play.expect(Locator.text("bun run viewer analyze blog")).toExist();
      yield* play.expect(HtmlLocator.role("link")).toHaveCount(2);
    }).pipe(Effect.provide(stored))
  );
});
