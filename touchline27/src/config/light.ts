import { defineConfig } from './define';
import type { Weather } from './match';

export type { Weather };

export interface LightPreset {
  /** Exposure before tone mapping. */
  exposure: number;
  /** Main light: colour, strength, height above the horizon in degrees. */
  key: number; keyPower: number; keyHeight: number;
  /** Light from behind that picks players out of the background. */
  rim: number; rimPower: number;
  /** Strength of light and reflections from the captured surroundings. */
  ambient: number;
  /** Sky straight up, at the horizon, and how much of it is cloud. */
  zenith: number; horizon: number; skyPower: number; clouds: number;
  /** Haze: colour, and share of the view lost to it after 100 m. */
  haze: number; hazePower: number; haze100: number;
  /** Brightness of advertising boards, of floodlight lamps, and of light on the stands. */
  boards: number; lamps: number; stands: number;
  /** Darkness of the three soft shadows thrown by the other towers, and of the patch under each boot. */
  towerShadow: number; contact: number;
  /** Width of the edge of the main shadow, in texels. */
  shadowBlur: number;
  /** Strength of light beams, and of the glow round bright things. */
  shafts: number; bloom: number;
  /** 0 dry, 1 soaked. */
  wet: number;
}

const preset = (name: Weather, values: LightPreset) => defineConfig(`light.${name}`, values, {
  exposure: [0.1, 10], keyPower: [0, 20], keyHeight: [10, 80], rimPower: [0, 20], ambient: [0, 4], clouds: [0, 1],
  haze100: [0, 0.9], towerShadow: [0, 1], contact: [0, 1], shadowBlur: [0, 8], bloom: [0, 1], wet: [0, 1],
});

/** Weathers by daylight, when the lamps are off. */
export const DAY: Record<Weather, boolean> = { clear: true, overcast: true, floodlit: false, rain: false };

export const LIGHT: Record<Weather, LightPreset> = {
  clear: preset('clear', {
    exposure: 1.7, key: 0xffd3a0, keyPower: 6.6, keyHeight: 22, rim: 0xffffff, rimPower: 0, ambient: 1.5,
    zenith: 0x3f74b8, horizon: 0xc4d3de, skyPower: 1.0, clouds: 0.45,
    haze: 0xc9d3da, hazePower: 0.8, haze100: 0.045, boards: 0.9, lamps: 0.7, stands: 1,
    towerShadow: 0, contact: 0.55, shadowBlur: 1.2, shafts: 0, bloom: 0.05, wet: 0,
  }),
  // Light from the whole sky: colours at their fullest, and shadows with no edge to them.
  overcast: preset('overcast', {
    exposure: 1.7, key: 0xfff8ea, keyPower: 1.7, keyHeight: 66, rim: 0xffffff, rimPower: 0, ambient: 1.7,
    zenith: 0xa1a5a6, horizon: 0xcbccc8, skyPower: 1.0, clouds: 0.9,
    haze: 0xc2c7c8, hazePower: 0.8, haze100: 0.06, boards: 0.9, lamps: 0.6, stands: 0.8,
    towerShadow: 0, contact: 0.62, shadowBlur: 7, shafts: 0, bloom: 0.04, wet: 0,
  }),
  floodlit: preset('floodlit', {
    exposure: 1.5, key: 0xfff6e6, keyPower: 5, keyHeight: 44, rim: 0xe6efff, rimPower: 3.2, ambient: 1,
    zenith: 0x04070f, horizon: 0x1a2438, skyPower: 1, clouds: 0.3,
    haze: 0x8fa3c4, hazePower: 0.035, haze100: 0.1, boards: 1.0, lamps: 14, stands: 0.22,
    towerShadow: 0.3, contact: 0.6, shadowBlur: 2.2, shafts: 1, bloom: 0.09, wet: 0,
  }),
  rain: preset('rain', {
    exposure: 1.6, key: 0xf4f6f4, keyPower: 4.0, keyHeight: 44, rim: 0xdfeaff, rimPower: 3.6, ambient: 1,
    zenith: 0x05080d, horizon: 0x1c242d, skyPower: 1, clouds: 0.95,
    haze: 0x9fb2c6, hazePower: 0.07, haze100: 0.24, boards: 1.0, lamps: 14, stands: 0.2,
    towerShadow: 0.22, contact: 0.5, shadowBlur: 3, shafts: 1.7, bloom: 0.13, wet: 1,
  }),
};

/** Width of the square round the play that has sharp shadows, metres. */
export const SHADOW_SPAN = 45;
export const rainfall = defineConfig('rainfall', {
  /** Drops in the air round the camera. */
  drops: 4000,
  /** Splashes on the turf round the camera. */
  splashes: 700,
  /** Metres per second downwards, and sideways in the wind. */
  fall: 9, wind: 1.6,
  /** Seconds of travel that smear one drop into a streak. */
  smear: 0.034,
}, { drops: [0, 20000], splashes: [0, 4000], fall: [4, 14], wind: [-6, 6], smear: [0.005, 0.1] });
