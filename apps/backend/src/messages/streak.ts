/**
 * Snapchat-style DM streaks. A day (Asia/Kolkata calendar day) counts when
 * BOTH people in a 1:1 chat send at least one message. Consecutive counted
 * days grow the streak; missing a full day resets it.
 */
const IST_OFFSET_MS = 330 * 60 * 1000;

export function istDay(at: Date = new Date()): string {
  return new Date(at.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function shiftDay(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** End of the given IST day as an absolute instant. */
export function istDayEnd(day: string): Date {
  return new Date(new Date(`${shiftDay(day, 1)}T00:00:00Z`).getTime() - IST_OFFSET_MS);
}

type StreakRow = {
  userLowId: string | null;
  userHighId: string | null;
  streakCount: number | null;
  streakDay: string | null;
  userLowStreakDay: string | null;
  userHighStreakDay: string | null;
};

/** Fields to write after `senderId` sends a message at `at`. */
export function streakUpdateOnSend(row: StreakRow, senderId: string, at: Date) {
  const today = istDay(at);
  const isLow = row.userLowId === senderId;
  const data: {
    userLowStreakDay?: string;
    userHighStreakDay?: string;
    streakCount?: number;
    streakDay?: string;
  } = isLow ? { userLowStreakDay: today } : { userHighStreakDay: today };
  const otherDay = isLow ? row.userHighStreakDay : row.userLowStreakDay;
  if (otherDay === today && row.streakDay !== today) {
    const continues = row.streakDay === shiftDay(today, -1) && (row.streakCount ?? 0) > 0;
    data.streakCount = continues ? (row.streakCount ?? 0) + 1 : 1;
    data.streakDay = today;
  }
  return data;
}

export type StreakView = {
  count: number;
  /** Nobody has kept it alive today yet: it ends at `expiresAt`. */
  atRisk: boolean;
  expiresAt: string;
  hoursLeft: number;
  /** Viewer already sent today; waiting on the other person. */
  waitingOnThem: boolean;
};

export function streakView(
  row: StreakRow,
  viewerId: string,
  now: Date = new Date(),
): StreakView | null {
  const count = row.streakCount ?? 0;
  if (count < 1 || !row.streakDay) return null;
  const today = istDay(now);
  const yesterday = shiftDay(today, -1);
  if (row.streakDay !== today && row.streakDay !== yesterday) return null;
  const atRisk = row.streakDay === yesterday;
  // Alive today → lasts through tomorrow; at risk → ends tonight.
  const expires = istDayEnd(atRisk ? today : shiftDay(today, 1));
  const mine = row.userLowId === viewerId ? row.userLowStreakDay : row.userHighStreakDay;
  return {
    count,
    atRisk,
    expiresAt: expires.toISOString(),
    hoursLeft: Math.max(0, Math.floor((expires.getTime() - now.getTime()) / 3_600_000)),
    waitingOnThem: atRisk && mine === today,
  };
}
