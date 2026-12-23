# marks-awareness

Short-term memory and memory-consolidation pipeline for the [**Mark Twain
Reappears**](https://github.com/otrobonita-studios/mark-twain) digital twin.

`mark-twain`'s RAG retrieval runs over Twain's static, closed corpus — his
published works, letters, and biographical record. That corpus doesn't
change. The world Mark is reacting to in 2026 does. This repo is the part
of the stack that keeps him current: it gathers new material, has an LLM
turn it into a topic-organized wiki, and exports that wiki into
`mark-twain`'s corpus directory so the chat and diary can draw on both —
what Twain actually wrote, and what's happened since.

## Status

Active, in ongoing use, but rough — this was built as a working demo, not
a polished tool, and it shows (an RSS parser held together with regex). The RSS-based ingestion
path in particular is being reconsidered; `ingest()` itself is
format-agnostic and stays in use regardless of where the raw material
comes from.

## How it fits together

```
crawl        → pulls raw material (currently: an RSS feed) and hands it to ingest
ingest       → writes raw input under wiki/raw/<date>.md (the "hippocampus" —
                short-term, unprocessed memory)
consolidate  → LLM pass (Gemini) that reads wiki/raw/, organizes it into
                wiki/topics/*.md and wiki/export/*.{txt,meta.json}
export       → writes wiki/export/ and copies it into mark-twain's corpus
                directory (TWAIN_RAG_DIR) so mark-twain's retrieval picks it up
simulate     → scripted demo of ingest → consolidate → export with canned
                input; it calls Gemini, so it needs a key and costs tokens
```

`simulate:evolution` is a separate demo of the same shape, exercising the
parallel research agents in `daily_tasks.js` (language evolution, literary
scholarship, metaphor mapping) rather than the news pipeline above.

## Running it

```bash
npm install
cp .env.example .env   # set the variables — see below
npm run simulate       # canned end-to-end demo, calls Gemini
npm run crawl          # fetch + ingest today's RSS batch
npm run consolidate    # LLM consolidation pass over wiki/raw/
npm run export         # write wiki/export/, copy it to TWAIN_RAG_DIR if set
npm test               # unit tests, no key or network needed
```

Needs Node.js 20.11 or later.

One consolidation run uses at most 25 topics and the first 100,000 characters
per raw log, and prints a warning when it leaves something out. It exits with 1
if any log failed. The limits are in `scripts/lib.js`.

### Environment variables

```
GEMINI_API_KEY=     # required for consolidate and simulate
TWAIN_RAG_DIR=      # optional: existing folder in mark-twain to copy the export to
```

Without `TWAIN_RAG_DIR` the export says that it skips the copy. If the folder
does not exist, the export stops with an error.

`GEMINI_API_KEY` is used via `@google/genai` for the consolidation and research-agent passes.
This is a standalone use of Gemini scoped to this repo — it has no bearing
on `mark-twain`'s own no-Gemini-for-answers rule, which only governs that
repo's `/api/chat` and `/api/research`.

## Known issues

There's a real backlog on the [Issues tab](https://github.com/otrobonita-studios/marks-awareness/issues) —
worth reading before you extend this. The tests cover the parts that need no
key and no network, not the quality of what the model writes. Treat this as a working pipeline, not a hardened one.

## License

Dual-licensed, same pattern as `mark-twain`: source under `scripts/` is
Apache-2.0 (see [`LICENSE`](LICENSE)); the generated wiki content under
`wiki/` is Creative Commons Attribution-NonCommercial-NoDerivatives 4.0
(see [`LICENSE.md`](LICENSE.md) for the full breakdown).
