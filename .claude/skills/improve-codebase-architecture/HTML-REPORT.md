# HTML report format

Adapted from upstream `HTML-REPORT.md` (mattpocock/skills); see `skills-vendored.json` for the commit and how this copy differs.

The report renders the same candidates as the chat list, as **one self-contained HTML file**: inline `<style>`, inline SVG, no `<script>`, no CDN, no external fonts or images. It opens offline and survives being attached to an issue or a message.

## Where it goes

- **Default: the scratchpad.** The session's scratchpad directory if the harness gives one, else `$TMPDIR` (falling back to `/tmp`). Name it `architecture-review-<YYYY-MM-DD-HHMM>.html` so each run gets a fresh file. Nothing lands in the repo.
- **`docs/`, only when the user asks to keep it** (for example "save it in the repo"): `docs/architecture-reviews/architecture-review-<YYYY-MM-DD>.html`, or the path they name. Say that it will show up in `git status`; don't commit it unless asked.

Tell the user the file's full absolute path. On macOS you may `open <path>` it.

## Scaffold

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <title>Architecture review: {{repo or area}}</title>
    <style>
      :root { --ink: #0f172a; --muted: #64748b; --paper: #fafaf9; --card: #fff; --line: #e2e8f0;
              --strong: #059669; --explore: #d97706; --spec: #64748b; --leak: #dc2626; }
      @media (prefers-color-scheme: dark) {
        :root { --ink: #e2e8f0; --muted: #94a3b8; --paper: #0c0a09; --card: #1c1917; --line: #334155; }
      }
      body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.5 system-ui, sans-serif; }
      main { max-width: 64rem; margin: 0 auto; padding: 3rem 1.5rem; display: grid; gap: 2.5rem; }
      article { background: var(--card); border: 1px solid var(--line); border-radius: 0.75rem; padding: 1.5rem; }
      .badge { display: inline-block; padding: 0.1rem 0.6rem; border-radius: 999px; color: #fff; font-size: 0.8rem; }
      .strong { background: var(--strong); } .explore { background: var(--explore); } .spec { background: var(--spec); }
      .files { font: 0.875rem/1.6 ui-monospace, monospace; }
      .diagrams { display: grid; grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr)); gap: 1rem; }
      .adr { border-left: 4px solid var(--explore); padding: 0.5rem 0.75rem; }
      svg text { fill: currentColor; font: 11px system-ui; text-transform: uppercase; letter-spacing: 0.05em; }
      .seam { stroke-dasharray: 4 4; } .leak { stroke: var(--leak); }
    </style>
  </head>
  <body>
    <main>
      <header>…</header>
      <section id="candidates">…</section>
      <section id="top-recommendation">…</section>
    </main>
  </body>
</html>
```

## Header

Repo (or the area scoped in step 1), date, and a one-line legend: solid box = module, dashed line = seam, red arrow = leak, thick dark box = deep module. No introduction paragraph.

## Candidate card

One `<article id="candidate-N">` per candidate, numbered as in chat, with:

- **Title**: names the deepening, in `CONTEXT.md` terms (e.g. "Deepen the Royalty Trick module").
- **Strength badge**: `Strong` (`.strong`), `Worth exploring` (`.explore`) or `Speculative` (`.spec`).
- **Files**: monospaced list (`.files`).
- **Before / after diagram**: two inline SVGs side by side in `.diagrams`, each about 320px tall. See the patterns below.
- **Problem**: one sentence.
- **Solution**: one sentence.
- **Benefits**: bullets of six words or fewer, in glossary terms ("locality: bugs land in one module", "tests cross one interface").
- **ADR callout** (only if it contradicts one): one line in `.adr`, e.g. "Contradicts ADR-0007, but worth reopening because…".

If a diagram needs a paragraph to be understood, redraw the diagram.

## Diagram patterns

Draw by hand in inline SVG (`<rect>`, `<line>`, `<path>`, `<text>`) or plain `<div>`s. Pick the pattern that fits; vary them across candidates.

- **Boxes and arrows**: modules as rects, calls as lines; leaks get `class="leak"`, seams `class="seam"`. After: one thick-bordered deep module with its old parts faded inside.
- **Cross-section**: stacked horizontal bands for the layers a call passes through. Before: many thin bands doing little. After: one thick band named for the merged responsibility.
- **Mass diagram**: two rects per module, interface height against implementation height. Shallow: nearly equal. Deep: short interface, tall implementation.
- **Call-graph collapse**: a call tree as nested boxes, then the same tree folded into one box with the now-internal calls faded.

## Top recommendation

One larger card: candidate name, one sentence on why it goes first, and a link to `#candidate-N`.

## Tone

Plain and terse. Architecture words come from [LANGUAGE.md](LANGUAGE.md) exactly (module, interface, implementation, depth, deep, shallow, seam, adapter, leverage, locality); domain words from `CONTEXT.md`. Never "component", "service", "API", "boundary", or "easier to maintain".
