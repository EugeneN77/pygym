import * as THREE from 'three';

export interface PlayerTextures {
  /** Four skins, darkest first. */
  skin: THREE.DataArrayTexture;
  /** Fold direction in red and green, soft shadow in blue. */
  cloth: THREE.Texture;
  boots: THREE.Texture;
  hair: THREE.Texture;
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

export async function loadPlayerTextures(): Promise<PlayerTextures> {
  const [cloth, boots, hair, ...skins] = await Promise.all(
    ['cloth', 'boots', 'hair', 'skin0', 'skin1', 'skin2', 'skin3'].map(n => bitmap(`assets/${n}.webp`)));
  const { width, height } = skins[0], layer = width * height * 4, data = new Uint8Array(layer * skins.length);
  const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
  skins.forEach((image, i) => {
    pen.drawImage(image, 0, 0);
    data.set(pen.getImageData(0, 0, width, height).data, i * layer);
    image.close();
  });
  return {
    skin: finish(new THREE.DataArrayTexture(data, width, height, skins.length), true),
    cloth: finish(new THREE.Texture(cloth), false),
    boots: finish(new THREE.Texture(boots), true),
    hair: finish(new THREE.Texture(hair), true),
  };
}

export function disposePlayerTextures(t: PlayerTextures): void {
  for (const texture of Object.values(t)) texture.dispose();
}
