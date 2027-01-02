// Original playfield artwork, painted on a canvas at load.
import * as THREE from 'three';
import type { P } from '../table';
const S = 72, W = 20 * S, H = 37 * S;
const X = (x: number) => (x + 10) * S, Y = (y: number) => (34.5 - y) * S;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
type C = CanvasRenderingContext2D;
const poly = (c: C, pts: P[], close = true) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)))); if (close) c.closePath(); };
const blob = (c: C, x: number, y: number, r: number, col: string) => { const g = c.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * S); g.addColorStop(0, col); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(0, 0, W, H); };
function bolt(c: C, x: number, y: number, a: number, len: number, w: number) {
  c.lineWidth = w; c.beginPath(); c.moveTo(X(x), Y(y));
  const n = Math.ceil(len / 0.45), kids: [number, number, number][] = [];
  for (let i = 0; i < n; i++) { a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * 0.45; y += Math.sin(a) * 0.45; c.lineTo(X(x), Y(y)); if (rnd() < 0.2) kids.push([x, y, a + (rnd() < 0.5 ? 0.9 : -0.9)]); }
  c.stroke(); if (w > 1.5) for (const k of kids) bolt(c, ...k, len * 0.5, w * 0.6);
}
function label(c: C, text: string, x: number, y: number, size: number, col: string, rot = 0) {
  c.save(); c.translate(X(x), Y(y)); c.rotate(-rot); c.font = `800 ${size * S}px "Saira Condensed", "Arial Narrow", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(text, 0, 0); c.restore();
}
const tex = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const canvas = (w: number, h: number): [HTMLCanvasElement, C] => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d')!]; };

export function playfield() {
  const [cv, c] = canvas(W, H);
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a1450'); g.addColorStop(0.5, '#16246e'); g.addColorStop(1, '#1b0f45'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  blob(c, -5, 26, 8, 'rgba(150,40,140,.45)'); blob(c, 4, 23, 7, 'rgba(20,110,170,.45)'); blob(c, 0, 8.7, 9, 'rgba(20,150,170,.35)'); blob(c, 6, 14, 6, 'rgba(190,50,60,.3)'); blob(c, -7, 12, 6, 'rgba(120,40,170,.4)');
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.6})`; const r = rnd() ** 4 * 3 + 0.6; c.beginPath(); c.arc(rnd() * W, rnd() * H, r, 0, 7); c.fill(); }
  c.strokeStyle = 'rgba(70,210,220,.3)'; for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; bolt(c, 3.4 * Math.cos(a), 8.7 + 3.4 * Math.sin(a), a, 5 + rnd() * 5, 3.5); }
  c.globalCompositeOperation = 'source-over';
  // Crown of spikes above the drain
  const spikes: P[] = [[-5.2, -2]]; for (const [x, h] of [[-3.6, 2.6], [-2.5, 4.4], [-1.3, 5.3], [0, 4.5], [1.3, 5.3], [2.5, 4.4], [3.6, 2.6]] as P[]) spikes.push([x * 0.92 - 0.35 * Math.sign(x || 1) * 0, h], [x + 0.62, h > 5 ? 1.9 : 1.2]);
  spikes.push([5.2, -2]); poly(c, spikes); const cg = c.createLinearGradient(0, Y(5.5), 0, Y(-1)); cg.addColorStop(0, '#ff5fa8'); cg.addColorStop(0.45, '#8a3fd0'); cg.addColorStop(1, '#4a1f93'); c.fillStyle = cg; c.fill(); c.lineWidth = 7; c.strokeStyle = '#2a0d55'; c.stroke();
  // Reactor sun and ring
  c.beginPath(); c.arc(X(0), Y(8.7), 3.35 * S, 0, 7); c.fillStyle = '#0b1440'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#2fb6bd'; c.stroke();
  const sun = c.createRadialGradient(X(0), Y(8.7), 0, X(0), Y(8.7), 2.3 * S); sun.addColorStop(0, '#f2fff4'); sun.addColorStop(0.25, '#6df0e2'); sun.addColorStop(0.7, '#138fa5'); sun.addColorStop(1, '#0a3b5c');
  c.beginPath(); c.arc(X(0), Y(8.7), 2.3 * S, 0, 7); c.fillStyle = sun; c.fill();
  c.strokeStyle = 'rgba(220,255,250,.35)'; for (let i = 0; i < 40; i++) { const a = rnd() * 7, r = 0.5 + rnd() * 0.5; c.lineWidth = 1 + rnd() * 3; c.beginPath(); c.moveTo(X(r * Math.cos(a)), Y(8.7 + r * Math.sin(a))); const q = 1.2 + rnd(); c.lineTo(X(q * Math.cos(a)), Y(8.7 + q * Math.sin(a))); c.stroke(); }
  // Comet pointing into the fuel orbit
  const fire = c.createLinearGradient(X(2), Y(12.6), X(6), Y(19)); fire.addColorStop(0, 'rgba(255,90,60,0)'); fire.addColorStop(0.35, '#e8413c'); fire.addColorStop(1, '#ffc24d');
  poly(c, [[1.6, 12.2], [3.0, 14.9], [2.9, 15.9], [4.0, 17.1], [4.0, 18.2], [5.6, 19.4], [5.7, 17.6], [4.9, 16.2], [5.0, 15.1], [3.8, 14.2], [3.6, 13.3]]); c.fillStyle = fire; c.fill();
  // Arrows: wormhole lane and ramp
  poly(c, [[-4.1, 12.2], [-5.1, 13.4], [-7.0, 16.6], [-6.1, 17.1], [-4.3, 14.2], [-3.6, 13.9]]); c.fillStyle = '#e0449c'; c.fill();
  c.fillStyle = '#9d6bf0'; for (let i = 0; i < 4; i++) { const x = -1.55 - i * 0.25, y = 12.8 + i * 0.9; poly(c, [[x - 0.65, y], [x, y + 0.75], [x + 0.65, y], [x + 0.65, y - 0.35], [x, y + 0.4], [x - 0.65, y - 0.35]]); c.fill(); }
  // Hole rings
  for (const [x, y, col] of [[-8.3, 20.55, '#4de0b0'], [-6.6, 16.75, '#4de0b0'], [6.25, 11.6, '#ffc24d']] as [number, number, string][]) { c.beginPath(); c.arc(X(x), Y(y), 0.72 * S, 0, 7); c.fillStyle = col; c.fill(); c.beginPath(); c.arc(X(x), Y(y), 0.56 * S, 0, 7); c.fillStyle = '#04030c'; c.fill(); }
  c.fillStyle = '#2a1650'; c.fillRect(X(7.95), Y(23), 1.25 * S, 26 * S); c.fillStyle = 'rgba(255,194,77,.55)'; for (let y = 4; y < 23; y += 2.4) { poly(c, [[8.15, y], [8.58, y + 0.55], [9.0, y], [9.0, y - 0.3], [8.58, y + 0.25], [8.15, y - 0.3]]); c.fill(); }
  label(c, 'FUEL', 4.15, 15.6, 0.62, '#2a0d20', 1.05); label(c, 'HYPERSPACE', 3.9, 11.6, 0.5, '#ffd88a', -0.15); label(c, 'WORMHOLE', -5.35, 15.1, 0.46, '#fff', 2.12 - Math.PI);
  label(c, 'RAMP', -1.2, 11.95, 0.5, '#d5bcff'); label(c, 'SHIELD', -4.35, 11.8, 0.4, '#8ff0ff', Math.PI / 2); label(c, 'CARGO', 4.55, 14, 0.4, '#ffd88a', Math.PI / 2);
  label(c, 'MISSION', 0.05, 17.75, 0.46, '#ffe9a8', -0.24); label(c, 'RELAY', -2.5, 24.75, 0.42, '#ffe9a8', 0.56);
  return tex(cv);
}
export function rampTexture() {
  const [cv, c] = canvas(128, 256); c.fillStyle = '#6a2fb5'; c.fillRect(0, 0, 128, 256); c.fillStyle = '#b98aff';
  for (let i = 0; i < 2; i++) { const y = i * 128; c.beginPath(); c.moveTo(0, y + 60); c.lineTo(64, y + 10); c.lineTo(128, y + 60); c.lineTo(128, y + 110); c.lineTo(64, y + 60); c.lineTo(0, y + 110); c.fill(); }
  const t = tex(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function backglass() {
  const [cv, c] = canvas(1536, 420); const g = c.createLinearGradient(0, 0, 1536, 420); g.addColorStop(0, '#3a1470'); g.addColorStop(0.5, '#b03078'); g.addColorStop(1, '#ff7a4a'); c.fillStyle = g; c.fillRect(0, 0, 1536, 420);
  for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * 0.8})`; c.fillRect(rnd() * 1536, rnd() * 420, 3, 3); }
  const s = c.createRadialGradient(768, 430, 20, 768, 430, 420); s.addColorStop(0, '#fff3c4'); s.addColorStop(0.5, 'rgba(255,190,90,.7)'); s.addColorStop(1, 'transparent'); c.fillStyle = s; c.fillRect(0, 0, 1536, 420);
  c.font = 'italic 800 270px "Saira Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 34; c.strokeStyle = '#1d0a3c'; c.strokeText('NOVA DRIFT', 768, 215); c.fillStyle = '#fff6dc'; c.fillText('NOVA DRIFT', 768, 215);
  return tex(cv);
}
export const TABLE_TEX = { w: 20, h: 37, top: 34.5 };
export function nightSky() {
  const [cv, c] = canvas(1600, 1000); const g = c.createLinearGradient(0, 0, 0, 1000); g.addColorStop(0, '#1d0c3a'); g.addColorStop(0.6, '#130826'); g.addColorStop(1, '#0b0416'); c.fillStyle = g; c.fillRect(0, 0, 1600, 1000);
  for (const [x, y, r, col] of [[250, 760, 480, 'rgba(160,40,110,.28)'], [1380, 260, 520, 'rgba(30,110,160,.28)']] as [number, number, number, string][]) { const b = c.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, col); b.addColorStop(1, 'transparent'); c.fillStyle = b; c.fillRect(0, 0, 1600, 1000); }
  for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(255,240,255,${rnd() * 0.6})`; c.beginPath(); c.arc(rnd() * 1600, rnd() * 1000, rnd() ** 3 * 1.8 + 0.4, 0, 7); c.fill(); }
  return tex(cv);
}
