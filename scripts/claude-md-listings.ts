/**
 * Pure core of `check-claude-md.ts`: do a CLAUDE.md's layout listings (the
 * fenced ├── / └── trees) still match the workspace's files?
 *
 * Tree format, as the workspace CLAUDE.md files write it:
 * - a line with no branch (`src/`, `drizzle.config.ts`) is relative to the
 *   workspace; a folder there roots the branches below it;
 * - `├── name` / `└── name` is a child of the folder one level up, and
 *   `name` may be a nested path (`lib/auth-client.ts`) or a comma list;
 * - a line with only `│   ` indent and no branch continues the comma list
 *   above it;
 * - ` # ...` starts a comment.
 */

export type ListingEntry = { path: string; line: number };

export type Listing = {
  entries: Array<ListingEntry>;
  /** Folders with at least one child line: their files must all be listed. */
  folders: Array<string>;
};

const FENCE = /^\s*```/;
const BRANCH = /├──|└──/;
const TREE_LINE = /^((?:│ {3}| {4})*)(?:[├└]── )?(.*)$/;
const COMMENT = /\s#.*$/;
const TEST = /\.(test|spec)\.[cm]?[jt]sx?$/;

const codeBlocks = (lines: Array<string>): Array<Array<{ text: string; line: number }>> => {
  const blocks: Array<Array<{ text: string; line: number }>> = [];
  let open: Array<{ text: string; line: number }> | undefined;

  for (const [index, text] of lines.entries()) {
    if (FENCE.test(text)) {
      if (open) {
        blocks.push(open);
      }

      open = open ? undefined : [];
    } else {
      open?.push({ text, line: index + 1 });
    }
  }

  return blocks;
};

const parseBlock = (block: Array<{ text: string; line: number }>): Listing => {
  const entries: Array<ListingEntry> = [];
  const folders: Array<string> = [];
  // parents[d] is the folder that entries at depth d + 1 live in.
  const parents: Array<string | undefined> = [];
  let lastDepth = 0;

  for (const { text, line } of block) {
    const [, indent = "", rest = ""] = TREE_LINE.exec(text) ?? [];
    const branched = BRANCH.test(text);

    const items = rest
      .replace(COMMENT, "")
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item !== "" && item !== "│");

    if (items.length === 0) {
      continue;
    }

    const continued = !branched && indent !== "";
    const depth = branched ? indent.length / 4 + 1 : continued ? lastDepth : 0;
    const parent = depth === 0 ? "" : parents[depth - 1];

    if (parent === undefined) {
      continue;
    }

    if (depth > 0 && !folders.includes(parent)) {
      folders.push(parent);
    }

    entries.push(...items.map((item) => ({ path: `${parent}${item}`, line })));
    parents.length = depth;

    const [only] = items;

    parents[depth] = items.length === 1 && only?.endsWith("/") ? `${parent}${only}` : undefined;
    lastDepth = depth;
  }

  return { entries, folders };
};

export const parseListings = (markdown: string): Array<Listing> =>
  codeBlocks(markdown.split("\n"))
    .filter((block) => block.some(({ text }) => BRANCH.test(text)))
    .map(parseBlock);

const folderOf = (file: string): string => file.slice(0, file.lastIndexOf("/") + 1);

/**
 * Problems with the listings in one CLAUDE.md. `files` are the workspace's
 * files, relative to it (the folder holding the CLAUDE.md), `/`-separated.
 */
export const checkListings = (
  claudeMd: string,
  markdown: string,
  files: Array<string>,
): Array<string> => {
  const fileSet = new Set(files);
  const folderSet = new Set(files.flatMap((file) => (file.includes("/") ? [folderOf(file)] : [])));

  for (const folder of folderSet) {
    for (
      let cut = folder.indexOf("/");
      cut < folder.length - 1;
      cut = folder.indexOf("/", cut + 1)
    ) {
      folderSet.add(folder.slice(0, cut + 1));
    }
  }

  const problems: Array<string> = [];

  for (const { entries, folders } of parseListings(markdown)) {
    for (const { path, line } of entries) {
      const exists = path.endsWith("/") ? folderSet.has(path) : fileSet.has(path);

      if (!exists) {
        problems.push(`${claudeMd}:${line}: lists ${path}, which does not exist`);
      }
    }

    const listed = new Set(entries.map((entry) => entry.path));

    for (const folder of folders) {
      const line = entries.find((entry) => entry.path === folder)?.line ?? 0;

      const unlisted = files.filter(
        (file) =>
          folderOf(file) === folder &&
          !listed.has(file) &&
          !TEST.test(file) &&
          !file.slice(folder.length).startsWith("."),
      );

      problems.push(
        ...unlisted.map((file) => `${claudeMd}:${line}: ${file} is not listed under ${folder}`),
      );
    }
  }

  return problems;
};
