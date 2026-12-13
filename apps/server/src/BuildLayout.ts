// The files of a build, by their names in its directory. The build script
// writes them and the built service reads those beside it.

// The service, as one file for Bun to run.
export const entry = "module-viewer-server.js";

// The description of the build.
export const build = "build.json";

// The web app's files.
export const web = "web";

// The packages the entry does not hold. `oxc-parser` loads its native
// library and parts of itself as it needs them, which a single file cannot
// carry.
export const modules = "node_modules";
export const unbundled = ["oxc-parser"] as const;
