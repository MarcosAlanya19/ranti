import { describe, expect, it } from 'vitest';
import { loginSchema } from '../domain/loginSchema';

describe('loginSchema', () => {
  it('parses a valid email and password', () => {
    const result = loginSchema.safeParse({
      email: 'ana.torres@farmacia.pe',
      password: 'secreta123',
    });

    expect(result.success).toBe(true);
  });

  it('rejects an invalid email format with the Spanish message', () => {
    const result = loginSchema.safeParse({
      email: 'not-an-email',
      password: 'secreta123',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Correo electrónico inválido');
    }
  });

  it('rejects an empty email with the required message', () => {
    const result = loginSchema.safeParse({ email: '', password: 'secreta123' });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('El correo es obligatorio');
    }
  });

  it('rejects a password shorter than 6 characters with the Spanish message', () => {
    const result = loginSchema.safeParse({
      email: 'ana.torres@farmacia.pe',
      password: 'abc',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('La contraseña debe tener al menos 6 caracteres');
    }
  });

  it('rejects an empty password with the required message', () => {
    const result = loginSchema.safeParse({ email: 'ana.torres@farmacia.pe', password: '' });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('La contraseña es obligatoria');
    }
  });
});
