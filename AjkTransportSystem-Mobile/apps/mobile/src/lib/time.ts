// Times and days for timetables, always in Pakistan time (the timetable's own clock),
// whatever time zone the phone is set to.
const TZ = 'Asia/Karachi';
const locale = (lang: string) => (lang === 'ur' ? 'ur-PK' : 'en-PK');

export const fmtTime = (ms: number, lang: string) =>
  new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(ms));

/** "Mon 2 Dec" for a YYYY-MM-DD day key */
export const fmtDay = (key: string, lang: string) =>
  new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${key}T12:00:00+05:00`));

export const fmtDateTime = (ms: number, lang: string) =>
  new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
