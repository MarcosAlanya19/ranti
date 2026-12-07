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

// A batch with stock is alerted from this many days before it expires.
export const EXPIRY_ALERT_DAYS = SUCCESS_MAX_DAYS;

// Color-free by design (see DESIGN_NOTES.md) — components map AlertSeverity to
// semantic token classes. Negative daysRemaining (already expired) is Danger too.
export function alertSeverity(daysRemaining: number): AlertSeverity {
  if (daysRemaining <= DANGER_MAX_DAYS) return ALERT_SEVERITY.Danger;
  if (daysRemaining <= WARNING_MAX_DAYS) return ALERT_SEVERITY.Warning;
  if (daysRemaining <= SUCCESS_MAX_DAYS) return ALERT_SEVERITY.Success;
  return ALERT_SEVERITY.None;
}

// The stages an alert goes through. Entering a more urgent one opens it again after it was
// attended: expiry_alert_stage in 026_expiry_alert_stages.sql has the same limits.
export const ALERT_STAGE = {
  Expired: 'expired',
  Days30: 'days30',
  Days60: 'days60',
  Days90: 'days90',
} as const;
export type AlertStage = (typeof ALERT_STAGE)[keyof typeof ALERT_STAGE];

// null when there is nothing to alert about: too early, or nothing left in the batch.
export function alertStage(daysRemaining: number, stock: number): AlertStage | null {
  if (stock <= 0 || daysRemaining > EXPIRY_ALERT_DAYS) return null;
  if (daysRemaining < 0) return ALERT_STAGE.Expired;
  if (daysRemaining <= DANGER_MAX_DAYS) return ALERT_STAGE.Days30;
  return daysRemaining <= WARNING_MAX_DAYS ? ALERT_STAGE.Days60 : ALERT_STAGE.Days90;
}
