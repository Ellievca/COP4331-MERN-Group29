import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getCurrentUser, setUnauthorizedHandler } from './src/api';
import { AuthContext } from './src/state/AuthContext';
import { colors } from './src/styles/theme';
import { common } from './src/styles/common';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import EmailCodeScreen from './src/screens/EmailCodeScreen';
import AppNavigator from './src/navigation/AppNavigator';
import * as SplashScreen from 'expo-splash-screen';

// Keep the StudySync splash screen up until we know whether you're signed in,
// so the app goes straight from the logo to the right screen (no spinner flash).
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  // Which signed-out screen to show, plus anything it needs:
  //   { name: 'login', notice?, login? }  { name: 'register' }
  //   { name: 'verify' | 'reset', email?, codeSent? }
  const [authScreen, setAuthScreen] = useState({ name: 'login' });
  const goToLogin = (extra = {}) => setAuthScreen({ name: 'login', ...extra });

  // When the app opens, ask the server if we're still signed in from last time.
  useEffect(() => {
    // If the session expires while the app is open, go back to the login screen.
    setUnauthorizedHandler(() => {
      setUser(null);
      setAuthScreen({ name: 'login' });
    });
    // If the server is slow, don't hold the splash forever: the spinner takes over after 4s.
    const splashTimer = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 4000);
    getCurrentUser()
      .then(setUser)
      .catch(() => setUser(null)) // offline or server down: just show login
      .finally(() => {
        clearTimeout(splashTimer);
        setChecking(false);
        SplashScreen.hideAsync().catch(() => {});
      });
    return () => clearTimeout(splashTimer);
  }, []);

  // What every signed-in screen can read with useAuth().
  const auth = useMemo(
    () => ({
      user,
      signOut: () => {
        setUser(null);
        setAuthScreen({ name: 'login' });
      },
      // Re-reads your account from the server (e.g. after verifying your email).
      refreshUser: async () => {
        const fresh = await getCurrentUser();
        if (fresh) setUser(fresh);
      },
    }),
    [user],
  );

  let screen;
  if (checking) {
    screen = (
      <View style={common.loading}>
        <ActivityIndicator size="large" color={colors.purple} />
      </View>
    );
  } else if (user) {
    // Signed in: tab bar (Home / Decks / History) and the screens that open from it.
    screen = (
      <AuthContext.Provider value={auth}>
        <AppNavigator />
      </AuthContext.Provider>
    );
  } else if (authScreen.name === 'register') {
    screen = (
      <RegisterScreen
        onRegistered={setUser}
        onNeedsVerification={({ email, codeSent }) =>
          setAuthScreen({ name: 'verify', email, codeSent })
        }
        onBack={() => goToLogin()}
      />
    );
  } else if (authScreen.name === 'verify' || authScreen.name === 'reset') {
    screen = (
      <EmailCodeScreen
        // A new key per visit starts the screen fresh.
        key={`${authScreen.name}-${authScreen.email}-${authScreen.codeSent}`}
        mode={authScreen.name}
        initialEmail={authScreen.email || ''}
        codeSent={Boolean(authScreen.codeSent)}
        onBack={() => goToLogin()}
        // Done: back to sign in, with a green message and the email filled in.
        onDone={({ message, email }) => goToLogin({ notice: message, login: email })}
      />
    );
  } else {
    screen = (
      <LoginScreen
        key={`login-${authScreen.notice || ''}`}
        notice={authScreen.notice}
        initialLogin={authScreen.login || ''}
        onLoggedIn={setUser}
        onCreateAccount={() => setAuthScreen({ name: 'register' })}
        onForgotPassword={(email) => setAuthScreen({ name: 'reset', email })}
        onVerifyEmail={(email) => setAuthScreen({ name: 'verify', email })}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {screen}
    </SafeAreaProvider>
  );
}
