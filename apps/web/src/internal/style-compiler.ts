import { unpluginFactory } from "@stylexjs/unplugin";
import type { BunPlugin } from "bun";
import { Array, Effect, Option, Predicate, String } from "effect";

// What of StyleX's compiler the bundle uses: it rewrites a module's styles
// into class names, and keeps the rules those names stand for.
interface Compiler {
  readonly transform: (
    code: string,
    path: string
  ) => Promise<{ readonly code: string } | null | undefined>;
  // Every rule of the modules transformed so far, as one stylesheet.
  readonly __stylexCollectCss: () => string;
}

// StyleX's plugin for every bundler is made from one factory, whose types
// describe the hooks of a bundler in general. Its own Bun plugin calls these
// two members of what it returns, which the types do not declare.
const isCompiler = (made: unknown): made is Compiler =>
  Predicate.hasProperty(made, "transform") &&
  Predicate.isFunction(made.transform) &&
  Predicate.hasProperty(made, "__stylexCollectCss") &&
  Predicate.isFunction(made.__stylexCollectCss);

const tokenImport = /from\s+"(?<path>[^"]+\.stylex\.ts)"/gu;

// The compiler replaces every use of a token with its value, which leaves the
// import of the tokens unused, and Bun drops an unused import before it loads
// the file. The tokens' own rules would then never be compiled. A bare import
// of the same file keeps it.
const keepingTokens = (code: string): string =>
  Array.join(
    [
      ...Array.map(
        Array.fromIterable(String.matchAll(tokenImport)(code)),
        (match) => `import "${match.groups?.path}";`
      ),
      code,
    ],
    "\n"
  );

// Compiles the styles written in the app's modules while Bun bundles them.
// `plugin` goes to `Bun.build`, and `stylesheet` is what the styles came to
// once it has finished. None when StyleX's compiler is not what is expected.
export const make = () =>
  Option.map(
    Option.liftPredicate(
      unpluginFactory(
        { dev: false, runtimeInjection: false, useCSSLayers: false },
        { framework: "bun" }
      ),
      isCompiler
    ),
    (compiler) => {
      const compile = Effect.fnUntraced(function* (path: string) {
        const source = yield* Effect.promise(() => Bun.file(path).text());

        const compiled = yield* Effect.promise(() =>
          compiler.transform(source, path)
        );

        return {
          contents: keepingTokens(compiled?.code ?? source),
          loader: "ts" as const,
        };
      });

      const plugin: BunPlugin = {
        name: "style-compiler",
        setup: (build) => {
          build.onLoad({ filter: /\/apps\/web\/src\/.*\.ts$/u }, ({ path }) =>
            Effect.runPromise(compile(path))
          );
        },
      };

      return { plugin, stylesheet: () => compiler.__stylexCollectCss() };
    }
  );
