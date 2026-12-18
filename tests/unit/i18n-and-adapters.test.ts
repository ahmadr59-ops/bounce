import { describe, expect, it, vi } from 'vitest';
import { enDict, faDict, I18nManager, toPersianDigits } from '../../src/i18n/i18n';
import { LocalAnalyticsAdapter } from '../../src/services/analytics.adapter';
import { LocalCrashReporter } from '../../src/services/crash.adapter';
import { LocalMonetizationAdapter } from '../../src/services/monetization.adapter';

describe('i18n & Service Adapters', () => {
  it('maintains 100% dictionary key parity between English and Persian', () => {
    const enKeys = Object.keys(enDict).sort();
    const faKeys = Object.keys(faDict).sort();
    expect(faKeys).toEqual(enKeys);
  });

  it('switches RTL/LTR cleanly and localizes numbers into Persian digits', () => {
    const i18n = new I18nManager('fa');
    expect(i18n.getDirection()).toBe('rtl');
    expect(toPersianDigits('2450')).toBe('۲۴۵۰');
    expect(i18n.t('hud.shift', { n: 3, total: 10 })).toContain('۳');

    i18n.setLocale('en');
    expect(i18n.getDirection()).toBe('ltr');
    expect(i18n.formatNumber(123)).toBe('123');
  });

  it('gates external Analytics transport strictly behind analyticsConsent', () => {
    const transport = vi.fn();
    const analytics = new LocalAnalyticsAdapter({ initialConsent: false, transport });

    analytics.track('shift_start', { mode: 'CAREER' });
    expect(transport).not.toHaveBeenCalled();

    analytics.setConsent(true);
    analytics.track('shift_clear', { cleared: true, url: 'https://bounce.app/?target=999' });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0]?.[0]?.props?.url).toBe('https://bounce.app/');
  });

  it('sanitizes CrashReporter messages and disables Monetization ads in ranked modes', async () => {
    const reporter = new LocalCrashReporter();
    reporter.reportError(new Error('Failed at ?mode=daily&target=secret123'), 'boot');
    expect(reporter.getCapturedErrors()[0]?.message).toContain('target=[REDACTED]');

    const monetize = new LocalMonetizationAdapter(true);
    expect(monetize.canOfferRewardedSecondChance('CAREER')).toBe(true);
    expect(monetize.canOfferRewardedSecondChance('DAILY')).toBe(false);
    expect(monetize.canOfferRewardedSecondChance('OVERTIME')).toBe(false);

    const dailyAttempt = await monetize.requestRewardedSecondChance('DAILY');
    expect(dailyAttempt.granted).toBe(false);
  });
});
