import { HttpError } from '../../middleware/errorHandler';

const accountTypes = ['Individuals', 'Retail', 'Corporates', 'API Users'];

export function registrationSchema(value: unknown) {
  const body = value as Record<string, unknown> | undefined;
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const phone = typeof body?.phone === 'string' ? body.phone.trim().replace(/^\+263/, '0') : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const pin = typeof body?.pin === 'string' ? body.pin : '';
  const accountType = typeof body?.accountType === 'string' ? body.accountType : '';
  const nationalId = typeof body?.nationalId === 'string' ? body.nationalId.trim().toUpperCase() : '';
  if (!name || name.length > 150 || !/^07\d{8}$/.test(phone) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || email.length > 254 || !/^\d{4,12}$/.test(pin) || !accountTypes.includes(accountType)
      || !/^\d{2}-\d{5,8}-[A-Z]-\d{2}$/.test(nationalId)) {
    throw new HttpError(400, 'Provide a name, valid national ID, mobile number, email, account type, and PIN.');
  }
  if (body?.termsAccepted !== true) throw new HttpError(400, 'Please accept the HOT Recharge Terms & Conditions.');
  if (typeof body.captchaAnswer !== 'string' || body.captchaAnswer.trim() !== '7') {
    throw new HttpError(403, 'Anti-bot verification failed.');
  }
  return { name, phone, email, pin, accountType, nationalId };
}

export function loginSchema(value: unknown) {
  const body = value as Record<string, unknown> | undefined;
  if (typeof body?.identifier !== 'string' || !body.identifier.trim() || body.identifier.length > 254
      || typeof body?.pin !== 'string' || !/^\d{4,12}$/.test(body.pin)) {
    throw new HttpError(400, 'Identifier (phone/email) and PIN are required.');
  }
  return { identifier: body.identifier.trim().replace(/^\+263(?=\d+$)/, '0'), pin: body.pin };
}
