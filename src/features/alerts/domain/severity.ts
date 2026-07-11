export const ALERT_SEVERITY = {
  Danger: 'danger',
  Warning: 'warning',
  Success: 'success',
  None: 'none',
} as const;
export type AlertSeverity = (typeof ALERT_SEVERITY)[keyof typeof ALERT_SEVERITY];

const DANGER_MAX_DAYS = 30;
const WARNING_MAX_DAYS = 60;
const SUCCESS_MAX_DAYS = 90;

// Color-free by design (see DESIGN_NOTES.md) — components map AlertSeverity to
// semantic token classes. Negative daysRemaining (already expired) is Danger too.
export function alertSeverity(daysRemaining: number): AlertSeverity {
  if (daysRemaining <= DANGER_MAX_DAYS) return ALERT_SEVERITY.Danger;
  if (daysRemaining <= WARNING_MAX_DAYS) return ALERT_SEVERITY.Warning;
  if (daysRemaining <= SUCCESS_MAX_DAYS) return ALERT_SEVERITY.Success;
  return ALERT_SEVERITY.None;
}
