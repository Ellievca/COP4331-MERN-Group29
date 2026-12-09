// Small helpers for turning API data into what screens show.
// Ported from the web app's frontend/src/lib/format.js so both apps count things the same way.

export const DAILY_GOAL = 20; // cards per day, same as the website

export function initials(user) {
  return `${user?.firstName?.[0] || 'S'}${user?.lastName?.[0] || ''}`.toUpperCase();
}

// "Nov 9"
export function dateLabel(date) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
    new Date(date),
  );
}

export function isSameDay(a, b) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

export function isToday(date, now = new Date()) {
  return isSameDay(date, now);
}

export function withinLastWeek(date, now = new Date()) {
  return new Date(date) >= new Date(now.getTime() - 7 * 86400000);
}

export function plural(count, word) {
  return `${count} ${count === 1 ? word : `${word}s`}`;
}

// Newest first, like the website's "Recently updated".
export function sortDecksRecent(decks) {
  return [...decks].sort(
    (a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt),
  );
}

export function sortSessionsRecent(sessions) {
  return [...sessions].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
}

// Whole minutes a session lasted, at least 1.
export function sessionMinutes(session) {
  return Math.max(1, Math.round((new Date(session.endedAt) - new Date(session.startedAt)) / 60000));
}

// Monday-to-Sunday of the current week, marking today and the days you studied.
export function weekStrip(sessions, now = new Date()) {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return {
      label,
      day: date.getDate(),
      isToday: isSameDay(date, now),
      practiced: sessions.some((s) => isSameDay(s.startedAt, date)),
    };
  });
}

// Everything the home screen shows, worked out in one place.
export function homeSummary({ decks, sessions, now = new Date() }) {
  const recentDecks = sortDecksRecent(decks);
  const todayReviewed = sessions
    .filter((s) => isToday(s.startedAt, now))
    .reduce((sum, s) => sum + s.cardsReviewed, 0);
  return {
    deckCount: decks.length,
    totalCards: decks.reduce((sum, d) => sum + (d.cardCount || 0), 0),
    weekReviewed: sessions
      .filter((s) => withinLastWeek(s.startedAt, now))
      .reduce((sum, s) => sum + s.cardsReviewed, 0),
    todayReviewed,
    goalProgress: Math.min(todayReviewed / DAILY_GOAL, 1),
    cardsToGoal: Math.max(DAILY_GOAL - todayReviewed, 0),
    // The deck the "Let's study" button opens: newest one that has cards.
    recommended: recentDecks.find((d) => d.cardCount > 0) || null,
    recentDecks: recentDecks.slice(0, 4),
    recentSessions: sortSessionsRecent(sessions).slice(0, 3),
    week: weekStrip(sessions, now),
  };
}

// ---------- Decks screen ----------

// The three sort choices, same as the website's dropdown.
export const SORT_OPTIONS = [
  { key: 'recent', label: 'Recently updated' },
  { key: 'title', label: 'Title: A to Z' },
  { key: 'cards', label: 'Most cards' },
];

// Search + course filter + sort, ported from the web app's filterDecks().
// courseId 'all' means every course (including decks with no course).
export function filterDecks(decks, { query = '', courseId = 'all', sort = 'recent' } = {}) {
  const term = query.trim().toLowerCase();
  return decks
    .filter(
      (deck) =>
        (courseId === 'all' || deck.courseId === courseId) &&
        `${deck.title} ${deck.description || ''}`.toLowerCase().includes(term),
    )
    .sort((a, b) =>
      sort === 'title'
        ? a.title.localeCompare(b.title)
        : sort === 'cards'
          ? b.cardCount - a.cardCount
          : new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt),
    );
}

// How many decks each course has, for the filter chips: { courseId: count }
export function deckCountsByCourse(decks) {
  const counts = {};
  for (const deck of decks) if (deck.courseId) counts[deck.courseId] = (counts[deck.courseId] || 0) + 1;
  return counts;
}

// ---------- History screen ----------

export function historySummary(sessions) {
  const reviewed = sessions.reduce((sum, s) => sum + s.cardsReviewed, 0);
  const correct = sessions.reduce((sum, s) => sum + s.cardsCorrect, 0);
  return {
    sessionCount: sessions.length,
    reviewed,
    // "—" until there's something to measure, like the website
    recallRate: reviewed ? `${Math.round((correct / reviewed) * 100)}%` : '—',
    sessions: sortSessionsRecent(sessions),
  };
}

// ---------- Deck screen ----------

// Cards whose question or answer contains the search text (any capitalization).
export function filterCards(cards, query = '') {
  const term = query.trim().toLowerCase();
  return cards.filter((card) => `${card.front} ${card.back}`.toLowerCase().includes(term));
}

// 1 → "01", like the website's card numbers
export function cardNumber(index) {
  return String(index + 1).padStart(2, '0');
}

// ---------- Study mode ----------

// 7 of 9 → 78 (a whole-number percent)
export function recallPercent(correct, reviewed) {
  return reviewed ? Math.round((correct / reviewed) * 100) : 0;
}

// ---------- Reviews ----------

// The four FSRS ratings, same as the website.
export const RATINGS = [
  { value: 1, label: 'Again', hint: 'Forgot it' },
  { value: 2, label: 'Hard', hint: 'Barely got it' },
  { value: 3, label: 'Good', hint: 'Remembered it' },
  { value: 4, label: 'Easy', hint: 'Knew it instantly' },
];

// When a card comes back, in words: "in 10 minutes", "tomorrow", "in 4 days"...
export function dueLabel(due, now = new Date()) {
  const minutes = Math.round((new Date(due) - now) / 60000);
  if (minutes < 1) return 'right away';
  if (minutes < 60) return `in ${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `in ${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'tomorrow';
  if (days < 30) return `in ${days} days`;
  const months = Math.round(days / 30);
  return `in ${months} month${months === 1 ? '' : 's'}`;
}

// Turns a finished review into one study-session summary per deck (for History),
// the same way the website does: "recalled" means any rating except Again.
export function reviewSummaries(answers) {
  const byDeck = new Map();
  for (const answer of answers) {
    if (!byDeck.has(answer.deckId)) byDeck.set(answer.deckId, []);
    byDeck.get(answer.deckId).push(answer);
  }
  return [...byDeck].map(([deckId, items]) => ({
    deckId,
    cardsReviewed: items.length,
    cardsCorrect: items.filter((a) => a.rating > 1).length,
  }));
}

// ---------- Exam dates ----------
// Exam dates are plain calendar days, stored as "YYYY-MM-DD" (the same as the website).

// "20261214" or "2026-12-14" → "2026-12-14" (adds the dashes while you type digits)
export function formatDateInput(raw) {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

// Today + `days`, as "YYYY-MM-DD" in your own time zone (for the quick-pick buttons)
export function dateFromToday(days, now = new Date()) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// "2026-12-14" → "Mon, Dec 14" (or the text unchanged if it isn't a real date)
export function examDateLabel(value) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

// Whole days from today until the exam: 0 = today, 1 = tomorrow, negative = passed
export function daysUntil(value, now = new Date()) {
  const [y, m, d] = value.split('-').map(Number);
  const exam = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((exam - today) / 86400000);
}

// "today", "tomorrow", "in 6 days", "2 days ago"
export function daysUntilLabel(value, now = new Date()) {
  const days = daysUntil(value, now);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days > 1) return `in ${days} days`;
  return days === -1 ? 'yesterday' : `${-days} days ago`;
}

// ---------- Study preferences (Review tab) ----------
// Same limits and defaults as the server.
export const STUDY_LIMITS = {
  retention: { min: 0.8, max: 0.97, step: 0.01 },
  newCardsPerDay: { min: 0, max: 100, step: 5 },
};
export const DEFAULT_STUDY_SETTINGS = {
  retention: 0.9,
  newCardsPerDay: 20,
  timezone: 'UTC',
  interleave: true,
};

// This phone's time zone, e.g. "America/New_York" ("UTC" if it can't tell).
export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

// Moves a number one step up (+1) or down (-1), staying inside the limits.
// Rounded so 0.9 + 0.01 is 0.91, not 0.9100000000000001.
export function stepValue(value, direction, { min, max, step }) {
  const next = Math.round((value + direction * step) / step) * step;
  return Math.round(Math.min(max, Math.max(min, next)) * 100) / 100;
}

// 0.9 → "90%"
export function percentLabel(value) {
  return `${Math.round(value * 100)}%`;
}

// A plain-English note about the chosen retention.
export function retentionHint(retention) {
  if (retention >= 0.95) return 'Remember almost everything, with the most reviews each day.';
  if (retention <= 0.85) return 'Fewer reviews each day, but you’ll forget a few more cards.';
  return 'A balanced pace. Most students keep this.';
}
