import { type } from "arktype";
// `bun analytics:royalty [--days 7] [--kpi pass-rate]`: runs the Royalty play
// KPI queries against Workers Analytics Engine and prints each as a table.
import { parseArgs } from "node:util";

import { cloudflareEnv } from "./cloudflare-env";
import { isKpiName, ROYALTY_QUERIES } from "./royalty-queries";
import type { KpiName } from "./royalty-queries";

const sqlAnswer = type({ "data?": type("Record<string, string | number>").array() });

const { values } = parseArgs({
  options: { days: { type: "string", default: "7" }, kpi: { type: "string" } },
});

const days = Number.parseInt(values.days, 10);
const cf = cloudflareEnv(process.env);

if (!cf.ok) {
  console.error(cf.message);
  process.exit(1);
}

if (!Number.isInteger(days) || days < 1) {
  console.error("--days must be a whole number of days, 1 or more.");
  process.exit(1);
}

const asked = values.kpi;

if (asked !== undefined && !isKpiName(asked)) {
  console.error(`Unknown KPI "${asked}". Known: ${Object.keys(ROYALTY_QUERIES).join(", ")}`);
  process.exit(1);
}

const names: Array<KpiName> = asked === undefined ? kpiNames() : [asked];
const { accountId, token } = cf.env;
const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/analytics_engine/sql`;

for (const name of names) {
  // eslint-disable-next-line no-await-in-loop -- one query at a time keeps the output in order
  await runQuery(name);
}

function kpiNames(): Array<KpiName> {
  return Object.keys(ROYALTY_QUERIES).filter(isKpiName);
}

async function runQuery(name: KpiName): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: `${ROYALTY_QUERIES[name](days)} FORMAT JSON`,
  });

  console.log(`\n${name} (last ${days} days)`);

  if (!response.ok) {
    console.error(`  ${response.status}: ${await response.text()}`);

    return;
  }

  const answer = sqlAnswer(await response.json());

  if (answer instanceof type.errors) {
    console.error(`  unexpected answer: ${answer.summary}`);

    return;
  }

  console.table(answer.data ?? []);
}
