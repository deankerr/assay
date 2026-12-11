// Bun's bundler gathers the stylesheets the modules import into the app's
// one stylesheet. A plain stylesheet is imported for that alone. A stylesheet
// module (`*.module.css`) has classes of its own: the bundler gives each a
// name no other file has, and the import is those names by what the file
// calls them.
declare module "*.css" {
  const classes: Readonly<Record<string, string>>;
  export default classes;
}
