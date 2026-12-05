#!/usr/bin/env bun
/**
 * Move an issue's card on the `Issues` project board (users/funkstyr/projects/2)
 * to a Status column:
 *
 *   bun issue:status <issue> <backlog|ready|in-progress|in-review|done>
 *
 * Adds the issue to the board first if it isn't on it. The `work-issue` skill
 * runs it at the claim (`in-progress`) and once the PR is open (`in-review`);
 * the board's own workflows move a closed issue to Done. Needs a `gh` login
 * with the `project` scope (`gh auth refresh -s project`).
 */
import { z } from "zod";

const BOARD_OWNER = "funkstyr";
const BOARD_NUMBER = 2;
const STATUS_FIELD = "Status";

export const STATUSES = {
  backlog: "Backlog",
  ready: "Ready",
  "in-progress": "In progress",
  "in-review": "In review",
  done: "Done",
} as const;

type StatusArg = keyof typeof STATUSES;

export type Option = { id: string; name: string };

export type ProjectItem = { id: string; projectId: string };

export type Args = { issue: number; status: StatusArg };

export const parseArgs = (argv: Array<string>): Args => {
  const [issueArg, statusArg] = argv;
  const issue = Number(issueArg?.replace(/^#/, ""));

  if (!Number.isInteger(issue) || issue <= 0 || !isStatus(statusArg)) {
    throw new Error(`usage: bun issue:status <issue> <${Object.keys(STATUSES).join("|")}>`);
  }

  return { issue, status: statusArg };
};

const isStatus = (value: string | undefined): value is StatusArg =>
  value !== undefined && Object.hasOwn(STATUSES, value);

// The Status option for a column, matched by name so the board can reorder
// or recolour its columns without breaking this.
export const optionFor = (options: Array<Option>, status: StatusArg): Option => {
  const name = STATUSES[status];
  const option = options.find((o) => o.name.toLowerCase() === name.toLowerCase());

  if (option === undefined) {
    throw new Error(
      `the board has no "${name}" Status column (it has: ${options.map((o) => o.name).join(", ")})`,
    );
  }

  return option;
};

// The board's own auto-add can put a new issue on it between our lookup and
// our add; GitHub then refuses the add with this message.
export const isAlreadyOnBoard = (message: string): boolean =>
  /already exists in this project/i.test(message);

// The issue's card on this board, if it has one.
export const itemOn = (items: Array<ProjectItem>, projectId: string): ProjectItem | undefined =>
  items.find((item) => item.projectId === projectId);

const lookupSchema = z.object({
  data: z.object({
    repository: z.object({
      issue: z.object({
        id: z.string(),
        projectItems: z.object({
          nodes: z.array(z.object({ id: z.string(), project: z.object({ id: z.string() }) })),
        }),
      }),
    }),
    user: z.object({
      projectV2: z.object({
        id: z.string(),
        field: z.object({
          id: z.string(),
          options: z.array(z.object({ id: z.string(), name: z.string() })),
        }),
      }),
    }),
  }),
});

const addSchema = z.object({
  data: z.object({ addProjectV2ItemById: z.object({ item: z.object({ id: z.string() }) }) }),
});

const LOOKUP = `query($owner: String!, $repo: String!, $issue: Int!, $board: String!, $number: Int!, $field: String!) {
  repository(owner: $owner, name: $repo) {
    issue(number: $issue) { id projectItems(first: 20) { nodes { id project { id } } } }
  }
  user(login: $board) {
    projectV2(number: $number) {
      id
      field(name: $field) { ... on ProjectV2SingleSelectField { id options { id name } } }
    }
  }
}`;

const ADD = `mutation($project: ID!, $content: ID!) {
  addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } }
}`;

const SET = `mutation($project: ID!, $item: ID!, $field: ID!, $option: String!) {
  updateProjectV2ItemFieldValue(input: {
    projectId: $project, itemId: $item, fieldId: $field, value: { singleSelectOptionId: $option }
  }) { projectV2Item { id } }
}`;

const gh = async (args: Array<string>): Promise<string> => {
  const proc = Bun.spawn(["gh", ...args], { stdout: "pipe", stderr: "pipe" });
  const out = await new Response(proc.stdout).text();
  const err = await new Response(proc.stderr).text();
  const code = await proc.exited;

  if (code !== 0) {
    throw new Error(`gh ${args[0] ?? ""} failed: ${err.trim()}`);
  }

  return out;
};

type Vars = { strings?: Record<string, string>; ints?: Record<string, number> };

// Runs a GraphQL query through `gh api` and parses the reply with `schema`.
// Strings go as `-f` and numbers as `-F`, so `Int!` variables arrive typed.
const graphql = async <T>(query: string, vars: Vars, schema: z.ZodType<T>): Promise<T> => {
  const fields = [
    ...Object.entries(vars.strings ?? {}).flatMap(([key, value]) => ["-f", `${key}=${value}`]),
    ...Object.entries(vars.ints ?? {}).flatMap(([key, value]) => ["-F", `${key}=${value}`]),
  ];

  return schema.parse(JSON.parse(await gh(["api", "graphql", "-f", `query=${query}`, ...fields])));
};

const setSchema = z.object({ data: z.object({}).passthrough() });

const main = async (): Promise<void> => {
  const { issue, status } = parseArgs(process.argv.slice(2));

  const repo = (await gh(["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]))
    .trim()
    .split("/");

  const lookup = async () =>
    (
      await graphql(
        LOOKUP,
        {
          strings: {
            owner: repo[0] ?? "",
            repo: repo[1] ?? "",
            board: BOARD_OWNER,
            field: STATUS_FIELD,
          },
          ints: { issue, number: BOARD_NUMBER },
        },
        lookupSchema,
      )
    ).data;

  const found = await lookup();

  const board = found.user.projectV2;
  const option = optionFor(board.field.options, status);

  const cardOf = (state: typeof found): string | undefined =>
    itemOn(
      state.repository.issue.projectItems.nodes.map((n) => ({ id: n.id, projectId: n.project.id })),
      board.id,
    )?.id;

  const add = async (): Promise<string> => {
    try {
      return (
        await graphql(
          ADD,
          { strings: { project: board.id, content: found.repository.issue.id } },
          addSchema,
        )
      ).data.addProjectV2ItemById.item.id;
    } catch (error) {
      const raced = error instanceof Error && isAlreadyOnBoard(error.message);
      const card = raced ? cardOf(await lookup()) : undefined;

      if (card === undefined) {
        throw error;
      }

      return card;
    }
  };

  const itemId = cardOf(found) ?? (await add());

  await graphql(
    SET,
    { strings: { project: board.id, item: itemId, field: board.field.id, option: option.id } },
    setSchema,
  );

  console.log(`#${issue} → ${option.name}`);
};

if (import.meta.main) {
  await main();
}
