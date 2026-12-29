import { defineConfig } from './define';

export interface StadiumConfig {
  /** Most tiers of seating a stand may have. The seed varies it below this. */
  tiers: number;
  roof: 'none' | 'sides' | 'ring';
  /** Floodlight tower height in metres. The seed varies it by up to 15%, inside 25–70. */
  towerHeight: number;
}

export const stadium = defineConfig<StadiumConfig>('stadium', { tiers: 2, roof: 'ring', towerHeight: 48 }, {
  tiers: [1, 3], towerHeight: [25, 70],
});
