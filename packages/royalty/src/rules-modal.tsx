import type { JSX } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@projects/core-ui/dialog";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@projects/core-ui/sheet";
import { useMediaQuery } from "@projects/core-ui/use-media-query";

// Below the PRD's 640px phone breakpoint the Rules are a bottom sheet; wider, a centred dialog.
const PHONE = "(max-width: 639.98px)";

const TITLE = "How to play Royalty";

const SUMMARY = "Be the first to play all your cards. Last one out is the Joker.";

function RulesText(): JSX.Element {
  return (
    <>
      <section className="flex flex-col gap-2 text-xs/relaxed">
        <h3 className="text-sm font-semibold">Your turn</h3>

        <p>
          Play a hand that <strong>beats the current top</strong>, or pass. If everyone passes, the
          last player to play starts a fresh trick with any hand they like.
        </p>
      </section>

      <section className="flex flex-col gap-2 text-xs/relaxed">
        <h3 className="text-sm font-semibold">Hand types</h3>

        <ul className="list-disc pl-5">
          <li>
            <strong>Single</strong>, <strong>pair</strong>, or <strong>triple</strong> — beaten by
            the same shape at a higher rank.
          </li>

          <li>
            <strong>Straight</strong> (3+ cards of one suit, consecutive ranks) and{" "}
            <strong>doubles-straight</strong> (3+ consecutive pairs) — beaten by the same length at
            a higher top card. No 2s allowed.
          </li>

          <li>
            <strong>Bomb</strong> (four of a kind) — beats any non-bomb hand. Higher bombs beat
            lower bombs.
          </li>
        </ul>

        <p>
          Rank order: 3 → 4 → … → K → A → <strong>2</strong> (highest).
        </p>
      </section>

      <section className="flex flex-col gap-2 text-xs/relaxed">
        <h3 className="text-sm font-semibold">After the game</h3>

        <p>
          First out becomes <strong>King</strong>, second <strong>Queen</strong>, third is just{" "}
          <strong>Third</strong>, last is the <strong>Joker</strong>. Next game, the King and Queen
          ask the bottom two for cards (tribute) before play resumes.
        </p>
      </section>
    </>
  );
}

// The Rules, from a "Rules" button: the same trigger name, title and text in either form, so
// specs and the agent bridge find them the same way on a phone and a desktop.
export function RulesModal(): JSX.Element {
  const phone = useMediaQuery(PHONE);

  if (phone) {
    return (
      <Sheet>
        <SheetTrigger size="sm" variant="outline">
          Rules
        </SheetTrigger>

        <SheetContent>
          <SheetHeader>
            <SheetTitle className="text-base">{TITLE}</SheetTitle>

            <SheetDescription>{SUMMARY}</SheetDescription>
          </SheetHeader>

          {/* Focusable, so a keyboard can scroll the text when it's taller than the sheet. */}
          <SheetBody aria-label="Rules text" className="flex flex-col gap-4" tabIndex={0}>
            <RulesText />
          </SheetBody>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog>
      <DialogTrigger size="sm" variant="outline">
        Rules
      </DialogTrigger>

      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">{TITLE}</DialogTitle>

          <DialogDescription>{SUMMARY}</DialogDescription>
        </DialogHeader>

        <RulesText />
      </DialogContent>
    </Dialog>
  );
}
