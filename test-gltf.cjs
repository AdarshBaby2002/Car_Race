// Headless geometry/parse smoke test. Browser image decoding is stubbed here.
global.THREE = require('./assets/models/three.min.js');
global.self = global;
global.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
global.Image = class {
  constructor() { this.height = 1; }
  set src(value) { queueMicrotask(() => this.onload?.()); }
};
global.ProgressEvent = global.ProgressEvent || class ProgressEvent {};
require('./assets/models/GLTFLoader.js');
const mod = require('./assets/models/meshopt_decoder.js');
const meshopt = mod.MeshoptDecoder || mod;
const fs = require('fs');
(async () => {
  for (const file of ['lamborghini-aventador.glb', 'bmw-m4-web.glb', 'bugatti-chiron.glb']) {
    const data = fs.readFileSync('assets/models/' + file);
    const loader = new THREE.GLTFLoader().setMeshoptDecoder(meshopt);
    const gltf = await new Promise((resolve, reject) =>
      loader.parse(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '', resolve, reject));
    const box = new THREE.Box3().setFromObject(gltf.scene);
    if (box.isEmpty()) throw new Error('Empty model: ' + file);
    console.log(file, 'bounds', box.getSize(new THREE.Vector3()).toArray().map(n => n.toFixed(2)));
  }
  const bundle = fs.readFileSync('environment-data.js', 'utf8');
  const env = JSON.parse(bundle.slice('window.ApexEnvironment = '.length, -1));
  for (const key of ['tree', 'coastal', 'fir', 'grass']) {
    const data = Buffer.from(env[key], 'base64');
    const gltf = await new Promise((resolve, reject) =>
      new THREE.GLTFLoader().parse(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '', resolve, reject));
    const box = new THREE.Box3().setFromObject(gltf.scene);
    if (box.isEmpty()) throw new Error('Empty plant: ' + key);
    console.log(key, 'bounds', box.getSize(new THREE.Vector3()).toArray().map(n => n.toFixed(2)));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
