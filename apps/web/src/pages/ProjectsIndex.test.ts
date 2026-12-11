import { describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { AddProject } from "../commands/AddProject.ts";
import { RemoveProject } from "../commands/RemoveProject.ts";
import * as fixtures from "../internal/service.fixture.ts";
import { ListProjects } from "../queries/ListProjects.ts";
import { ProjectsIndexNoDeps } from "./ProjectsIndex.ts";

const ProjectsIndexTest = ProjectsIndexNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(ListProjects.layer, AddProject.layer, RemoveProject.layer)
  )
);

const stored = fixtures.served.pipe(Layer.provideMerge(TestHost.layer()));

const withoutProjects = fixtures.withoutProjects.pipe(
  Layer.provideMerge(TestHost.layer())
);

const row = (project: string) =>
  HtmlLocator.role("row", { name: new RegExp(`^${project}`, "u") });

const name = HtmlLocator.role("textbox", { name: "Name" });
const checkout = HtmlLocator.role("textbox", { name: "Checkout" });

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
        .toHaveText(/3 views\s*3 results\s*3f2a9c1\s*2026-12-09 14:32 UTC/u);
      yield* play.expect(row("docs")).toHaveText(/1 view\s*1 result/u);
      yield* play
        .expect(row("blog"))
        .toHaveText(/0 views\s*0 results\s*Not yet/u);
    }).pipe(Effect.provide(stored))
  );

  it.effect("says when there are no projects", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play
        .expect(Locator.text("There are no projects yet. Add one."))
        .toExist();
      yield* play.expect(Locator.tag("table")).toBeAbsent();
    }).pipe(Effect.provide(withoutProjects))
  );

  it.effect("shows where each project's checkout is", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play.expect(row("shop")).toHaveText(/^shop\s*\/work\/shop/u);
    }).pipe(Effect.provide(stored))
  );

  it.effect("adds the project that is typed, and clears the form", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play.type(name, "tools");
      yield* play.type(checkout, " /work/tools ");
      yield* play.click(HtmlLocator.role("button", { name: "Add project" }));

      yield* play
        .expect(HtmlLocator.role("status"))
        .toHaveText("Added tools. Analyse it on its page.");
      yield* play
        .expect(row("tools"))
        .toHaveText(/\/work\/tools\s*0 views\s*0 results\s*Not yet/u);
      yield* play.expect(name).toHaveValue("");
      yield* play.expect(checkout).toHaveValue("");
    }).pipe(Effect.provide(stored))
  );

  it.effect("says why a project was not added, and keeps what was typed", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});
      const add = HtmlLocator.role("button", { name: "Add project" });

      yield* play.type(name, "shop");
      yield* play.type(checkout, "/work/elsewhere");
      yield* play.click(add);
      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText('There is already a project "shop".');

      yield* play.type(name, "notes");
      yield* play.type(checkout, "/work/notes");
      yield* play.click(add);
      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText("/work/notes is not a git checkout.");
      yield* play.expect(name).toHaveValue("notes");
      yield* play.expect(row("notes")).toBeAbsent();
    }).pipe(Effect.provide(stored))
  );

  it.effect("removes a project only once that is confirmed", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});
      const ask = HtmlLocator.role("button", { name: "Remove shop" });

      const dialog = HtmlLocator.role("alertdialog", { name: "Remove shop?" });

      const answer = (name: string) =>
        Locator.inside(dialog, HtmlLocator.role("button", { name }));

      yield* play.expect(dialog).toBeAbsent();
      yield* play.click(ask);
      yield* play.click(answer("Cancel"));
      yield* play.expect(dialog).toBeAbsent();
      yield* play.expect(row("shop")).toExist();

      yield* play.click(ask);
      yield* play.click(answer("Remove"));

      yield* play
        .expect(HtmlLocator.role("status"))
        .toHaveText("Removed shop and everything stored for it.");
      yield* play.expect(row("shop")).toBeAbsent();
      yield* play.expect(row("docs")).toExist();
    }).pipe(Effect.provide(stored))
  );
});
