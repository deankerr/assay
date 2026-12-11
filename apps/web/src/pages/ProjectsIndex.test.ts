import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component, Router } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { AddProject } from "../commands/AddProject.ts";
import * as fixtures from "../internal/service.fixture.ts";
import { ListProjects } from "../queries/ListProjects.ts";
import { AppRoute } from "../routes.ts";
import { ProjectsIndexNoDeps } from "./ProjectsIndex.ts";

const ProjectsIndexTest = ProjectsIndexNoDeps.pipe(
  Component.provide(Layer.mergeAll(ListProjects.layer, AddProject.layer))
);

// The page over a service, at the address of the projects, with the history
// of where it has gone since.
const at = (service: typeof fixtures.served) => {
  const history = Router.memoryHistory(AppRoute.Projects.href());

  return {
    history,
    layer: Layer.mergeAll(
      service,
      Router.memory({ history, routes: AppRoute })
    ).pipe(Layer.provideMerge(TestHost.layer())),
  };
};

const project = (name: RegExp) => HtmlLocator.role("link", { name });

const open = HtmlLocator.role("button", { name: "Add project" });
const dialog = HtmlLocator.role("dialog", { name: "Add a project" });
const name = HtmlLocator.role("textbox", { name: "Name" });
const checkout = HtmlLocator.role("textbox", { name: "Checkout" });

const submit = Locator.inside(
  dialog,
  HtmlLocator.role("button", { name: "Add project" })
);

describe("ProjectsIndex page", () => {
  it.effect("lists each project as a link to its page", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play
        .expect(project(/^shop/u))
        .toHaveAttribute("href", "/projects/shop");
      yield* play
        .expect(project(/^blog/u))
        .toHaveAttribute("href", "/projects/blog");
    }).pipe(Effect.provide(at(fixtures.served).layer))
  );

  it.effect("says where each project's checkout is, and from when", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play
        .expect(project(/^shop/u))
        .toHaveText(/^shop\s*3f2a9c1\s*2026-12-09 14:32 UTC\s*\/work\/shop$/u);
      yield* play
        .expect(project(/^blog/u))
        .toHaveText(/^blog\s*Not analysed\s*\/work\/blog$/u);
    }).pipe(Effect.provide(at(fixtures.served).layer))
  );

  it.effect("counts the views only of a project that lacks some", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play.expect(project(/^docs/u)).toHaveText(/1 of 3 views/u);
    }).pipe(Effect.provide(at(fixtures.served).layer))
  );

  it.effect("says when there are no projects", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play.expect(Locator.text("There are no projects yet.")).toExist();
      yield* play.expect(Locator.tag("ul")).toBeAbsent();
      yield* play.expect(open).toExist();
    }).pipe(Effect.provide(at(fixtures.withoutProjects).layer))
  );

  it.effect("adds the project that is typed, and goes to its page", () => {
    const { history, layer } = at(fixtures.served);

    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play.expect(dialog).toBeAbsent();
      yield* play.click(open);
      yield* play.type(name, "tools");
      yield* play.type(checkout, " /work/tools ");
      yield* play.click(submit);

      yield* play.expect(dialog).toBeAbsent();
      yield* play
        .expect(project(/^tools/u))
        .toHaveText(/Not analysed\s*\/work\/tools$/u);
      assert.deepStrictEqual(history.entries(), ["/", "/projects/tools"]);
    }).pipe(Effect.provide(layer));
  });

  it.effect("says why a project was not added, and keeps what was typed", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play.click(open);
      yield* play.type(name, "shop");
      yield* play.type(checkout, "/work/elsewhere");
      yield* play.click(submit);
      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText('There is already a project "shop".');

      yield* play.type(name, "notes");
      yield* play.type(checkout, "/work/notes");
      yield* play.click(submit);
      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText("/work/notes is not a git checkout.");
      yield* play.expect(name).toHaveValue("notes");
      yield* play.expect(project(/^notes/u)).toBeAbsent();
    }).pipe(Effect.provide(at(fixtures.served).layer))
  );

  it.effect("forgets what was typed once the dialog is closed", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectsIndexTest, {});

      yield* play.click(open);
      yield* play.type(name, "tools");
      yield* play.click(
        Locator.inside(dialog, HtmlLocator.role("button", { name: "Cancel" }))
      );
      yield* play.expect(dialog).toBeAbsent();

      yield* play.click(open);
      yield* play.expect(name).toHaveValue("");
    }).pipe(Effect.provide(at(fixtures.served).layer))
  );
});
