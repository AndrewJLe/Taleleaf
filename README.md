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

## Features

- [x] 1. Add an EPUB and read it. TaleLeaf remembers your place.
- [x] 2. Reading modes: Light, Yellow, Sunset and Dark, plus text size
- [x] 3. Highlights and notes, with links back to the passage
- [x] 4. Reading marker: tracks how far you've really read, even if you skip ahead
- [ ] 5. Story guide: characters, places and summaries, filled in by AI as you read
- [ ] 6. Ask questions about the story so far
- [ ] 7. Tidy up: suggestions for combining and linking notes
- [ ] 8. Accounts and sync, then publishing

## How it works

- Books are kept in the browser (IndexedDB). Nothing is uploaded.
- An EPUB is turned into plain text plus italics and bold when you add it. Its own HTML is never shown.
- Every place in a book is a chapter number and a character offset (`src/lib/types.ts`). It stays exact when the
  screen or text size changes, and notes and the spoiler limit will use the same offsets.

| Path                            | What's there                                       |
| ------------------------------- | -------------------------------------------------- |
| `src/lib/epub.ts`               | Reads EPUB files                                   |
| `src/lib/db.ts`                 | Saves books, notes and your place                  |
| `src/lib/marker.ts`             | Decides what counts as read                        |
| `src/lib/settings.ts`           | Remembers the reading mode and text size           |
| `src/lib/pages.ts`              | Turns character offsets into page numbers and back |
| `src/components/Library.tsx`    | The library screen                                 |
| `src/components/Reader.tsx`     | The reading screen                                 |
| `src/components/NotesPanel.tsx` | Notes beside the page                              |

## Sample book

*The Hound of the Baskervilles* is from [Standard Ebooks](https://standardebooks.org), which dedicates its work to the
public domain (CC0). The text is believed to be public domain in the United States. Check local law elsewhere.
