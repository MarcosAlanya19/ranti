import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { Form, TextField, PasswordField } from '@/shared/components/form';
import { Button, Text } from '@/shared/components/ui';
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
      notify.error('Credenciales incorrectas. Verifica tu correo y contraseña.');
    }
  }, [error]);

  function onSubmit(values: LoginFormValues) {
    void doSignIn(values.email, values.password);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="flex w-full max-w-sm flex-col gap-6 rounded-lg bg-white p-8 shadow">
        <Text as="h1" variant="heading" className="text-center">
          Iniciar sesión
        </Text>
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
