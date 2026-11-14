/** Time helpers. All "today" logic uses Bangladesh time (Asia/Dhaka, UTC+6, no DST). */

const BD_OFFSET = 6 * 3600_000;
const DAY = 24 * 3600_000;

/** UTC instant of the most recent Dhaka midnight. */
export function bdDayStart(now = Date.now()): Date {
  return new Date(Math.floor((now + BD_OFFSET) / DAY) * DAY - BD_OFFSET);
}

const dateFmt = new Intl.DateTimeFormat('bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('bn-BD', { timeZone: 'Asia/Dhaka', hour: 'numeric', minute: '2-digit' });

export const fmtDate = (iso: string) => dateFmt.format(new Date(iso));
export const fmtTime = (iso: string) => timeFmt.format(new Date(iso));
export const fmtDateTime = (iso: string) => `${fmtDate(iso)}, ${fmtTime(iso)}`;

/** Bangla digits for numbers shown in the UI. */
export const bn = (n: number | string) => (typeof n === 'number' ? n.toLocaleString('bn-BD') : n.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[+d]));
