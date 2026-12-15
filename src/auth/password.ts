import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';

// Parol xeshi: scrypt (OWASP tavsiyasi N = 2^15, r = 8, p = 3 — bitta tekshiruvga ~32 MB xotira). Parametrlar xesh ichida, keyin oshirish mumkin
const N = 2 ** 15;
const R = 8;
const P = 3;
const KEY_LEN = 32;

const derive = (password: string, salt: Buffer, n: number, r: number, p: number) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, KEY_LEN, { N: n, r, p, maxmem: 256 * n * r }, (err, key) => (err ? reject(err) : resolve(key)));
  });

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, key] = stored.split('$');
  if (algo !== 'scrypt' || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await derive(password, Buffer.from(salt, 'base64'), Number(n), Number(r), Number(p));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Vaqtinchalik parol: og'zaki aytish va ko'chirish uchun chalkash belgilarsiz (0/O, 1/l/I yo'q), ~70 bit
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export const temporaryPassword = () => Array.from({ length: 14 }, (_, i) => (i === 4 || i === 9 ? '-' : ALPHABET[randomInt(ALPHABET.length)])).join('');

// Sessiya tokeni: mijozda o'zi, bazada faqat xeshi (token tasodifiy 256 bit — tuz kerak emas)
export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
