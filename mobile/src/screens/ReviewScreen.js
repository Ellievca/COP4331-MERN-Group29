import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { getCourses, getDecks, getReviewQueue, gradeReview, saveStudySession } from '../api';
import { colors, tintFor } from '../styles/theme';
import { common } from '../styles/common';
import {
  chipStyles,
  prefStyles,
  reviewStyles,
  statStyles,
  studyStyles,
} from '../styles/components';
import { dueLabel, plural, recallPercent, reviewSummaries } from '../utils/format';
import { newSessionId } from '../utils/ids';
import FlipCard from '../components/FlipCard';
import RatingButtons from '../components/RatingButtons';
import ExamPlanCard from '../components/ExamPlanCard';
import StudyPrefsSheet from '../components/StudyPrefsSheet';
import SectionHeader from '../components/SectionHeader';
import StatTile from '../components/StatTile';
import Chip from '../components/Chip';
import EmptyState from '../components/EmptyState';
import ErrorBanner from '../components/ErrorBanner';
import Notice from '../components/Notice';
import PrimaryButton from '../components/PrimaryButton';
import SecondaryButton from '../components/SecondaryButton';

// Spaced repetition (FSRS), like the website's Reviews page.
// The server picks which cards are due today. You flip each one and rate it
// Again / Hard / Good / Easy, and the server schedules when it comes back:
// cards you struggle with return soon, cards you know well wait longer.
export default function ReviewScreen({ navigation }) {
  const [data, setData] = useState(null); // { queue, dueCount, newCount, introducedToday, settings }
  const [decks, setDecks] = useState([]);
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [editingPrefs, setEditingPrefs] = useState(false);
  const [prefsNotice, setPrefsNotice] = useState('');

  // The review in progress (null when showing the overview)
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false); // session summary saved to History
  const cardRef = useRef(null);
  const inFlight = useRef(false);

  const load = useCallback(
    async (course = courseId) => {
      try {
        const [queue, allDecks, allCourses] = await Promise.all([
          getReviewQueue({ courseId: course }),
          getDecks(),
          getCourses(),
        ]);
        setData(queue);
        setDecks(allDecks);
        setCourses(allCourses);
        setError('');
      } catch (e) {
        if (e.status !== 401) setError(e.message);
      }
    },
    [courseId],
  );

  // Refresh the queue whenever this tab comes into view (but never mid-review).
  useFocusEffect(
    useCallback(() => {
      if (!session) load();
    }, [load, session]),
  );

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function chooseCourse(id) {
    setCourseId(id);
    setData(null);
    load(id);
  }

  function start() {
    setError('');
    setSaved(false);
    setSession({
      // Each card gets its own review ID, so a retried rating is never counted twice.
      queue: data.queue.map((card) => ({ ...card, reviewId: newSessionId() })),
      index: 0,
      flipped: false,
      answers: [],
      lastDue: null,
      finished: false,
      startedAt: new Date().toISOString(),
      // One History entry per deck, each with its own ID (safe to retry saving)
      sessionIds: Object.fromEntries(
        [...new Set(data.queue.map((c) => c.deckId))].map((id) => [id, newSessionId()]),
      ),
    });
  }

  // Saves one History entry per deck reviewed, like the website.
  async function saveSummary(current) {
    setError('');
    try {
      for (const summary of reviewSummaries(current.answers)) {
        const deck = decks.find((d) => d.id === summary.deckId);
        if (!deck) continue; // deck was deleted meanwhile
        await saveStudySession({
          deck,
          clientSessionId: current.sessionIds[summary.deckId],
          startedAt: current.startedAt,
          endedAt: new Date().toISOString(),
          cardsReviewed: summary.cardsReviewed,
          cardsCorrect: summary.cardsCorrect,
        });
      }
      setSaved(true);
    } catch (e) {
      if (e.status !== 401)
        setError(`Your ratings are saved, but the History summary isn’t yet. ${e.message}`);
    }
  }

  async function rate(rating) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    const card = session.queue[session.index];
    try {
      const result = await gradeReview(card.id, {
        reviewId: card.reviewId,
        rating,
        version: card.version,
      });
      const answers = [...session.answers, { cardId: card.id, deckId: card.deckId, rating }];
      const finished = session.index + 1 >= session.queue.length;
      const next = {
        ...session,
        answers,
        index: finished ? session.index : session.index + 1,
        flipped: false,
        lastDue: result.due,
        finished,
      };
      setSession(next);
      if (finished) await saveSummary(next);
    } catch (e) {
      if (e.status !== 401) setError(e.message);
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  async function finishEarly() {
    if (!session.answers.length) {
      backToOverview();
      return;
    }
    const next = { ...session, finished: true };
    setSession(next);
    setBusy(true);
    await saveSummary(next);
    setBusy(false);
  }

  function backToOverview() {
    setSession(null);
    setSaved(false);
    setError('');
    setData(null);
    load();
  }

  // ---------- Finished ----------
  if (session?.finished) {
    const reviewed = session.answers.length;
    const recalled = session.answers.filter((a) => a.rating > 1).length;
    return (
      <SafeAreaView style={common.safe} edges={['top', 'left', 'right']}>
        <ScrollView contentContainerStyle={common.scroll}>
          <View style={studyStyles.complete}>
            <View style={studyStyles.art}>
              <Ionicons name="repeat" size={42} color={colors.purple} />
            </View>
            <Text style={studyStyles.completeEyebrow}>SEE YOU AT THE NEXT REVIEW</Text>
            <Text style={[common.heading, common.centerText]} accessibilityRole="header">
              Review complete.
            </Text>
            <Text style={studyStyles.completeText}>
              Each card is scheduled to come back right before you’d forget it.
            </Text>
            <View style={studyStyles.stats}>
              <StatTile icon="layers-outline" value={reviewed} label="Reviewed" />
              <StatTile
                icon="checkmark-circle-outline"
                value={recalled}
                label="Recalled"
                tint="blue"
              />
              <StatTile
                icon="locate-outline"
                value={`${recallPercent(recalled, reviewed)}%`}
                label="Recall rate"
                tint="peach"
              />
            </View>
            <View style={studyStyles.stretch}>
              <ErrorBanner message={error} />
              <Notice message={saved ? 'Saved to your study history.' : ''} />
            </View>
            <View style={studyStyles.buttons}>
              {error ? (
                <PrimaryButton
                  title="Try saving again"
                  loading={busy}
                  onPress={async () => {
                    setBusy(true);
                    await saveSummary(session);
                    setBusy(false);
                  }}
                />
              ) : null}
              <SecondaryButton title="Back to review" onPress={backToOverview} />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ---------- Reviewing ----------
  if (session) {
    const card = session.queue[session.index];
    const total = session.queue.length;
    const conflict = /changed on another page|cannot be changed/.test(error);
    return (
      <SafeAreaView style={common.safe} edges={['top', 'left', 'right']}>
        <ScrollView contentContainerStyle={common.scroll}>
          <View style={common.toolbarRow}>
            <Text style={common.step}>SPACED REVIEW</Text>
            <Pressable
              onPress={finishEarly}
              disabled={busy}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Finish review"
            >
              <Text style={common.smallLink}>Finish</Text>
            </Pressable>
          </View>
          <Text style={common.heading} accessibilityRole="header">
            {card.deckTitle}
          </Text>

          <View style={studyStyles.progressLabel}>
            <Text style={studyStyles.progressEyebrow}>YOUR REVIEW</Text>
            <Text style={studyStyles.progressCount}>
              {session.index + 1}
              <Text style={studyStyles.progressOf}> / {plural(total, 'card')}</Text>
            </Text>
          </View>
          <View
            style={studyStyles.track}
            accessibilityRole="progressbar"
            accessibilityLabel="Review progress"
            accessibilityValue={{ min: 0, max: total, now: session.index }}
          >
            <View style={[studyStyles.fill, { width: `${(session.index / total) * 100}%` }]} />
          </View>

          {session.lastDue ? (
            <Text style={reviewStyles.saved}>
              Saved. The last card comes back {dueLabel(session.lastDue)}.
            </Text>
          ) : null}

          <FlipCard
            ref={cardRef}
            key={card.reviewId}
            card={card}
            flipped={session.flipped}
            onFlip={() => setSession((s) => ({ ...s, flipped: !s.flipped }))}
            disabled={busy}
          />

          <View style={studyStyles.controls}>
            <ErrorBanner message={error} />
            {conflict ? (
              <SecondaryButton title="Reload review queue" onPress={backToOverview} />
            ) : session.flipped ? (
              <>
                <Text style={reviewStyles.prompt}>
                  {error ? 'Tap your rating again to retry.' : 'How well did you remember it?'}
                </Text>
                <RatingButtons onRate={rate} disabled={busy} />
              </>
            ) : (
              <>
                <Text style={reviewStyles.prompt}>Try to remember the answer first.</Text>
                <PrimaryButton title="Show answer" onPress={() => cardRef.current?.flip()} />
              </>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ---------- Overview ----------
  const queueSize = data?.queue.length || 0;
  return (
    <SafeAreaView style={common.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={common.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.purple}
          />
        }
      >
        <View style={common.pageHeader}>
          <View style={common.pageHeaderText}>
            <Text style={common.eyebrow}>REMEMBER FOR LONGER</Text>
            <Text style={common.heading} accessibilityRole="header">
              Daily review
            </Text>
            <Text style={common.pageSubtitle}>Review cards right before you’d forget them.</Text>
          </View>
          <Pressable
            style={prefStyles.gear}
            onPress={() => {
              setPrefsNotice('');
              setEditingPrefs(true);
            }}
            disabled={!data}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Study preferences"
          >
            <Ionicons name="options-outline" size={20} color={colors.purple} />
          </Pressable>
        </View>

        <ErrorBanner message={error} />
        <Notice message={prefsNotice} />

        {courses.length ? (
          // Wrapped in a View so the sideways chip row doesn't stretch down the page.
          <View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={chipStyles.row}
            >
              <Chip label="All courses" selected={!courseId} onPress={() => chooseCourse(null)} />
              {courses.map((course) => (
                <Chip
                  key={course.id}
                  label={course.code || course.name}
                  dotColor={tintFor(course.color).dot}
                  selected={courseId === course.id}
                  onPress={() => chooseCourse(course.id)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {!data ? (
          error ? (
            <SecondaryButton title="Try again" onPress={handleRefresh} loading={refreshing} />
          ) : (
            <View style={common.inlineLoading}>
              <ActivityIndicator size="large" color={colors.purple} />
            </View>
          )
        ) : (
          <>
            <View style={statStyles.row}>
              <StatTile icon="alarm-outline" value={data.dueCount} label="Due now" />
              <StatTile
                icon="sparkles-outline"
                value={data.newCount}
                label="Not seen yet"
                tint="blue"
              />
              <StatTile
                icon="today-outline"
                value={data.introducedToday}
                label="New today"
                tint="peach"
              />
            </View>

            <View style={common.section}>
              {queueSize ? (
                <View style={common.card}>
                  <Text style={reviewStyles.readyTitle}>{plural(queueSize, 'card')} ready</Text>
                  <Text style={reviewStyles.readyText}>
                    Rate each card after you flip it. Cards you find hard come back sooner; easy
                    ones wait longer.
                  </Text>
                  <PrimaryButton title="Start review" onPress={start} />
                </View>
              ) : (
                <EmptyState
                  icon="checkmark-done-outline"
                  title="You’re caught up for now."
                  text={
                    data.newCount || data.dueCount
                      ? 'Today’s reviews are done. More cards come due tomorrow.'
                      : 'Add flashcards to a deck and they’ll show up here for review.'
                  }
                >
                  <SecondaryButton
                    title="Practice a deck instead"
                    onPress={() => navigation.navigate('Decks')}
                  />
                </EmptyState>
              )}
              {data.plans?.length ? (
                <View style={common.section}>
                  <SectionHeader
                    title="Exam prep"
                    subtitle="A daily pace for decks with an exam date."
                  />
                  <View style={common.list}>
                    {data.plans.map((plan) => (
                      <ExamPlanCard
                        key={plan.deckId}
                        plan={plan}
                        dailyLimit={data.settings?.newCardsPerDay ?? 20}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
              <Text style={reviewStyles.howItWorks}>
                Uses FSRS spaced repetition, the same schedule as the StudySync website. Up to{' '}
                {plural(data.settings?.newCardsPerDay ?? 20, 'new card')} are added each day (change
                this in Study preferences, the button at the top). Studying a deck from the Decks
                tab is free practice and doesn’t change this schedule.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
      <StudyPrefsSheet
        visible={editingPrefs}
        settings={data?.settings}
        onClose={() => setEditingPrefs(false)}
        onSaved={() => {
          setEditingPrefs(false);
          setPrefsNotice('Preferences saved. Your review queue is updated.');
          load(); // new-card limit and mixing change what's in the queue
        }}
      />
    </SafeAreaView>
  );
}
