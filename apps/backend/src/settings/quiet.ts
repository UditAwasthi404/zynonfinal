/** IST offset — quiet hours are scheduled in India time like streaks. */
const IST_OFFSET_MIN = 330;

export type QuietSource = {
  quietModeUntil?: Date | null;
  quietScheduleStart?: number | null;
  quietScheduleEnd?: number | null;
  quietStatusText?: string | null;
};

export type QuietState = {
  active: boolean;
  /** "manual" = timed quiet mode, "schedule" = nightly quiet hours. */
  reason: 'manual' | 'schedule' | null;
  until: string | null;
  statusText: string | null;
};

function istMinuteOfDay(now: Date) {
  const m = (now.getUTCHours() * 60 + now.getUTCMinutes() + IST_OFFSET_MIN) % 1440;
  return m;
}

/** Whether `minute` lies in [start, end) on a 24h clock that may wrap midnight. */
export function inWindow(minute: number, start: number, end: number) {
  if (start === end) return false;
  return start < end
    ? minute >= start && minute < end
    : minute >= start || minute < end;
}

/** Next UTC instant when the schedule window ends. */
function scheduleEnd(now: Date, end: number) {
  const cur = istMinuteOfDay(now);
  let delta = end - cur;
  if (delta <= 0) delta += 1440;
  const d = new Date(now.getTime() + delta * 60_000);
  d.setUTCSeconds(0, 0);
  return d;
}

export function quietState(s: QuietSource | null | undefined, now = new Date()): QuietState {
  const off: QuietState = { active: false, reason: null, until: null, statusText: null };
  if (!s) return off;
  const text = s.quietStatusText?.trim() || null;
  if (s.quietModeUntil && s.quietModeUntil.getTime() > now.getTime()) {
    return {
      active: true,
      reason: 'manual',
      until: s.quietModeUntil.toISOString(),
      statusText: text,
    };
  }
  const st = s.quietScheduleStart;
  const en = s.quietScheduleEnd;
  if (st != null && en != null && inWindow(istMinuteOfDay(now), st, en)) {
    return {
      active: true,
      reason: 'schedule',
      until: scheduleEnd(now, en).toISOString(),
      statusText: text,
    };
  }
  return off;
}

/** YYYY-MM-DD in IST. */
export function istDayKey(now = new Date()) {
  return new Date(now.getTime() + IST_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
}

export const quietSelect = {
  quietModeUntil: true,
  quietScheduleStart: true,
  quietScheduleEnd: true,
  quietStatusText: true,
} as const;
