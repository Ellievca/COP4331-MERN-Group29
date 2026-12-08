// "Verify my email" from the Account screen, for someone already signed in.
// Reuses the same code screen as the signed-out flow.
import { useAuth } from '../state/AuthContext';
import EmailCodeScreen from './EmailCodeScreen';

export default function VerifyEmailScreen({ navigation }) {
  const { user, refreshUser } = useAuth();
  return (
    <EmailCodeScreen
      embedded
      mode="verify"
      initialEmail={user.email}
      onBack={() => navigation.goBack()}
      onDone={async () => {
        await refreshUser().catch(() => {}); // Account now shows "Verified ✓"
        navigation.goBack();
      }}
    />
  );
}
