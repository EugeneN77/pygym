import * as THREE from 'three';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const renderer = new THREE.WebGLRenderer({ canvas });
renderer.setSize(innerWidth, innerHeight, false);
renderer.setClearColor(0x0b1d14);
renderer.clear();
