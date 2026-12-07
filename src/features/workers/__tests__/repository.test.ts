import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorker, updateWorker } from '../repository';

const invoke = vi.fn();
const rpc = vi.fn();
vi.mock('@/lib/supabase', () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => invoke(...args) as unknown },
    rpc: (...args: unknown[]) => rpc(...args) as unknown,
  },
}));

const VALUES = { fullName: 'Ana', role: 'seller' as const, branchUuids: ['b1'] };
const ACCOUNT = { ...VALUES, email: 'ana@botica.pe', password: '12345678' };

function failWith(status: number, body: string) {
  invoke.mockResolvedValue({ data: null, error: { context: new Response(body, { status }) } });
}

describe('workers repository', () => {
  beforeEach(() => {
    invoke.mockReset();
    rpc.mockReset();
  });

  it('shows the reason the function gives', async () => {
    failWith(409, JSON.stringify({ error: 'Ya existe una cuenta con ese correo.' }));
    await expect(createWorker(ACCOUNT)).rejects.toThrow('Ya existe una cuenta con ese correo.');
  });

  it('says the function is missing when it was never deployed', async () => {
    failWith(404, JSON.stringify({ code: 'NOT_FOUND' }));
    await expect(createWorker(ACCOUNT)).rejects.toThrow('Falta desplegar la función «workers»');
  });

  it('explains a connection failure', async () => {
    invoke.mockResolvedValue({ data: null, error: { context: new TypeError('Failed to fetch') } });
    await expect(createWorker(ACCOUNT)).rejects.toThrow('Revisa tu internet');
  });

  it('edits through the database and hides technical errors', async () => {
    rpc.mockResolvedValue({ error: null });
    await updateWorker('u1', VALUES);
    expect(rpc).toHaveBeenCalledWith('save_worker', {
      p_uuid: 'u1',
      p_full_name: 'Ana',
      p_role: 'seller',
      p_branches: ['b1'],
    });

    rpc.mockResolvedValue({ error: { code: 'P0001', message: 'Asigna al menos una sede.' } });
    await expect(updateWorker('u1', VALUES)).rejects.toThrow('Asigna al menos una sede.');
    rpc.mockResolvedValue({ error: { code: '42P01', message: 'relation "x" does not exist' } });
    await expect(updateWorker('u1', VALUES)).rejects.toThrow('No se pudo completar la operación');
  });
});
