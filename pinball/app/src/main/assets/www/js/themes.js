/* ============================================================================
   THEMES. Each table is a palette, a light rig and a set of paint functions
   (see art.js). Rules and geometry are shared, so a theme never changes play.
   ========================================================================== */
export const THEMES = {
  launch: {
    name: 'Night Launch', font: 'Michroma', ink: '#020817',
    c: { a: '#ff7a1a', b: '#2f8cff', hi: '#ffd9a0', pale: '#e6f1ff', dark: '#061236', mid: '#0c3a9c', trim: '#ff7a1a' },
    hostile: { base: '#7dff4d', scout: '#7dff4d', gunner: '#d8ffb0', diver: '#ff3d5a', tank: '#22d99a' },
    boss: { shell: '#1d6b4a', rib: '#08241a', pale: '#d8ffb0' },
    lamps: { lane: '#ffae3a', orbit: '#3f9dff', ramp: '#ff7a1a', well: '#8fd8ff', drop: '#ff8a1f', arm: '#3f9dff', warp: '#ff8a1f', feat: '#3f9dff', mult: ['#ff8a1f', '#3f9dff'], wave: '#ffc04d', boss: '#ff3b30', save: '#ff6a10', kick: '#3f9dff', extra: '#ff8a1f', trail: ['#ff8a1f', '#3f9dff'] },
    light: { sun: ['#d4e2ff', 0.8], fill: ['#fff4e6', 1.15], sky: '#5c8dff', ground: '#3a1604', ambient: 0.4, env: 0.5, deck: ['#ff8a3a', 5], gi: 6.4, lift: 0.2, plastic: 0.5, bloom: 0.5, exposure: 1.05 },
    space: { warm: [0.06, 0.95, 0.46], cool: [0.61, 0.85, 0.3], planet: [0.58, 0.6], rock: '#3a4a6e' },
    mat: { cab: '#0a0d16', trim: '#ff7a1a', rail: '#1d2536', post: '#2f8cff', rubber: '#10131c', wall: '#16244c', laneCap: '#ff7a1a', ramp: ['#7fc0ff', '#ffb27a'], edge: ['#2f8cff', '#ff7a1a'], chevron: '#ff8a3a', flipper: ['#f3f6ff', '#ff6a10', '#2f8cff'], body: ['#2f8cff', '#2f8cff', '#2f8cff'], skirt: ['#0c3a9c', '#ff7a1a'], well: ['#ffd9a0', '#ff6a10'], portal: ['#e6f1ff', '#2f8cff'], toy: [0.78, 0.92], spin: 1 },
    bulbs: ['#ff8a2a', '#3f9dff'], dmd: [1, 0.62, 0.3], ball: '#ffb060',
    ui: { panel: '#0b1c4a', shade: '#050d28', text: '#e6f1ff', ink: '#020817', accent: '#ff7a1a', accentText: '#1a0a00', accentLow: '#b34700', button: '#1b4fb8', buttonText: '#ffffff', s1: '#ff7a1a', s2: '#2f8cff', s3: '#0b1c4a', lamp: '#ffc83a' },
  },
  comet: {
    name: 'Comet Comic', font: 'Bungee', ink: '#140a33',
    c: { a: '#ffd21a', b: '#19c3d6', hi: '#fff3a8', pale: '#ffffff', dark: '#2a1180', mid: '#6a2fd0', trim: '#ff3b30' },
    hostile: { base: '#ff4a2e', scout: '#ff4a2e', gunner: '#3be06a', diver: '#ff2f8e', tank: '#ff8a1a' },
    boss: { shell: '#c22a1a', rib: '#3a0d10', pale: '#ffe14d' },
    lamps: { lane: '#ffe14d', orbit: '#ff5fb0', ramp: '#ffd21a', well: '#5ff0ff', drop: '#ff5436', arm: '#ffd21a', warp: '#ffd21a', feat: '#5ff0ff', mult: ['#fff0c0'], wave: '#ffe9a0', boss: '#ff3b30', save: '#ff5436', kick: '#5ff0ff', extra: '#ff5fb0', trail: ['#ffe14d', '#ff5fb0', '#5ff0ff'] },
    light: { sun: ['#fff1d8', 1.5], fill: ['#ffffff', 0.7], sky: '#e8d8ff', ground: '#6a3a80', ambient: 0.6, env: 0.4, deck: ['#ffe0a0', 6], gi: 3.2, lift: 0.1, plastic: 0.3, bloom: 0.3, exposure: 1 },
    space: { warm: [0.86, 0.8, 0.5], cool: [0.73, 0.75, 0.34], planet: [0.13, 0.85], rock: '#7a5aa8' },
    mat: { cab: '#241056', trim: '#ffd21a', rail: '#c9ced8', post: '#ff3b30', rubber: '#ffffff', wall: '#5b25c2', laneCap: '#ff3b30', ramp: ['#ff9ad0', '#9af2ff'], edge: ['#ff5fb0', '#19c3d6'], chevron: '#fff08a', flipper: ['#ffffff', '#ff3b30', '#ffd21a'], body: ['#ff3b30', '#ff3b30', '#ff3b30'], skirt: ['#ffd21a', '#ff3b30'], well: ['#ffffff', '#ff2f8e'], portal: ['#ffffff', '#19c3d6'], toy: [0.84, 0.84], spin: -1 },
    bulbs: ['#fff0c8', '#ff9ad0'], dmd: [1, 0.42, 0.2], ball: '#fff0c0',
    ui: { panel: '#ffd21a', shade: '#e09c00', text: '#140a33', ink: '#140a33', accent: '#e8261a', accentText: '#ffffff', accentLow: '#98100a', button: '#5b25c2', buttonText: '#ffffff', s1: '#e8261a', s2: '#19c3d6', s3: '#5b25c2', lamp: '#ff2f8e' },
  },
  critter: {
    name: 'Critter Quest', font: 'Titan One', ink: '#0b1022',
    c: { a: '#ffc814', b: '#1c8cf0', hi: '#fff4c4', pale: '#ffffff', dark: '#141b3a', mid: '#e5252f', trim: '#e5252f' },
    hostile: { base: '#ff35c8', scout: '#ff35c8', gunner: '#ffb0f0', diver: '#ff3030', tank: '#9a3cff' },
    boss: { shell: '#7a1f9c', rib: '#2a0a3c', pale: '#ffb0f0' },
    lamps: { lane: '#fff04d', orbit: ['#5dff5a', '#ff5a2a'], ramp: ['#4db8ff', '#ffd42a'], well: '#d08aff', drop: '#ff5a2a', arm: '#5dff5a', warp: '#ff5a2a', feat: '#4db8ff', mult: ['#5dff5a', '#4db8ff', '#d08aff', '#ffd42a', '#ff5a2a'], wave: '#ffffff', boss: '#ff35c8', save: '#ffd42a', kick: '#5dff5a', extra: '#ffd42a', trail: [['#4db8ff'], ['#ffd42a']] },
    light: { sun: ['#fffaf0', 1.5], fill: ['#ffffff', 0.7], sky: '#e4f0ff', ground: '#5a5040', ambient: 0.6, env: 0.4, deck: ['#fff0d0', 5], gi: 3, lift: 0.12, plastic: 0.3, bloom: 0.28, exposure: 1 },
    space: { warm: [0.5, 0.7, 0.46], cool: [0.66, 0.7, 0.32], planet: [0.36, 0.6], rock: '#5a6a8a' },
    mat: { cab: '#14161f', trim: '#e5252f', rail: '#2a2e3c', post: '#ffc814', rubber: '#ffffff', wall: '#e5252f', laneCap: '#ffc814', ramp: ['#8ad4ff', '#ffe08a'], edge: ['#1c8cf0', '#ffc814'], chevron: '#ffffff', flipper: ['#ffd42a', '#14161f', '#ffffff'], body: ['#5dff5a', '#4db8ff', '#ff5a2a'], skirt: ['#ffffff', '#ffc814'], well: ['#ffffff', '#9a3cff'], portal: ['#ffffff', '#4fd84a'], toy: [0.98, 0.98], spin: -1 },
    bulbs: ['#ffffff', '#fff0b0'], dmd: [1, 0.72, 0.34], ball: '#ffffff',
    ui: { panel: '#e5252f', shade: '#9c0f18', text: '#ffffff', ink: '#0b1022', accent: '#ffc814', accentText: '#0b1022', accentLow: '#c88a00', button: '#1558b8', buttonText: '#ffffff', s1: '#ffc814', s2: '#1c8cf0', s3: '#2fb24a', lamp: '#ffe14d' },
  },
};
export const THEME_IDS = Object.keys(THEMES);
