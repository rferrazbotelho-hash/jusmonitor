/**
 * Calendário Forense Brasileiro Determinístico (100% isomórfico: Node.js + Browser + Edge).
 * Contém feriados nacionais fixos (Leis 662/1949, 6.802/1980, 14.759/2023),
 * feriados móveis forenses baseados na Páscoa (Carnaval, Sexta-feira Santa, Corpus Christi)
 * e o período de recesso/suspensão de prazos do Art. 220 do CPC / Art. 775-A CLT (20/12 a 20/01).
 */

export interface HolidayInfo {
  date: string; // YYYY-MM-DD
  name: string;
}

export function formatIsoDateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseIsoDateUTC(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error(`Data ISO inválida: "${isoDate}". Esperado YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new Error(`Data calendárica inexistente: "${isoDate}".`);
  }
  return dt;
}

export function addDaysIso(isoDate: string, days: number): string {
  const dt = parseIsoDateUTC(isoDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoDateUTC(dt);
}

export function getDayOfWeekUTC(isoDate: string): number {
  return parseIsoDateUTC(isoDate).getUTCDay();
}

const WEEKDAY_NAMES_PT = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
] as const;

export function getDayOfWeekNamePt(isoDate: string): string {
  return WEEKDAY_NAMES_PT[getDayOfWeekUTC(isoDate)];
}

export function isWeekendIso(isoDate: string): boolean {
  const dow = getDayOfWeekUTC(isoDate);
  return dow === 0 || dow === 6;
}

export function computeEasterSundayIso(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return formatIsoDateUTC(new Date(Date.UTC(year, month - 1, day)));
}

export function getNationalForensicHolidaysMap(year: number): Map<string, string> {
  const map = new Map<string, string>();
  const y = String(year);

  map.set(`${y}-01-01`, "Confraternização Universal");
  map.set(`${y}-04-21`, "Tiradentes");
  map.set(`${y}-05-01`, "Dia Mundial do Trabalho");
  map.set(`${y}-09-07`, "Independência do Brasil");
  map.set(`${y}-10-12`, "Nossa Senhora Aparecida");
  map.set(`${y}-11-02`, "Finados");
  map.set(`${y}-11-15`, "Proclamação da República");
  if (year >= 2024) {
    map.set(`${y}-11-20`, "Dia Nacional de Zumbi e da Consciência Negra (Lei 14.759/2023)");
  }
  map.set(`${y}-12-25`, "Natal");

  const easter = computeEasterSundayIso(year);
  map.set(addDaysIso(easter, -48), "Segunda-feira de Carnaval (Feriado Forense)");
  map.set(addDaysIso(easter, -47), "Terça-feira de Carnaval (Feriado Forense)");
  map.set(addDaysIso(easter, -2), "Sexta-feira Santa (Paixão de Cristo)");
  map.set(addDaysIso(easter, 60), "Corpus Christi (Feriado Forense)");

  return map;
}

export function isArt220RecessDate(isoDate: string): boolean {
  const dt = parseIsoDateUTC(isoDate);
  const month = dt.getUTCMonth() + 1;
  const day = dt.getUTCDate();
  return (month === 12 && day >= 20) || (month === 1 && day <= 20);
}

export function getNonBusinessDayReason(
  isoDate: string,
  extraHolidays: ReadonlySet<string>,
  applyArt220Recess: boolean,
  holidayCache: Map<number, Map<string, string>>
): string | null {
  if (applyArt220Recess && isArt220RecessDate(isoDate)) {
    return "Recesso Forense / Suspensão de Prazos (Art. 220 CPC / Art. 775-A CLT: 20/12 a 20/01)";
  }

  if (isWeekendIso(isoDate)) {
    return `Fim de semana (${getDayOfWeekNamePt(isoDate)})`;
  }

  const year = parseIsoDateUTC(isoDate).getUTCFullYear();
  let yearHolidays = holidayCache.get(year);
  if (!yearHolidays) {
    yearHolidays = getNationalForensicHolidaysMap(year);
    holidayCache.set(year, yearHolidays);
  }

  const nationalName = yearHolidays.get(isoDate);
  if (nationalName) {
    return `Feriado Nacional/Forense: ${nationalName}`;
  }

  if (extraHolidays.has(isoDate)) {
    return "Feriado Local / Indisponibilidade Forense informada pelo tribunal";
  }

  return null;
}
