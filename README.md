# TaleLeaf

Read your books with a companion that never spoils the story.

It's a reader for EPUB books with a story guide, questions and notes that only ever use what you've read so far.

## Run it

You need [Node.js](https://nodejs.org) 20.9 or newer.

```
npm install
npm run dev
```

Then open http://localhost:3000. To try it on a phone on the same Wi-Fi, open the "Network" address that
`npm run dev` prints. Signing in only works on localhost and the live site.

| Command             | What it does                        |
| ------------------- | ----------------------------------- |
| `npm run dev`       | Runs the app and reloads on changes |
| `npm test`          | Runs the tests                      |
| `npm run typecheck` | Checks types                        |
| `npm run build`     | Makes a production build            |

## Accounts

TaleLeaf works without accounts: everything stays in one browser. With a [Supabase](https://supabase.com) project,
readers can sign in with Google to have their places, notes and guides on every device. Book files and AI keys never
leave the browser.

1. In Supabase, open the SQL editor, paste all of `supabase/schema.sql` and run it.
2. Under Authentication > Providers, turn on Google and paste in a client ID and secret from Google Cloud.
3. Under Authentication > URL Configuration, add `http://localhost:3000/**` to the redirect URLs.
4. Copy `.env.example` to `.env.local` and fill in the project's URL and publishable key. Restart the app.

## Put it online

Any host that runs Next.js works. On [Vercel](https://vercel.com):

1. Import this repository, and add the two variables from `.env.example` before the first deploy.
2. In Supabase, under Authentication > URL Configuration, set the site URL to the new address and add
   `https://your-address/**` to the redirect URLs. Keep the localhost one for development.
3. In Google Cloud, add the new address to the client's authorized JavaScript origins.

If you change what's stored or where it goes, update `src/app/privacy/page.tsx` too.

## AI features

The story guide, questions and note suggestions need an AI. Each reader connects their own Gemini, Claude or OpenAI
account under **Settings** (the cog), which has steps for getting a key. Everything else works without one.

The key is kept in the reader's browser. Requests go straight from there to the service, so TaleLeaf has no server that
sees keys or book text, and `next.config.ts` stops pages from contacting anyone else.

The guide reads the book once, in order. It asks before each chapter, with a rough price, then stays a few pages ahead
of you and only while you're reading. The AI must quote the book for every fact. The app finds that quote, hides the fact
until you've read it, and drops facts whose quote isn't in the book or that use a name you haven't met.
It can't tell when a real quote doesn't support what the AI says about it.

Who people are, how they're connected and where they were last seen are worked out separately, from those facts alone.
Each says which facts show it, and stays hidden until you've read them.

Two entries are only joined as the same person with proof: the AI quotes the lines that show it, and a second, separate
request has to agree that nothing else is a reasonable reading. If in doubt they stay apart. When the way guides are made
improves, `GUIDE_VERSION` goes up and the app offers to make older guides again, with a price. They stay as they are until then.

A question sends a few passages picked to suit it, plus what the guide knows. Nothing after your reading marker
is sent. The AI may still recognise a famous book, so sentences that use a name you haven't met are left out.

## Features

- [x] 1. Add an EPUB and read it. TaleLeaf remembers your place.
- [x] 2. Reading modes: Light, Yellow, Sunset and Dark, plus text size
- [x] 3. Highlights and notes, with links back to the passage
- [x] 4. Reading marker: tracks how far you've really read, even if you skip ahead
- [x] 5. Story guide: characters, places and summaries, filled in by AI as you read
- [x] 6. Ask questions about the story so far
- [x] 7. Tidy up: suggestions for combining and linking notes
- [x] 8a. Connect your own AI: Gemini, Claude or OpenAI
- [x] 8b. Accounts, with notes, places and guides synced between devices
- [x] 8c. Publish
- [x] 9. Reading settings: fonts, spacing, alignment, page width, page turns, continuous scrolling, focus mode and matching the device
- [x] 10. Front page: animated scenes that show the guide, Ask, notes and tidying up
- [x] 11. The sample book works without an AI: a guide to its first four chapters and nine answered questions
- [x] 12. The guide writes itself out as you read, folds away, and shows where each fact came from
- [x] 13. People, places and story pages, with notes about anyone, anywhere or any chapter

## How it works

- Books are kept in the browser (IndexedDB). A book's text is only sent to the AI you connected if you start its story guide or ask about it, and your notes, with the scenes they're about, only if you tidy them.
- An EPUB is turned into plain text plus italics and bold when you add it. Its own HTML is never shown.
- Every place in a book is a chapter number and a character offset (`src/lib/types.ts`). It stays exact when the
  screen or text size changes, and notes and the spoiler limit will use the same offsets.

| Path                            | What's there                                        |
| ------------------------------- | --------------------------------------------------- |
| `src/lib/epub.ts`               | Reads EPUB files                                    |
| `src/lib/db.ts`                 | Saves books, notes and your place                   |
| `src/lib/marker.ts`             | Decides what counts as read                         |
| `src/lib/guide.ts`              | Decides what the story guide may show, and when     |
| `src/lib/use-guide.ts`          | Runs the guide, once the reader has agreed to it    |
| `src/lib/pace.ts`               | Tells reading from scrolling, for the guide         |
| `src/lib/read-stretch.ts`       | Has the AI read a few pages for the guide           |
| `src/lib/details.ts`            | Works out roles and connections from known facts    |
| `src/lib/story.ts`              | Sorts and links people and places for their pages   |
| `src/lib/ask.ts`                | Picks what a question sends, and checks the answer  |
| `src/lib/tidy.ts`               | Suggests changes to notes, and makes or undoes them |
| `src/lib/ai/providers.ts`       | Talks to Gemini, Claude and OpenAI                  |
| `src/lib/prompts/`              | What the AI is told to do for each feature          |
| `src/lib/settings.ts`           | Remembers the reading mode and text size            |
| `src/lib/pages.ts`              | Turns character offsets into page numbers and back  |
| `src/components/Library.tsx`    | The library screen                                  |
| `src/components/Reader.tsx`     | The reading screen                                  |
| `src/components/NotesPanel.tsx` | Notes beside the page                               |
| `src/scene/lake-scene.ts`       | Moves the front page's sun, light, lake and birds   |
| `src/lib/sample.ts`             | The sample book's guide and answered questions      |
| `src/components/ScrollText.tsx` | Shows the book as one long scroll                   |
| `src/components/demos/`         | The animated scenes on the front page               |
| `src/components/story/`         | The people, places and story pages                  |

## Sample book

_The Hound of the Baskervilles_ is from [Standard Ebooks](https://standardebooks.org), which dedicates its work to the
public domain (CC0). The text is believed to be public domain in the United States. Check local law elsewhere.
