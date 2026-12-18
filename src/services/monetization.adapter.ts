import type { PlayMode } from '../core/types';
import type { IMonetizationAdapter, MonetizationSku } from './interfaces';

const SKUS: readonly MonetizationSku[] = [
  { id: 'sku_velvet_pack', kind: 'COSMETIC_BUNDLE', displayPrice: '$1.99' },
  { id: 'sku_vip_supporter', kind: 'SUPPORTER_PACK', displayPrice: '$3.99' },
];

export class LocalMonetizationAdapter implements IMonetizationAdapter {
  private readonly sdkConnected: boolean;

  constructor(sdkConnected = false) {
    this.sdkConnected = sdkConnected;
  }

  public isAvailable(): boolean {
    return this.sdkConnected;
  }

  public canOfferRewardedSecondChance(mode: PlayMode): boolean {
    return this.sdkConnected && mode === 'CAREER';
  }

  public async requestRewardedSecondChance(
    mode: PlayMode,
  ): Promise<{ readonly granted: boolean; readonly reason?: string }> {
    if (mode !== 'CAREER') {
      return { granted: false, reason: 'Disabled in ranked Daily/Overtime modes.' };
    }
    if (!this.sdkConnected) {
      return { granted: false, reason: 'Ad provider not configured.' };
    }
    return { granted: true };
  }

  public listSkus(): readonly MonetizationSku[] {
    return SKUS;
  }
}
