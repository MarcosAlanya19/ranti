import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useBranchName, useRoleLabel } from '@/features/auth/hooks';
import { emailChangeSchema, passwordChangeSchema, profileNameSchema } from '@/features/profile/domain';
import type {
  EmailChangeFormValues,
  PasswordChangeFormValues,
  ProfileNameFormValues,
} from '@/features/profile/domain';
import { useProfileSettings } from '@/features/profile/hooks';
import { Form, PasswordField, TextField } from '@/shared/components/form';
import { Modal } from '@/shared/components/Modal';
import { PageLayout } from '@/shared/components/PageLayout';
import { Skeleton } from '@/shared/components/Skeleton';
import { Button, Text } from '@/shared/components/ui';

const EMPTY_EMAIL_VALUES: EmailChangeFormValues = { email: '' };
const EMPTY_PASSWORD_VALUES: PasswordChangeFormValues = { password: '', confirmPassword: '' };

export function ProfilePage() {
  const {
    profile,
    email,
    saveName,
    isSavingName,
    requestEmailChange,
    isChangingEmail,
    updatePassword,
    isChangingPassword,
  } = useProfileSettings();
  const branchName = useBranchName(profile?.branchUuid);
  const roleLabel = useRoleLabel(profile?.role);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const nameForm = useForm<ProfileNameFormValues>({
    resolver: zodResolver(profileNameSchema),
    mode: 'onTouched',
    defaultValues: { fullName: profile?.fullName ?? '' },
  });
  const emailForm = useForm<EmailChangeFormValues>({
    resolver: zodResolver(emailChangeSchema),
    mode: 'onTouched',
    defaultValues: EMPTY_EMAIL_VALUES,
  });
  const passwordForm = useForm<PasswordChangeFormValues>({
    resolver: zodResolver(passwordChangeSchema),
    mode: 'onTouched',
    defaultValues: EMPTY_PASSWORD_VALUES,
  });

  // profile is only null for an instant right after sign-in — RequireAuth
  // already gates every route on it being loaded.
  if (!profile) {
    return (
      <PageLayout title="Mi perfil">
        <Skeleton lines={4} className="h-10 w-full" />
      </PageLayout>
    );
  }

  async function handleNameSubmit(values: ProfileNameFormValues) {
    await saveName(values.fullName);
  }

  function closeEmailModal() {
    setIsEmailModalOpen(false);
    emailForm.reset(EMPTY_EMAIL_VALUES);
  }

  async function handleEmailSubmit(values: EmailChangeFormValues) {
    const result = await requestEmailChange(values.email);
    if (result.ok && result.value) closeEmailModal();
  }

  function closePasswordModal() {
    setIsPasswordModalOpen(false);
    passwordForm.reset(EMPTY_PASSWORD_VALUES);
  }

  async function handlePasswordSubmit(values: PasswordChangeFormValues) {
    const result = await updatePassword(values.password);
    if (result.ok && result.value) closePasswordModal();
  }

  return (
    <PageLayout title="Mi perfil" description="Gestioná tus datos de acceso y tu información personal.">
      <div className="flex flex-col gap-6">
        <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
          <Text as="h2" variant="subheading">
            Datos personales
          </Text>
          <Form
            form={nameForm}
            onSubmit={handleNameSubmit}
            className="mt-4 flex flex-col gap-4 sm:max-w-sm"
          >
            <TextField name="fullName" label="Nombre completo" autoComplete="name" />
            <Button
              type="submit"
              disabled={!nameForm.formState.isValid}
              isLoading={isSavingName}
              className="self-start"
            >
              Guardar cambios
            </Button>
          </Form>

          <div className="mt-5 flex flex-wrap gap-8 border-t border-border pt-4">
            <div>
              <Text as="span" variant="label">
                Rol
              </Text>
              <Text as="p" variant="body">
                {roleLabel}
              </Text>
            </div>
            <div>
              <Text as="span" variant="label">
                Sede
              </Text>
              {branchName ? (
                <Text as="p" variant="body">
                  {branchName}
                </Text>
              ) : (
                <Skeleton className="mt-1 h-5 w-32" />
              )}
            </div>
          </div>
          <Text as="p" variant="label" className="mt-2 text-text-2">
            Solo un administrador puede cambiar estos datos.
          </Text>
        </section>

        <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Text as="h2" variant="subheading">
                Correo electrónico
              </Text>
              {email ? (
                <Text as="p" variant="body" className="text-text-2">
                  {email}
                </Text>
              ) : (
                <Skeleton className="mt-1 h-5 w-48" />
              )}
            </div>
            <Button variant="secondary" onClick={() => setIsEmailModalOpen(true)}>
              Cambiar correo
            </Button>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Text as="h2" variant="subheading">
              Contraseña
            </Text>
            <Button variant="secondary" onClick={() => setIsPasswordModalOpen(true)}>
              Cambiar contraseña
            </Button>
          </div>
        </section>
      </div>

      <Modal open={isEmailModalOpen} onClose={closeEmailModal} title="Cambiar correo" size="sm">
        <Form form={emailForm} onSubmit={handleEmailSubmit} className="flex flex-col gap-4">
          <TextField
            name="email"
            label="Nuevo correo electrónico"
            type="email"
            autoComplete="email"
          />
          <Text as="p" variant="label" className="text-text-2">
            Te enviaremos un enlace de confirmación al nuevo correo — el cambio se aplica recién
            cuando lo confirmes. Requiere conexión a internet.
          </Text>
          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={!emailForm.formState.isValid}
              isLoading={isChangingEmail}
            >
              Enviar enlace de confirmación
            </Button>
            <Button type="button" variant="secondary" onClick={closeEmailModal}>
              Cancelar
            </Button>
          </div>
        </Form>
      </Modal>

      <Modal
        open={isPasswordModalOpen}
        onClose={closePasswordModal}
        title="Cambiar contraseña"
        size="sm"
      >
        <Form form={passwordForm} onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
          <PasswordField name="password" label="Nueva contraseña" autoComplete="new-password" />
          <PasswordField
            name="confirmPassword"
            label="Confirmar contraseña"
            autoComplete="new-password"
          />
          <Text as="p" variant="label" className="text-text-2">
            Requiere conexión a internet.
          </Text>
          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={!passwordForm.formState.isValid}
              isLoading={isChangingPassword}
            >
              Guardar contraseña
            </Button>
            <Button type="button" variant="secondary" onClick={closePasswordModal}>
              Cancelar
            </Button>
          </div>
        </Form>
      </Modal>
    </PageLayout>
  );
}
