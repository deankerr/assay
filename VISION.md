# Vision

> _Vetus autem illud Catonis admodum scitum est, qui mirari se aiebat, quod non rideret haruspex, haruspicem cum vidisset._
>
> That old remark of Cato's is a shrewd one: he wondered that a haruspex did not laugh when he saw another haruspex.
>
> — Cicero, _De Divinatione_ 2.51

_Dedicated to Haruspex, the name this tool nearly had, and to all who read the future in entrails. We open things up too, but we only say what is inside._

Assay shows what a TypeScript codebase is made of: its packages, modules and symbols, how they depend on each other, how big they are, and how they have changed. It also shows what a codebase gives the agents that work in it to read, and what that costs them. It is a local tool for one developer and the agents they work with. It is never hosted, and it is meant to be changed while it is in use.

## The experience

- **Name a project and a commit, and see it.** Analysis happens when it is asked for. There is no step to remember to rerun, and no result that has quietly gone stale.
- **Any commit can be seen.** A commit never changes, so what was learned about it stays true. A new kind of analysis applies to old commits as readily as to new ones, and a codebase's history can be walked through like a timeline.
- **Each view answers a question.** What does this depend on, and what depends on it? Where is the code, and where does change gather? Which modules change together? Does the code keep its own rules?
- **Everything shown can be followed.** From a package to its modules, from a module to its symbols, and back. Each thing a view shows leads to that thing's own views.
- **The interface is dense, calm and consistent.** A small set of semantic tokens decides colour, spacing and type, and every view keeps to them, third-party visualizations included. Consistency comes from the tokens, not from care taken view by view.
- **Nothing happens in the dark.** Every module records what it does: what it read, what it computed, what it took from a cache, and what failed. "What happened?" always has an answer.
- **Agents see what a person sees.** Every result is written down in a form an agent can read without the web app, and the CLI answers the same questions.

## Principles

- **A commit is the input.** Results are a pure function of the commit and the analysis that produced them. What is stored is a cache: it can be thrown away and recomputed, so a change to an analysis or its output shape costs nothing to adopt.
- **Pure pipelines.** Analyses and views are pure functions from data to data. Reading repositories, storing results and drawing pixels happen at the edges.
- **Modules behind interfaces.** Each concern is a module whose interface says what it offers, not how. A decision behind an interface, such as where data is stored or how a repository is read, can change without anything else knowing.
- **Growth is by addition.** A new analysis or view is added beside the others, without reshaping them.
- **The best tool for each job.** Each visualization uses the library that suits it best, even if the previous one used another. Bundle size is not a concern.
- **Effect throughout.** The server, the CLI, the RPC between them and the user interface (`effect/ui` and its kit) are Effect. oxc reads the source.
- **A generic core, with lenses for a particular project.** The core understands any TypeScript monorepo. Conventions particular to one project, such as the module rules this template's projects follow, are lenses laid over it.

## Not the aim

- A hosted service, accounts, or more than one person.
- Languages other than TypeScript and JavaScript, for now.
- Polish for an audience. The standard is high because it is cheap to meet, not because anyone else will see it.

## Later

- **History:** per-file changes that follow renames, churn, and which files change together.
- **Reading from git, not the working tree:** a commit read from git objects, with per-file results keyed by blob id, so that walking through history recomputes only what changed and a new analysis applies to old commits at the same cost.
- **Lenses:** the first is this template's module rules: a module and the files of its directory, imports that reach into another module's directory, and `exports` against top-level modules. Matching each test to its module is another.
- **Effect programs, read directly:** services and the layers that provide them, schemas, tagged errors and HTTP APIs, read through the `effect-tsgo` language service.
- **Running programs:** what a running target actually does, beside what its source says.
- **Comparing two commits:** what a branch did to the shape of the codebase.
- **A shell:** a tree of packages, modules and symbols, a command palette, and panes.
- **Agents as clients:** an MCP server beside the web app and the command line, and every subject shown as Markdown.
