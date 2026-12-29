/** A fixed way to frame the play. */
export interface CameraShot {
  name: string;
  /** Where the camera stands and what it looks at, metres. */
  eye: readonly [number, number, number];
  target: readonly [number, number, number];
  /** Height of the picture, degrees. */
  fov: number;
  /** Measured from the ball carrier instead of the centre spot. */
  follow: boolean;
  /** Point on the turf that gets sharp shadows, measured the same way. */
  focus: readonly [number, number];
}

export type ShotName = 'behindCarrier' | 'closeUp' | 'conversion' | 'cornerFlag' | 'establishing';

export const SHOTS: Record<ShotName, CameraShot> = {
  behindCarrier: { name: 'Behind the carrier', eye: [0.8, 5.2, 11.5], target: [0, 0.9, -5], fov: 40, follow: true, focus: [0, -7] },
  closeUp: { name: 'Close-up', eye: [-1.5, 1.55, -3.3], target: [0.15, 1.12, 0], fov: 34, follow: true, focus: [0, 4] },
  conversion: { name: 'Conversion', eye: [-8.5, 1.9, -22], target: [0.5, 4.6, -50], fov: 42, follow: false, focus: [-4, -34] },
  cornerFlag: { name: 'Corner flag', eye: [36.8, 1.3, -52.5], target: [12, 2.2, -14], fov: 46, follow: false, focus: [24, -34] },
  establishing: { name: 'Stadium', eye: [31, 27, 63], target: [-6, 0, -8], fov: 50, follow: false, focus: [0, 8] },
};
