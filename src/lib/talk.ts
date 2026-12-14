// Conversation prompts for the word chain with children (4 to 6): small
// suggestions for the adult, now and then after a word. What helps children's
// language most is not how many words they hear but real back-and-forth
// (conversational turns): open questions, time to answer, and the adult
// taking up what the child said and saying it back in a whole sentence.
//
// The templates never need an article: the app does not know if it is der,
// die or das Sonnenhund.

export interface TalkPrompt {
  /** What to ask or do. */
  text: string;
  /** Why, in a few words (shown small). */
  why: string;
}

interface Words {
  /** The word the child found: Sonnenblume. */
  word: string;
  /** The part it started with: Sonne. */
  head: string;
  /** The part the chain goes on with: Blume. */
  tail: string;
}

const QUESTIONS: ((w: Words) => TalkPrompt)[] = [
  (w) => ({ text: `„Was ist das eigentlich: ${w.word}?“`, why: 'Erklären lassen statt abfragen.' }),
  (w) => ({ text: `„Wo steckt in ${w.word} ${w.head} – und wo ${w.tail}?“`, why: 'Wortbausteine entdecken.' }),
  (w) => ({ text: `„Wie würdest du ${w.word} malen?“`, why: 'Offene Frage, keine falsche Antwort.' }),
  (w) => ({ text: `„Was fällt dir alles zu ${w.tail} ein?“`, why: 'Wörter verknüpfen.' }),
  (w) => ({
    text: `Sag ${w.word} noch einmal in einem ganzen Satz, zum Beispiel mit „Ich habe …“.`,
    why: 'So hört das Kind das Wort noch einmal richtig.',
  }),
  (w) => ({ text: `„Hast du schon mal ${w.tail} gesehen? Wo?“`, why: 'An Erlebtes anknüpfen.' }),
  () => ({ text: 'Warte nach einer Frage ruhig ein paar Sekunden.', why: 'Zeit zum Nachdenken gibt längere Antworten.' }),
];

const INVENTED: ((w: Words) => TalkPrompt)[] = [
  (w) => ({ text: `„Wie stellst du dir das vor: ${w.word}?“`, why: 'Ausgedachtes ernst nehmen und erzählen lassen.' }),
  (w) => ({ text: `„Was kann ${w.word}? Und wo wohnt es?“`, why: 'Aus einem Wort wird eine Geschichte.' }),
];

/**
 * The prompt after the `count`-th word of the chain (from 1), or null: after
 * the 1st, 3rd, 5th … word, and always after an invented one (that is where
 * a story is waiting).
 */
export function talkPrompt(words: Words, count: number, invented: boolean): TalkPrompt | null {
  if (invented) return INVENTED[count % INVENTED.length](words);
  if (count % 2 === 0) return null;
  return QUESTIONS[((count - 1) / 2) % QUESTIONS.length](words);
}
