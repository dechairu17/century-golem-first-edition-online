import type { AuthChangeEvent, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';

export type ProtectedTab = 'host' | 'join';

export function isProtectedTab(tab: string): tab is ProtectedTab {
  return tab === 'host' || tab === 'join';
}

export function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Email atau password salah.';
  if (m.includes('email not confirmed')) {
    return 'Email belum dikonfirmasi. Cek kotak masuk atau folder Spam kamu.';
  }
  if (m.includes('user already registered') || m.includes('already been registered')) {
    return 'Email ini sudah terdaftar. Silakan masuk.';
  }
  if (m.includes('password should be at least')) {
    return 'Password minimal 6 karakter.';
  }
  if (m.includes('unable to validate email') || m.includes('invalid email')) {
    return 'Format email tidak valid.';
  }
  if (m.includes('rate limit') || m.includes('too many requests')) {
    return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  }
  return message;
}

export function getDisplayNameFromUser(user: User): string {
  // Display label ONLY — never use user_metadata for authorization!
  const metaName =
    typeof user.user_metadata?.display_name === 'string'
      ? user.user_metadata.display_name.trim()
      : '';
  if (metaName) return metaName.slice(0, 18);
  const emailPrefix = user.email?.split('@')[0]?.trim() || 'Pemain';
  return emailPrefix.slice(0, 18);
}

export interface AuthSnapshot {
  user: User | null;
  loading: boolean;
  isRecovery: boolean;
}

export class AuthService {
  public user: User | null = null;
  public loading = true;
  public isRecovery = false;
  private unsubscribe: (() => void) | null = null;
  private onChange: (snapshot: AuthSnapshot) => void;

  constructor(onChange: (snapshot: AuthSnapshot) => void) {
    this.onChange = onChange;
  }

  public async init() {
    const supabase = getSupabaseClient();
    if (!supabase) {
      this.user = null;
      this.loading = false;
      this.emit();
      return;
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        this.isRecovery = true;
      }
      if (event === 'SIGNED_OUT') {
        this.user = null;
        this.isRecovery = false;
      } else if (session?.user) {
        // Optimistic update for responsive UI; route guards call verifyUser() (getUser).
        this.user = session.user;
      }
      this.loading = false;
      this.emit();
    });

    this.unsubscribe = () => sub.subscription.unsubscribe();

    // Verify existing session with Supabase Auth server on load.
    await this.verifyUser();
    this.loading = false;
    this.emit();
  }

  /**
   * Server-verified session check via supabase.auth.getUser().
   * Always prefer this over trusting raw getSession() for protected route guards.
   */
  public async verifyUser(): Promise<User | null> {
    const supabase = getSupabaseClient();
    if (!supabase) {
      this.user = null;
      return null;
    }
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      this.user = null;
      this.emit();
      return null;
    }
    this.user = data.user;
    this.emit();
    return data.user;
  }

  public async signUp(
    email: string,
    password: string,
    displayName: string,
  ): Promise<{ ok: true; needsConfirmation: boolean } | { ok: false; error: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { ok: false, error: 'Supabase belum dikonfigurasi.' };

    const cleanName = displayName.trim().slice(0, 18);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: cleanName ? { display_name: cleanName } : undefined,
        emailRedirectTo: `${window.location.origin}/#online/host`,
      },
    });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    if (data.user && data.session) {
      this.user = data.user;
      this.emit();
      return { ok: true, needsConfirmation: false };
    }
    return { ok: true, needsConfirmation: true };
  }

  public async signIn(
    email: string,
    password: string,
  ): Promise<{ ok: true; user: User } | { ok: false; error: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { ok: false, error: 'Supabase belum dikonfigurasi.' };

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    this.user = data.user;
    this.emit();
    return { ok: true, user: data.user };
  }

  public async resendConfirmation(email: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { ok: false, error: 'Supabase belum dikonfigurasi.' };

    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/#online/host`,
      },
    });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    return { ok: true };
  }

  public async resetPassword(email: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { ok: false, error: 'Supabase belum dikonfigurasi.' };

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/#reset-password`,
    });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    return { ok: true };
  }

  public async updatePassword(newPassword: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const supabase = getSupabaseClient();
    if (!supabase) return { ok: false, error: 'Supabase belum dikonfigurasi.' };

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error: translateAuthError(error.message) };
    this.isRecovery = false;
    this.emit();
    return { ok: true };
  }

  public async signOut(): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    this.user = null;
    this.isRecovery = false;
    this.emit();
  }

  public isConfigured(): boolean {
    return isSupabaseConfigured();
  }

  public destroy() {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  private emit() {
    this.onChange({
      user: this.user,
      loading: this.loading,
      isRecovery: this.isRecovery,
    });
  }
}
