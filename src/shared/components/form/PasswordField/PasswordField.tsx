import { useState } from 'react';
import type { RegisterOptions } from 'react-hook-form';
import { Button } from '@/shared/components/ui';
import { TextField } from '../TextField';

interface PasswordFieldProps {
  name: string;
  label: string;
  autoComplete?: string;
  rules?: RegisterOptions;
}

function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <line x1="4" y1="4" x2="20" y2="20" />}
    </svg>
  );
}

export function PasswordField({
  name,
  label,
  autoComplete = 'current-password',
  rules,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      name={name}
      label={label}
      type={visible ? 'text' : 'password'}
      autoComplete={autoComplete}
      rules={rules}
      trailing={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        >
          <EyeIcon crossed={visible} />
        </Button>
      }
    />
  );
}
