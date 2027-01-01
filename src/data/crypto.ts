/**
 * Encryption with a password the person types: AES-256-GCM with a key derived by
 * PBKDF2-HMAC-SHA-256. The password and the key are never stored.
 */

/** OWASP Password Storage Cheat Sheet for PBKDF2-HMAC-SHA256 (checked December 2026). */
export const ITERATIONS = 600_000;
/** A file asking for more than this would only be trying to freeze the page. */
const MAX_ITERATIONS = 5_000_000;
export const MIN_PASSWORD = 12;

export interface Box {
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-HMAC-SHA-256';
  iterations: number;
  salt: string;
  iv: string;
  data: string;
}

/** What a box holds. Part of what is authenticated, so one kind can't pass for the other. */
export type Purpose = 'credentials' | 'file';

export class WrongPasswordError extends Error {
  constructor() {
    super('wrong-password');
  }
}

const toBase64 = (bytes: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const label = (purpose: Purpose) => new TextEncoder().encode(`snakeheads:${purpose}:v1`);

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number, use: KeyUsage): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, [use]);
}

export async function seal(text: string, password: string, purpose: Purpose): Promise<Box> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS, 'encrypt');
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: label(purpose) }, key, new TextEncoder().encode(text));
  return { cipher: 'AES-256-GCM', kdf: 'PBKDF2-HMAC-SHA-256', iterations: ITERATIONS, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

/** Throws WrongPasswordError when the password is wrong or the content was changed (they can't be told apart). */
export async function unseal(box: Box, password: string, purpose: Purpose): Promise<string> {
  try {
    const key = await deriveKey(password, fromBase64(box.salt), box.iterations, 'decrypt');
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(box.iv), additionalData: label(purpose) }, key, fromBase64(box.data));
    return new TextDecoder().decode(data);
  } catch {
    throw new WrongPasswordError();
  }
}

export function isBox(value: unknown): value is Box {
  const b = value as Box | null;
  return (
    !!b && typeof b === 'object' && b.cipher === 'AES-256-GCM' && b.kdf === 'PBKDF2-HMAC-SHA-256' &&
    Number.isInteger(b.iterations) && b.iterations >= ITERATIONS && b.iterations <= MAX_ITERATIONS &&
    typeof b.salt === 'string' && typeof b.iv === 'string' && typeof b.data === 'string'
  );
}
