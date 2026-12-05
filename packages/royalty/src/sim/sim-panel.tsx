import { useCallback, useState } from "react";
import type { JSX, SubmitEvent } from "react";

import { Button } from "@projects/core-ui/button";
import { Field, FieldLabel } from "@projects/core-ui/field";
import { Input } from "@projects/core-ui/input";
import { NumberInput } from "@projects/core-ui/number-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@projects/core-ui/select";

import { ALL_SEATS } from "../engine";
import type { Seat } from "../engine";
import { SEAT_NAME } from "../seat/seat-utils";
import { STRATEGY_NAMES } from "../strategy/types";
import type { StrategyName } from "../strategy/types";
import { runBatch } from "./run-batch";
import type { RoleDistribution } from "./run-batch";

const STRATEGY_ITEMS = STRATEGY_NAMES.map((name) => ({ value: name, label: name }));

const DEFAULT_STRATEGIES: Record<Seat, StrategyName> = {
  0: "hard",
  1: "hard",
  2: "hard",
  3: "hard",
};

export function SimPanel(): JSX.Element {
  const [strategies, setStrategies] = useState<Record<Seat, StrategyName>>(DEFAULT_STRATEGIES);
  const [n, setN] = useState(100);
  const [seedInput, setSeedInput] = useState("");
  const [result, setResult] = useState<RoleDistribution | null>(null);

  const onRun = useCallback(
    (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = seedInput.trim();
      const args = trimmed === "" ? { strategies, n } : { strategies, n, seed: Number(trimmed) };
      setResult(runBatch(args));
    },
    [strategies, n, seedInput],
  );

  const onNChange = useCallback((value: number | null) => {
    setN(Math.max(1, value ?? 1));
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <header>
        <h1 className="text-2xl font-semibold">Royalty — Sim</h1>
        <p className="text-muted-foreground text-xs">
          Dev-only batch runner. Reachable via <code>?sim=1</code>.
        </p>
      </header>

      <form className="flex flex-col gap-4" onSubmit={onRun}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {ALL_SEATS.map((seat) => (
            <StrategySelect
              key={seat}
              seat={seat}
              value={strategies[seat]}
              onChange={setStrategies}
            />
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field className="gap-1">
            <FieldLabel className="text-muted-foreground text-xs">Games</FieldLabel>

            <NumberInput min={1} value={n} onValueChange={onNChange} controlClassName="w-24" />
          </Field>

          <Field className="gap-1">
            <FieldLabel className="text-muted-foreground text-xs">Seed (blank = random)</FieldLabel>

            <Input inputMode="numeric" value={seedInput} onValueChange={setSeedInput} />
          </Field>
        </div>

        <div>
          <Button type="submit" size="sm">
            Run
          </Button>
        </div>
      </form>

      {result === null ? null : <ResultsTable result={result} strategies={strategies} />}
    </div>
  );
}

function StrategySelect({
  seat,
  value,
  onChange,
}: {
  seat: Seat;
  value: StrategyName;
  onChange: (updater: (prev: Record<Seat, StrategyName>) => Record<Seat, StrategyName>) => void;
}): JSX.Element {
  const handleValueChange = useCallback(
    (next: string | null) => {
      const name = STRATEGY_NAMES.find((candidate) => candidate === next);

      if (name === undefined) {
        return;
      }

      onChange((prev) => ({ ...prev, [seat]: name }));
    },
    [seat, onChange],
  );

  return (
    <Select items={STRATEGY_ITEMS} value={value} onValueChange={handleValueChange}>
      <div className="flex flex-col gap-1 text-xs">
        <SelectLabel className="text-muted-foreground">{SEAT_NAME[seat]} strategy</SelectLabel>

        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
      </div>

      <SelectContent>
        {STRATEGY_ITEMS.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ResultsTable({
  result,
  strategies,
}: {
  result: RoleDistribution;
  strategies: Record<Seat, StrategyName>;
}): JSX.Element {
  return (
    <table className="w-full text-left text-xs">
      <thead className="text-muted-foreground">
        <tr>
          <th className="py-1 pr-3 font-normal">Seat</th>
          <th className="py-1 pr-3 font-normal">Strategy</th>
          <th className="py-1 pr-3 font-normal">King %</th>
          <th className="py-1 pr-3 font-normal">Queen %</th>
          <th className="py-1 pr-3 font-normal">3rd %</th>
          <th className="py-1 pr-3 font-normal">Joker %</th>
        </tr>
      </thead>
      <tbody>
        {ALL_SEATS.map((seat) => (
          <tr key={seat} className="border-input border-t">
            <td className="py-1 pr-3">{SEAT_NAME[seat]}</td>
            <td className="py-1 pr-3">{strategies[seat]}</td>
            <td className="py-1 pr-3">{result[seat].king.toFixed(1)}</td>
            <td className="py-1 pr-3">{result[seat].queen.toFixed(1)}</td>
            <td className="py-1 pr-3">{result[seat].third.toFixed(1)}</td>
            <td className="py-1 pr-3">{result[seat].joker.toFixed(1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
