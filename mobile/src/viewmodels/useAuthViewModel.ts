import { problemFor, withoutProblems, validateSignIn, validateSignUp } from '../domain/validation/authFormModel';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { AuthService } from '../data/repositories/authRepository';

export type AccountCategory = 'Individuals' | 'Retail' | 'Corporates' | 'API Users';

/**
 * MVVM ViewModel for Authentication & Onboarding (Login + hot.co.zw/register parity)
 */
export function useAuthViewModel(initialTab?: string, onAuthenticated?: () => void) {
  const { login, register } = useAuth();

  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>(
    initialTab === 'signup' ? 'signup' : 'signin'
  );

  // Sign In Form State
  const [signInIdentifier, setSignInIdentifier] = useState('0784529134');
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
    const problems = validateSignUp({ name: signUpName, nationalId, phone: signUpPhone, email: signUpEmail,
      pin: signUpPin, confirmation: signUpConfirmPin, captcha: captchaInput, terms: termsAccepted, accountType });
    setSignUpProblems(problems);
    if (Object.keys(problems).length) return;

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
      Alert.alert(
        'Account Verified',
        `Welcome to HOT Recharge, ${user.name}! Your ${accountType} account has been established.`,
        [{ text: 'Continue', onPress: () => onAuthenticated?.() }]
      );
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
    handleSignIn,
    handleSignUp,
    handleBiometricUnlock
  };
}
