import { describe, expect, it } from 'vitest';
import { ALERT_SEVERITY, alertSeverity } from '../domain/severity';

describe('alertSeverity', () => {
  it('is Danger for a negative daysRemaining (already expired)', () => {
    expect(alertSeverity(-5)).toBe(ALERT_SEVERITY.Danger);
  });

  it('is Danger for exactly 0 days remaining', () => {
    expect(alertSeverity(0)).toBe(ALERT_SEVERITY.Danger);
  });

  it('is Danger at the 30-day boundary and Warning just past it', () => {
    expect(alertSeverity(30)).toBe(ALERT_SEVERITY.Danger);
    expect(alertSeverity(31)).toBe(ALERT_SEVERITY.Warning);
  });

  it('is Warning at the 60-day boundary and Success just past it', () => {
    expect(alertSeverity(60)).toBe(ALERT_SEVERITY.Warning);
    expect(alertSeverity(61)).toBe(ALERT_SEVERITY.Success);
  });

  it('is Success at the 90-day boundary and None just past it', () => {
    expect(alertSeverity(90)).toBe(ALERT_SEVERITY.Success);
    expect(alertSeverity(91)).toBe(ALERT_SEVERITY.None);
  });
});
