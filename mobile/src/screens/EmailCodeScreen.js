import { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { requestEmailCode, resetPassword, verifyEmail, verifyResetCode } from '../api';
import { validateCode, validateEmailOnly, validateNewPassword } from '../validation';
import { colors } from '../styles/theme';
import { common } from '../styles/common';
import FormField from '../components/FormField';
import PrimaryButton from '../components/PrimaryButton';
import ErrorBanner from '../components/ErrorBanner';
import Notice from '../components/Notice';

const RESEND_SECONDS = 60; // the server sends at most one code per minute

// Verify your email, or reset a forgotten password. Both use a 6-digit emailed code:
//   verify: email → code → done
//   reset:  email → code → new password → done
//
// Props:
//   mode            – 'verify' or 'reset'
//   initialEmail    – fills in the email box (e.g. right after signing up)
//   codeSent        – true if a code was already emailed (starts on the code step)
//   onDone({ message, email }) – called when finished
//   onBack()        – leave without finishing
//   embedded        – true when opened from inside the app (the top bar has the back button)
export default function EmailCodeScreen({
  mode,
  initialEmail = '',
  codeSent = false,
  onDone,
  onBack,
  embedded = false,
}) {
  const reset = mode === 'reset';
  const [stage, setStage] = useState(codeSent ? 'code' : 'email');
  const [form, setForm] = useState({ email: initialEmail, code: '', password: '', confirm: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(
    codeSent
      ? `We sent a 6-digit code to ${initialEmail}. Check your inbox and spam folder.`
      : '',
  );
  const [busy, setBusy] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [resendIn, setResendIn] = useState(codeSent ? RESEND_SECONDS : 0);
  const codeRef = useRef(null);
  const confirmRef = useRef(null);

  // Count down to when "Resend code" works again.
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  // Android's back button goes back instead of closing the app.
  useEffect(() => {
    if (embedded) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) onBack();
      return true;
    });
    return () => sub.remove();
  }, [busy, onBack, embedded]);

  function update(name) {
    return (value) => {
      // The code box only keeps digits, so pasting "123 456" still works.
      const next = name === 'code' ? value.replace(/\D/g, '').slice(0, 6) : value;
      setForm((f) => ({ ...f, [name]: next }));
      if (fieldErrors[name]) setFieldErrors((e) => ({ ...e, [name]: undefined }));
    };
  }

  // Runs one step. Each step checks its fields on the phone first, then calls the server.
  async function run(check, action) {
    if (busy) return;
    const problems = check ? check(form) : {};
    setFieldErrors(problems);
    if (Object.keys(problems).length) return;
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const sendCode = () =>
    run(validateEmailOnly, async () => {
      const message = await requestEmailCode(form.email, reset ? 'reset' : 'verify');
      setNotice(message);
      setStage('code');
      setForm((f) => ({ ...f, code: '' }));
      setResendIn(RESEND_SECONDS);
      setTimeout(() => codeRef.current?.focus(), 300);
    });

  const checkCode = () =>
    run(validateCode, async () => {
      if (reset) {
        setResetToken(await verifyResetCode(form.email, form.code));
        setNotice('Code accepted. Now choose a new password.');
        setStage('password');
      } else {
        const message = await verifyEmail(form.email, form.code);
        onDone({ message, email: form.email.trim().toLowerCase() });
      }
    });

  const savePassword = () =>
    run(validateNewPassword, async () => {
      try {
        const message = await resetPassword(resetToken, form.password);
        onDone({ message, email: form.email.trim().toLowerCase() });
      } catch (e) {
        // The reset token only lasts 5 minutes. If it ran out, start over with a new code.
        if (e.code === 'invalid_code') {
          setStage('email');
          setResetToken('');
          setNotice('');
          setForm((f) => ({ ...f, code: '', password: '', confirm: '' }));
          throw new Error('That took a little too long. Send yourself a new code and try again.');
        }
        throw e;
      }
    });

  function changeEmail() {
    setStage('email');
    setForm((f) => ({ ...f, code: '' }));
    setNotice('');
    setError('');
    setFieldErrors({});
  }

  const steps = reset ? ['email', 'code', 'password'] : ['email', 'code'];
  const stepNumber = steps.indexOf(stage) + 1;

  const title = reset ? 'Reset your password' : 'Verify your email';
  const subtitle =
    stage === 'email'
      ? reset
        ? 'Enter the email on your account and we’ll send you a 6-digit code.'
        : 'We’ll send a 6-digit code to the email you signed up with.'
      : stage === 'code'
        ? 'Enter the code from your email. It expires in 10 minutes.'
        : 'Choose a new password. You’ll use it to sign in from now on.';

  const content = (
    <ScrollView contentContainerStyle={common.scroll} keyboardShouldPersistTaps="handled">
      {!embedded ? (
        <Pressable
          style={common.back}
          onPress={onBack}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Back to sign in"
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={22} color={colors.purple} />
          <Text style={common.backText}>Sign in</Text>
        </Pressable>
      ) : null}

      <View style={common.card}>
        <Text style={common.step}>
          STEP {stepNumber} OF {steps.length}
        </Text>
        <Text style={common.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={common.subtitle}>{subtitle}</Text>

        <ErrorBanner message={error} />
        <Notice message={notice} />

        <FormField
          label="Email"
          value={form.email}
          onChangeText={update('email')}
          error={fieldErrors.email}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={sendCode}
          editable={!busy && stage === 'email'}
        />

        {stage === 'code' ? (
          <FormField
            ref={codeRef}
            label="6-digit code"
            value={form.code}
            onChangeText={update('code')}
            error={fieldErrors.code}
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            returnKeyType="done"
            onSubmitEditing={checkCode}
            editable={!busy}
          />
        ) : null}

        {stage === 'password' ? (
          <>
            <FormField
              label="New password"
              password
              value={form.password}
              onChangeText={update('password')}
              error={fieldErrors.password}
              hint="At least 8 characters"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              onSubmitEditing={() => confirmRef.current?.focus()}
              editable={!busy}
            />
            <FormField
              ref={confirmRef}
              label="Confirm new password"
              password
              value={form.confirm}
              onChangeText={update('confirm')}
              error={fieldErrors.confirm}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={savePassword}
              editable={!busy}
            />
          </>
        ) : null}

        <PrimaryButton
          title={
            stage === 'email' ? 'Send code' : stage === 'code' ? 'Check code' : 'Save new password'
          }
          onPress={stage === 'email' ? sendCode : stage === 'code' ? checkCode : savePassword}
          loading={busy}
        />

        {stage === 'code' ? (
          <View style={common.linkRow}>
            <Pressable
              onPress={sendCode}
              disabled={busy || resendIn > 0}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text style={[common.smallLink, (busy || resendIn > 0) && common.smallLinkDisabled]}>
                {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
              </Text>
            </Pressable>
            <Pressable onPress={changeEmail} disabled={busy} hitSlop={8} accessibilityRole="button">
              <Text style={common.smallLink}>Change email</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );

  if (embedded) return content;
  return (
    <SafeAreaView style={common.safe}>
      <KeyboardAvoidingView
        style={common.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {content}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
