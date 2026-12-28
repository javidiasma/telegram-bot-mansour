// Persian digits, numbers and Jalali dates.
import { tehran } from './time.js';

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const WEEKDAYS_FROM_SAT = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

/** Persian and Arabic digits -> 0-9 */
export function toEn(text) {
  return String(text).replace(/[۰-۹٠-٩]/g, (c) => {
    const i = FA_DIGITS.indexOf(c);
    return String(i >= 0 ? i : AR_DIGITS.indexOf(c));
  });
}

export function toFa(text) {
  return String(text).replace(/[0-9]/g, (c) => FA_DIGITS[c]);
}

/** 265400.5, 2 -> "265,400.50" */
export function group(value, decimals = 0) {
  const [whole, fraction] = value.toFixed(decimals).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return fraction ? `${grouped}.${fraction}` : grouped;
}

/** 265400 -> ۲۶۵,۴۰۰ */
export function fmtNum(value) {
  return toFa(group(value, Number.isInteger(value) ? 0 : 2));
}

/** Gregorian date -> [year, month, day] in the Jalali calendar. */
export function toJalali(gy, gm, gd) {
  const beforeMonth = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const leapYear = gm > 2 ? gy + 1 : gy;          // this year's 29 February counts only after February
  let days = 355666 + 365 * gy + Math.floor((leapYear + 3) / 4) - Math.floor((leapYear + 99) / 100)
    + Math.floor((leapYear + 399) / 400) + gd + beforeMonth[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);  // 33-year cycles
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);               // 4-year cycles
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  return days < 186
    ? [jy, 1 + Math.floor(days / 31), 1 + (days % 31)]
    : [jy, 7 + Math.floor((days - 186) / 30), 1 + ((days - 186) % 30)];
}

/** e.g. یکشنبه ۱۷ آبان ۱۴۰۵ */
export function jalaliDate(ms) {
  const t = tehran(ms);
  const [jy, jm, jd] = toJalali(t.year, t.month, t.day);
  return `${WEEKDAYS_FROM_SAT[(t.weekday + 1) % 7]} ${toFa(jd)} ${MONTHS[jm - 1]} ${toFa(jy)}`;
}
