import { useState } from 'react';
import { Alert } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { AuthService } from '../services/auth';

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
  const [accountType, setAccountType] = useState<AccountCategory>('API Users');
  const [signUpName, setSignUpName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [signUpPhone, setSignUpPhone] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [referredBy, setReferredBy] = useState('CSZ Hackathon');
  const [signUpPin, setSignUpPin] = useState('');
  const [signUpConfirmPin, setSignUpConfirmPin] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [signUpLoading, setSignUpLoading] = useState(false);
  const [signUpError, setSignUpError] = useState('');

  const handleSignIn = async () => {
    setSignInError('');
    if (!signInIdentifier.trim() || signInIdentifier.trim().length < 6) {
      setSignInError('Please enter a valid phone number or email address.');
      return;
    }
    if (!signInPin || signInPin.length < 4) {
      setSignInError('Please enter your 4-digit security PIN.');
      return;
    }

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
    if (!signUpName.trim()) {
      setSignUpError('Full name / Account Name is required.');
      return;
    }
    if (!nationalId.trim() || nationalId.trim().length < 6) {
      setSignUpError('National ID is required per HOT Recharge regulatory onboarding.');
      return;
    }
    if (!signUpPhone.trim() || signUpPhone.trim().length < 8) {
      setSignUpError('Valid mobile phone number is required (e.g. 0784529134).');
      return;
    }
    if (!signUpEmail.trim() || !signUpEmail.includes('@')) {
      setSignUpError('Valid email address is required.');
      return;
    }
    if (!signUpPin || signUpPin.length < 4) {
      setSignUpError('Please choose a 4-digit security PIN.');
      return;
    }
    if (signUpPin !== signUpConfirmPin) {
      setSignUpError('PINs do not match. Please re-enter.');
      return;
    }
    if (captchaInput.trim() !== '7') {
      setSignUpError('Anti-bot verification failed: please answer 4 + 3 correctly.');
      return;
    }
    if (!termsAccepted) {
      setSignUpError('Please accept the HOT Recharge Terms & Conditions.');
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
      const session = await AuthService.getSession();
      if (session.user) {
        onAuthenticated?.();
      } else {
        Alert.alert('Biometric Login', 'Please sign in with your PIN first to register biometrics.');
      }
    } catch {
      Alert.alert('Biometric Login', 'Please sign in with your PIN first.');
    }
  };

  return {
    activeTab,
    setActiveTab,
    signInIdentifier,
    setSignInIdentifier,
    signInPin,
    setSignInPin: (t: string) => setSignInPin(t.replace(/[^0-9]/g, '')),
    signInLoading,
    signInError,
    accountType,
    setAccountType,
    signUpName,
    setSignUpName,
    nationalId,
    setNationalId,
    signUpPhone,
    setSignUpPhone,
    signUpEmail,
    setSignUpEmail,
    referredBy,
    setReferredBy,
    signUpPin,
    setSignUpPin: (t: string) => setSignUpPin(t.replace(/[^0-9]/g, '')),
    signUpConfirmPin,
    setSignUpConfirmPin: (t: string) => setSignUpConfirmPin(t.replace(/[^0-9]/g, '')),
    captchaInput,
    setCaptchaInput,
    termsAccepted,
    toggleTerms: () => setTermsAccepted((v) => !v),
    signUpLoading,
    signUpError,
    handleSignIn,
    handleSignUp,
    handleBiometricUnlock
  };
}
