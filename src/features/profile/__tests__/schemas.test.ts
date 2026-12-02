import { describe, expect, it } from 'vitest';
import { emailChangeSchema, passwordChangeSchema, profileNameSchema } from '../domain/schemas';

describe('profileNameSchema', () => {
  it('accepts a name with at least 3 characters', () => {
    expect(profileNameSchema.safeParse({ fullName: 'Ana' }).success).toBe(true);
  });

  it('rejects an empty name', () => {
    const result = profileNameSchema.safeParse({ fullName: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('El nombre es obligatorio');
    }
  });

  it('rejects a name shorter than 3 characters', () => {
    const result = profileNameSchema.safeParse({ fullName: 'An' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('El nombre debe tener al menos 3 caracteres');
    }
  });

  it('rejects a name longer than 80 characters', () => {
    const result = profileNameSchema.safeParse({ fullName: 'a'.repeat(81) });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('El nombre no puede superar los 80 caracteres');
    }
  });

  // Same LENGTH-only hole as products.code — whitespace alone used to satisfy
  // .min(1) before the .trim() was added.
  it('rejects a whitespace-only name', () => {
    const result = profileNameSchema.safeParse({ fullName: '   ' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('El nombre es obligatorio');
    }
  });
});

describe('emailChangeSchema', () => {
  it('accepts a valid email', () => {
    expect(emailChangeSchema.safeParse({ email: 'ana.torres@farmacia.pe' }).success).toBe(true);
  });

  it('rejects an empty email', () => {
    const result = emailChangeSchema.safeParse({ email: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('El correo es obligatorio');
    }
  });

  it('rejects an invalid email format', () => {
    const result = emailChangeSchema.safeParse({ email: 'not-an-email' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Correo electrónico inválido');
    }
  });
});

describe('passwordChangeSchema', () => {
  it('accepts matching passwords of at least 6 characters', () => {
    expect(
      passwordChangeSchema.safeParse({ password: 'secreta123', confirmPassword: 'secreta123' })
        .success,
    ).toBe(true);
  });

  it('rejects a password shorter than 6 characters', () => {
    const result = passwordChangeSchema.safeParse({ password: 'abc', confirmPassword: 'abc' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('La contraseña debe tener al menos 6 caracteres');
    }
  });

  it('rejects mismatched passwords', () => {
    const result = passwordChangeSchema.safeParse({
      password: 'secreta123',
      confirmPassword: 'distinta456',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Las contraseñas no coinciden');
      expect(result.error.issues[0].path).toEqual(['confirmPassword']);
    }
  });
});
