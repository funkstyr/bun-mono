import type { JSX } from "react";

import { Meter } from "@projects/core-ui/meter";

import { ITEM_IDS, ITEM_NAMES } from "../content/items";
import { isTool } from "../content/tools";
import type { Save } from "../engine/engine";
import { ItemIcon } from "../icons/item-icon";

const countLabel = (count: number): string => `${count}`;

type InventoryPanelProps = {
  items: Save["items"];
};

export function InventoryPanel({ items }: InventoryPanelProps): JSX.Element {
  const held = ITEM_IDS.filter((item) => (items[item] ?? 0) > 0);

  return (
    <section aria-labelledby="idle-rpg-inventory" className="grid content-start gap-2">
      <h2 id="idle-rpg-inventory" className="text-sm font-semibold">
        Inventory
      </h2>

      {held.length === 0 ? (
        <p className="text-muted-foreground text-xs">Nothing yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {held.map((item) => {
            const count = items[item] ?? 0;

            return (
              <li key={item}>
                <Meter
                  aria-label={`${ITEM_NAMES[item]} in inventory`}
                  value={count}
                  max={count}
                  getValueLabel={countLabel}
                  className="border-border flex items-center justify-between rounded-md border px-2 py-1.5 text-xs"
                >
                  <span className="flex items-center gap-1.5">
                    <ItemIcon item={item} className="size-4 shrink-0" />
                    {ITEM_NAMES[item]}

                    {isTool(item) ? (
                      <span className="bg-primary/10 text-primary rounded px-1 text-[0.65rem] font-medium uppercase">
                        Tool
                      </span>
                    ) : null}
                  </span>

                  <span className="font-semibold tabular-nums">{count}</span>
                </Meter>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
