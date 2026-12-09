// Checks forms on the phone before anything is sent.
// These rules mirror server/src/validation.js so the server never rejects a form
// that looked fine here (its own error messages are too technical to show users).

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME = /^[A-Za-z0-9_.-]{3,32}$/;

// The server measures passwords in UTF-8 bytes (bcrypt only reads the first 72).
// Emoji and accented letters take more than one byte each.
function utf8Bytes(text) {
  let bytes = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

// Returns an object like { email: 'Enter a valid email address.' }.
// An empty object means the form is good to send.
export function validateRegister({ firstName, lastName, email, username, password, confirm }) {
  const errors = {};

  if (!firstName.trim()) errors.firstName = 'Enter your first name.';
  else if (firstName.trim().length > 60) errors.firstName = 'Use 60 characters or fewer.';

  if (!lastName.trim()) errors.lastName = 'Enter your last name.';
  else if (lastName.trim().length > 60) errors.lastName = 'Use 60 characters or fewer.';

  const emailError = checkEmail(email);
  if (emailError) errors.email = emailError;

  if (!username.trim()) errors.username = 'Choose a username.';
  else if (!USERNAME.test(username.trim()))
    errors.username = 'Use 3–32 letters, numbers, or _ . - (no spaces).';

  return { ...errors, ...validateNewPassword({ password, confirm }) };
}

// ---------- Shared pieces (also used by verify email and forgot password) ----------

function checkEmail(email) {
  if (!email.trim()) return 'Enter your email.';
  if (!EMAIL.test(email.trim()) || email.trim().length > 254) return 'Enter a valid email address.';
  return '';
}

// A new password and its confirmation: the same rules for sign-up and for resetting.
export function validateNewPassword({ password, confirm }) {
  const errors = {};
  if (!password) errors.password = 'Choose a password.';
  else if (password.length < 8) errors.password = 'Use at least 8 characters.';
  else if (password.length > 128 || utf8Bytes(password) > 72)
    errors.password = 'That password is too long.';

  if (!confirm) errors.confirm = 'Type your password again.';
  else if (confirm !== password) errors.confirm = "Passwords don't match.";
  return errors;
}

export function validateEmailOnly({ email }) {
  const error = checkEmail(email);
  return error ? { email: error } : {};
}

// The emailed code: exactly 6 digits.
export function validateCode({ code }) {
  const trimmed = code.trim();
  if (!trimmed) return { code: 'Enter the 6-digit code from your email.' };
  if (!/^\d{6}$/.test(trimmed)) return { code: 'The code is 6 digits, numbers only.' };
  return {};
}

// ---------- Decks and courses (mirror server/src/validation.js) ----------

export function validateDeck({ title, description, examDate = '' }) {
  const errors = {};
  if (!title.trim()) errors.title = 'Give your deck a title.';
  else if (title.trim().length > 80) errors.title = 'Use 80 characters or fewer.';
  if (description.trim().length > 240) errors.description = 'Use 240 characters or fewer.';
  if (examDate && !isRealDate(examDate)) errors.examDate = 'Use a real date, like 2026-12-14.';
  return errors;
}

// "YYYY-MM-DD" that is an actual day on the calendar (no 2026-02-30), like the server checks.
export function isRealDate(value) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

// Study preferences, same rules as the server
export function validateStudySettings({ retention, newCardsPerDay, timezone }) {
  const errors = {};
  if (!(retention >= 0.8 && retention <= 0.97)) errors.retention = 'Pick between 80% and 97%.';
  if (!Number.isInteger(newCardsPerDay) || newCardsPerDay < 0 || newCardsPerDay > 100)
    errors.newCardsPerDay = 'Pick a whole number from 0 to 100.';
  if (!timezone) errors.timezone = 'Choose a time zone.';
  return errors;
}

export function validateCourse({ name, code }) {
  const errors = {};
  if (!name.trim()) errors.name = 'Give your course a name.';
  else if (name.trim().length > 100) errors.name = 'Use 100 characters or fewer.';
  if (code.trim().length > 30) errors.code = 'Use 30 characters or fewer.';
  return errors;
}

export function validateCard({ front, back }) {
  const errors = {};
  if (!front.trim()) errors.front = 'Add a question or term.';
  else if (front.trim().length > 1000) errors.front = 'Use 1,000 characters or fewer.';
  if (!back.trim()) errors.back = 'Add an answer or definition.';
  else if (back.trim().length > 3000) errors.back = 'Use 3,000 characters or fewer.';
  return errors;
}
