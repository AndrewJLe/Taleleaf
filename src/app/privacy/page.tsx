import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Backdrop } from "@/components/Backdrop";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "Privacy · TaleLeaf" };

const link = (href: string, text: string) => (
  <a className="text-leaf underline" href={href} target="_blank" rel="noreferrer">
    {text}
  </a>
);

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h2 className="mb-2 text-xl font-semibold">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="relative isolate min-h-dvh bg-page">
      <Backdrop column={700} />
      <main className="mx-auto max-w-2xl px-5 pt-6 pb-20 text-lg leading-relaxed sm:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center">
          <Logo />
        </Link>
        <h1 className="mt-12 font-serif text-5xl font-medium tracking-tight">Privacy</h1>
        <p className="mt-3">
          TaleLeaf keeps your books on your own device. It has no ads, no tracking and no analytics, and nothing about
          you is sold or shared for marketing.
        </p>

        <Part title="What stays in your browser">
          <p>
            Your book files, pictures of covers, reading settings, AI key, the questions you’ve asked and anything
            you’ve written but not saved. TaleLeaf can’t see any of these. Clearing this site’s data in your browser
            deletes them.
          </p>
        </Part>

        <Part title="If you save a backup">
          <p>
            A backup is a file that your browser makes and gives to you. It isn’t sent to TaleLeaf. It holds your books,
            covers, notes, highlights, guesses, story guides, questions, bookmarks, looked-up words, folders and places, and the
            name on your profile. It isn’t locked, so anyone who has the file can read it. Your AI key, your email and
            your sign-in are never in it.
          </p>
        </Part>

        <Part title="If you sign in">
          <p>
            Accounts are optional. When you sign in with Google, it shares your name, email address and profile picture.
            Your account keeps those, along with what you need on your other devices:
          </p>
          <ul className="list-disc space-y-1 pl-6">
            <li>each book’s title, author and chapter lengths, and the place you’ve reached</li>
            <li>your notes, and the passages you’ve highlighted for them</li>
            <li>your guesses about how a book will end</li>
            <li>your bookmarks, your tags, the words you’ve looked up, and your highlight themes</li>
            <li>your folders and favorites, the names, headlines and leaves you’ve changed, and your profile</li>
            <li>your story guides</li>
          </ul>
          <p>
            It’s used only to sync your devices, and other people can’t see it, except what you put on a public profile.
            It’s stored in the United States by {link("https://supabase.com/privacy", "Supabase")}, which runs
            TaleLeaf’s database. It isn’t encrypted in a way that hides it from whoever runs TaleLeaf, so please don’t
            keep secrets in your notes.
          </p>
        </Part>

        <Part title="If you share your profile">
          <p>
            Your profile is private unless you make it public. Then anyone with its link can see your name and the
            titles, authors and cover colors of the books on the shelves you choose to show. They never see your email,
            notes, highlights, guesses, guides, questions, or the page you’re on. Making it private again deletes the public
            copy.
          </p>
        </Part>

        <Part title="If you look up a word">
          <p>
            Define sends that word, and nothing else from your book, straight from your browser to{" "}
            {link("https://foundation.wikimedia.org/wiki/Policy:Privacy_policy", "Wiktionary")}, the free dictionary run
            by the Wikimedia Foundation.
          </p>
        </Part>

        <Part title="If you connect an AI">
          <p>
            The story guide, Ask and note suggestions send parts of the book, and sometimes your notes and questions,
            straight from your browser to the AI you chose. Its own rules then apply:{" "}
            {link("https://www.anthropic.com/legal/privacy", "Anthropic")} for Claude,{" "}
            {link("https://openai.com/policies/privacy-policy", "OpenAI")}, or{" "}
            {link("https://ai.google.dev/gemini-api/terms", "Google")} for Gemini. On Gemini’s free plan, Google may use
            what’s sent to improve its products.
          </p>
          <p>Nothing is sent to an AI unless you connect one and use one of those features.</p>
        </Part>

        <Part title="Running the site">
          <p>
            The company that hosts TaleLeaf handles every visit, so it sees your IP address and which page you opened,
            and may keep that in its logs for a short time. TaleLeaf doesn’t use it to follow what you do.
          </p>
        </Part>

        <Part title="Deleting your data">
          <p>
            Open Settings (the cog), then Account, and choose <b>Delete account</b>. Everything in your account is
            deleted straight away. Backups, if there are any, can take a little longer to be replaced. What’s in your
            browsers stays there until you clear this site’s data in each one.
          </p>
          <p>
            Deleting a single book or note removes its contents from your account. A marker with no contents stays, so
            that your other devices know to delete it too.
          </p>
        </Part>

        <Part title="Questions">
          <p>
            Ask on {link("https://github.com/AndrewJLe/taleleaf/issues", "TaleLeaf’s GitHub page")}. It’s public, so
            leave out anything personal. If this page changes in a way that matters, the date below will too.
          </p>
          <p className="text-base text-muted">Last changed 31 December 2026</p>
        </Part>
      </main>
    </div>
  );
}
