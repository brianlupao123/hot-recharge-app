import { useMemo } from 'react';
import type { HotPalette } from '../theme/sunlightVendorTheme';
import { useHotTheme } from '../context/ThemeContext';
import { AuthBackdrop } from '../components/AuthBackdrop';
import { HelperBanner } from '../components/ui/HelperBanner';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity
} from 'react-native';
import {
  Container,
  Card,
  Tabs,
  Input,
  Button,
  Badge,
  DataRow,
  Notice,
  KeyboardSafeScroll
} from '../components/ui';
import { SESSION_ENDED_NOTICE } from '../copy/plainWords';
import { Icon } from '../components/ui/Icon';
import { Chip } from '../components/ui/Chip';
import { Tokens } from '../theme/tokens';
import { useResponsive } from '../hooks/useResponsive';
import { useAuthViewModel } from '../viewmodels/useAuthViewModel';

export default function LoginScreen({ navigation, route }: any) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { isWide } = useResponsive();
  const vm = useAuthViewModel(route?.params?.initialTab, () => navigation.replace('MainTabs'));

  const brandPanel = (
    <View style={[styles.brandPanel, isWide && styles.flexBrandPanel]}>
      <View>
        <View style={styles.brandRow}>
          <View style={styles.brandIconBox}>
            <Icon name="zap" size={20} color={palette.onPrimary} />
          </View>
          <Text style={styles.brandTitle}>
            HOT<Text style={{ color: palette.textPrimary }}>recharge</Text>
          </Text>
        </View>

        <Text style={styles.panelHeading}>
          {vm.activeTab === 'signin'
            ? 'Welcome back to your utility account.'
            : 'Join Zimbabwe’s resilient recharge network.'}
        </Text>

        <Text style={styles.panelSubtitle}>
          Buy ZETDC electricity and airtime, pay TelOne and Nyaradzo, and keep your tokens safe in an
          offline Vault.
        </Text>

        <View style={styles.featureList}>
          <View style={styles.featureItem}>
            <Icon name="zap" size={22} color={palette.accent} />
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>Fast, direct purchases</Text>
              <Text style={styles.featureDesc}>Sign in again when your session expires.</Text>
            </View>
          </View>

          <View style={styles.featureItem}>
            <Icon name="lock" size={22} color={palette.accent} />
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>Four separate wallets</Text>
              <Text style={styles.featureDesc}>USD and ZiG, with separate utility balances</Text>
            </View>
          </View>

          <View style={styles.featureItem}>
            <Icon name="phone" size={22} color={palette.accent} />
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>All networks and utilities</Text>
              <Text style={styles.featureDesc}>Econet, NetOne, Telecel, TelOne, ZESA and Nyaradzo</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.panelFooter}>
        <Badge variant="brand" icon="shieldCheck">Secure sign-in</Badge>
      </View>
    </View>
  );

  const formPanel = (
    <View style={[styles.formPanel, isWide && styles.flexFormPanel]}>
      <Card elevated style={styles.authCard}>
        <Tabs
          tabs={[
            { id: 'signin', label: 'Sign In' },
            { id: 'signup', label: 'Create account' }
          ]}
          activeTab={vm.activeTab}
          onTabChange={(id) => vm.setActiveTab(id as any)}
        />

        {vm.sessionExpiredNotice ? (
          <Notice
            tone="warning"
            live
            title={SESSION_ENDED_NOTICE.title}
            actionLabel="Dismiss"
            onAction={vm.dismissSessionExpiredNotice}
          >
            {SESSION_ENDED_NOTICE.body}
          </Notice>
        ) : null}

        {vm.activeTab === 'signin' ? (
          <View style={styles.formContainer}>
            <Card.Title>Sign in to your account</Card.Title>
            <Card.Description>Enter your mobile number or email and your security PIN.</Card.Description>

            <View style={styles.inputsBlock}>
              <Input
                label="Mobile Phone or Email"
                required
                error={vm.signInProblem("identifier")}
                helperText="Use your registered mobile number or email address."
                placeholder="Mobile number or email"
                value={vm.signInIdentifier}
                onChangeText={vm.setSignInIdentifier}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Input
                label="Security PIN"
                required
                error={vm.signInProblem("pin")}
                helperText="Use the PIN for your account."
                placeholder="••••"
                value={vm.signInPin}
                onChangeText={vm.setSignInPin}
                keyboardType="numeric"
                maxLength={12}
                isPassword

              />

              <Button
                variant="primary"
                size="lg"
                loading={vm.signInLoading}
                onPress={vm.handleSignIn}
                fullWidth
              >
                Sign In
              </Button>

              <Button
                variant="secondary"
                size="md"
                iconName="lock"
                onPress={vm.handleBiometricUnlock}
                fullWidth
              >
                Unlock with fingerprint or face
              </Button>
              {vm.signInError ? <Text accessibilityRole="alert" style={styles.globalError}>{vm.signInError}</Text> : null}
            </View>
          </View>
        ) : (
          <View style={styles.formContainer}>
            <Card.Title>Create your account</Card.Title>
            <Card.Description>Three short steps. You can check everything before you create your account.</Card.Description>

            <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`Step ${vm.signUpStep} of ${vm.signUpStepCount}: ${vm.signUpStepTitle}`} style={styles.stepHeader}>
              <View style={styles.stepDots}>
                {[1, 2, 3].map(step => (
                  <View key={step} style={[styles.stepDot, step <= vm.signUpStep && styles.stepDotActive]} />
                ))}
              </View>
              <Text style={styles.stepTitle}>Step {vm.signUpStep} of {vm.signUpStepCount}: {vm.signUpStepTitle}</Text>
            </View>

            <View style={styles.inputsBlock}>
              {vm.signUpStep === 1 ? (
                <>
                  <Text style={styles.fieldLabel}>Account type</Text>
                  <View style={styles.chipRow}>
                    {(['Individuals', 'Retail', 'Corporates', 'API Users'] as const).map((type) => (
                      <Chip key={type} label={type} selected={vm.accountType === type} onPress={() => vm.setAccountType(type)} />
                    ))}
                  </View>
                  <HelperBanner>Individuals are personal accounts. Retail is for shops and vendors. Corporates is for organisations. API Users is for system integrations.</HelperBanner>

                  <Input
                    label="Account name (full name or business)"
                    required
                    error={vm.signUpProblem('name')}
                    helperText="Enter your personal or registered business name."
                    placeholder="Full name or registered business"
                    value={vm.signUpName}
                    onChangeText={vm.setSignUpName}
                  />
                  <Input
                    label="National ID"
                    required
                    error={vm.signUpProblem('nationalId')}
                    helperText="Enter your ID as printed on your document."
                    placeholder="XX-XXXXXXX-X-XX"
                    value={vm.nationalId}
                    onChangeText={vm.setNationalId}
                    autoCapitalize="characters"
                  />
                  <Input
                    label="Mobile phone number"
                    required
                    error={vm.signUpProblem('phone')}
                    helperText="Enter a Zimbabwean mobile number."
                    placeholder="07XX XXX XXX"
                    value={vm.signUpPhone}
                    onChangeText={vm.setSignUpPhone}
                    keyboardType="phone-pad"
                  />
                  <Input
                    label="Email address"
                    required
                    error={vm.signUpProblem('email')}
                    helperText="Use an email address you can access."
                    placeholder="name@example.com"
                    value={vm.signUpEmail}
                    onChangeText={vm.setSignUpEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </>
              ) : null}

              {vm.signUpStep === 2 ? (
                <>
                  <View style={[styles.pinRow, !isWide && styles.pinRowStacked]}>
                    <View style={isWide ? styles.pinCol : undefined}>
                      <Input
                        label="Security PIN"
                        required
                        error={vm.signUpProblem('pin')}
                        helperText="Use 4 to 12 digits."
                        placeholder="••••"
                        value={vm.signUpPin}
                        onChangeText={vm.setSignUpPin}
                        keyboardType="numeric"
                        maxLength={12}
                        isPassword
                      />
                    </View>
                    <View style={isWide ? styles.pinCol : undefined}>
                      <Input
                        label="Confirm PIN"
                        required
                        error={vm.signUpProblem('confirmation')}
                        helperText="Re-enter your chosen PIN."
                        placeholder="••••"
                        value={vm.signUpConfirmPin}
                        onChangeText={vm.setSignUpConfirmPin}
                        keyboardType="numeric"
                        maxLength={12}
                        isPassword
                      />
                    </View>
                  </View>

                  <Text style={styles.fieldLabel}>How did you hear about us?</Text>
                  <View style={styles.chipRow}>
                    {['CSZ Hackathon', 'Friend', 'Social Media', 'Search'].map((refOpt) => (
                      <Chip key={refOpt} label={refOpt} selected={vm.referredBy === refOpt} onPress={() => vm.setReferredBy(refOpt)} />
                    ))}
                  </View>

                  <Input
                    label="Quick check: what is 4 + 3?"
                    required
                    error={vm.signUpProblem('captcha')}
                    helperText="This shows you are a person, not a program."
                    placeholder="Enter your answer"
                    value={vm.captchaInput}
                    onChangeText={vm.setCaptchaInput}
                    keyboardType="numeric"
                  />
                </>
              ) : null}

              {vm.signUpStep === 3 ? (
                <>
                  <View accessibilityRole="summary" style={styles.reviewBox}>
                    {vm.signUpReview.map(row => (
                      <DataRow key={row.label} label={row.label} value={row.value} />
                    ))}
                  </View>
                  <TouchableOpacity style={styles.termsRow} onPress={vm.toggleTerms}
                    accessibilityRole="checkbox" accessibilityState={{ checked: vm.termsAccepted }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Icon name={vm.termsAccepted ? 'checkSquare' : 'square'} size={24} color={vm.termsAccepted ? palette.accent : palette.controlBorder} />
                      <Text style={[styles.termsText, { flex: 1 }]}>I accept the HOT Recharge Terms and Privacy Policy</Text>
                    </View>
                  </TouchableOpacity>
                  {vm.signUpProblem('terms') ? <Text accessibilityRole="alert" style={styles.globalError}>{vm.signUpProblem('terms')}</Text> : null}
                </>
              ) : null}

              {vm.signUpError ? <Text accessibilityRole="alert" style={styles.globalError}>{vm.signUpError}</Text> : null}

              {vm.signUpStep < vm.signUpStepCount ? (
                <Button variant="primary" size="lg" onPress={vm.nextSignUpStep} fullWidth>Next</Button>
              ) : (
                <Button variant="primary" size="lg" loading={vm.signUpLoading} onPress={vm.handleSignUp} fullWidth>Create account</Button>
              )}
              {vm.signUpStep > 1 ? (
                <Button variant="outline" size="md" iconName="arrowLeft" onPress={vm.previousSignUpStep} fullWidth>Back</Button>
              ) : null}

              <TouchableOpacity style={styles.switchLink} onPress={() => vm.setActiveTab('signin')} accessibilityRole="button">
                <Text style={styles.switchText}>
                  Already have an account?{' '}
                  <Text style={{ color: palette.accent, fontWeight: '700' }}>Sign In</Text>
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </Card>
    </View>
  );

  return (
    <KeyboardSafeScroll
      includeTopInset
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
    >
      <AuthBackdrop />
      <Container>
        {/* Top Mobile Bar — Safely Padded Below Status Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backLink} onPress={() => navigation.navigate('Landing')}
            accessibilityRole="button" accessibilityLabel="Back to home">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name="arrowLeft" size={18} color={palette.textSecondary} />
              <Text style={styles.backLinkText}>Home</Text>
            </View>
          </TouchableOpacity>
          {!isWide && (
            <View style={styles.mobileBrandCompact}>
              <Text style={styles.mobileBrandText}>
                HOT<Text style={{ color: palette.textPrimary }}>recharge</Text>
              </Text>
            </View>
          )}
        </View>

        {/* On phones (!isWide), put the Form Card FIRST so inputs sit above the keyboard! */}
        <View style={[styles.splitLayout, isWide ? styles.splitRow : styles.splitCol]}>
          {isWide ? (
            <>
              {brandPanel}
              {formPanel}
            </>
          ) : (
            <>
              {formPanel}
              {brandPanel}
            </>
          )}
        </View>
      </Container>
    </KeyboardSafeScroll>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: palette.canvas
  },
  scrollContent: {
    paddingBottom: Tokens.spacing.xxl
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Tokens.spacing.md
  },
  backLink: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: Tokens.radii.sm,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.surfaceBorder
  },
  backLinkText: {
    color: palette.textSecondary,
    fontSize: Tokens.typography.caption.fontSize,
    fontWeight: '700'
  },
  mobileBrandCompact: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.surfaceBorderStrong
  },
  mobileBrandText: {
    color: palette.hotRed, // logotype
    fontSize: 14,
    fontWeight: '900'
  },
  splitLayout: {
    gap: Tokens.spacing.lg
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'stretch'
  },
  splitCol: {
    flexDirection: 'column'
  },
  brandPanel: {
    backgroundColor: palette.surface,
    borderRadius: Tokens.radii.lg,
    borderWidth: 1,
    borderColor: palette.surfaceBorderStrong,
    padding: Tokens.spacing.lg,
    justifyContent: 'space-between'
  },
  flexBrandPanel: {
    flex: 1.05
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.sm,
    marginBottom: Tokens.spacing.md
  },
  brandIconBox: {
    width: 34,
    height: 34,
    borderRadius: Tokens.radii.sm,
    backgroundColor: palette.primary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  brandIcon: {
    fontSize: 17
  },
  brandTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: palette.hotRed, // logotype
    letterSpacing: 0.4
  },
  panelHeading: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
    color: palette.textPrimary,
    marginBottom: Tokens.spacing.xs
  },
  panelSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: palette.textSecondary,
    marginBottom: Tokens.spacing.md
  },
  featureList: {
    gap: Tokens.spacing.sm
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.sm,
    backgroundColor: palette.surfaceElevated,
    borderRadius: Tokens.radii.md,
    padding: Tokens.spacing.sm,
    borderWidth: 1,
    borderColor: palette.surfaceBorder
  },
  featureEmoji: {
    fontSize: 18
  },
  featureText: {
    flex: 1
  },
  featureTitle: {
    color: palette.textPrimary,
    fontSize: 16,
    fontWeight: '700'
  },
  featureDesc: {
    color: palette.textSecondary,
    fontSize: 14,
    marginTop: 2
  },
  panelFooter: {
    marginTop: Tokens.spacing.md,
    paddingTop: Tokens.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: palette.surfaceBorder
  },
  formPanel: {
    justifyContent: 'center'
  },
  flexFormPanel: {
    flex: 0.95
  },
  authCard: {
    padding: Tokens.spacing.lg
  },
  formContainer: {
    gap: Tokens.spacing.xs
  },
  inputsBlock: {
    marginTop: Tokens.spacing.sm,
    gap: Tokens.spacing.xs
  },
  pinRow: {
    flexDirection: 'row',
    gap: Tokens.spacing.sm
  },
  pinRowStacked: {
    flexDirection: 'column'
  },
  // Side by side only on wide screens. When stacked, the columns keep their natural height:
  // react-native-web turns `flex: 0` into `flex-basis: 0px`, which collapses a column to zero height.
  pinCol: {
    flex: 1
  },
  globalError: {
    color: palette.dangerText,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: Tokens.spacing.sm
  },
  switchLink: {
    alignItems: 'center',
    paddingVertical: Tokens.spacing.sm,
    marginTop: Tokens.spacing.xs
  },
  switchText: {
    color: palette.textSecondary,
    fontSize: Tokens.typography.caption.fontSize
  },
  fieldLabel: {
    color: palette.textSecondary,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 4
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8
  },
  chip: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.controlBorder
  },
  // Selected = accent fill + thicker border + check mark, never colour alone.
  chipActive: {
    backgroundColor: palette.accentSubtle,
    borderColor: palette.accent,
    borderWidth: 2
  },
  chipText: {
    color: palette.textSecondary,
    fontSize: 14,
    fontWeight: '600'
  },
  chipTextActive: {
    color: palette.accent,
    fontWeight: '800'
  },
  stepHeader: {
    marginTop: Tokens.spacing.md,
    gap: 6
  },
  stepDots: {
    flexDirection: 'row',
    gap: 6
  },
  stepDot: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.surfaceHighlight
  },
  stepDotActive: {
    backgroundColor: palette.accent
  },
  stepTitle: {
    color: palette.textPrimary,
    fontSize: 16,
    fontWeight: '800'
  },
  reviewBox: {
    borderWidth: 1,
    borderColor: palette.surfaceBorderStrong,
    borderRadius: Tokens.radii.md,
    paddingHorizontal: Tokens.spacing.md,
    backgroundColor: palette.surfaceElevated
  },
  termsRow: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 8
  },
  termsText: {
    color: palette.textSecondary,
    fontSize: 14,
    fontWeight: '600'
  }
});
