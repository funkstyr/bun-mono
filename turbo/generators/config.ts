import type { PlopTypes } from "@turbo/gen";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

// Plop hands prompt answers over untyped; parse them once at the top of each
// action so the rest of the generator works with known shapes.
const packageAnswers = z.object({ flavor: z.enum(["lib", "ui"]) });

const exportAnswers = z.object({ pkg: z.string(), duck: z.string() });

// The whole manifest is kept as an ordered JSON record so every other field
// round-trips untouched (and in place) on write; only `exports` is typed.
const packageJsonRecord = z.record(z.string(), z.json());

const packageExports = z.object({
  exports: z.record(
    z.string(),
    z.union([z.string(), z.object({ types: z.string(), import: z.string() })]),
  ),
});

export default function generator(plop: PlopTypes.NodePlopAPI): void {
  plop.setGenerator("package", {
    description: "Scaffold a new package in packages/<name>",
    prompts: [
      {
        type: "input",
        name: "name",
        message: "Package name (kebab-case, becomes @projects/<name>):",
        validate: (input: string) =>
          /^[a-z][a-z0-9-]*$/.test(input) || "Must be kebab-case starting with a letter",
      },
      {
        type: "list",
        name: "flavor",
        message: "Flavor:",
        choices: [
          { name: "lib  — node vitest, no React", value: "lib" },
          { name: "ui   — jsdom vitest, React + Tailwind peers", value: "ui" },
        ],
      },
      {
        type: "confirm",
        name: "useCoreUi",
        message: "Depend on @projects/core-ui? (ignored for lib flavor)",
        default: true,
      },
    ],
    actions: (answers) => {
      const { flavor } = packageAnswers.parse(answers);
      const base = "packages/{{name}}";

      const actions: Array<PlopTypes.ActionType> = [
        {
          type: "add",
          path: `${base}/package.json`,
          templateFile: `templates/${flavor}/package.json.hbs`,
        },
        {
          type: "add",
          path: `${base}/tsconfig.json`,
          templateFile: `templates/${flavor}/tsconfig.json.hbs`,
        },
        {
          type: "add",
          path: `${base}/tsdown.config.ts`,
          templateFile: `templates/${flavor}/tsdown.config.ts.hbs`,
        },
        {
          type: "add",
          path: `${base}/vitest.config.ts`,
          templateFile: `templates/${flavor}/vitest.config.ts.hbs`,
        },
        {
          type: "add",
          path: `${base}/src/{{name}}.${flavor === "ui" ? "tsx" : "ts"}`,
          templateFile: `templates/${flavor}/starter.hbs`,
        },
        {
          type: "add",
          path: `${base}/src/{{name}}.test.${flavor === "ui" ? "tsx" : "ts"}`,
          templateFile: `templates/${flavor}/starter.test.hbs`,
        },
      ];

      if (flavor === "ui") {
        actions.push({
          type: "add",
          path: `${base}/src/styles.css`,
          templateFile: "templates/ui/styles.css.hbs",
        });
      }

      actions.push({
        type: "add",
        path: `${base}/.gitignore`,
        templateFile: "templates/.gitignore.hbs",
      });

      return actions;
    },
  });

  plop.setGenerator("export", {
    description: "Append a duck-file entry to a package's exports map",
    prompts: [
      {
        type: "input",
        name: "pkg",
        message: "Package directory under packages/ (e.g., royalty):",
        validate: (input: string) =>
          existsSync(join("packages", input, "package.json")) ||
          `packages/${input}/package.json not found`,
      },
      {
        type: "input",
        name: "duck",
        message: "Duck filename (without extension, e.g., 'use-game'):",
        validate: (input: string) =>
          /^[a-z][a-z0-9-]*$/.test(input) || "Must be kebab-case starting with a letter",
      },
    ],
    actions: [
      (answers) => {
        const { pkg, duck } = exportAnswers.parse(answers);
        const pkgPath = join("packages", pkg, "package.json");
        const manifest = packageJsonRecord.parse(JSON.parse(readFileSync(pkgPath, "utf8")));
        const { exports } = packageExports.parse(manifest);

        exports[`./${duck}`] = {
          types: `./dist/${duck}.d.ts`,
          import: `./dist/${duck}.js`,
        };

        writeFileSync(pkgPath, `${JSON.stringify({ ...manifest, exports }, null, 2)}\n`);

        return `Added "./${duck}" to ${pkgPath}`;
      },
    ],
  });
}
