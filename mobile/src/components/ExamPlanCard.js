import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../styles/theme';
import { examStyles as styles } from '../styles/components';
import { daysUntilLabel, examDateLabel, plural } from '../utils/format';

// One "Exam prep" plan from the server (same numbers as the website's Reviews page):
// cards you haven't started yet ÷ days until the exam = new cards to start each day.
// Props: plan { title, examDate, days, unseen, suggestedNewPerDay, past }, dailyLimit
export default function ExamPlanCard({ plan, dailyLimit }) {
  const overLimit = !plan.past && plan.suggestedNewPerDay > dailyLimit;
  return (
    <View style={styles.card}>
      <View style={[styles.icon, plan.past && styles.iconPast]}>
        <Ionicons name="calendar-outline" size={18} color={plan.past ? colors.muted : colors.purple} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2}>
          {plan.title}
        </Text>
        <Text style={styles.date}>
          Exam {examDateLabel(plan.examDate)} · {daysUntilLabel(plan.examDate)}
        </Text>
        {plan.past ? (
          <Text style={styles.text}>
            This exam date has passed. Change or remove it with Edit on the deck.
          </Text>
        ) : plan.unseen === 0 ? (
          <Text style={styles.text}>
            You’ve started every card in this deck. Keep up with your due reviews until the exam.
          </Text>
        ) : (
          <>
            <Text style={styles.pace}>
              Start about {plural(plan.suggestedNewPerDay, 'new card')} a day
            </Text>
            <Text style={styles.text}>
              {plural(plan.unseen, 'card')} you haven’t seen yet, {plural(plan.days, 'day')} to
              go. Plus whatever reviews are due.
            </Text>
            {overLimit ? (
              <Text style={styles.warning}>
                That’s more than your daily limit of {dailyLimit} new cards. Raise it in the
                website’s study settings, or practice this deck from the Decks tab.
              </Text>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}
