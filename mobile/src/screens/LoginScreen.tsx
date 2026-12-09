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
  KeyboardSafeScroll
} from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useResponsive } from '../hooks/useResponsive';
import { useAuthViewModel } from '../viewmodels/useAuthViewModel';

export default function LoginScreen({ navigation, route }: any) {
  const { isWide } = useResponsive();
  const vm = useAuthViewModel(route?.params?.initialTab, () => navigation.replace('MainTabs'));

  const brandPanel = (
    <View style={[styles.brandPanel, isWide && styles.flexBrandPanel]}>
      <View>
        <View style={styles.brandRow}>
          <View style={styles.brandIconBox}>
            <Text style={styles.brandIcon}>⚡</Text>
          </View>
          <Text style={styles.brandTitle}>
            HOT<Text style={{ color: Tokens.colors.textPrimary }}>recharge</Text>
          </Text>
        </View>

        <Text style={styles.panelHeading}>
          {vm.activeTab === 'signin'
            ? 'Welcome back to your utility account.'
            : 'Join Zimbabwe’s resilient recharge network.'}
        </Text>

        <Text style={styles.panelSubtitle}>
          Manage ZETDC electricity, Product #100 pinless airtime, TelOne, Nyaradzo, and 4 regulatory
          StockAccounts with offline vault security.
        </Text>

        <View style={styles.featureList}>
          <View style={styles.featureItem}>
            <Text style={styles.featureEmoji}>⚡</Text>
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>Direct HOT V3 Gateway</Text>
              <Text style={styles.featureDesc}>30-min JWT refresh, 20-digit tokens & 16-digit PINs</Text>
            </View>
          </View>

          <View style={styles.featureItem}>
            <Text style={styles.featureEmoji}>🔒</Text>
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>4 Regulatory StockAccounts</Text>
              <Text style={styles.featureDesc}>ZiG, ZiG Utility, USD & USD Utility (IMTT / 0% VAT)</Text>
            </View>
          </View>

          <View style={styles.featureItem}>
            <Text style={styles.featureEmoji}>📱</Text>
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>All Carriers & Utilities</Text>
              <Text style={styles.featureDesc}>Econet, NetOne, Telecel, TelOne, ZESA & Nyaradzo</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.panelFooter}>
        <Badge variant="brand">HOT Recharge V3 API Certified • MVVM</Badge>
      </View>
    </View>
  );

  const formPanel = (
    <View style={[styles.formPanel, isWide && styles.flexFormPanel]}>
      <Card elevated style={styles.authCard}>
        <Tabs
          tabs={[
            { id: 'signin', label: 'Sign In' },
            { id: 'signup', label: 'Create Account' }
          ]}
          activeTab={vm.activeTab}
          onTabChange={(id) => vm.setActiveTab(id as any)}
        />

        {vm.activeTab === 'signin' ? (
          <View style={styles.formContainer}>
            <Card.Title>Sign in to your account</Card.Title>
            <Card.Description>Enter your mobile number or email and 4-digit security PIN.</Card.Description>

            <View style={styles.inputsBlock}>
              <Input
                label="Mobile Phone or Email"
                placeholder="e.g. 0784529134 or lupaob@africau.edu"
                value={vm.signInIdentifier}
                onChangeText={vm.setSignInIdentifier}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Input
                label="4-Digit Security PIN"
                placeholder="••••"
                value={vm.signInPin}
                onChangeText={vm.setSignInPin}
                keyboardType="numeric"
                maxLength={4}
                isPassword
                error={vm.signInError}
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
                onPress={vm.handleBiometricUnlock}
                fullWidth
              >
                🔐 Biometric Instant Unlock
              </Button>
            </View>
          </View>
        ) : (
          <View style={styles.formContainer}>
            <Card.Title>Create HOT Recharge Account</Card.Title>
            <Card.Description>Aligned with hot.co.zw/register onboarding, WAF bot guard, and rate limits.</Card.Description>

            <View style={styles.inputsBlock}>
              <Text style={styles.fieldLabel}>Account Type</Text>
              <View style={styles.chipRow}>
                {(['Individuals', 'Retail', 'Corporates', 'API Users'] as const).map((type) => (
                  <TouchableOpacity
                    key={type}
                    onPress={() => vm.setAccountType(type)}
                    style={[styles.chip, vm.accountType === type && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, vm.accountType === type && styles.chipTextActive]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Input
                label="Account Name (Full Name / Business)"
                placeholder="e.g. Brian Lupao"
                value={vm.signUpName}
                onChangeText={vm.setSignUpName}
              />

              <Input
                label="National ID"
                placeholder="e.g. 63-2019482-F-42"
                value={vm.nationalId}
                onChangeText={vm.setNationalId}
                autoCapitalize="characters"
              />

              <Input
                label="Mobile Phone Number"
                placeholder="e.g. 0784529134"
                value={vm.signUpPhone}
                onChangeText={vm.setSignUpPhone}
                keyboardType="phone-pad"
              />

              <Input
                label="Email Address"
                placeholder="e.g. lupaobrian98@gmail.com"
                value={vm.signUpEmail}
                onChangeText={vm.setSignUpEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Text style={styles.fieldLabel}>Referred By</Text>
              <View style={styles.chipRow}>
                {['CSZ Hackathon', 'Friend', 'Social Media', 'Search'].map((refOpt) => (
                  <TouchableOpacity
                    key={refOpt}
                    onPress={() => vm.setReferredBy(refOpt)}
                    style={[styles.chip, vm.referredBy === refOpt && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, vm.referredBy === refOpt && styles.chipTextActive]}>
                      {refOpt}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.pinRow}>
                <View style={styles.pinCol}>
                  <Input
                    label="4-Digit PIN"
                    placeholder="••••"
                    value={vm.signUpPin}
                    onChangeText={vm.setSignUpPin}
                    keyboardType="numeric"
                    maxLength={4}
                    isPassword
                  />
                </View>
                <View style={styles.pinCol}>
                  <Input
                    label="Confirm PIN"
                    placeholder="••••"
                    value={vm.signUpConfirmPin}
                    onChangeText={vm.setSignUpConfirmPin}
                    keyboardType="numeric"
                    maxLength={4}
                    isPassword
                  />
                </View>
              </View>

              <Input
                label="Human Verification (Anti-Bot Check): What is 4 + 3?"
                placeholder="Enter 7"
                value={vm.captchaInput}
                onChangeText={vm.setCaptchaInput}
                keyboardType="numeric"
              />

              <TouchableOpacity style={styles.termsRow} onPress={vm.toggleTerms}>
                <Text style={styles.termsText}>
                  {vm.termsAccepted ? '☑' : '☐'} I accept the HOT Recharge Terms & Privacy Policy
                </Text>
              </TouchableOpacity>

              {vm.signUpError ? <Text style={styles.globalError}>{vm.signUpError}</Text> : null}

              <Button
                variant="primary"
                size="lg"
                loading={vm.signUpLoading}
                onPress={vm.handleSignUp}
                fullWidth
              >
                Create Account
              </Button>

              <TouchableOpacity style={styles.switchLink} onPress={() => vm.setActiveTab('signin')}>
                <Text style={styles.switchText}>
                  Already have an account?{' '}
                  <Text style={{ color: Tokens.colors.primary, fontWeight: '700' }}>Sign In</Text>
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
      <Container>
        {/* Top Mobile Bar — Safely Padded Below Status Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backLink} onPress={() => navigation.navigate('Landing')}>
            <Text style={styles.backLinkText}>← Home</Text>
          </TouchableOpacity>
          {!isWide && (
            <View style={styles.mobileBrandCompact}>
              <Text style={styles.mobileBrandText}>
                ⚡ HOT<Text style={{ color: '#FFF' }}>recharge</Text>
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Tokens.colors.canvas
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
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Tokens.radii.sm,
    backgroundColor: Tokens.colors.surface,
    borderWidth: 1,
    borderColor: Tokens.colors.surfaceBorder
  },
  backLinkText: {
    color: Tokens.colors.textSecondary,
    fontSize: Tokens.typography.caption.fontSize,
    fontWeight: '700'
  },
  mobileBrandCompact: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(229, 25, 55, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(229, 25, 55, 0.35)'
  },
  mobileBrandText: {
    color: Tokens.colors.primary,
    fontSize: 13,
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
    backgroundColor: '#091322',
    borderRadius: Tokens.radii.lg,
    borderWidth: 1,
    borderColor: Tokens.colors.surfaceBorderStrong,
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
    backgroundColor: Tokens.colors.primary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  brandIcon: {
    fontSize: 17
  },
  brandTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: Tokens.colors.primary,
    letterSpacing: 0.4
  },
  panelHeading: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
    color: Tokens.colors.textPrimary,
    marginBottom: Tokens.spacing.xs
  },
  panelSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: Tokens.colors.textSecondary,
    marginBottom: Tokens.spacing.md
  },
  featureList: {
    gap: Tokens.spacing.sm
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: Tokens.radii.md,
    padding: Tokens.spacing.sm,
    borderWidth: 1,
    borderColor: Tokens.colors.surfaceBorder
  },
  featureEmoji: {
    fontSize: 18
  },
  featureText: {
    flex: 1
  },
  featureTitle: {
    color: Tokens.colors.textPrimary,
    fontSize: 13,
    fontWeight: '700'
  },
  featureDesc: {
    color: Tokens.colors.textSecondary,
    fontSize: 11,
    marginTop: 2
  },
  panelFooter: {
    marginTop: Tokens.spacing.md,
    paddingTop: Tokens.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Tokens.colors.surfaceBorder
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
  pinCol: {
    flex: 1
  },
  globalError: {
    color: Tokens.colors.alertRed,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: Tokens.spacing.sm
  },
  switchLink: {
    alignItems: 'center',
    paddingVertical: Tokens.spacing.sm,
    marginTop: Tokens.spacing.xs
  },
  switchText: {
    color: Tokens.colors.textSecondary,
    fontSize: Tokens.typography.caption.fontSize
  },
  fieldLabel: {
    color: Tokens.colors.textSecondary,
    fontSize: 12,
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Tokens.colors.surface,
    borderWidth: 1,
    borderColor: Tokens.colors.surfaceBorder
  },
  chipActive: {
    backgroundColor: 'rgba(229, 25, 55, 0.16)',
    borderColor: Tokens.colors.primary
  },
  chipText: {
    color: Tokens.colors.textSecondary,
    fontSize: 11,
    fontWeight: '600'
  },
  chipTextActive: {
    color: '#FFF',
    fontWeight: '800'
  },
  termsRow: {
    paddingVertical: 8
  },
  termsText: {
    color: Tokens.colors.textSecondary,
    fontSize: 12,
    fontWeight: '600'
  }
});
