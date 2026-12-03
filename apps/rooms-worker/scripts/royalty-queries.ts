// The Royalty play KPIs as Analytics Engine SQL over the `royalty_play`
// dataset, the same set the local Grafana dashboard (royalty.json) shows.
// Column layout: src/analytics-writer.ts. Analytics Engine samples rows, so
// every count is SUM(_sample_interval), never COUNT().

type Query = (days: number) => string;

const DATASET = "royalty_play";

function where(days: number, ...conditions: Array<string>): string {
  const all = [`timestamp > NOW() - INTERVAL '${days}' DAY`, "blob8 = 'v1'", ...conditions];

  return `FROM ${DATASET} WHERE ${all.join(" AND ")}`;
}

const HUMAN_FINISHED = "blob1 = 'seat_result' AND blob6 = 'human' AND blob9 = 'human'";

export const ROYALTY_QUERIES = {
  // Human Seats played to the end, per day, by how many people sat at the table.
  "games-per-day": (days) =>
    `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, double7 AS human_seats,
       SUM(_sample_interval) AS human_seats_finished
     ${where(days, HUMAN_FINISHED)}
     GROUP BY day, human_seats ORDER BY day, human_seats`,

  // Titles of people who finished their own hand, by table size.
  "human-titles": (days) =>
    `SELECT double7 AS human_seats, blob3 AS title, SUM(_sample_interval) AS seats
     ${where(days, HUMAN_FINISHED)}
     GROUP BY human_seats, title ORDER BY human_seats, title`,

  // People vs the bots at tables with at least one person.
  "people-vs-bots": (days) =>
    `SELECT blob6 AS occupant, blob3 AS title, SUM(_sample_interval) AS seats
     ${where(days, "blob1 = 'seat_result'", "double7 > 0", "(blob6 = 'bot' OR blob9 = 'human')")}
     GROUP BY occupant, title ORDER BY occupant, title`,

  // Human passes per human move, leading vs beating.
  "pass-rate": (days) =>
    `SELECT blob5 AS phase,
       SUM(if(blob3 = 'pass', _sample_interval, 0)) / SUM(_sample_interval) AS pass_rate,
       SUM(_sample_interval) AS moves
     ${where(days, "blob1 = 'move'")}
     GROUP BY phase ORDER BY phase`,

  // Human plays by Hand type, leading vs beating.
  "hand-types": (days) =>
    `SELECT blob5 AS phase, blob4 AS hand_type, SUM(_sample_interval) AS plays
     ${where(days, "blob1 = 'move'", "blob3 = 'play'")}
     GROUP BY phase, hand_type ORDER BY phase, plays DESC`,

  // How long people take to move, in ms.
  "decision-time": (days) =>
    `SELECT blob5 AS phase,
       quantileExactWeighted(0.5)(double4, _sample_interval) AS p50_ms,
       quantileExactWeighted(0.9)(double4, _sample_interval) AS p90_ms
     ${where(days, "blob1 = 'move'")}
     GROUP BY phase ORDER BY phase`,

  // Human Seats handed to a bot mid-Game, per human Seat dealt.
  "leave-rate": (days) =>
    `SELECT SUM(if(blob1 = 'seat_vacated', _sample_interval, 0)) AS left_mid_game,
       SUM(if(blob1 = 'seat_dealt', _sample_interval, 0)) AS dealt,
       SUM(if(blob1 = 'seat_vacated', _sample_interval, 0))
         / SUM(if(blob1 = 'seat_dealt', _sample_interval, 0)) AS leave_rate
     ${where(days, "blob1 IN ('seat_vacated', 'seat_dealt')")}`,

  // Game length for Games with at least one person (one row per Game: Seat 0).
  "game-length": (days) =>
    `SELECT double7 AS human_seats,
       quantileExactWeighted(0.5)(double10, _sample_interval) / 1000 AS p50_s,
       quantileExactWeighted(0.9)(double10, _sample_interval) / 1000 AS p90_s,
       SUM(_sample_interval) AS games
     ${where(days, "blob1 = 'seat_result'", "double1 = 0", "double7 > 0")}
     GROUP BY human_seats ORDER BY human_seats`,
} satisfies Record<string, Query>;

export type KpiName = keyof typeof ROYALTY_QUERIES;

export function isKpiName(name: string): name is KpiName {
  return Object.hasOwn(ROYALTY_QUERIES, name);
}
