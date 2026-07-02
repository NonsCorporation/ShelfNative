import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';

type Tab = 'login' | 'signup';

// shelf-native has no account system of its own — logging in here IS logging
// into nons (see auth-context.tsx). This screen exists only because a native
// app can't ride a browser cookie the way the web shelf does; it must collect
// credentials and hand them to nons-server directly. It's presented as a
// modal route (src/app/login.tsx), so it dismisses itself once the shared
// session is confirmed rather than the app gating everything behind it.
export function LoginScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { isAuthenticated, loginWithEmail, loginWithGoogle, signupWithEmail, error, clearError } = useAuth();

  useEffect(() => {
    // Covers every success path, including Google's — that one resolves
    // asynchronously via a deep link, not through this screen's own handlers.
    if (isAuthenticated && router.canGoBack()) router.back();
  }, [isAuthenticated, router]);

  const [tab, setTab] = useState<Tab>('login');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [signupSent, setSignupSent] = useState(false);

  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [password, setPassword] = useState('');

  const [signupName, setSignupName] = useState('');
  const [signupSurname, setSignupSurname] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');

  function switchTab(next: Tab) {
    setTab(next);
    setSignupSent(false);
    clearError();
  }

  async function handleLogin() {
    if (!emailOrUsername || !password || submitting) return;
    setSubmitting(true);
    clearError();
    await loginWithEmail(emailOrUsername, password);
    setSubmitting(false);
  }

  async function handleGoogle() {
    if (googleSubmitting) return;
    setGoogleSubmitting(true);
    clearError();
    await loginWithGoogle();
    setGoogleSubmitting(false);
  }

  async function handleSignup() {
    if (!signupEmail || !signupPassword || submitting) return;
    setSubmitting(true);
    clearError();
    const result = await signupWithEmail(signupEmail, signupPassword, signupName || undefined, signupSurname || undefined);
    setSubmitting(false);
    if (result.success) setSignupSent(true);
  }

  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView style={styles.flex}>
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <Text style={[styles.brand, { color: theme.text }]}>shelf</Text>
            <Text style={[styles.tagline, { color: theme.textSecondary }]}>Signed in with your nons account</Text>

            <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
              <View style={[styles.tabRow, { backgroundColor: theme.backgroundSelected }]}>
                <Pressable
                  onPress={() => switchTab('login')}
                  style={[styles.tabButton, tab === 'login' && { backgroundColor: theme.background }]}>
                  <Text
                    style={[
                      styles.tabLabel,
                      { color: theme.textSecondary },
                      tab === 'login' && { color: theme.text, opacity: 1 },
                    ]}>
                    Log in
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => switchTab('signup')}
                  style={[styles.tabButton, tab === 'signup' && { backgroundColor: theme.background }]}>
                  <Text
                    style={[
                      styles.tabLabel,
                      { color: theme.textSecondary },
                      tab === 'signup' && { color: theme.text, opacity: 1 },
                    ]}>
                    Sign up
                  </Text>
                </Pressable>
              </View>

              {error ? (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              {tab === 'login' ? (
                <View style={styles.form}>
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: theme.textSecondary }]}>EMAIL OR USERNAME</Text>
                    <TextInput
                      value={emailOrUsername}
                      onChangeText={setEmailOrUsername}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      placeholder="you@example.com"
                      placeholderTextColor={theme.textSecondary}
                      style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
                    />
                  </View>
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: theme.textSecondary }]}>PASSWORD</Text>
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      autoCapitalize="none"
                      placeholder="••••••••"
                      placeholderTextColor={theme.textSecondary}
                      style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
                    />
                  </View>

                  <Pressable
                    onPress={handleLogin}
                    disabled={submitting || !emailOrUsername || !password}
                    style={[styles.primaryButton, (submitting || !emailOrUsername || !password) && styles.buttonDisabled]}>
                    {submitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Log in</Text>}
                  </Pressable>
                </View>
              ) : signupSent ? (
                <View style={styles.form}>
                  <Text style={[styles.confirmText, { color: theme.textSecondary }]}>
                    Check {signupEmail} for a confirmation email to finish creating your account.
                  </Text>
                </View>
              ) : (
                <View style={styles.form}>
                  <View style={styles.nameRow}>
                    <View style={[styles.field, styles.flex]}>
                      <Text style={[styles.label, { color: theme.textSecondary }]}>FIRST NAME</Text>
                      <TextInput
                        value={signupName}
                        onChangeText={setSignupName}
                        placeholder="Ada"
                        placeholderTextColor={theme.textSecondary}
                        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
                      />
                    </View>
                    <View style={[styles.field, styles.flex]}>
                      <Text style={[styles.label, { color: theme.textSecondary }]}>LAST NAME</Text>
                      <TextInput
                        value={signupSurname}
                        onChangeText={setSignupSurname}
                        placeholder="Lovelace"
                        placeholderTextColor={theme.textSecondary}
                        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
                      />
                    </View>
                  </View>
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: theme.textSecondary }]}>EMAIL</Text>
                    <TextInput
                      value={signupEmail}
                      onChangeText={setSignupEmail}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      placeholder="you@example.com"
                      placeholderTextColor={theme.textSecondary}
                      style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
                    />
                  </View>
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: theme.textSecondary }]}>PASSWORD</Text>
                    <TextInput
                      value={signupPassword}
                      onChangeText={setSignupPassword}
                      secureTextEntry
                      autoCapitalize="none"
                      placeholder="••••••••"
                      placeholderTextColor={theme.textSecondary}
                      style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
                    />
                  </View>

                  <Pressable
                    onPress={handleSignup}
                    disabled={submitting || !signupEmail || !signupPassword}
                    style={[
                      styles.primaryButton,
                      (submitting || !signupEmail || !signupPassword) && styles.buttonDisabled,
                    ]}>
                    {submitting ? (
                      <ActivityIndicator color="#ffffff" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Create account</Text>
                    )}
                  </Pressable>
                </View>
              )}

              <View style={styles.dividerRow}>
                <View style={[styles.dividerLine, { backgroundColor: theme.backgroundSelected }]} />
                <Text style={[styles.dividerText, { color: theme.textSecondary }]}>or</Text>
                <View style={[styles.dividerLine, { backgroundColor: theme.backgroundSelected }]} />
              </View>

              <Pressable
                onPress={handleGoogle}
                disabled={googleSubmitting}
                style={[styles.googleButton, { borderColor: theme.backgroundSelected }, googleSubmitting && styles.buttonDisabled]}>
                {googleSubmitting ? (
                  <ActivityIndicator color={theme.text} />
                ) : (
                  <Text style={[styles.googleButtonText, { color: theme.text }]}>Continue with Google</Text>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.six,
    gap: Spacing.two,
  },
  brand: {
    fontSize: 32,
    fontWeight: '600',
  },
  tagline: {
    opacity: 0.6,
    fontSize: 13,
    marginBottom: Spacing.five,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  tabRow: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tabButton: {
    flex: 1,
    paddingVertical: Spacing.two,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabLabel: {
    opacity: 0.6,
    fontSize: 13,
    fontWeight: '600',
  },
  form: {
    gap: Spacing.three,
  },
  nameRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  field: {
    gap: Spacing.half + 2,
  },
  label: {
    opacity: 0.6,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1,
  },
  input: {
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    fontSize: 14,
  },
  primaryButton: {
    backgroundColor: '#208AEF',
    borderRadius: 12,
    paddingVertical: Spacing.two + 4,
    alignItems: 'center',
    marginTop: Spacing.half,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  errorBanner: {
    backgroundColor: 'rgba(255,107,107,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,107,107,0.3)',
    borderRadius: 12,
    padding: Spacing.two + 4,
  },
  errorText: {
    color: '#ff6b6b',
    fontSize: 12,
  },
  confirmText: {
    fontSize: 13,
    lineHeight: 20,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  dividerText: {
    opacity: 0.4,
    fontSize: 11,
  },
  googleButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: Spacing.two + 4,
    alignItems: 'center',
  },
  googleButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
