import * as THREE from 'three';
import { HAIR_PICTURES } from '../anim/playerPack';
import { createRng } from '../core/rng';
import { cloudTexture } from './clouds';
import { drawKitLayer, drawNumberAtlas, KIT_SIZE, type Kit } from './kits';

export interface PlayerTextures {
  /** Four skins, darkest first. */
  skin: THREE.DataArrayTexture;
  /** Fold direction in red and green, soft shadow in blue. */
  cloth: THREE.Texture;
  boots: THREE.Texture;
  /** Several styles may share a layer, and the last is the scrum cap's: how bright in red, how much hair in green. */
  hair: THREE.DataArrayTexture;
  /** Where eyebrows (red), beard (green) and scalp hair (blue) grow. */
  face: THREE.Texture;
  /** One layer for each team and one for the referee, laid out in kit space. */
  kit: THREE.DataArrayTexture;
  numbers: THREE.Texture;
  /** Cloudy noise that dirt and sweat follow. */
  dirt: THREE.Texture;
}

/** The people in the stands, see pipeline/spectators.ts. */
export async function loadSpectators(): Promise<THREE.Texture> {
  const t = finish(new THREE.Texture(await bitmap('assets/crowd.webp')), true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 2;
  return t;
}

async function bitmap(url: string): Promise<ImageBitmap> {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`Could not load ${url} (${reply.status})`);
  return createImageBitmap(await reply.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

function finish<T extends THREE.Texture>(t: T, srgb: boolean): T {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.flipY = false;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function layers(images: CanvasImageSource[], size: number): THREE.DataArrayTexture {
  const t = finish(new THREE.DataArrayTexture(new Uint8Array(size * size * 4 * images.length), size, size, images.length), true); fill(t, images, size); return t;
}
function fill(t: THREE.DataArrayTexture, images: readonly CanvasImageSource[], size: number): void {
  const layer = size * size * 4, data = t.image.data as Uint8Array;
  const pen = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })!;
  images.forEach((image, i) => { pen.drawImage(image, 0, 0); data.set(pen.getImageData(0, 0, size, size).data, i * layer); });
  t.needsUpdate = true;
}
/** Puts other kits on the two teams and the referee. The texture stays the same one. */
export function paintKits({ kit }: PlayerTextures, kits: readonly Kit[]): void { fill(kit, kits.map(drawKitLayer), KIT_SIZE); }

/** Hair, two numbers a texel: how bright, and how much of the spot is hair. Pictures have the one above the other. */
function strands(images: ImageBitmap[]): THREE.DataArrayTexture {
  const size = images[0].width, layer = size * size, data = new Uint8Array(layer * 2 * images.length), pen = new OffscreenCanvas(size, size * 2).getContext('2d', { willReadFrequently: true })!;
  images.forEach((image, i) => { pen.drawImage(image, 0, 0); const from = pen.getImageData(0, 0, size, size * 2).data; for (let t = 0; t < layer; t++) { data[(i * layer + t) * 2] = from[t * 4]; data[(i * layer + t) * 2 + 1] = from[(layer + t) * 4]; } });
  const t = new THREE.DataArrayTexture(data, size, size, images.length); t.format = THREE.RGFormat;
  return finish(t, false);
}

export async function loadPlayerTextures(): Promise<PlayerTextures> {
  const several = (name: string, count: number) => Promise.all(Array.from({ length: count }, (_, i) => bitmap(`assets/${name}${i}.webp`)));
  const [cloth, boots, face, skins, styles] = await Promise.all([bitmap('assets/cloth.webp'), bitmap('assets/boots.webp'), bitmap('assets/face.webp'), several('skin', 4), several('hair', HAIR_PICTURES), document.fonts.load('700 100px Barlow')]);
  const skin = layers(skins, skins[0].width), hair = strands(styles);
  for (const s of [...skins, ...styles]) s.close();
  const numbers = finish(new THREE.CanvasTexture(drawNumberAtlas()), false); numbers.format = THREE.RedFormat;
  numbers.wrapS = numbers.wrapT = THREE.ClampToEdgeWrapping;
  return {
    skin, hair, numbers,
    kit: finish(new THREE.DataArrayTexture(new Uint8Array(KIT_SIZE * KIT_SIZE * 4 * 3), KIT_SIZE, KIT_SIZE, 3), true),
    cloth: finish(new THREE.Texture(cloth), false),
    boots: finish(new THREE.Texture(boots), true),
    face: finish(new THREE.Texture(face), false),
    dirt: cloudTexture(createRng(5), 128),
  };
}

export function disposePlayerTextures(t: PlayerTextures): void {
  for (const texture of Object.values(t)) texture.dispose();
}
