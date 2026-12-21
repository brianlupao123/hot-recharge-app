export type Problems<T extends string> = Partial<Record<T, string>>;

export function problemFor<T extends string>(problems: Problems<T>, field: T) {
  return problems[field];
}

export function withoutProblems<T extends string>(problems: Problems<T>, field: T) {
  const next = { ...problems };
  delete next[field];
  return next;
}

const pinFormat = /^\d{4,12}$/;
const mobile = /^(?:0|\+263)7\d{8}$/;
const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSignIn(form: { identifier: string; pin: string }) {
  const issues: Problems<'identifier' | 'pin'> = {};
  if (!mobile.test(form.identifier.trim()) && !email.test(form.identifier.trim())) issues.identifier = 'Enter a mobile number or email address.';
  if (!pinFormat.test(form.pin)) issues.pin = 'Enter a PIN of 4 to 12 digits.';
  return issues;
}

export function validateSignUp(form: {
  name: string; nationalId: string; phone: string; email: string; pin: string; confirmation: string;
  captcha: string; terms: boolean; accountType: string;
}) {
  const issues: Problems<keyof typeof form> = {};
  if (!form.name.trim() || form.name.trim().length > 150) issues.name = 'Enter your account name.';
  if (!/^\d{2}-\d{5,8}-[A-Z]-\d{2}$/i.test(form.nationalId.trim())) issues.nationalId = 'Use two digits, five to eight digits, one letter and two digits separated by hyphens.';
  if (!mobile.test(form.phone.trim())) issues.phone = 'Enter a Zimbabwean mobile number starting with 07 or +2637.';
  if (!email.test(form.email.trim())) issues.email = 'Enter a valid email address.';
  if (!pinFormat.test(form.pin)) issues.pin = 'Choose a PIN of 4 to 12 digits.';
  if (!form.confirmation || form.pin !== form.confirmation) issues.confirmation = 'Enter the same PIN again.';
  if (form.captcha.trim() !== '7') issues.captcha = 'Enter the answer to 4 + 3.';
  if (!form.terms) issues.terms = 'Accept the Terms & Privacy Policy to continue.';
  if (!['Individuals', 'Retail', 'Corporates', 'API Users'].includes(form.accountType)) issues.accountType = 'Select an account type.';
  return issues;
}
