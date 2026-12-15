import { bearer } from './auth.guard.js';
import { canLogin, devHeaderEnabled } from './auth.service.js';
import { hashPassword, temporaryPassword, verifyPassword } from './password.js';

describe('parol', () => {
  it("xesh har safar boshqa, faqat to'g'ri parol mos keladi", async () => {
    const [a, b] = await Promise.all([hashPassword('maxfiy-parol'), hashPassword('maxfiy-parol')]);
    expect(a).not.toBe(b);
    expect(await verifyPassword('maxfiy-parol', a)).toBe(true);
    expect(await verifyPassword('maxfiy-parol ', a)).toBe(false);
    expect(await verifyPassword('x', 'buzilgan')).toBe(false);
  });

  it('vaqtinchalik parol: xxxx-xxxx-xxxx, chalkash belgilarsiz', () => {
    for (let i = 0; i < 200; i++) expect(temporaryPassword()).toMatch(/^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/);
  });
});

describe('x-user-id (dev sarlavha)', () => {
  it("standart — o'chiq; production'da yoqilgan bo'lsa ham o'chiq", () => {
    expect(devHeaderEnabled({})).toBe(false);
    expect(devHeaderEnabled({ AUTH_DEV_HEADER: 'true' })).toBe(true);
    expect(devHeaderEnabled({ AUTH_DEV_HEADER: 'true', NODE_ENV: 'production' })).toBe(false);
  });
});

it('faqat ishlayotgan va faol rolli xodim kiradi', () => {
  const role = { isActive: true };
  for (const status of ['active', 'probation', 'on_leave'] as const) expect(canLogin({ status, role })).toBe(true);
  for (const status of ['dismissed', 'pending_hire', 'hire_cancelled'] as const) expect(canLogin({ status, role })).toBe(false);
  expect(canLogin({ status: 'active', role: null })).toBe(false);
  expect(canLogin({ status: 'active', role: { isActive: false } })).toBe(false);
});

it('Authorization: Bearer', () => {
  expect(bearer('Bearer abc')).toBe('abc');
  expect(bearer('Basic abc')).toBeNull();
  expect(bearer(undefined)).toBeNull();
});
