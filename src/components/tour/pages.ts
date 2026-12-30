/**
 * Three pages from Chapter I of the sample book, and what a guide knows by the end of each.
 *
 * In the text, [a name|who] opens a card and {a word} can be looked up. tests/tour.test.ts checks all of it against
 * the book itself.
 */

export type WhoId = "holmes" | "mortimer" | "watson" | "dartmoor";

interface Learned {
  text: string;
  /** The words in the book that say so. */
  from: string;
}

export interface TourPage {
  /** The chapter's own title, on the page it opens. */
  title?: string;
  paragraphs: string[];
  /** What happens on this page. */
  story: Learned;
  facts: (Learned & { who: WhoId; name: string })[];
  word: { word: string; part: string; meaning: string };
  /** Everyone and everywhere met so far, including in the pages between. */
  met: WhoId[];
}

export const TOUR: TourPage[] = [
  {
    title: "Mr. Sherlock Holmes",
    paragraphs: [
      "[Mr. Sherlock Holmes|holmes], who was usually very late in the mornings, save upon those not infrequent occasions when he was up all night, was seated at the breakfast table. I stood upon the {hearthrug} and picked up the stick which [our visitor|mortimer] had left behind him the night before. It was a fine, thick piece of wood, bulbous-headed, of the sort which is known as a “Penang lawyer.” Just under the head was a broad silver band nearly an inch across. “To [James Mortimer|mortimer], M.R.C.S., from his friends of the C.C.H.,” was engraved upon it, with the date “1884.”",
    ],
    story: {
      text: "A visitor came to see Holmes last night, and left his walking stick behind.",
      from: "left behind him the night before.",
    },
    facts: [
      {
        who: "holmes",
        name: "Sherlock Holmes",
        text: "Gets up late, unless he’s been awake all night.",
        from: "when he was up all night,",
      },
      {
        who: "mortimer",
        name: "James Mortimer",
        text: "His name is on the walking stick.",
        from: "was engraved upon it,",
      },
    ],
    word: { word: "hearthrug", part: "noun", meaning: "A rug placed in front of a fireplace, on the hearth." },
    met: ["holmes", "mortimer"],
  },
  {
    paragraphs: [
      "The appearance of [our visitor|mortimer] was a surprise to me, since I had expected a typical country practitioner. He was a very tall, thin man, with a long nose like a beak, which jutted out between two keen, gray eyes, set closely together and sparkling brightly from behind a pair of gold-rimmed glasses. He was clad in a professional but rather {slovenly} fashion, for his frock-coat was dingy and his trousers frayed. Though young, his long back was already bowed, and he walked with a forward thrust of his head and a general air of peering benevolence. As he entered his eyes fell upon the stick in [Holmes’s|holmes] hand, and he ran towards it with an exclamation of joy.",
    ],
    story: {
      text: "Its owner comes back. He’s Dr. Mortimer, a country doctor, and he’s overjoyed to see it.",
      from: "an exclamation of joy.",
    },
    facts: [
      {
        who: "mortimer",
        name: "Dr. Mortimer",
        text: "Very tall and thin, with a long nose like a beak.",
        from: "a long nose like a beak,",
      },
      {
        who: "mortimer",
        name: "Dr. Mortimer",
        text: "Still young, but he already stoops.",
        from: "his long back was already bowed,",
      },
    ],
    word: { word: "slovenly", part: "adjective", meaning: "Having an untidy appearance; unkempt." },
    met: ["holmes", "mortimer", "watson", "dartmoor"],
  },
  {
    paragraphs: [
      "“No, this is my friend [Dr. Watson|watson].”",
      "“Glad to meet you, sir. I have heard your name mentioned in connection with that of your friend. You interest me very much, [Mr. Holmes|holmes]. I had hardly expected so {dolichocephalic} a skull or such well-marked supraorbital development. Would you have any objection to my running my finger along your parietal fissure? A cast of your skull, sir, until the original is available, would be an ornament to any anthropological museum. It is not my intention to be fulsome, but I confess that I covet your skull.”",
    ],
    story: {
      text: "He’s introduced to Holmes and Watson, and can’t take his eyes off Holmes’s head.",
      from: "I covet your skull.”",
    },
    facts: [
      { who: "watson", name: "Dr. Watson", text: "A doctor, and a friend of Holmes.", from: "my friend Dr. Watson.”" },
      {
        who: "mortimer",
        name: "Dr. Mortimer",
        text: "Would like a cast of Holmes’s skull.",
        from: "A cast of your skull,",
      },
    ],
    word: {
      word: "dolichocephalic",
      part: "adjective",
      meaning: "Having a head that is long from front to back.",
    },
    met: ["holmes", "mortimer", "watson", "dartmoor"],
  },
];

/** Asked once the last page has been read. */
export const QUESTION = {
  asked: "What does he want from Holmes?",
  answer: "He hasn’t said yet. You’ll both find out when you turn the page.",
};

/** Cards say only what's known by the page they're opened on, so each thing has the page it's learned on. */
interface Who {
  short: string;
  place?: boolean;
  /** Initials, full name and role, from each page on. */
  known: { from: number; letters: string; name: string; role: string }[];
  facts: { from: number; text: string }[];
}

export const WHO: Record<WhoId, Who> = {
  holmes: {
    short: "Holmes",
    known: [
      { from: 0, letters: "SH", name: "Sherlock Holmes", role: "The detective" },
      { from: 1, letters: "SH", name: "Sherlock Holmes", role: "A specialist in crime" },
    ],
    facts: [
      { from: 0, text: "Gets up late, unless he’s been awake all night." },
      { from: 1, text: "Works people out from small clues, such as a walking stick." },
    ],
  },
  mortimer: {
    short: "Mortimer",
    known: [
      { from: 0, letters: "JM", name: "James Mortimer", role: "Last night’s visitor" },
      { from: 1, letters: "DM", name: "Dr. Mortimer", role: "A country doctor" },
    ],
    facts: [
      { from: 0, text: "Left his walking stick behind." },
      { from: 1, text: "Very tall and thin, with a long nose like a beak." },
      { from: 2, text: "Would like a cast of Holmes’s skull." },
    ],
  },
  watson: {
    short: "Watson",
    known: [
      { from: 1, letters: "W", name: "Watson", role: "Tells the story" },
      { from: 2, letters: "W", name: "Dr. Watson", role: "Tells the story" },
    ],
    facts: [
      { from: 1, text: "Writes about Holmes and his methods." },
      { from: 2, text: "A doctor, and a friend of Holmes." },
    ],
  },
  dartmoor: {
    short: "Dartmoor",
    place: true,
    known: [{ from: 1, letters: "D", name: "Dartmoor", role: "In Devon" }],
    facts: [{ from: 1, text: "Where Dr. Mortimer works as a country doctor." }],
  },
};

/** Someone's card, as it stands on a page. */
export function cardFor(id: WhoId, page: number) {
  const { place = false, known, facts, short } = WHO[id];
  const now = known.filter((k) => k.from <= page).at(-1) ?? known[0]!;
  return { ...now, short, place, facts: facts.filter((f) => f.from <= page).map((f) => f.text) };
}

/** One word of the text, or a name, with any punctuation around it. */
export interface Piece {
  /** Which word it is, from 1. */
  n: number;
  before: string;
  text: string;
  after: string;
  who?: WhoId;
  define?: boolean;
}

export interface Reading {
  paragraphs: Piece[][];
  /** How many words there are. */
  length: number;
  /** The first and last word that each thing was learned from: the facts in order, then the story. */
  sources: { first: number; last: number }[];
}

const plain = ({ before, text, after }: Piece) => before + text + after;

/** Takes a page's text apart, and finds where in it each thing is learned. */
export function readPage(page: TourPage): Reading {
  let n = 0;
  const paragraphs = page.paragraphs.map((paragraph) =>
    // A name stays in one piece, however many words it is.
    (paragraph.match(/[^\s[]*\[[^\]]+\]\S*|\S+/g) ?? []).map((part): Piece => {
      n++;
      const name = part.match(/^(.*?)\[(.+)\|(\w+)\](.*)$/);
      if (name) return { n, before: name[1]!, text: name[2]!, who: name[3] as WhoId, after: name[4]! };
      const word = part.match(/^(.*?)\{(.+)\}(.*)$/);
      if (word) return { n, before: word[1]!, text: word[2]!, define: true, after: word[3]! };
      return { n, before: "", text: part, after: "" };
    }),
  );
  const pieces = paragraphs.flat();
  const sources = [...page.facts, page.story].map(({ from }) => {
    for (let i = 0; i < pieces.length; i++) {
      let words = "";
      for (let j = i; j < pieces.length && words.length < from.length; j++) {
        words += (words && " ") + plain(pieces[j]!);
        if (words === from) return { first: i + 1, last: j + 1 };
      }
    }
    throw new Error(`Not on the page: ${from}`);
  });
  return { paragraphs, length: n, sources };
}
