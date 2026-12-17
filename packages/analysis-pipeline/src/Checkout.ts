import type * as Project from "@module-viewer/domain/Project";
import * as Revision from "@module-viewer/domain/Revision";
import type { PlatformError } from "effect";
import {
  Array,
  ByteSize,
  Effect,
  FileSystem,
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

import type * as SourceSnapshot from "./SourceSnapshot.ts";

// The project's root is not a git checkout that can be read.
export class CheckoutError extends Schema.TaggedError<
  CheckoutError,
  { readonly brand: unique symbol }
>()("CheckoutError", { project: Schema.String, reason: Schema.String }) {}

type Checkout = typeof Project.Project.Type;

type SourceFile = typeof SourceSnapshot.SourceFile.Type;

type Link = typeof SourceSnapshot.Link.Type;

interface Skipped {
  readonly path: string;
  readonly reason: "binary" | "missing" | "not a file" | "too large";
}

// What is skipped is left out of the snapshot, and the analyses are not told.
const maxSize = ByteSize.mebibytes(1);

const utf8 = new TextDecoder("utf-8", { fatal: true });

const decodeUtf8 = Option.liftThrowable((bytes: Uint8Array) =>
  utf8.decode(bytes)
);

// Text never holds a NUL, and neither does a path, so the joined form is
// unambiguous. Links are added only where there are any, so that a tree
// without them keeps the revision it had before they were read.
const hashInput = (
  files: ReadonlyArray<SourceFile>,
  links: ReadonlyArray<Link>
) =>
  new TextEncoder().encode(
    Array.join(
      [
        ...Array.map(files, ({ content, path }) => `${path}\0${content}\0`),
        ...Array.map(links, ({ path, target }) => `${path}\0->${target}\0`),
      ],
      ""
    )
  );

// Reads the working tree of a project's git checkout: every text file git
// lists, tracked or not, and the revision that names them.
export const make = Effect.gen(function* () {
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
        return yield* new CheckoutError({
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

  // The link at a path, or none when it is not one.
  const link = (project: Checkout, path: string) =>
    fs.readLink(paths.join(project.root, path)).pipe(
      Effect.map((target): Option.Option<Link> =>
        Option.some({ path, target })
      ),
      Effect.orElseSucceed(() => Option.none<Link>())
    );

  const snapshot = Effect.fn("Checkout.snapshot")(
    function* (project: Checkout) {
      const head = String.trim(yield* git(project, ["rev-parse", "HEAD"]));

      const status = yield* git(project, ["status", "--porcelain", "--", "."]);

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

      const links = Array.getSomes(
        yield* Effect.forEach(listedPaths, (path) => link(project, path), {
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
            yield* digest.digestHex(Digest.sha256, hashInput(files, links))
          );

      yield* Effect.logInfo("snapshot read").pipe(
        Effect.annotateLogs({
          files: Array.length(files),
          links: Array.length(links),
          revision,
          skipped: Array.length(skipped),
        })
      );

      return { files, links, revision };
    },
    (effect, project) =>
      effect.pipe(
        Effect.catchTag("PlatformError", (error) =>
          Effect.fail(
            new CheckoutError({
              project: project.name,
              reason: error.message,
            })
          )
        ),
        Effect.annotateLogs({
          module: "Checkout",
          project: project.name,
        })
      )
  );

  return { snapshot };
}).pipe(Effect.provide(Digest.layerWebCrypto));
