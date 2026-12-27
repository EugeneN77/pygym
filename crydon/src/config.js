/**
 * CRYDON - central configuration.
 *
 * Every procedural system reads from this object. Distances are metres, times are
 * seconds, angles are degrees unless noted. Entries marked [rebuild] only take effect
 * when the world is regenerated (press R, or call `CRYDON.rebuild()` in the console).
 *
 * Any leaf can be overridden from the URL using dot paths, e.g.
 *   crydon.html?seed=42&cathedral.naveHeight=46&water.floodDepth=0.8&quality=medium
 */
export const CONFIG = {
  seed: 1977,                 // [rebuild] everything structural derives from this

  quality: 'high',            // 'low' | 'medium' | 'high' - see QUALITY below

  cathedral: {                // [rebuild]
    bays: 8,                  // vaulted bays between facade and apse
    bayLength: 8,             // spacing of piers along the nave
    naveHalf: 7.5,            // nave centre line -> pier centre line
    aisleWidth: 7.5,
    arcadeSpring: 9.5,        // height at which the ground-floor arches spring
    aisleHeight: 15.5,
    naveHeight: 38,           // crown of the nave vault; clerestory follows it
    towerHeight: 58,          // masonry height of the intact tower, excluding spire
    spireHeight: 30,
    ruin: 0.42,               // 0 = pristine, 1 = almost everything has fallen
  },

  courtyard: {                // [rebuild]
    halfWidth: 29,
    length: 56,
    basinDepth: 0.95,         // how far the court is sunk below the surrounding jungle
    statuesPerSide: 3,
    statueHeight: 10,
    cobbles: 7200,
    rubble: 1100,
  },

  jungle: {                   // [rebuild]
    giants: 44, understory: 120, palms: 100, farTrees: 260,
    ferns: 2400, broadleaf: 900, grass: 5200,
    ivy: 1.0,                 // density multiplier for creepers on masonry
    figRoots: 22,             // main roots of the strangler fig on the broken tower
  },

  water: {
    floodDepth: 0.52,         // [rebuild] water above the lowest part of the court
    waveSpeed: 0.24,          // wave equation c^2 dt^2 / dx^2; must stay below 0.5
    damping: 0.988,
    reflection: 1.0,
    caustics: 1.6,
    murk: [0.020, 0.040, 0.032],
  },

  light: {
    sunAzimuth: -76,          // degrees around +Y, 0 = shining from +Z (the gate) side
    sunElevation: 35,
    sunColor: [1.0, 0.80, 0.55],
    sunIntensity: 6.6,
    ambientIntensity: 1.12,
    torchColor: [1.0, 0.42, 0.13],
    torchIntensity: 85,
    torchFlicker: 0.22,       // 0 = steady flame
    exposure: 1.3,
    interiorAdaptation: 1.9,  // exposure gain as the eye adjusts to the dark nave
  },

  fog: {
    density: 0.0050,          // extinction per metre at ground level
    interior: 3.6,            // density multiplier for the dusty air inside the nave
    heightFalloff: 0.032,     // exponential thinning with altitude
    anisotropy: 0.62,         // Henyey-Greenstein g, forward scattering makes the shafts
    shafts: 1.60,             // strength of shadowed in-scattering (god rays)
    maxDistance: 130,         // ray-marched range; an analytic tail covers the rest
  },

  weather: {
    rain: 0.75,               // 0..1, scales drops, ripples, splashes and wetness
    rainDrops: 5200,
    windDirection: 28,
    windStrength: 5.5,        // m/s
    gustiness: 0.65,
  },

  hero: {                     // [rebuild] proportions, consumed by hero/skeleton.js
    height: 1.96,
    shoulderWidth: 1.0,       // multipliers around the heroic default
    armLength: 1.0,
    legLength: 1.0,
    armorBulk: 1.0,
    swordLength: 1.52,
  },

  cape: {
    columns: 7, rows: 8,      // [rebuild] columns * (rows - 1) = 49 simulated bones
    length: 1.34, width: 0.86, flare: 1.7,
    stiffness: 0.92,          // 0..1 structural constraint strength
    bend: 0.10,               // resistance to folding
    drag: 1.7,                // how strongly moving air grabs the cloth
    damping: 0.985,
    gravity: 9.8,
    iterations: 6,
    substep: 1 / 120,
  },

  animation: {
    speed: 1.0,               // global playback multiplier
    blend: {                  // cross-fade seconds, keyed by destination state
      default: 0.20, idle: 0.28, walk: 0.24, run: 0.22, roll: 0.11,
      attack1: 0.10, attack2: 0.12, attack3: 0.14, block: 0.12,
      hit: 0.08, death: 0.14, victory: 0.30, kindle: 0.30,
    },
    bakeRate: 30,             // clip sampling rate, Hz
  },

  controls: {
    walkSpeed: 1.75, runSpeed: 5.4, acceleration: 14, turnSpeed: 11,
    waterDrag: 0.24,          // speed lost when wading
    mouseSensitivity: 0.0024,
    cameraDistance: 4.6, cameraHeight: 1.62, cameraShoulder: 0.5, fov: 55,
  },

  post: { bloom: 0.10, vignette: 0.42, grain: 0.028, ao: 0.85, saturation: 0.92, contrast: 1.08 },
};

/** Quality presets. Dynamic resolution moves inside [minScale, maxScale] to hold 60 FPS. */
export const QUALITY = {
  low:    { msaa: 0, minScale: 0.5,  maxScale: 0.75, shadow: 2048, volSteps: 12, reflection: 0.25, lights: 4, density: 0.5 },
  medium: { msaa: 2, minScale: 0.6,  maxScale: 1.0,  shadow: 3072, volSteps: 18, reflection: 0.4,  lights: 5, density: 0.8 },
  high:   { msaa: 4, minScale: 0.65, maxScale: 1.0,  shadow: 4096, volSteps: 26, reflection: 0.5,  lights: 6, density: 1.0 },
};

/** Apply `a.b.c=value` overrides from a query string onto CONFIG. */
export function applyOverrides(search) {
  for (const [path, raw] of new URLSearchParams(search)) {
    const keys = path.split('.');
    let node = CONFIG;
    for (let i = 0; i < keys.length - 1 && node; i++) node = Object.hasOwn(node, keys[i]) ? node[keys[i]] : null;
    const leaf = keys.at(-1);
    if (!node || !Object.hasOwn(node, leaf) || typeof node[leaf] === 'object') continue;
    if (typeof node[leaf] === 'number') { const n = Number(raw); if (Number.isFinite(n)) node[leaf] = n; }
    else if (leaf !== 'quality' || raw in QUALITY) node[leaf] = raw;
  }
}
