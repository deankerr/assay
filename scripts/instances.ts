import * as BuildLayout from "@module-viewer/server/BuildLayout";

// The instances of the service on this machine. Each has a home that it
// alone writes to and a port of its own, and nothing starts a service that
// is not listed here.
//
// - `main` is the one in use. It runs the deployed build, which `bun run
//   deploy` replaces.
// - `dev` runs from the source as it is, to try a change before it is
//   deployed. Its data is its own: `bun run copy-data` fills it from `main`.
// - `smoke` is started and stopped by a deploy, to see that a build runs
//   before it replaces the one in use.
//
// Paths are from the root of the repository.

export interface Instance {
  // The program that is the service, before its own flags.
  readonly command: readonly [string, ...ReadonlyArray<string>];
  readonly home: string;
  readonly port: number;
}

// Where a deploy puts the build that `main` runs.
export const deployed = "var/main/build";

// Where a build is made, before it is deployed.
export const built = "dist";

export const instances = {
  dev: {
    command: [process.execPath, "apps/server/src/main.ts"],
    home: "var/dev",
    port: 4401,
  },
  main: {
    command: [process.execPath, `${deployed}/${BuildLayout.entry}`],
    home: "var/main",
    port: 4400,
  },
  smoke: {
    command: [process.execPath, `${built}/${BuildLayout.entry}`],
    home: "var/smoke",
    port: 4409,
  },
} as const satisfies Record<string, Instance>;

export type Name = keyof typeof instances;

export const names = [
  "main",
  "dev",
  "smoke",
] as const satisfies ReadonlyArray<Name>;
