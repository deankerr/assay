import { Array, Option, String } from "effect";

// A path relative to the project root, with `/` separators. The root itself
// is the empty path.

export const directoryOf = (path: string): string =>
  Option.match(String.lastIndexOf(path, "/"), {
    onNone: () => "",
    onSome: (index) => String.slice(path, 0, index),
  });

export const within = (directory: string, path: string): string =>
  directory === "" ? path : `${directory}/${path}`;

// The path that `relative` names from a directory, or none when it leaves
// the project.
export const resolve = (
  directory: string,
  relative: string
): Option.Option<string> =>
  Option.map(
    Array.reduce(
      [...String.split(directory, "/"), ...String.split(relative, "/")],
      Option.some<ReadonlyArray<string>>([]),
      (resolved, segment) =>
        Option.flatMap(resolved, (segments) => {
          if (segment === "" || segment === ".") {
            return Option.some(segments);
          }

          if (segment !== "..") {
            return Option.some(Array.append(segments, segment));
          }

          return Array.isReadonlyArrayNonEmpty(segments)
            ? Option.some(Array.initNonEmpty(segments))
            : Option.none();
        })
    ),
    Array.join("/")
  );
