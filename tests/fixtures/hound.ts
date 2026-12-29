/**
 * What the sample book's ready-made guide says, stretch by stretch, in the form an AI would answer in.
 * tests/sample.test.ts puts it through the same checks as any guide and builds the file readers get.
 * After changing anything here, run: UPDATE_SAMPLE=1 npx vitest run tests/sample.test.ts
 */

interface Told {
  /** A label for someone or somewhere, the same each time. */
  who: string;
  name: string;
  place?: true;
  /** A description rather than a name. */
  unnamed?: true;
  /** Each fact, with the words in the book that show it. */
  facts: [fact: string, quote: string][];
}

/** Who someone is and what they're up to, for the People, Places and Story pages. Again, each with its proof. */
interface More {
  who: string;
  role?: [text: string, quote: string];
  deed?: [text: string, quote: string];
  seen?: [place: string, quote: string];
  died?: string;
}

/** Two people, what the second is to the first, what the first is to the second, and the proof. */
type Tied = [a: string, b: string, ofB: string, ofA: string, quote: string];

export const STRETCHES: { summary: string; told: Told[]; more?: More[]; ties?: Tied[] }[] = [
  // The dedication isn't part of the story.
  { summary: "", told: [] },
  // Chapter I
  {
    summary:
      "Holmes and Watson study a walking stick that a visitor left behind, and work out that its owner is a country doctor.",
    told: [
      {
        who: "holmes",
        name: "Sherlock Holmes",
        facts: [
          [
            "Gets up late, unless he’s been awake all night.",
            "save upon those not infrequent occasions when he was up all night",
          ],
          [
            "Works people out from small clues, such as a walking stick.",
            "It gives us the basis for several deductions",
          ],
        ],
      },
      {
        who: "watson",
        name: "Watson",
        facts: [
          ["Tells the story.", "picked up the stick which our visitor had left behind him the night before"],
          ["Writes about Holmes and his methods.", "attempts which I had made to give publicity to his methods"],
        ],
      },
      {
        who: "mortimer",
        name: "James Mortimer",
        facts: [
          [
            "His name is engraved on a walking stick he left behind.",
            "To James Mortimer, M.R.C.S., from his friends of the C.C.H.",
          ],
          ["Called the night before, but missed Holmes.", "we have been so unfortunate as to miss him"],
          [
            "Holmes thinks he left a hospital in town for a country practice.",
            "We believe there has been a change from a town hospital to a country practice",
          ],
        ],
      },
    ],
    more: [
      {
        who: "mortimer",
        role: ["Owner of the walking stick", "To James Mortimer, M.R.C.S., from his friends of the C.C.H."],
        deed: ["leaves a walking stick behind", "we have been so unfortunate as to miss him"],
      },
      { who: "holmes", deed: ["studies the walking stick", "It gives us the basis for several deductions"] },
      {
        who: "watson",
        deed: ["guesses wrong", "I am afraid, my dear Watson, that most of your conclusions were erroneous"],
      },
    ],
    ties: [
      [
        "holmes",
        "mortimer",
        "Called while Holmes was out",
        "Was out when Dr. Mortimer called",
        "we have been so unfortunate as to miss him",
      ],
    ],
  },
  {
    summary:
      "The visitor comes back. He is Dr. Mortimer, a country doctor from Dartmoor, and he has a serious problem to put to Holmes.",
    told: [
      {
        who: "mortimer",
        name: "Dr. James Mortimer",
        facts: [
          ["Has a curly-haired spaniel.", "yes, by Jove, it is a curly-haired spaniel"],
          ["Very tall and thin, with a long nose like a beak.", "a very tall, thin man, with a long nose like a beak"],
          ["Left his hospital when he married.", "I married, and so left the hospital"],
          [
            "Has come to Holmes with a serious problem.",
            "I am suddenly confronted with a most serious and extraordinary problem",
          ],
        ],
      },
      {
        who: "holmes",
        name: "Sherlock Holmes",
        facts: [["A specialist in crime.", "Sherlock Holmes, the specialist in crime"]],
      },
      {
        who: "watson",
        name: "Dr. Watson",
        facts: [["A doctor, and a friend of Holmes.", "No, this is my friend Dr. Watson"]],
      },
      {
        who: "dartmoor",
        name: "Dartmoor",
        place: true,
        facts: [["The part of Devon where Dr. Mortimer works.", "M.R.C.S., 1882, Grimpen, Dartmoor, Devon"]],
      },
      {
        who: "grimpen",
        name: "Grimpen",
        place: true,
        facts: [
          [
            "One of the parishes Dr. Mortimer looks after.",
            "Medical Officer for the parishes of Grimpen, Thorsley, and High Barrow",
          ],
        ],
      },
    ],
    more: [
      { who: "holmes", role: ["The detective", "Sherlock Holmes, the specialist in crime"] },
      { who: "watson", role: ["Holmes’s friend, who tells the story", "No, this is my friend Dr. Watson"] },
      {
        who: "mortimer",
        role: ["A country doctor from Dartmoor", "M.R.C.S., 1882, Grimpen, Dartmoor, Devon"],
        deed: ["comes for help", "I am suddenly confronted with a most serious and extraordinary problem"],
      },
      { who: "dartmoor", role: ["A part of Devon", "M.R.C.S., 1882, Grimpen, Dartmoor, Devon"] },
      {
        who: "grimpen",
        role: [
          "One of Dr. Mortimer’s parishes",
          "Medical Officer for the parishes of Grimpen, Thorsley, and High Barrow",
        ],
      },
    ],
    ties: [
      ["holmes", "watson", "Holmes’s friend", "Dr. Watson’s friend", "No, this is my friend Dr. Watson"],
      [
        "holmes",
        "mortimer",
        "Came to Holmes for help",
        "Was asked for help by Dr. Mortimer",
        "I am suddenly confronted with a most serious and extraordinary problem",
      ],
    ],
  },
  // Chapter II
  {
    summary:
      "Dr. Mortimer reads out an old manuscript that Sir Charles Baskerville left with him. Long ago, Hugo Baskerville carried off a farmer’s daughter. When she escaped, he set his hounds after her across the moor.",
    told: [
      {
        who: "mortimer",
        name: "Dr. James Mortimer",
        facts: [
          [
            "Has brought a manuscript from 1742, which tells a Baskerville family legend.",
            "it is a statement of a certain legend which runs in the Baskerville family",
          ],
        ],
      },
      {
        who: "charles",
        name: "Sir Charles Baskerville",
        facts: [
          [
            "Died suddenly three months ago, in Devonshire.",
            "whose sudden and tragic death some three months ago created so much excitement in Devonshire",
          ],
          [
            "Dr. Mortimer was his friend as well as his doctor.",
            "I was his personal friend as well as his medical attendant",
          ],
          ["Took the old family manuscript very seriously.", "Yet he took this document very seriously"],
        ],
      },
      {
        who: "hugo",
        name: "Hugo Baskerville",
        facts: [
          [
            "Held the manor long ago, and was feared for his cruelty.",
            "a certain wanton and cruel humour which made his name a byword through the West",
          ],
          ["Carried off a farmer’s daughter.", "stole down upon the farm and carried off the maiden"],
          [
            "Set his hounds after her when she escaped.",
            "giving the hounds a kerchief of the maid’s, he swung them to the line",
          ],
        ],
      },
      {
        who: "hall",
        name: "Baskerville Hall",
        place: true,
        facts: [
          [
            "The Baskerville family’s home, beside the moor.",
            "homeward across the moor, there being three leagues betwixt the Hall and her father’s farm",
          ],
        ],
      },
    ],
    more: [
      {
        who: "mortimer",
        role: ["Sir Charles’s friend and doctor", "I was his personal friend as well as his medical attendant"],
        deed: ["reads out the legend", "it is a statement of a certain legend which runs in the Baskerville family"],
      },
      {
        who: "charles",
        role: [
          "Dr. Mortimer’s friend and patient, now dead",
          "I was his personal friend as well as his medical attendant",
        ],
        died: "whose sudden and tragic death some three months ago created so much excitement in Devonshire",
      },
      {
        who: "hugo",
        role: [
          "A cruel Baskerville of long ago",
          "a certain wanton and cruel humour which made his name a byword through the West",
        ],
        deed: ["carries off a farmer’s daughter", "stole down upon the farm and carried off the maiden"],
      },
      {
        who: "hall",
        role: [
          "The Baskerville family’s home",
          "homeward across the moor, there being three leagues betwixt the Hall and her father’s farm",
        ],
      },
      {
        who: "dartmoor",
        role: [
          "The moor around Baskerville Hall",
          "homeward across the moor, there being three leagues betwixt the Hall and her father’s farm",
        ],
      },
    ],
    ties: [
      [
        "charles",
        "mortimer",
        "Sir Charles’s friend and doctor",
        "Dr. Mortimer’s friend and patient",
        "I was his personal friend as well as his medical attendant",
      ],
    ],
  },
  {
    summary:
      "In the legend, the girl dies on the moor, and a huge black hound kills Hugo beside her. Holmes calls it a fairy tale. Then Dr. Mortimer takes out a newspaper about the death of Sir Charles.",
    told: [
      {
        who: "hugo",
        name: "Hugo Baskerville",
        facts: [
          [
            "Was killed on the moor by a great black beast, the legend says.",
            "the thing tore the throat out of Hugo Baskerville",
          ],
        ],
      },
      {
        who: "hound",
        name: "The Hound of the Baskervilles",
        facts: [
          [
            "In the legend, a black beast shaped like a hound, but far bigger.",
            "a great, black beast, shaped like a hound, yet larger than any hound",
          ],
          [
            "Said to have haunted the family ever since.",
            "the hound which is said to have plagued the family so sorely ever since",
          ],
        ],
      },
      {
        who: "dartmoor",
        name: "Dartmoor",
        place: true,
        facts: [
          [
            "The legend warns the family never to cross the moor after dark.",
            "to forbear from crossing the moor in those dark hours",
          ],
        ],
      },
      {
        who: "holmes",
        name: "Sherlock Holmes",
        facts: [["Isn’t impressed by the legend.", "To a collector of fairy tales"]],
      },
    ],
    more: [
      {
        who: "hugo",
        deed: ["dies in the legend", "the thing tore the throat out of Hugo Baskerville"],
        seen: ["dartmoor", "the thing tore the throat out of Hugo Baskerville"],
        died: "the thing tore the throat out of Hugo Baskerville",
      },
      {
        who: "hound",
        role: [
          "The beast in the Baskerville legend",
          "a great, black beast, shaped like a hound, yet larger than any hound",
        ],
        deed: ["kills Hugo in the legend", "the thing tore the throat out of Hugo Baskerville"],
        seen: ["dartmoor", "the thing tore the throat out of Hugo Baskerville"],
      },
      { who: "holmes", deed: ["calls it a fairy tale", "To a collector of fairy tales"] },
    ],
    ties: [
      [
        "hugo",
        "hound",
        "Killed Hugo, in the legend",
        "Killed by the hound, in the legend",
        "the thing tore the throat out of Hugo Baskerville",
      ],
    ],
  },
  {
    summary:
      "The newspaper tells how Sir Charles went out for his usual walk down the yew alley and was found dead at the far end. The inquest decided it was his heart.",
    told: [
      {
        who: "charles",
        name: "Sir Charles Baskerville",
        facts: [
          [
            "Made a fortune abroad, then came home to restore the Hall.",
            "It is only two years since he took up his residence at Baskerville Hall",
          ],
          [
            "Walked down the yew alley every night before bed.",
            "in the habit every night before going to bed of walking down the famous yew alley",
          ],
          ["Was found dead at the far end of the alley.", "it was at the far end of it that his body was discovered"],
          [
            "The inquest put his death down to a weak heart.",
            "the coroner’s jury returned a verdict in accordance with the medical evidence",
          ],
        ],
      },
      {
        who: "barrymore",
        name: "Barrymore",
        facts: [
          [
            "The butler at Baskerville Hall. His wife is the housekeeper.",
            "the husband acting as butler and the wife as housekeeper",
          ],
          [
            "Went out with a lantern to look for Sir Charles, and found him.",
            "it was at the far end of it that his body was discovered",
          ],
          [
            "Says the footprints changed, as if Sir Charles began to walk on his toes.",
            "he appeared from thence onward to have been walking upon his toes",
          ],
        ],
      },
      {
        who: "murphy",
        name: "Murphy",
        facts: [
          [
            "Was on the moor that night, the worse for drink, and says he heard cries.",
            "He declares that he heard cries but is unable to state from what direction they came",
          ],
        ],
      },
      {
        who: "henry",
        name: "Henry Baskerville",
        facts: [
          [
            "The nephew of Sir Charles, and next in line. Last heard of in America.",
            "The young man when last heard of was in America",
          ],
        ],
      },
      {
        who: "alley",
        name: "The yew alley",
        place: true,
        unnamed: true,
        facts: [
          [
            "A walk at Baskerville Hall, with a gate halfway down that opens onto the moor.",
            "there is a gate which leads out on to the moor",
          ],
        ],
      },
    ],
    more: [
      {
        who: "charles",
        deed: ["is found dead", "it was at the far end of it that his body was discovered"],
        seen: ["alley", "it was at the far end of it that his body was discovered"],
      },
      {
        who: "barrymore",
        role: ["The butler at Baskerville Hall", "the husband acting as butler and the wife as housekeeper"],
        deed: ["finds the body", "it was at the far end of it that his body was discovered"],
        seen: ["hall", "the husband acting as butler and the wife as housekeeper"],
      },
      {
        who: "murphy",
        role: ["A horse dealer on the moor", "One Murphy, a gipsy horse-dealer, was on the moor at no great distance"],
        deed: ["hears cries", "He declares that he heard cries but is unable to state from what direction they came"],
        seen: ["dartmoor", "One Murphy, a gipsy horse-dealer, was on the moor at no great distance"],
      },
      { who: "henry", role: ["Sir Charles’s nephew", "The young man when last heard of was in America"] },
      { who: "alley", role: ["A walk at Baskerville Hall", "there is a gate which leads out on to the moor"] },
    ],
    ties: [
      [
        "charles",
        "barrymore",
        "Sir Charles’s butler",
        "Barrymore’s employer",
        "the husband acting as butler and the wife as housekeeper",
      ],
      ["charles", "henry", "Sir Charles’s nephew", "Henry’s uncle", "The young man when last heard of was in America"],
    ],
  },
  {
    summary:
      "Dr. Mortimer tells Holmes what he kept from the inquest. Sir Charles had lived in terror of the legend, and near his body were the footprints of a gigantic hound.",
    told: [
      {
        who: "charles",
        name: "Sir Charles Baskerville",
        facts: [
          [
            "Believed the legend, and wouldn’t go out on the moor at night.",
            "nothing would induce him to go out upon the moor at night",
          ],
          [
            "Was about to leave for London, on the advice of Dr. Mortimer.",
            "It was at my advice that Sir Charles was about to go to London",
          ],
        ],
      },
      {
        who: "frankland",
        name: "Mr. Frankland",
        facts: [["A neighbour on the moor, at Lafter Hall.", "With the exception of Mr. Frankland, of Lafter Hall"]],
      },
      {
        who: "lafter",
        name: "Lafter Hall",
        place: true,
        facts: [["Where Mr. Frankland lives.", "With the exception of Mr. Frankland, of Lafter Hall"]],
      },
      {
        who: "stapleton",
        name: "Mr. Stapleton",
        facts: [
          ["A naturalist who lives on the moor.", "and Mr. Stapleton, the naturalist"],
          [
            "Knew Sir Charles, and worried about his health.",
            "a mutual friend who was much concerned at his state of health",
          ],
        ],
      },
      {
        who: "alley",
        name: "The yew alley",
        place: true,
        unnamed: true,
        facts: [
          [
            "The only other footprints on the gravel were from Barrymore.",
            "no other footsteps save those of Barrymore on the soft gravel",
          ],
        ],
      },
      {
        who: "barrymore",
        name: "Barrymore",
        facts: [
          [
            "Told the inquest there were no marks near the body. Dr. Mortimer says there were.",
            "some little distance off, but fresh and clear",
          ],
        ],
      },
      {
        who: "mortimer",
        name: "Dr. James Mortimer",
        facts: [
          [
            "Saw the footprints of a gigantic hound near the body, and hadn’t told anyone.",
            "they were the footprints of a gigantic hound",
          ],
        ],
      },
    ],
    more: [
      { who: "mortimer", deed: ["saw a giant hound’s footprints", "they were the footprints of a gigantic hound"] },
      {
        who: "frankland",
        role: ["A neighbour at Lafter Hall", "With the exception of Mr. Frankland, of Lafter Hall"],
        seen: ["lafter", "With the exception of Mr. Frankland, of Lafter Hall"],
      },
      { who: "lafter", role: ["Mr. Frankland’s house", "With the exception of Mr. Frankland, of Lafter Hall"] },
      {
        who: "stapleton",
        role: ["A naturalist on the moor", "and Mr. Stapleton, the naturalist"],
        deed: ["worries about Sir Charles", "a mutual friend who was much concerned at his state of health"],
        seen: ["dartmoor", "and Mr. Stapleton, the naturalist"],
      },
    ],
    ties: [
      [
        "charles",
        "stapleton",
        "Sir Charles’s friend",
        "Mr. Stapleton’s friend",
        "a mutual friend who was much concerned at his state of health",
      ],
      [
        "charles",
        "frankland",
        "Sir Charles’s neighbour",
        "Mr. Frankland’s neighbour",
        "With the exception of Mr. Frankland, of Lafter Hall",
      ],
      [
        "mortimer",
        "stapleton",
        "Dr. Mortimer’s friend",
        "Mr. Stapleton’s friend",
        "a mutual friend who was much concerned at his state of health",
      ],
    ],
  },
  // Chapter III
  {
    summary:
      "Holmes questions Dr. Mortimer about the yew alley. Others had seen a huge, glowing creature on the moor. Dr. Mortimer needs advice about the heir, Sir Henry, who is about to arrive in London.",
    told: [
      {
        who: "alley",
        name: "The yew alley",
        place: true,
        unnamed: true,
        facts: [
          [
            "Can only be reached from the house, the moor gate, or a summerhouse at the far end.",
            "There is an exit through a summerhouse at the far end",
          ],
        ],
      },
      {
        who: "charles",
        name: "Sir Charles Baskerville",
        facts: [
          [
            "Stood at the moor gate for five or ten minutes on the night he died.",
            "Sir Charles had evidently stood there for five or ten minutes",
          ],
        ],
      },
      {
        who: "hound",
        name: "The Hound of the Baskervilles",
        facts: [
          [
            "Several people say they saw a huge, glowing creature on the moor before Sir Charles died.",
            "it was a huge creature, luminous, ghastly, and spectral",
          ],
        ],
      },
      {
        who: "mortimer",
        name: "Dr. James Mortimer",
        facts: [["Doesn’t know whether to believe in the hound.", "I do not know what to believe"]],
      },
      {
        who: "henry",
        name: "Sir Henry Baskerville",
        facts: [
          ["Has been farming in Canada, and is about to arrive in London.", "found that he had been farming in Canada"],
        ],
      },
    ],
    more: [
      {
        who: "henry",
        role: ["Heir to Baskerville Hall", "On the death of Sir Charles we inquired for this young gentleman"],
        deed: ["is on his way to London", "who arrives at Waterloo Station"],
      },
      {
        who: "charles",
        role: ["Sir Henry’s uncle, now dead", "On the death of Sir Charles we inquired for this young gentleman"],
      },
      { who: "hound", deed: ["has been seen by others", "it was a huge creature, luminous, ghastly, and spectral"] },
      {
        who: "mortimer",
        deed: ["asks what to do about the heir", "By advising me as to what I should do with Sir Henry Baskerville"],
      },
    ],
  },
  {
    summary:
      "Holmes asks for a day to think, and tells Dr. Mortimer to bring Sir Henry to him in the morning. Watson comes home that night to a room full of smoke.",
    told: [
      {
        who: "rodger",
        name: "Rodger Baskerville",
        facts: [
          [
            "The youngest brother of Sir Charles, and the black sheep of the family.",
            "Rodger, was the black sheep of the family",
          ],
          [
            "Fled to Central America and died there in 1876.",
            "fled to Central America, and died there in 1876 of yellow fever",
          ],
        ],
      },
      {
        who: "henry",
        name: "Sir Henry Baskerville",
        facts: [["The last of the Baskervilles.", "Henry is the last of the Baskervilles"]],
      },
      {
        who: "mortimer",
        name: "Dr. James Mortimer",
        facts: [
          [
            "Fears that any Baskerville who lives at the Hall will come to harm.",
            "every Baskerville who goes there meets with an evil fate",
          ],
        ],
      },
      {
        who: "holmes",
        name: "Sherlock Holmes",
        facts: [
          ["Smokes and shuts himself away to think.", "seclusion and solitude were very necessary for my friend"],
        ],
      },
      {
        who: "baker",
        name: "Baker Street",
        place: true,
        facts: [["Where Holmes and Watson live.", "did not return to Baker Street until evening"]],
      },
    ],
    more: [
      {
        who: "rodger",
        role: ["Sir Charles’s brother, the black sheep", "Rodger, was the black sheep of the family"],
        died: "fled to Central America, and died there in 1876 of yellow fever",
      },
      {
        who: "holmes",
        deed: ["shuts himself away to think", "seclusion and solitude were very necessary for my friend"],
        seen: ["baker", "did not return to Baker Street until evening"],
      },
      {
        who: "watson",
        deed: ["spends the day at his club", "I therefore spent the day at my club"],
        seen: ["baker", "did not return to Baker Street until evening"],
      },
      { who: "baker", role: ["Where Holmes and Watson live", "did not return to Baker Street until evening"] },
    ],
    ties: [
      [
        "charles",
        "rodger",
        "Sir Charles’s youngest brother",
        "Rodger’s eldest brother",
        "the youngest of three brothers of whom poor Sir Charles was the elder",
      ],
      ["henry", "rodger", "Henry’s uncle", "Rodger’s nephew", "is the father of this lad Henry"],
    ],
  },
  {
    summary:
      "Holmes has spent the day over a map of the moor. He thinks Sir Charles was running for his life, from something that came across the moor, and that he’d been waiting for someone.",
    told: [
      {
        who: "grimpen",
        name: "Grimpen",
        place: true,
        facts: [["The hamlet where Dr. Mortimer lives.", "where our friend Dr. Mortimer has his headquarters"]],
      },
      {
        who: "dartmoor",
        name: "Dartmoor",
        place: true,
        facts: [
          [
            "Nearly empty. A great prison, Princetown, stands fourteen miles from the Hall.",
            "Then fourteen miles away the great convict prison of Princetown",
          ],
        ],
      },
      {
        who: "charles",
        name: "Sir Charles Baskerville",
        facts: [
          [
            "Holmes thinks he wasn’t on tiptoe at all, but running for his life.",
            "running for his life, running until he burst his heart",
          ],
          ["Holmes thinks he was waiting for someone at the gate.", "whom was he waiting for that night"],
        ],
      },
    ],
    more: [
      {
        who: "charles",
        deed: ["was running for his life, Holmes thinks", "running for his life, running until he burst his heart"],
      },
      {
        who: "holmes",
        deed: ["studies a map of the moor", "Here is Lafter Hall, which was mentioned in the narrative"],
      },
      {
        who: "grimpen",
        role: ["The hamlet where Dr. Mortimer lives", "where our friend Dr. Mortimer has his headquarters"],
      },
    ],
  },
  // Chapter IV
  {
    summary:
      "Sir Henry arrives with a warning he was sent at his hotel: keep away from the moor. Holmes sees that the words were cut from a newspaper, the Times.",
    told: [
      {
        who: "henry",
        name: "Sir Henry Baskerville",
        facts: [
          [
            "About thirty, small and sturdy, with thick black eyebrows.",
            "very sturdily built, with thick black eyebrows",
          ],
          [
            "Was sent a warning to keep away from the moor.",
            "As you value your life or your reason keep away from the moor",
          ],
        ],
      },
      {
        who: "hotel",
        name: "The Northumberland Hotel",
        place: true,
        facts: [
          [
            "Where Sir Henry is staying in London. No one should have known.",
            "There was no possible indication that we intended to go to this hotel",
          ],
        ],
      },
      {
        who: "holmes",
        name: "Sherlock Holmes",
        facts: [
          [
            "Knew at once that the warning was cut from yesterday’s Times.",
            "Don’t you see now whence these words have been taken",
          ],
        ],
      },
      {
        who: "sender",
        name: "The sender of the warning",
        unnamed: true,
        facts: [
          [
            "Cut the words out of a newspaper, and wrote only “moor” by hand.",
            "The word “moor” only was printed in ink",
          ],
        ],
      },
    ],
    more: [
      {
        who: "henry",
        deed: ["gets a warning", "As you value your life or your reason keep away from the moor"],
        seen: ["baker", "“This is Sir Henry Baskerville,” said Dr. Mortimer"],
      },
      {
        who: "mortimer",
        deed: ["brings Sir Henry to Holmes", "“This is Sir Henry Baskerville,” said Dr. Mortimer"],
        seen: ["baker", "“This is Sir Henry Baskerville,” said Dr. Mortimer"],
      },
      {
        who: "sender",
        role: ["Warned Sir Henry off the moor", "As you value your life or your reason keep away from the moor"],
        deed: ["sends the warning", "As you value your life or your reason keep away from the moor"],
      },
      {
        who: "hotel",
        role: ["Sir Henry’s hotel in London", "There was no possible indication that we intended to go to this hotel"],
      },
    ],
    ties: [
      [
        "henry",
        "sender",
        "Warned Sir Henry off the moor",
        "Was sent the warning",
        "As you value your life or your reason keep away from the moor",
      ],
      [
        "henry",
        "holmes",
        "Is helping Sir Henry",
        "Is getting help from Holmes",
        "perhaps you will tell me, Mr. Holmes, what in thunder is the meaning of that",
      ],
      [
        "henry",
        "mortimer",
        "Took Sir Henry to Holmes",
        "Was taken to Holmes by Dr. Mortimer",
        "“This is Sir Henry Baskerville,” said Dr. Mortimer",
      ],
    ],
  },
  {
    summary:
      "Holmes works out all he can about who sent the warning. Then Sir Henry mentions that one of his new boots has gone missing.",
    told: [
      {
        who: "sender",
        name: "The sender of the warning",
        unnamed: true,
        facts: [
          [
            "Holmes thinks this is an educated man who’s hiding it.",
            "composed by an educated man who wished to pose as an uneducated one",
          ],
          [
            "Holmes is almost sure the address was written in a hotel.",
            "I am almost certain that this address has been written in a hotel",
          ],
        ],
      },
      {
        who: "henry",
        name: "Sir Henry Baskerville",
        facts: [
          [
            "One of his new boots went missing from outside his door.",
            "I put them both outside my door last night, and there was only one in the morning",
          ],
        ],
      },
    ],
  },
  {
    summary:
      "Sir Henry hears the whole story and is set on going to Baskerville Hall. Holmes and Watson follow him down the street, and find that a man in a cab is following him too.",
    told: [
      {
        who: "henry",
        name: "Sir Henry Baskerville",
        facts: [
          [
            "Is set on going to Baskerville Hall, whatever the danger.",
            "there is no man upon earth who can prevent me from going to the home of my own people",
          ],
        ],
      },
      {
        who: "cab",
        name: "The man in the cab",
        unnamed: true,
        facts: [
          ["Has a bushy black beard and piercing eyes.", "a bushy black beard and a pair of piercing eyes"],
          ["Was following Sir Henry, and raced off when he saw Holmes.", "the cab flew madly off down Regent Street"],
        ],
      },
      {
        who: "holmes",
        name: "Sherlock Holmes",
        facts: [
          [
            "Ran after the cab, but it got away.",
            "he dashed in wild pursuit amid the stream of the traffic, but the start was too great",
          ],
        ],
      },
      {
        who: "regent",
        name: "Regent Street",
        place: true,
        facts: [["Where a man in a cab was following Sir Henry.", "the cab flew madly off down Regent Street"]],
      },
    ],
    more: [
      {
        who: "henry",
        deed: [
          "won’t be scared off",
          "there is no man upon earth who can prevent me from going to the home of my own people",
        ],
        seen: ["regent", "we followed into Oxford Street and so down Regent Street"],
      },
      { who: "mortimer", seen: ["regent", "we followed into Oxford Street and so down Regent Street"] },
      {
        who: "holmes",
        deed: ["chases the cab", "he dashed in wild pursuit amid the stream of the traffic"],
        seen: ["regent", "we followed into Oxford Street and so down Regent Street"],
      },
      {
        who: "watson",
        deed: ["sees the man in the cab", "At that instant I was aware of a bushy black beard"],
        seen: ["regent", "we followed into Oxford Street and so down Regent Street"],
      },
      {
        who: "cab",
        role: ["Followed Sir Henry in London", "the cab flew madly off down Regent Street"],
        deed: ["follows Sir Henry", "the cab flew madly off down Regent Street"],
        seen: ["regent", "the cab flew madly off down Regent Street"],
      },
      { who: "regent", role: ["Where a cab followed Sir Henry", "the cab flew madly off down Regent Street"] },
    ],
    ties: [
      [
        "henry",
        "cab",
        "Followed Sir Henry",
        "Was followed by the man in the cab",
        "the cab flew madly off down Regent Street",
      ],
      [
        "holmes",
        "cab",
        "Was chased by Holmes",
        "Chased the man in the cab",
        "he dashed in wild pursuit amid the stream of the traffic",
      ],
    ],
  },
  {
    summary:
      "Holmes has the number of the cab, 2704, and suspects the beard was false. He sends a boy called Cartwright to search hotel wastepaper for the cut-up page of the Times.",
    told: [
      {
        who: "cab",
        name: "The man in the cab",
        unnamed: true,
        facts: [
          ["His cab was number 2704.", "No. 2704 is our man"],
          ["Holmes thinks the beard was false.", "in all probability it was a false one"],
        ],
      },
      {
        who: "cartwright",
        name: "Cartwright",
        facts: [
          ["A bright boy of fourteen, from a messenger office.", "A lad of fourteen, with a bright, keen face"],
          [
            "Is searching hotel wastepaper for the page the warning was cut from.",
            "the centre page of the Times with some holes cut in it with scissors",
          ],
        ],
      },
      {
        who: "messenger",
        name: "The messenger office",
        place: true,
        unnamed: true,
        facts: [
          ["Where Holmes hires a boy to search the hotels.", "He turned into one of the district messenger offices"],
        ],
      },
    ],
    more: [
      {
        who: "cartwright",
        role: ["A messenger boy", "A lad of fourteen, with a bright, keen face"],
        deed: ["is sent to search the hotels", "the centre page of the Times with some holes cut in it with scissors"],
        seen: ["messenger", "A lad of fourteen, with a bright, keen face"],
      },
      { who: "messenger", role: ["Where Holmes hired a boy", "He turned into one of the district messenger offices"] },
    ],
    ties: [
      [
        "holmes",
        "cartwright",
        "Is searching hotels for Holmes",
        "Sent Cartwright to search hotels",
        "there are the names of twenty-three hotels here",
      ],
    ],
  },
];

/** Questions to try. Each can be asked once everything it quotes has been read. */
export const QUESTIONS: { chapter: number; question: string; answer: string; quotes: string[] }[] = [
  {
    chapter: 1,
    question: "Whose walking stick is this?",
    answer:
      "It belongs to James Mortimer, whose name is on the silver band. He called the night before while Holmes and Watson were out, and left it behind.",
    quotes: [
      "To James Mortimer, M.R.C.S., from his friends of the C.C.H.",
      "we have been so unfortunate as to miss him",
    ],
  },
  {
    chapter: 1,
    question: "Why did Dr. Mortimer leave the hospital?",
    answer: "He got married and needed a home of his own, so he gave up his hopes of a career in London.",
    quotes: [
      "I married, and so left the hospital, and with it all hopes of a consulting practice. It was necessary to make a home of my own.",
    ],
  },
  {
    chapter: 2,
    question: "What is the curse of the Baskervilles?",
    answer:
      "It’s a family legend. Long ago, Hugo Baskerville hunted a girl across the moor with his hounds, and swore he’d give himself to the Powers of Evil to catch her. A great black beast killed him that night, and a hound is said to have followed the family ever since.",
    quotes: [
      "render his body and soul to the Powers of Evil",
      "a great, black beast, shaped like a hound",
      "the hound which is said to have plagued the family so sorely ever since",
    ],
  },
  {
    chapter: 2,
    question: "How did Sir Charles die?",
    answer:
      "He went for his usual walk down the yew alley and was found dead at the far end. The inquest put it down to a weak heart. One thing wasn’t explained: his footprints changed partway along, as if he’d begun to walk on his toes.",
    quotes: [
      "it was at the far end of it that his body was discovered",
      "he appeared from thence onward to have been walking upon his toes",
      "the coroner’s jury returned a verdict in accordance with the medical evidence",
    ],
  },
  {
    chapter: 2,
    question: "What did Dr. Mortimer keep from the inquest?",
    answer:
      "He saw the footprints of a gigantic hound, a little way from the body. He kept quiet because he didn’t want to seem to believe in a superstition, or to frighten people away from Baskerville Hall.",
    quotes: ["seeming to endorse a popular superstition", "they were the footprints of a gigantic hound"],
  },
  {
    chapter: 3,
    question: "Who is Sir Henry?",
    answer:
      "The nephew and heir of Sir Charles, and the last of the Baskervilles. He’s been farming in Canada, and is on his way to London.",
    quotes: ["found that he had been farming in Canada", "Henry is the last of the Baskervilles"],
  },
  {
    chapter: 3,
    question: "What does Holmes think happened in the yew alley?",
    answer:
      "He thinks Sir Charles was running for his life, not walking on tiptoe. Something frightened him from across the moor, and he ran away from the house instead of towards it. Holmes also thinks he was waiting for someone that night.",
    quotes: [
      "running for his life, running until he burst his heart",
      "the cause of his fears came to him across the moor",
      "whom was he waiting for that night",
    ],
  },
  {
    chapter: 4,
    question: "What do we know about the warning letter?",
    answer:
      "The words were cut out of the Times and gummed to the page, all but “moor”. Holmes thinks the sender is educated but hiding it, was in a hurry, and wrote the address in a hotel. Nobody knows yet who it was.",
    quotes: [
      "The word “moor” only was printed in ink",
      "composed by an educated man who wished to pose as an uneducated one",
      "I am almost certain that this address has been written in a hotel",
    ],
  },
  {
    chapter: 4,
    question: "Who is the man in the cab?",
    answer:
      "I can’t tell from what you’ve read so far. He was following Sir Henry through London, and got away when he saw Holmes. All anyone saw was his eyes and a bushy black beard, which Holmes thinks was false.",
    quotes: ["a bushy black beard and a pair of piercing eyes", "in all probability it was a false one"],
  },
];
