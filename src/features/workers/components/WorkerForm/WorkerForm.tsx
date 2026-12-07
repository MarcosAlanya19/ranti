import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { ROLE_LABELS } from '@/features/workers/constants';
import { newWorkerSchema, workerSchema } from '@/features/workers/domain';
import type { NewWorkerValues } from '@/features/workers/domain';
import type { Branch, Worker } from '@/features/workers/repository';
import { Form, PasswordField, SelectField, TextField } from '@/shared/components/form';
import { Button, Text } from '@/shared/components/ui';
import { ROLES } from '@/shared/constants';

interface WorkerFormProps {
  // Null when creating. Remounted by the page (`key`) for each worker.
  worker: Worker | null;
  isSelf: boolean;
  branches: Branch[];
  onSubmit: (values: NewWorkerValues) => void;
  isLoading: boolean;
  errorMessage?: string;
}

export function WorkerForm({ worker, isSelf, branches, onSubmit, isLoading, errorMessage }: WorkerFormProps) {
  const form = useForm<NewWorkerValues>({
    // Email and password are only asked when creating: editing validates the rest and
    // leaves both as the empty strings below, which the page ignores.
    resolver: zodResolver(worker ? workerSchema.loose() : newWorkerSchema) as never,
    mode: 'onTouched',
    defaultValues: {
      fullName: worker?.fullName ?? '',
      email: '',
      password: '',
      role: worker?.role ?? ROLES.Seller,
      branchUuids: worker?.branchUuids ?? (branches.length === 1 ? [branches[0].uuid] : []),
    },
  });

  return (
    <Form form={form} onSubmit={onSubmit} className="flex flex-col gap-4">
      <TextField name="fullName" label="Nombre y apellido" />
      {!worker && (
        <>
          <TextField name="email" label="Correo electrónico" type="email" autoComplete="off" />
          <PasswordField name="password" label="Contraseña temporal" autoComplete="new-password" />
        </>
      )}
      {isSelf ? (
        <Text as="p" variant="label">
          Rol: {ROLE_LABELS[ROLES.Admin]}. No puedes quitarte tu propio rol.
        </Text>
      ) : (
        <SelectField
          name="role"
          label="Rol"
          options={Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))}
          helperText="El administrador también gestiona productos, ajustes, reportes y trabajadores."
        />
      )}
      <Controller
        control={form.control}
        name="branchUuids"
        render={({ field, fieldState }) => (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium text-text-2">Sedes donde trabaja</legend>
            {branches.map((branch) => (
              <label key={branch.uuid} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={field.value.includes(branch.uuid)}
                  onChange={(event) =>
                    field.onChange(
                      event.target.checked
                        ? [...field.value, branch.uuid]
                        : field.value.filter((uuid) => uuid !== branch.uuid),
                    )
                  }
                  onBlur={field.onBlur}
                />
                {branch.name}
              </label>
            ))}
            {fieldState.error && (
              <Text variant="error" role="alert">
                {fieldState.error.message}
              </Text>
            )}
          </fieldset>
        )}
      />
      {errorMessage && (
        <Text variant="error" role="alert">
          {errorMessage}
        </Text>
      )}
      <Button type="submit" disabled={!form.formState.isValid} isLoading={isLoading}>
        {worker ? 'Guardar cambios' : 'Crear trabajador'}
      </Button>
    </Form>
  );
}
