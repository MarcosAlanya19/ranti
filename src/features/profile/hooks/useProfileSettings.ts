import { useEffect, useState } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import * as repository from '../repository';

// Session email is external-system state (Supabase Auth), not derived from
// props/state — the one sanctioned useEffect case, same shape as
// AuthProvider's initial-session load.
export function useSessionEmail(): string | null {
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void repository.getSessionEmail().then((sessionEmail) => {
      if (!cancelled) setEmail(sessionEmail);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return email;
}

export function useProfileSettings() {
  const { profile, refreshProfile } = useAuth();
  const email = useSessionEmail();

  // Returns whether the mutation succeeded so the caller can decide whether
  // to close its Modal — a failure keeps the form open for retry, its error
  // already surfaced through notify.error below.
  async function saveFullName(fullName: string): Promise<boolean> {
    if (!profile) return false;
    await repository.updateFullName(profile.uuid, fullName);
    await refreshProfile();
    notify.success('Nombre actualizado.');
    return true;
  }

  async function changeEmail(newEmail: string): Promise<boolean> {
    try {
      await repository.updateEmail(newEmail);
      notify.success(
        `Te enviamos un enlace de confirmación a ${newEmail}. El cambio se aplica cuando lo confirmes.`,
      );
      return true;
    } catch {
      notify.error('No se pudo cambiar el correo. Revisá tu conexión e intentá de nuevo.');
      return false;
    }
  }

  async function changePassword(newPassword: string): Promise<boolean> {
    try {
      await repository.updatePassword(newPassword);
      notify.success('Contraseña actualizada.');
      return true;
    } catch {
      notify.error('No se pudo cambiar la contraseña. Revisá tu conexión e intentá de nuevo.');
      return false;
    }
  }

  const { execute: saveName, isLoading: isSavingName } = useAsyncAction(saveFullName);
  const { execute: requestEmailChange, isLoading: isChangingEmail } = useAsyncAction(changeEmail);
  const { execute: updatePassword, isLoading: isChangingPassword } = useAsyncAction(changePassword);

  return {
    profile,
    email,
    saveName,
    isSavingName,
    requestEmailChange,
    isChangingEmail,
    updatePassword,
    isChangingPassword,
  };
}
