import { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { updateStudySettings } from '../api';
import { validateStudySettings } from '../validation';
import {
  DEFAULT_STUDY_SETTINGS,
  STUDY_LIMITS,
  deviceTimeZone,
  percentLabel,
  plural,
  retentionHint,
  stepValue,
} from '../utils/format';
import { colors } from '../styles/theme';
import { prefStyles as styles, sheetStyles } from '../styles/components';
import Sheet from './Sheet';
import ErrorBanner from './ErrorBanner';
import PrimaryButton from './PrimaryButton';
import SecondaryButton from './SecondaryButton';

// A − value + control. `format` turns the number into the text shown.
function Stepper({ label, value, limits, format, onChange, disabled }) {
  const canDown = !disabled && value > limits.min;
  const canUp = !disabled && value < limits.max;
  return (
    <View style={styles.stepper}>
      <Pressable
        style={[styles.stepButton, !canDown && styles.stepDisabled]}
        onPress={() => onChange(stepValue(value, -1, limits))}
        disabled={!canDown}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Lower ${label}`}
      >
        <Ionicons name="remove" size={22} color={colors.purple} />
      </Pressable>
      <Text style={styles.stepValue} accessibilityLabel={`${label}: ${format(value)}`}>
        {format(value)}
      </Text>
      <Pressable
        style={[styles.stepButton, !canUp && styles.stepDisabled]}
        onPress={() => onChange(stepValue(value, 1, limits))}
        disabled={!canUp}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Raise ${label}`}
      >
        <Ionicons name="add" size={22} color={colors.purple} />
      </Pressable>
    </View>
  );
}

// Pop-up "Study preferences" for the Review tab, same four settings as the website:
// how much to remember, new cards per day, mixing decks, and when your day starts.
// Props: visible, settings (from the review queue), onClose(), onSaved(settings)
export default function StudyPrefsSheet({ visible, settings, onClose, onSaved }) {
  const [form, setForm] = useState(DEFAULT_STUDY_SETTINGS);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const phoneZone = deviceTimeZone();

  // Start from your saved settings each time it opens.
  useEffect(() => {
    if (visible) {
      setForm({ ...DEFAULT_STUDY_SETTINGS, ...settings });
      setError('');
      setSaving(false);
    }
  }, [visible, settings]);

  const set = (name) => (value) => setForm((f) => ({ ...f, [name]: value }));

  async function handleSave() {
    if (saving) return;
    const problems = Object.values(validateStudySettings(form));
    if (problems.length) {
      setError(problems[0]);
      return;
    }
    setError('');
    setSaving(true);
    try {
      const saved = await updateStudySettings(form);
      onSaved(saved);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  }

  return (
    <Sheet
      visible={visible}
      title="Study preferences"
      subtitle="Choose how your daily review is built."
      onClose={onClose}
      busy={saving}
    >
      <ErrorBanner message={error} />

      <View style={styles.block}>
        <Text style={sheetStyles.fieldLabel}>How much to remember</Text>
        <Stepper
          label="desired retention"
          value={form.retention}
          limits={STUDY_LIMITS.retention}
          format={percentLabel}
          onChange={set('retention')}
          disabled={saving}
        />
        <Text style={styles.hint}>
          {retentionHint(form.retention)} This is a scheduling goal, not a score.
        </Text>
      </View>

      <View style={styles.block}>
        <Text style={sheetStyles.fieldLabel}>New cards per day</Text>
        <Stepper
          label="new cards per day"
          value={form.newCardsPerDay}
          limits={STUDY_LIMITS.newCardsPerDay}
          format={String}
          onChange={set('newCardsPerDay')}
          disabled={saving}
        />
        <Text style={styles.hint}>
          {form.newCardsPerDay
            ? `Up to ${plural(form.newCardsPerDay, 'card')} you haven’t seen yet are added each day, on top of cards that are due.`
            : 'No new cards will be added. You’ll only review cards you’ve already seen.'}
        </Text>
      </View>

      <View style={[styles.block, styles.switchRow]}>
        <View style={styles.switchText}>
          <Text style={styles.rowTitle}>Mix cards from different decks</Text>
          <Text style={styles.hint}>Switching topics helps you tell similar ideas apart.</Text>
        </View>
        <Switch
          value={form.interleave}
          onValueChange={set('interleave')}
          disabled={saving}
          trackColor={{ true: colors.purple, false: colors.switchOff }}
          ios_backgroundColor={colors.switchOff}
          accessibilityLabel="Mix cards from different decks"
        />
      </View>

      <View style={styles.block}>
        <Text style={sheetStyles.fieldLabel}>Time zone</Text>
        <Text style={styles.rowTitle}>{form.timezone}</Text>
        <Text style={styles.hint}>Your study day starts at midnight in this time zone.</Text>
        {form.timezone !== phoneZone ? (
          <Pressable
            onPress={() => set('timezone')(phoneZone)}
            disabled={saving}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.link}>Use this phone’s time zone ({phoneZone})</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={sheetStyles.actions}>
        <SecondaryButton title="Cancel" onPress={onClose} style={sheetStyles.action} />
        <PrimaryButton
          title="Save"
          onPress={handleSave}
          loading={saving}
          style={sheetStyles.action}
        />
      </View>
    </Sheet>
  );
}
