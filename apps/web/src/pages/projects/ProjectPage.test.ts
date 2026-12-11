import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { Component, Router } from "effect/ui";
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";

import { AnalyzeProject } from "../../commands/AnalyzeProject.ts";
import { DeleteRevisions } from "../../commands/DeleteRevisions.ts";
import { RemoveProject } from "../../commands/RemoveProject.ts";
import * as fixtures from "../../internal/service.fixture.ts";
import { ListProjects } from "../../queries/ListProjects.ts";
import { AppRoute } from "../../routes.ts";
import { ProjectPageNoDeps } from "./ProjectPage.ts";

const ProjectPageTest = ProjectPageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ListProjects.layer,
      AnalyzeProject.layer,
      DeleteRevisions.layer,
      RemoveProject.layer
    )
  )
);

// The page over what the service holds, which analysing and deleting change.
// It is at the address of `shop`, with the history of where it has gone since.
const history = () => Router.memoryHistory("/projects/shop");

const over = (visited: ReturnType<typeof history>) =>
  Layer.mergeAll(
    fixtures.served,
    Router.memory({ history: visited, routes: AppRoute })
  ).pipe(Layer.provideMerge(TestHost.layer()));

const stored = over(history());

const button = (name: string) => HtmlLocator.role("button", { name });
const nothingStored = Locator.text("Nothing is stored for this project yet.");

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

  it.effect("lists what is stored by revision, with its results", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "shop" });

      yield* play
        .expect(HtmlLocator.role("row", { name: /^3f2a9c1/u }))
        .toHaveText(
          /import-graph v2\s*package-inventory v2\s*module-symbols v3\s*2026-12-09 14:32 UTC/u
        );
      yield* play
        .expect(Locator.text("3f2a9c1"))
        .toHaveAttribute("data-revision", fixtures.revision);
    }).pipe(Effect.provide(stored))
  );

  it.effect("does not link a view until everything it reads is stored", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "docs" });

      yield* play.expect(view("Line counts")).toExist();
      yield* play.expect(view("Module dependencies")).toBeAbsent();
      yield* play.expect(view("Module interfaces")).toBeAbsent();
      yield* play
        .expect(HtmlLocator.role("row", { name: /^Module dependencies/u }))
        .toHaveText(/import-graph/u);
      yield* play.expect(Locator.attr("data-missing")).toHaveCount(3);
      yield* play
        .expect(HtmlLocator.role("row", { name: /^Module interfaces/u }))
        .toHaveText(/package-inventory\s*module-symbols/u);
    }).pipe(Effect.provide(stored))
  );

  it.effect("says when nothing is stored for the project", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "blog" });

      yield* play.expect(nothingStored).toExist();
      yield* play.expect(button("Delete all")).toBeAbsent();
      yield* play.expect(view("Line counts")).toBeAbsent();
      yield* play.expect(Locator.attr("data-missing")).toHaveCount(6);
    }).pipe(Effect.provide(stored))
  );

  it.effect("analyses the project and shows what it stored", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "blog" });

      yield* play.click(button("Analyse"));

      yield* play
        .expect(HtmlLocator.role("status"))
        .toHaveText("Analysed at 9c1d5e6: 3 results computed.");
      yield* play
        .expect(HtmlLocator.role("row", { name: /^9c1d5e6/u }))
        .toHaveText(
          /import-graph v2\s*package-inventory v2\s*module-symbols v3/u
        );
      yield* play
        .expect(view("Module dependencies"))
        .toHaveAttribute("href", "/projects/blog/views/module-dependencies");
      yield* play.expect(nothingStored).toBeAbsent();
    }).pipe(Effect.provide(stored))
  );

  it.effect("says why a project could not be analysed", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "docs" });

      yield* play.click(button("Analyse"));

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(
          "The checkout could not be read: /work/docs is not a git checkout"
        );
      yield* play.expect(view("Module dependencies")).toBeAbsent();
    }).pipe(Effect.provide(stored))
  );

  it.effect("deletes what is stored for one revision", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "shop" });

      yield* play.click(button("Analyse"));
      yield* play
        .expect(Locator.attr("data-revision", fixtures.analysedRevision))
        .toHaveText("9c1d5e6");
      yield* play.click(button("Delete revision 3f2a9c1"));

      yield* play
        .expect(HtmlLocator.role("status"))
        .toHaveText("Deleted 1 revision.");
      yield* play
        .expect(HtmlLocator.role("row", { name: /^3f2a9c1/u }))
        .toBeAbsent();
      yield* play
        .expect(HtmlLocator.role("row", { name: /^9c1d5e6/u }))
        .toExist();
    }).pipe(Effect.provide(stored))
  );

  it.effect("deletes everything stored for the project", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "shop" });

      yield* play.click(button("Analyse"));
      yield* play.click(button("Delete all"));

      yield* play
        .expect(HtmlLocator.role("status"))
        .toHaveText("Deleted 2 revisions.");
      yield* play.expect(nothingStored).toExist();
      yield* play.expect(view("Line counts")).toBeAbsent();
    }).pipe(Effect.provide(stored))
  );

  it.effect("says when there is no such project", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "nope" });

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/The service has no project "nope"/u);
    }).pipe(Effect.provide(stored))
  );

  it.effect("says where the project's checkout is", () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "shop" });

      yield* play.expect(Locator.text("/work/shop")).toExist();
    }).pipe(Effect.provide(stored))
  );

  it.effect("removes the project only once that is confirmed", () => {
    const visited = history();

    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ProjectPageTest, { project: "shop" });
      const dialog = HtmlLocator.role("alertdialog", { name: "Remove shop?" });

      const answer = (name: string) =>
        Locator.inside(dialog, HtmlLocator.role("button", { name }));

      yield* play.expect(dialog).toBeAbsent();
      yield* play.click(button("Remove project"));
      yield* play.click(answer("Cancel"));
      yield* play.expect(dialog).toBeAbsent();
      assert.deepStrictEqual(visited.entries(), ["/projects/shop"]);

      yield* play.click(button("Remove project"));
      yield* play.click(answer("Remove"));

      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(/The service has no project "shop"/u);
      assert.deepStrictEqual(visited.entries(), ["/projects/shop", "/"]);
    }).pipe(Effect.provide(over(visited)));
  });
});
