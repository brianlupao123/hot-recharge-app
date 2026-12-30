import { problemFor, withoutProblems, validateSignIn, validateSignUp } from '../domain/validation/authFormModel';
import { useState } from 'react';
import { NEUTRAL } from '../copy/plainWords';
import { Alert, Platform } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { AuthService } from '../data/repositories/authRepository';

export type AccountCategory = 'Individuals' | 'Retail' | 'Corporates' | 'API Users';

export type SignUpStep = 1 | 2 | 3;
export const SIGN_UP_STEP_TITLES: Record<SignUpStep, string> = { 1: 'About you', 2: 'Secure your account', 3: 'Review and create' };

/** Which form fields belong to which step, so a step only shows its own problems. */
const STEP_FIELDS: Record<SignUpStep, string[]> = {
  1: ['accountType', 'name', 'nationalId', 'phone', 'email'],
  2: ['pin', 'confirmation', 'captcha'],
  3: ['terms']
};

/**
 * MVVM ViewModel for Authentication & Onboarding (Login + hot.co.zw/register parity)
 */
export function useAuthViewModel(initialTab?: string, onAuthenticated?: () => void) {
  const { login, register, sessionExpiredNotice, dismissSessionExpiredNotice } = useAuth();

  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>(
    initialTab === 'signup' ? 'signup' : 'signin'
  );

  // Sign In Form State
  const [signInIdentifier, setSignInIdentifier] = useState('');
  const [signInPin, setSignInPin] = useState('');
  const [signInLoading, setSignInLoading] = useState(false);
  const [signInError, setSignInError] = useState('');

  // Sign Up Form State (Aligned 1:1 with https://www.hot.co.zw/register)
  const [accountType, setAccountType] = useState<AccountCategory>('Individuals');
  const [signUpName, setSignUpName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [signUpPhone, setSignUpPhone] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [referredBy, setReferredBy] = useState('CSZ Hackathon');
  const [signUpPin, setSignUpPin] = useState('');
  const [signUpConfirmPin, setSignUpConfirmPin] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [signUpLoading, setSignUpLoading] = useState(false);
  const [signUpError, setSignUpError] = useState('');

  const [signInProblems, setSignInProblems] = useState<ReturnType<typeof validateSignIn>>({});
  const [signUpProblems, setSignUpProblems] = useState<ReturnType<typeof validateSignUp>>({});
  const [signUpStep, setSignUpStep] = useState<SignUpStep>(1);

  const currentSignUpProblems = () => validateSignUp({ name: signUpName, nationalId, phone: signUpPhone, email: signUpEmail,
    pin: signUpPin, confirmation: signUpConfirmPin, captcha: captchaInput, terms: termsAccepted, accountType });
  const pickFields = (all: Record<string, string | undefined>, fields: string[]) => {
    const picked: Record<string, string> = {};
    for (const key of fields) if (all[key]) picked[key] = all[key] as string;
    return picked as ReturnType<typeof validateSignUp>;
  };

  const nextSignUpStep = () => {
    setSignUpError('');
    const own = pickFields(currentSignUpProblems() as Record<string, string | undefined>, STEP_FIELDS[signUpStep]);
    setSignUpProblems(own);
    if (Object.keys(own).length) return;
    setSignUpStep(step => (step < 3 ? ((step + 1) as SignUpStep) : step));
  };
  const previousSignUpStep = () => {
    setSignUpError('');
    setSignUpProblems({});
    setSignUpStep(step => (step > 1 ? ((step - 1) as SignUpStep) : step));
  };

  const handleSignIn = async () => {
    setSignInError('');
    const problems = validateSignIn({ identifier: signInIdentifier, pin: signInPin });
    setSignInProblems(problems);
    if (Object.keys(problems).length) return;

    setSignInLoading(true);
    try {
      await login(signInIdentifier, signInPin);
      setSignInLoading(false);
      onAuthenticated?.();
    } catch (err: any) {
      setSignInLoading(false);
      setSignInError(err.message || 'Access denied. Please verify your credentials.');
    }
  };

  const handleSignUp = async () => {
    setSignUpError('');
    const problems = currentSignUpProblems();
    setSignUpProblems(problems);
    if (Object.keys(problems).length) {
      // Take the person back to the first step that needs attention.
      const first = ([1, 2, 3] as SignUpStep[]).find(step => STEP_FIELDS[step].some(key => (problems as Record<string, string | undefined>)[key]));
      if (first) setSignUpStep(first);
      return;
    }

    setSignUpLoading(true);
    try {
      const user = await register(signUpName, signUpPhone, signUpEmail, signUpPin, {
        accountType,
        nationalId: nationalId.trim(),
        referredBy,
        termsAccepted,
        captchaAnswer: captchaInput.trim()
      });
      setSignUpLoading(false);
      // On react-native-web Alert.alert is a no-op and never invokes button callbacks.
      if (Platform.OS === 'web') {
        onAuthenticated?.();
      } else {
        Alert.alert(
          'Account Verified',
          `Welcome to HOT Recharge, ${user.name}! Your ${accountType} account has been established.`,
          [{ text: 'Continue', onPress: () => onAuthenticated?.() }]
        );
      }
    } catch (err: any) {
      setSignUpLoading(false);
      setSignUpError(err.message || 'Could not complete registration.');
    }
  };

  const handleBiometricUnlock = async () => {
    try {
      await AuthService.unlockBiometrically();
      onAuthenticated?.();
    } catch (error) {
      setSignInError(error instanceof Error ? error.message : 'Biometric verification was not completed.');
    }
  };

  return {
    signInProblem: (field: keyof typeof signInProblems) => problemFor(signInProblems, field),
    signUpProblem: (field: keyof typeof signUpProblems) => problemFor(signUpProblems, field),
    activeTab,
    setActiveTab,
    signInIdentifier,
    setSignInIdentifier: (value: string) => { setSignInIdentifier(value); setSignInProblems(current => withoutProblems(current, 'identifier')); },
    signInPin,
    setSignInPin: (t: string) => { setSignInPin(t.replace(/[^0-9]/g, '')); setSignInProblems(current => withoutProblems(current, 'pin')); },
    signInLoading,
    signInError,
    accountType,
    setAccountType,
    signUpName,
    setSignUpName: (value: string) => { setSignUpName(value); setSignUpProblems(current => withoutProblems(current, 'name')); },
    nationalId,
    setNationalId: (value: string) => { setNationalId(value); setSignUpProblems(current => withoutProblems(current, 'nationalId')); },
    signUpPhone,
    setSignUpPhone: (value: string) => { setSignUpPhone(value); setSignUpProblems(current => withoutProblems(current, 'phone')); },
    signUpEmail,
    setSignUpEmail: (value: string) => { setSignUpEmail(value); setSignUpProblems(current => withoutProblems(current, 'email')); },
    referredBy,
    setReferredBy,
    signUpPin,
    setSignUpPin: (t: string) => { setSignUpPin(t.replace(/[^0-9]/g, '')); setSignUpProblems(current => withoutProblems(current, 'pin')); },
    signUpConfirmPin,
    setSignUpConfirmPin: (t: string) => { setSignUpConfirmPin(t.replace(/[^0-9]/g, '')); setSignUpProblems(current => withoutProblems(current, 'confirmation')); },
    captchaInput,
    setCaptchaInput: (value: string) => { setCaptchaInput(value); setSignUpProblems(current => withoutProblems(current, 'captcha')); },
    termsAccepted,
    toggleTerms: () => { setTermsAccepted(v => !v); setSignUpProblems(current => withoutProblems(current, 'terms')); },
    signUpLoading,
    signUpError,
    signUpStep,
    signUpStepTitle: SIGN_UP_STEP_TITLES[signUpStep],
    signUpStepCount: 3,
    nextSignUpStep,
    previousSignUpStep,
    signUpReview: [
      { label: 'Account type', value: accountType },
      { label: 'Name', value: signUpName.trim() || NEUTRAL },
      { label: 'National ID', value: nationalId.trim().toUpperCase() || NEUTRAL },
      { label: 'Mobile number', value: signUpPhone.trim() || NEUTRAL },
      { label: 'Email', value: signUpEmail.trim() || NEUTRAL },
      { label: 'Heard about us from', value: referredBy || NEUTRAL },
      { label: 'PIN', value: signUpPin ? '\u2022'.repeat(signUpPin.length) : NEUTRAL }
    ],
    handleSignIn,
    handleSignUp,
    handleBiometricUnlock,
    sessionExpiredNotice,
    dismissSessionExpiredNotice
  };
}
