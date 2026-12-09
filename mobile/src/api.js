// Every call to the StudySync API goes through this file.
// If the team switches from cookies to JWT later, this is the only file to change.
import { API_URL } from './config';

// How the server's session works (see docs/API_HANDOFF.md in the repo):
// - Login sets a session cookie. React Native's fetch stores it and sends it
//   back automatically, just like a browser.
// - Login also returns a csrfToken. Every POST/PATCH/DELETE must send it back
//   in the X-CSRF-Token header, or the server answers 403.
let csrfToken = null;

// If the session runs out while the app is open, the server answers 401.
// App.js registers a function here that sends the user back to the login screen.
let onUnauthorized = null;
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

const LOGIN_FAILED = 'Login failed. Please check your username and password and try again.';

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status; // HTTP status, or 0 if the server couldn't be reached
    this.code = code; // the server's error code, e.g. 'invalid_credentials'
  }
}

export async function request(path, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;

  // Give up after 15 seconds instead of spinning forever on bad Wi-Fi.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  let response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(
      "Can't reach StudySync. Check your internet connection and try again.",
      0,
      'network',
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) return null; // success with no body (e.g. logout)

  const data = await response.json().catch(() => null);
  if (response.status === 401 && !path.startsWith('/auth/')) {
    csrfToken = null;
    onUnauthorized?.();
  }
  if (!response.ok) {
    // The server sends errors as { error: "message", code: "..." }
    throw new ApiError(
      data?.error || 'Something went wrong. Please try again.',
      response.status,
      data?.code,
    );
  }
  return data;
}

// ---------- Auth ----------

// `username` can be a username or an email; the server accepts either.
export async function login(username, password) {
  try {
    const data = await request('/auth/login', {
      method: 'POST',
      body: { login: username.trim(), password },
    });
    csrfToken = data.csrfToken;
    return data.user; // { id, firstName, lastName, email, login, role, ... }
  } catch (error) {
    // Wrong username or password: always the same generic message (rubric item).
    if (error.status === 401) throw new ApiError(LOGIN_FAILED, 401, error.code);
    // Right password, but the email was never verified. The login screen offers "Verify email".
    if (error.code === 'verification_required')
      throw new ApiError(
        'Verify your email before signing in. We can send you a new code.',
        409,
        error.code,
      );
    throw error;
  }
}

// Creates the account. Two possible results:
//  - The server requires email verification (it already emailed a 6-digit code):
//    returns { verificationRequired: true, email, codeSent } and the app shows "Verify your email".
//  - Verification is off: signs straight in and returns { user }.
export async function register({ firstName, lastName, email, username, password }) {
  let result;
  try {
    result = await request('/auth/register', {
      method: 'POST',
      body: {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        login: username.trim(),
        password,
      },
    });
  } catch (error) {
    if (error.status === 409) {
      throw new ApiError(
        'That username or email is already in use. Try a different one, or sign in instead.',
        409,
        error.code,
      );
    }
    throw error;
  }
  if (result?.verificationRequired) {
    return {
      verificationRequired: true,
      email: result.user?.email || email.trim().toLowerCase(),
      // false if the server couldn't send the email; the user can tap "Send code" to retry
      codeSent: !result.deliveryFailed,
    };
  }
  return { user: await login(username, password) };
}

// ---------- Email verification and forgot password ----------
// Both work the same way: the server emails a 6-digit code that lasts 10 minutes,
// and you can ask for a new one once a minute.

// purpose: 'verify' (confirm your email) or 'reset' (forgot password).
// The server always answers the same way, whether or not the email has an account,
// so nobody can use this to find out who's signed up.
export async function requestEmailCode(email, purpose) {
  const data = await request('/auth/email/request', {
    method: 'POST',
    body: { email: email.trim().toLowerCase(), purpose },
  });
  return data.message;
}

// Confirms the email. After this, the account can sign in.
export async function verifyEmail(email, code) {
  const data = await request('/auth/email/verify', {
    method: 'POST',
    body: { email: email.trim().toLowerCase(), code: code.trim() },
  });
  return data.message;
}

// Checks a password-reset code. Returns a short-lived token (5 minutes) for resetPassword().
export async function verifyResetCode(email, code) {
  const data = await request('/auth/password/verify', {
    method: 'POST',
    body: { email: email.trim().toLowerCase(), code: code.trim() },
  });
  return data.resetToken;
}

// Sets the new password. The server signs the account out everywhere afterwards,
// so the user signs in again with the new password.
export async function resetPassword(resetToken, password) {
  const data = await request('/auth/password/reset', {
    method: 'POST',
    body: { resetToken, password },
  });
  csrfToken = null;
  return data.message;
}

// Called when the app opens. Returns the signed-in user, or null if signed out.
export async function getCurrentUser() {
  try {
    const data = await request('/auth/me');
    csrfToken = data.csrfToken;
    return data.user;
  } catch (error) {
    if (error.status === 401) return null;
    throw error;
  }
}

export async function logout() {
  try {
    await request('/auth/logout', { method: 'POST' });
  } finally {
    csrfToken = null;
  }
}

// ---------- Your study data ----------
// Each returns an array straight from the server (newest first where it matters).

// [{ id, name, code, color }]
export function getCourses() {
  return request('/courses');
}

// [{ id, title, description, courseId, cardCount, createdAt, updatedAt }]
export function getDecks() {
  return request('/decks');
}

// [{ id, deckId, deckTitle, startedAt, endedAt, cardsReviewed, cardsCorrect }]
export function getStudySessions() {
  return request('/study-sessions');
}

// { name, code?, color? } → the new course. color is 'purple', 'blue' or 'peach'.
export async function createCourse({ name, code = '', color = 'purple' }) {
  try {
    return await request('/courses', {
      method: 'POST',
      body: { name: name.trim(), code: code.trim(), color },
    });
  } catch (error) {
    // The server's 409 message also mentions usernames and emails; keep it about courses.
    if (error.status === 409)
      throw new ApiError('You already have a course with that name.', 409, error.code);
    throw error;
  }
}

// { title, description?, courseId?, examDate? } → the new deck (with cardCount: 0)
// examDate ("YYYY-MM-DD") is only sent when set, so creating decks still works
// on the older server that doesn't know about exam dates.
export function createDeck({ title, description = '', courseId = null, examDate = '' }) {
  return request('/decks', {
    method: 'POST',
    body: {
      title: title.trim(),
      description: description.trim(),
      courseId,
      ...(examDate ? { examDate } : {}),
    },
  });
}

// Deletes the deck and all of its cards. Can't be undone.
export function deleteDeck(deckId) {
  return request(`/decks/${deckId}`, { method: 'DELETE' });
}

// ---------- One deck and its cards ----------

// The deck (with cardCount). A deleted or unknown deck answers 404.
export function getDeck(deckId) {
  return request(`/decks/${deckId}`);
}

// { title, description, courseId, examDate? } → the updated deck
// Leave examDate out to keep it as it is; pass a date to set it, or null to remove it.
export function updateDeck(deckId, { title, description, courseId, examDate }) {
  return request(`/decks/${deckId}`, {
    method: 'PATCH',
    body: {
      title: title.trim(),
      description: description.trim(),
      courseId,
      ...(examDate !== undefined ? { examDate } : {}),
    },
  });
}

// [{ id, front, back, createdAt, ... }], oldest first (the order you added them)
export function getCards(deckId) {
  return request(`/decks/${deckId}/cards`);
}

// { front, back } → the new card
export function createCard(deckId, { front, back }) {
  return request(`/decks/${deckId}/cards`, {
    method: 'POST',
    body: { front: front.trim(), back: back.trim() },
  });
}

// { front, back } → the updated card
export function updateCard(deckId, cardId, { front, back }) {
  return request(`/decks/${deckId}/cards/${cardId}`, {
    method: 'PATCH',
    body: { front: front.trim(), back: back.trim() },
  });
}

export function deleteCard(deckId, cardId) {
  return request(`/decks/${deckId}/cards/${cardId}`, { method: 'DELETE' });
}

// ---------- Study sessions ----------

// Saves a finished study session. `clientSessionId` makes retries safe:
// sending the same one twice saves the session only once.
export function saveStudySession({ deck, clientSessionId, startedAt, endedAt, cardsReviewed, cardsCorrect }) {
  return request('/study-sessions', {
    method: 'POST',
    body: {
      clientSessionId,
      deckId: deck.id,
      courseId: deck.courseId || null,
      deckTitle: deck.title,
      startedAt,
      endedAt,
      cardsReviewed,
      cardsCorrect,
    },
  });
}

// ---------- Spaced repetition (FSRS) ----------
// The server decides when each card comes back, based on how well you remembered it.

// Today's review queue: cards that are due, plus a few new cards each day.
// Pass courseId to only review one course.
// Returns { dueCount, newCount, introducedToday, settings, queue: [card + deckId, deckTitle, version, due] }
export function getReviewQueue({ courseId } = {}) {
  return request(courseId ? `/reviews?courseId=${encodeURIComponent(courseId)}` : '/reviews');
}

// Saves your study preferences (the server needs all four every time):
// retention 0.80–0.97, newCardsPerDay 0–100, timezone like "America/New_York",
// interleave true/false. Returns the saved settings.
export function updateStudySettings({ retention, newCardsPerDay, timezone, interleave }) {
  return request('/reviews/settings', {
    method: 'PATCH',
    body: { retention, newCardsPerDay, timezone, interleave },
  });
}

// Saves one rating: 1 = Again, 2 = Hard, 3 = Good, 4 = Easy.
// `reviewId` makes retries safe (the same rating is never counted twice),
// and `version` comes from the queue. Returns { due } — when the card comes back.
export function gradeReview(cardId, { reviewId, rating, version }) {
  return request(`/reviews/${cardId}`, {
    method: 'POST',
    body: { reviewId, rating, version },
  });
}
