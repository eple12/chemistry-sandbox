import { getLang, t as tr } from '../i18n';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** When something was saved: the time today, else the day. */
export function when(t: number) {
  const d = new Date(t);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const ko = getLang() === 'ko';
  const day = ko ? `${d.getMonth() + 1}월 ${d.getDate()}일` : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  if (d.getFullYear() === now.getFullYear()) return day;
  return ko ? `${d.getFullYear()}년 ${day}` : `${day} ${d.getFullYear()}`;
}

export const scenes = (n: number) => tr(n === 1 ? '{n} scene' : '{n} scenes', { n });
