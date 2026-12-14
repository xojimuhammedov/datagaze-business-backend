import { describe, expect, it } from 'vitest';
import { applicationActions, canMove, candidateInReserve } from './application-workflow.js';

describe('vakansiyaga ariza holatlari (Q24)', () => {
  it("to'g'ri zanjir: new → scored → shortlisted; interview → offer", () => {
    expect(canMove('new', 'scored')).toBe(true);
    expect(canMove('scored', 'shortlisted')).toBe(true);
    expect(canMove('interview', 'offer')).toBe(true);
  });

  it("interview va hired qo'lda o'rnatilmaydi; sakrab o'tib bo'lmaydi", () => {
    expect(canMove('shortlisted', 'interview')).toBe(false);
    expect(canMove('offer', 'hired')).toBe(false);
    expect(canMove('new', 'shortlisted')).toBe(false);
    expect(canMove('scored', 'offer')).toBe(false);
  });

  it('rezerv: istalgan ochiq holatdan; rezervdan faqat shortlisted; hired — yakuniy', () => {
    for (const s of ['new', 'scored', 'shortlisted', 'interview', 'offer'] as const) expect(canMove(s, 'reserve')).toBe(true);
    expect(canMove('reserve', 'shortlisted')).toBe(true);
    expect(canMove('reserve', 'new')).toBe(false);
    expect(canMove('hired', 'reserve')).toBe(false);
  });

  it("amal belgilari: faqat candidate: 'full' bilan", () => {
    expect(applicationActions(false, 'offer')).toEqual({ next: [], canInterview: false, canHire: false });
    expect(applicationActions(true, 'offer')).toEqual({ next: ['reserve'], canInterview: false, canHire: true });
    expect(applicationActions(true, 'shortlisted').canInterview).toBe(true);
  });

  it("nomzod rezervda — ochiq arizasi yo'q bo'lsa", () => {
    expect(candidateInReserve(['reserve'])).toBe(true);
    expect(candidateInReserve(['reserve', 'shortlisted'])).toBe(false);
    expect(candidateInReserve(['reserve', 'hired'])).toBe(false);
    expect(candidateInReserve([])).toBe(false);
  });
});
