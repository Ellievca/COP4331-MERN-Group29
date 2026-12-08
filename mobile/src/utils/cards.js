// How a card's text is shown, for every card type the website can create.
// Copied from the team's shared/study.js so the app and website match.
//   basic / application / diagram: question on the front, answer on the back
//   cloze (fill in the blank): "React uses {{c1::components}} to build UIs."
//     front shows "React uses [ … ] to build UIs.", the answer fills the blank back in

export function clozeText(text, reveal = false) {
  return text.replace(/\{\{c\d+::([^{}]+?)\}\}/g, (_, answer) => (reveal ? answer : '[ … ]'));
}

// The main text for one side of a card.
export function cardSide(card, revealed) {
  if (card.kind === 'cloze') return clozeText(card.front, revealed);
  return revealed ? card.back : card.front;
}

// Extra lines shown with the answer: a cloze card's note, and any "why / example".
export function cardExtras(card) {
  const extras = [];
  if (card.kind === 'cloze' && card.back) extras.push({ label: 'Note', text: card.back });
  if (card.explanation) extras.push({ label: 'Why / example', text: card.explanation });
  return extras;
}

// A one-line preview for lists (cloze blanks filled in so it reads normally).
export function cardPreview(card) {
  return card.kind === 'cloze' ? clozeText(card.front, true) : card.front;
}
