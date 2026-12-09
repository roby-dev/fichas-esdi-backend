import {
  limaDateString,
  limaTimeString,
  todayLimaDate,
} from './functions';

describe('Lima clock', () => {
  const freeze = (iso: string) => {
    jest.useFakeTimers({
      now: new Date(iso),
      doNotFake: [
        'nextTick',
        'setImmediate',
        'setTimeout',
        'setInterval',
        'clearTimeout',
        'clearInterval',
        'queueMicrotask',
      ],
    });
  };

  afterEach(() => {
    jest.useRealTimers();
  });

  it('formats the date and time five hours behind UTC', () => {
    freeze('2025-01-06T13:05:00Z');

    expect(limaDateString()).toBe('2025-01-06');
    expect(limaTimeString()).toBe('08:05');
  });

  it('keeps the previous calendar day between 19:00 and 24:00 Lima', () => {
    freeze('2025-01-07T03:30:00Z');

    expect(limaDateString()).toBe('2025-01-06');
    expect(limaTimeString()).toBe('22:30');
  });

  it('switches day exactly at 00:00 Lima', () => {
    freeze('2025-01-07T04:59:00Z');
    expect(limaDateString()).toBe('2025-01-06');

    freeze('2025-01-07T05:00:00Z');
    expect(limaDateString()).toBe('2025-01-07');
    expect(limaTimeString()).toBe('00:00');
  });

  it('crosses month and year boundaries using the Lima calendar', () => {
    freeze('2026-01-01T03:00:00Z');

    expect(limaDateString()).toBe('2025-12-31');
  });

  it('returns the Lima calendar day as a UTC midnight date', () => {
    freeze('2025-01-07T03:30:00Z');

    expect(todayLimaDate().toISOString()).toBe('2025-01-06T00:00:00.000Z');
  });
});
