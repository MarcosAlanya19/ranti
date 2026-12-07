import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { passwordSchema } from '@/features/workers/domain';
import type { PasswordValues } from '@/features/workers/domain';
import { Form, PasswordField } from '@/shared/components/form';
import { Button, Text } from '@/shared/components/ui';

interface PasswordFormProps {
  onSubmit: (password: string) => void;
  isLoading: boolean;
  errorMessage?: string;
}

export function PasswordForm({ onSubmit, isLoading, errorMessage }: PasswordFormProps) {
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    mode: 'onTouched',
    defaultValues: { password: '' },
  });

  return (
    <Form form={form} onSubmit={({ password }) => onSubmit(password)} className="flex flex-col gap-4">
      <PasswordField name="password" label="Contraseña nueva" autoComplete="new-password" />
      <Text variant="body" className="text-text-2">
        Entrégasela en persona. Puede cambiarla después en «Mi perfil».
      </Text>
      {errorMessage && (
        <Text variant="error" role="alert">
          {errorMessage}
        </Text>
      )}
      <Button type="submit" disabled={!form.formState.isValid} isLoading={isLoading}>
        Cambiar contraseña
      </Button>
    </Form>
  );
}
