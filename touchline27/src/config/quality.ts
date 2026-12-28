import { defineConfig } from './define';

export interface QualityPreset {
  /** Most pixels drawn per frame, before automatic scaling. */
  maxPixels: number;
  /** Shadow map width and height, in texels. */
  shadowMap: number;
  /** Wider shadow filter. */
  softShadows: boolean;
  /** Everybody throws a mapped shadow, or only the players at near detail and the ball. The soft patch under the boots stays either way. */
  allShadows: boolean;
  /** Samples per pixel for edge smoothing. 0 uses the fast filter instead. */
  msaa: number;
  /** Most players drawn at near detail. */
  nearPlayers: number;
  /** Metres of real grass blades around the camera. 0 is off. */
  grassRadius: number;
  /** Spectators. */
  crowd: number;
  /** Glow around floodlights. */
  bloom: boolean;
  /** Beams under the floodlight towers. */
  lightShafts: boolean;
}

export type QualityName = 'performance' | 'balanced' | 'high' | 'max';

const preset = (name: string, values: QualityPreset) =>
  defineConfig(`quality.${name}`, values, {
    maxPixels: [200_000, 8_000_000], shadowMap: [256, 4096], msaa: [0, 4],
    nearPlayers: [0, 30], grassRadius: [0, 40], crowd: [0, 20000],
  });

const high: QualityPreset = {
  maxPixels: 3_000_000, shadowMap: 2048, softShadows: true, allShadows: true, msaa: 4,
  nearPlayers: 6, grassRadius: 20, crowd: 20000, bloom: true, lightShafts: true,
};

export const QUALITY: Record<QualityName, QualityPreset> = {
  performance: preset('performance', {
    maxPixels: 650_000, shadowMap: 1024, softShadows: false, allShadows: false, msaa: 0,
    nearPlayers: 2, grassRadius: 0, crowd: 6000, bloom: false, lightShafts: false,
  }),
  balanced: preset('balanced', {
    maxPixels: 1_550_000, shadowMap: 2048, softShadows: false, allShadows: true, msaa: 4,
    nearPlayers: 4, grassRadius: 12, crowd: 12000, bloom: false, lightShafts: true,
  }),
  high: preset('high', high),
  /** High at the S24 Ultra's full screen resolution. Used only by the test app. */
  max: preset('max', { ...high, maxPixels: 4_500_000 }),
};
