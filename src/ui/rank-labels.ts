import type { LocaleCode } from '../i18n/i18n';

const FA_RANK_TITLES: Readonly<Record<string, string>> = {
  Trainee: 'دربان تازه‌کار',
  'Door Watch': 'نگهبان ورودی',
  'Rope Holder': 'مسئول طناب',
  'Ticket Checker': 'بازرس بلیت',
  Sidekick: 'دستیار کلاب',
  'Line Boss': 'مدیر صف',
  Spotter: 'تیزبین سالن',
  'Crowd Tamer': 'کنترل‌گر جمعیت',
  'Club Guard': 'محافظ کلاب',
  'Velvet Pro': 'حرفه‌ای مخمل',
  'VIP Gatekeeper': 'نگهبان ویژه',
  'Night Hawk': 'شکارچی شب',
  'Bass Warden': 'نگهبان بیس',
  'Head Bouncer': 'سرپرست دربان‌ها',
  'Midnight Ace': 'آس نیمه‌شب',
  'Club Chief': 'رئیس کلاب',
  'Neon Enforcer': 'مجری نئون',
  'Afterhour King': 'سلطان افترآور',
  'Shadow Marshal': 'مارشال سایه‌ها',
  'Velvet Legend': 'افسانه مخمل',
};

export function localizeRankTitle(title: string, locale: LocaleCode): string {
  if (locale !== 'fa') return title;
  return FA_RANK_TITLES[title] ?? title;
}
