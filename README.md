# TaleLeaf

Read your books with a companion that never spoils the story.

TaleLeaf is being rebuilt from scratch, one feature at a time.

## Run it

You need [Node.js](https://nodejs.org) 20.9 or newer.

```
npm install
npm run dev
```

Then open http://localhost:3000.

| Command             | What it does                        |
| ------------------- | ----------------------------------- |
| `npm run dev`       | Runs the app and reloads on changes |
| `npm test`          | Runs the tests                      |
| `npm run typecheck` | Checks types                        |
| `npm run build`     | Makes a production build            |

## Story guide and questions

Both use Claude and need an API key. Create one at [platform.claude.com](https://platform.claude.com), copy
`.env.example` to `.env.local`, and paste the key into it. Git ignores `.env.local`. Only pages opened at localhost can
use the key.

The guide reads the book once, in order, staying about 20 pages ahead of you. Claude must quote the book for every fact. The
app finds that quote, hides the fact until you've read it, and drops facts whose quote isn't in the book or that use a
name you haven't met. It can't tell when a real quote doesn't support what Claude says about it.

Two entries are only joined as the same person with proof: Claude quotes the lines that show it, and a second, separate
request has to agree that nothing else is a reasonable reading. If in doubt they stay apart. When the way guides are made
improves, `GUIDE_VERSION` goes up and each open guide is remade in the background, which uses a little credit.

A question sends Claude a few passages picked to suit it, plus what the guide knows. Nothing after your reading marker
is sent. Claude may still recognise a famous book, so sentences that use a name you haven't met are left out.

## Features

- [x] 1. Add an EPUB and read it. TaleLeaf remembers your place.
- [x] 2. Reading modes: Light, Yellow, Sunset and Dark, plus text size
- [x] 3. Highlights and notes, with links back to the passage
- [x] 4. Reading marker: tracks how far you've really read, even if you skip ahead
- [x] 5. Story guide: characters, places and summaries, filled in by AI as you read
- [x] 6. Ask questions about the story so far
- [x] 7. Tidy up: suggestions for combining and linking notes
- [ ] 8. Accounts and sync, then publishing

## How it works

- Books are kept in the browser (IndexedDB). A book's text is only sent to Claude if you start its story guide or ask about it, and your notes, with the scenes they're about, only if you tidy them.
- An EPUB is turned into plain text plus italics and bold when you add it. Its own HTML is never shown.
- Every place in a book is a chapter number and a character offset (`src/lib/types.ts`). It stays exact when the
  screen or text size changes, and notes and the spoiler limit will use the same offsets.

| Path                            | What's there                                                  |
| ------------------------------- | ------------------------------------------------------------- |
| `src/lib/epub.ts`               | Reads EPUB files                                              |
| `src/lib/db.ts`                 | Saves books, notes and your place                             |
| `src/lib/marker.ts`             | Decides what counts as read                                   |
| `src/lib/guide.ts`              | Decides what the story guide may show, and when               |
| `src/lib/use-guide.ts`          | Runs the guide a little ahead of the reader                   |
| `src/lib/ask.ts`                | Picks what a question sends, and checks the answer            |
| `src/lib/tidy.ts`               | Suggests changes to notes, and makes or undoes them           |
| `src/lib/claude.ts`             | Asks Claude, using your key                                   |
| `src/app/api/guide/route.ts`    | Instructions for the guide. `api/ask` has those for questions |
| `src/lib/settings.ts`           | Remembers the reading mode and text size                      |
| `src/lib/pages.ts`              | Turns character offsets into page numbers and back            |
| `src/components/Library.tsx`    | The library screen                                            |
| `src/components/Reader.tsx`     | The reading screen                                            |
| `src/components/NotesPanel.tsx` | Notes beside the page                                         |

## Sample book

_The Hound of the Baskervilles_ is from [Standard Ebooks](https://standardebooks.org), which dedicates its work to the
public domain (CC0). The text is believed to be public domain in the United States. Check local law elsewhere.
