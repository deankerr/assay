import type * as Project from "@module-viewer/domain/Project";
import * as Revision from "@module-viewer/domain/Revision";
import type * as SourceSnapshot from "@module-viewer/domain/SourceSnapshot";
import type { PlatformError } from "effect";
import {
  Array,
  ByteSize,
  Context,
  Effect,
  FileSystem,
  Layer,
  Option,
  Order,
  Path,
  Result,
  Schema,
  Stream,
  String,
} from "effect";
import { Digest } from "effect/crypto";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

export class ProjectSourceError extends Schema.TaggedError<
  ProjectSourceError,
  { readonly brand: unique symbol }
>()("ProjectSourceError", { project: Schema.String, reason: Schema.String }) {}

type Checkout = typeof Project.Project.Type;

type SourceFile = typeof SourceSnapshot.SourceFile.Type;

interface Skipped {
  readonly path: string;
  readonly reason: "binary" | "missing" | "not a file" | "too large";
}

const maxSize = ByteSize.mebibytes(1);

const utf8 = new TextDecoder("utf-8", { fatal: true });

const decodeUtf8 = Option.liftThrowable((bytes: Uint8Array) =>
  utf8.decode(bytes)
);

// Text never holds a NUL, and neither does a path, so the joined form is
// unambiguous.
const hashInput = (files: ReadonlyArray<SourceFile>) =>
  new TextEncoder().encode(
    Array.join(
      Array.map(files, ({ content, path }) => `${path}\0${content}\0`),
      ""
    )
  );

export class ProjectSource extends Context.Service<
  ProjectSource,
  {
    snapshot(
      project: typeof Project.Project.Type
    ): Effect.Effect<
      typeof SourceSnapshot.SourceSnapshot.Type,
      ProjectSourceError
    >;
  }
>()("@module-viewer/project-source/ProjectSource") {
  // Reads the working tree of the project's git checkout.
  static readonly layerCheckout: Layer.Layer<
    ProjectSource,
    never,
    ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path
  > = Layer.effect(
    ProjectSource,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const paths = yield* Path.Path;
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const digest = yield* Digest.Digest;

      const git = (project: Checkout, args: ReadonlyArray<string>) =>
        Effect.gen(function* () {
          const handle = yield* spawner.spawn(
            // Without optional locks git only reads: `status` would otherwise
            // refresh the checkout's index.
            ChildProcess.make("git", ["--no-optional-locks", ...args], {
              cwd: project.root,
            })
          );

          const [stdout, stderr, exitCode] = yield* Effect.all(
            [
              Stream.mkString(Stream.decodeText(handle.stdout)),
              Stream.mkString(Stream.decodeText(handle.stderr)),
              handle.exitCode,
            ],
            { concurrency: "unbounded" }
          );

          if (exitCode !== 0) {
            return yield* new ProjectSourceError({
              project: project.name,
              reason: `git ${Array.join(args, " ")} exited with ${exitCode}: ${String.trim(stderr)}`,
            });
          }

          return stdout;
        }).pipe(Effect.scoped);

      const read = Effect.fnUntraced(function* (
        project: Checkout,
        path: string
      ): Effect.fn.Return<
        Result.Result<SourceFile, Skipped>,
        PlatformError.PlatformError
      > {
        const absolute = paths.join(project.root, path);

        const skip = (reason: Skipped["reason"]) =>
          Result.fail<Skipped>({ path, reason });

        // A tracked file that was deleted is still listed by git.
        const info = yield* fs.stat(absolute).pipe(
          Effect.asSome,
          Effect.catchIf(
            (error) => error.reason._tag === "NotFound",
            () => Effect.succeedNone
          )
        );

        if (Option.isNone(info)) {
          return skip("missing");
        }

        // A submodule, or a link to a directory.
        if (info.value.type !== "File") {
          return skip("not a file");
        }

        if (ByteSize.isGreaterThan(info.value.size, maxSize)) {
          return skip("too large");
        }

        const bytes = yield* fs.readFile(absolute);

        if (bytes.includes(0)) {
          return skip("binary");
        }

        return Option.match(decodeUtf8(bytes), {
          onNone: () => skip("binary"),
          onSome: (content) => Result.succeed({ content, path }),
        });
      });

      const snapshot = Effect.fn("ProjectSource.snapshot")(
        function* (project: Checkout) {
          const head = String.trim(yield* git(project, ["rev-parse", "HEAD"]));

          const status = yield* git(project, [
            "status",
            "--porcelain",
            "--",
            ".",
          ]);

          const listed = yield* git(project, [
            "ls-files",
            "--cached",
            "--others",
            "--exclude-standard",
            "-z",
          ]);

          const listedPaths = Array.sort(
            Array.dedupe(
              Array.filter(String.split(listed, "\0"), String.isNonEmpty)
            ),
            Order.String
          );

          const [files, skipped] = Array.separate(
            yield* Effect.forEach(listedPaths, (path) => read(project, path), {
              concurrency: 32,
            })
          );

          yield* Effect.forEach(
            skipped,
            ({ path, reason }) =>
              Effect.logDebug("file skipped").pipe(
                Effect.annotateLogs({ path, reason })
              ),
            { discard: true }
          );

          // A clean tree is its commit. Anything else is named by what was
          // read as well.
          const revision = String.isEmpty(status)
            ? Revision.clean(head)
            : Revision.dirty(
                head,
                yield* digest.digestHex(Digest.sha256, hashInput(files))
              );

          yield* Effect.logInfo("snapshot read").pipe(
            Effect.annotateLogs({
              files: Array.length(files),
              revision,
              skipped: Array.length(skipped),
            })
          );

          return { files, revision };
        },
        (effect, project) =>
          effect.pipe(
            Effect.catchTag("PlatformError", (error) =>
              Effect.fail(
                new ProjectSourceError({
                  project: project.name,
                  reason: error.message,
                })
              )
            ),
            Effect.annotateLogs({
              module: "ProjectSource",
              project: project.name,
            })
          )
      );

      return ProjectSource.of({ snapshot });
    })
  ).pipe(Layer.provide(Digest.layerWebCrypto));
}
