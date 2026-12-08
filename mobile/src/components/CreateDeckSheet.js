import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { createDeck, updateDeck } from '../api';
import { isRealDate, validateDeck } from '../validation';
import { dateFromToday, daysUntilLabel, examDateLabel, formatDateInput } from '../utils/format';
import { tintFor } from '../styles/theme';
import { chipStyles, sheetStyles } from '../styles/components';
import Sheet from './Sheet';
import FormField from './FormField';
import Chip from './Chip';
import ErrorBanner from './ErrorBanner';
import PrimaryButton from './PrimaryButton';
import SecondaryButton from './SecondaryButton';

const EMPTY = { title: '', description: '', courseId: null, examDate: '' };

// Quick picks for the exam date
const EXAM_PICKS = [
  ['In 1 week', 7],
  ['In 2 weeks', 14],
  ['In 1 month', 30],
];

// Pop-up form for a new deck: title, optional description, optional course.
// Pass `deck` to edit that deck instead of creating one.
// Props: visible, courses, defaultCourseId, deck (optional), onClose(), onCreated(deck)
export default function CreateDeckSheet({
  visible,
  courses,
  defaultCourseId,
  deck,
  onClose,
  onCreated,
}) {
  const editing = Boolean(deck);
  const [form, setForm] = useState(EMPTY);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const descriptionRef = useRef(null);

  // Start fresh each time it opens: the deck's current details when editing,
  // otherwise empty (pre-selecting the course you're filtered to).
  useEffect(() => {
    if (visible) {
      setForm(
        deck
          ? {
              title: deck.title,
              description: deck.description || '',
              courseId: deck.courseId || null,
              examDate: deck.examDate || '',
            }
          : { ...EMPTY, courseId: defaultCourseId || null },
      );
      setFieldErrors({});
      setError('');
      setSaving(false);
    }
  }, [visible, defaultCourseId, deck]);

  function update(name) {
    return (value) => {
      setForm((f) => ({ ...f, [name]: value }));
      if (fieldErrors[name]) setFieldErrors((e) => ({ ...e, [name]: undefined }));
    };
  }

  async function handleCreate() {
    if (saving) return;
    const problems = validateDeck(form);
    setFieldErrors(problems);
    if (Object.keys(problems).length) return;
    setError('');
    setSaving(true);
    try {
      let saved;
      if (editing) {
        // Only send the exam date if it changed (empty = remove it).
        const examChanged = form.examDate !== (deck.examDate || '');
        saved = await updateDeck(deck.id, {
          ...form,
          examDate: examChanged ? form.examDate || null : undefined,
        });
      } else {
        saved = await createDeck(form);
      }
      onCreated(saved);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  }

  return (
    <Sheet
      visible={visible}
      title={editing ? 'Edit deck' : 'Create a deck'}
      subtitle={editing ? 'Rename it, describe it, or move it to another course.' : 'Start with one topic. You can add cards next.'}
      onClose={onClose}
      busy={saving}
    >
      <ErrorBanner message={error} />

      <FormField
        label="Title"
        value={form.title}
        onChangeText={update('title')}
        error={fieldErrors.title}
        placeholder="e.g. Midterm essentials"
        autoCapitalize="sentences"
        maxLength={80}
        returnKeyType="next"
        onSubmitEditing={() => descriptionRef.current?.focus()}
        editable={!saving}
      />
      <FormField
        ref={descriptionRef}
        label="Description (optional)"
        value={form.description}
        onChangeText={update('description')}
        error={fieldErrors.description}
        placeholder="What are we learning?"
        autoCapitalize="sentences"
        maxLength={240}
        editable={!saving}
      />

      {courses.length ? (
        <View style={sheetStyles.group}>
          <Text style={sheetStyles.fieldLabel}>Course (optional)</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={chipStyles.row}>
            <Chip
              label="No course"
              selected={!form.courseId}
              onPress={() => update('courseId')(null)}
            />
            {courses.map((course) => (
              <Chip
                key={course.id}
                label={course.code || course.name}
                dotColor={tintFor(course.color).dot}
                selected={form.courseId === course.id}
                onPress={() => update('courseId')(course.id)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={sheetStyles.group}>
        <FormField
          label="Exam date (optional)"
          value={form.examDate}
          onChangeText={(text) => update('examDate')(formatDateInput(text))}
          error={fieldErrors.examDate}
          hint={
            isRealDate(form.examDate) // only describe a date that exists (no "month 13")
              ? `${examDateLabel(form.examDate)} · ${daysUntilLabel(form.examDate)}. The Review tab will suggest how many new cards to study each day.`
              : 'YYYY-MM-DD. The Review tab will suggest a daily pace.'
          }
          placeholder="YYYY-MM-DD"
          keyboardType="number-pad"
          maxLength={10}
          editable={!saving}
          style={sheetStyles.tightField}
        />
        <View style={chipStyles.wrapRow}>
          {EXAM_PICKS.map(([label, days]) => (
            <Chip
              key={label}
              label={label}
              selected={form.examDate === dateFromToday(days)}
              onPress={() => update('examDate')(dateFromToday(days))}
            />
          ))}
          {form.examDate ? (
            <Chip label="No exam" onPress={() => update('examDate')('')} />
          ) : null}
        </View>
      </View>

      <View style={sheetStyles.actions}>
        <SecondaryButton title="Cancel" onPress={onClose} style={sheetStyles.action} />
        <PrimaryButton
          title={editing ? 'Save changes' : 'Create deck'}
          onPress={handleCreate}
          loading={saving}
          style={sheetStyles.action}
        />
      </View>
    </Sheet>
  );
}
