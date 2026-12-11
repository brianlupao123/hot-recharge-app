import type { UserSession, RegistrationDetails, Session } from '../entities/session';

export interface IAuthRepository {
  getSession(): Promise<Session>;
  login(identifier: string, pin: string): Promise<UserSession>;
  register(name: string, phone: string, email: string, pin: string, details?: RegistrationDetails): Promise<UserSession>;
  unlockBiometrically(): Promise<UserSession>;
  logout(): Promise<void>;
}
