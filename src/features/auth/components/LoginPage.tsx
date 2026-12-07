import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { BRANDING } from '@/shared/branding';
import { Form, TextField, PasswordField } from '@/shared/components/form';
import { Button, Logo, Text } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import { AUTH_STATUS } from '../constants';
import type { LoginFormValues } from '../domain';
import { loginSchema } from '../domain';
import { useAuth } from '../hooks';

export function LoginPage() {
  const { status, signIn } = useAuth();
  const navigate = useNavigate();
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
  });
  const {
    formState: { isValid },
  } = form;
  const { execute: doSignIn, isLoading, error } = useAsyncAction(signIn);

  useEffect(() => {
    if (status === AUTH_STATUS.Authenticated) {
      navigate(ROUTES.HOME, { replace: true });
    }
  }, [status, navigate]);

  useEffect(() => {
    if (error) {
      notify.error(
        /banned/i.test(error.message)
          ? 'Tu cuenta está desactivada. Habla con el administrador.'
          : 'Credenciales incorrectas. Verifica tu correo y contraseña.',
      );
    }
  }, [error]);

  function onSubmit(values: LoginFormValues) {
    void doSignIn(values.email, values.password);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-page">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-xl border border-border bg-surface p-8 shadow-md">
        <div className="flex flex-col items-center gap-2 text-primary-700">
          <Logo size={36} />
          <Text as="h1" variant="heading">
            {BRANDING.name}
          </Text>
          <Text as="p" variant="body" className="text-center text-text-2">
            {BRANDING.description}
          </Text>
        </div>
        <Form form={form} onSubmit={onSubmit} className="space-y-4">
          <TextField name="email" label="Correo electrónico" type="email" autoComplete="email" />
          <PasswordField name="password" label="Contraseña" autoComplete="current-password" />
          <Button type="submit" disabled={!isValid} isLoading={isLoading} fullWidth>
            {isLoading ? 'Ingresando…' : 'Ingresar'}
          </Button>
        </Form>
      </div>
    </div>
  );
}
