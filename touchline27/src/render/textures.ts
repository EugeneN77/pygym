import * as THREE from 'three';
import { createRng } from '../core/rng';
import { cloudTexture } from './clouds';
import { drawKitLayer, drawNumberAtlas, KIT_SIZE, KITS } from './kits';

export interface PlayerTextures {
  /** Four skins, darkest first. */
  skin: THREE.DataArrayTexture;
  /** Fold direction in red and green, soft shadow in blue. */
  cloth: THREE.Texture;
  boots: THREE.Texture;
  hair: THREE.Texture;
  /** Where eyebrows (red), beard (green) and scalp hair (blue) grow. */
  face: THREE.Texture;
  /** One layer per team, laid out in kit space. */
  kit: THREE.DataArrayTexture;
  numbers: THREE.Texture;
  /** Cloudy noise that dirt and sweat follow. */
  dirt: THREE.Texture;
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
  const layer = size * size * 4, data = new Uint8Array(layer * images.length);
  const pen = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })!;
  images.forEach((image, i) => { pen.drawImage(image, 0, 0); data.set(pen.getImageData(0, 0, size, size).data, i * layer); });
  return finish(new THREE.DataArrayTexture(data, size, size, images.length), true);
}

export async function loadPlayerTextures(): Promise<PlayerTextures> {
  const [cloth, boots, hair, face, ...skins] = await Promise.all([
    ...['cloth', 'boots', 'hair', 'face', 'skin0', 'skin1', 'skin2', 'skin3'].map(n => bitmap(`assets/${n}.webp`)),
    document.fonts.load('700 100px Barlow') as Promise<never>,
  ]);
  skins.pop();
  const skin = layers(skins, skins[0].width);
  for (const s of skins) s.close();
  const numbers = finish(new THREE.CanvasTexture(drawNumberAtlas()), false);
  numbers.wrapS = numbers.wrapT = THREE.ClampToEdgeWrapping;
  return {
    skin, numbers,
    kit: layers([drawKitLayer(KITS.RSA), drawKitLayer(KITS.NZL)], KIT_SIZE),
    cloth: finish(new THREE.Texture(cloth), false),
    boots: finish(new THREE.Texture(boots), true),
    hair: finish(new THREE.Texture(hair), true),
    face: finish(new THREE.Texture(face), false),
    dirt: cloudTexture(createRng(5), 128),
  };
}

export function disposePlayerTextures(t: PlayerTextures): void {
  for (const texture of Object.values(t)) texture.dispose();
}
