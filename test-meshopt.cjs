const fs = require('fs');
const decoderModule = require('./assets/models/meshopt_decoder.js');
const MeshoptDecoder = decoderModule.MeshoptDecoder || decoderModule;
(async () => {
  await MeshoptDecoder.ready;
  for (const file of ['bmw-m4-web.glb', 'bugatti-chiron.glb']) {
    const b = fs.readFileSync('assets/models/' + file);
    const n = b.readUInt32LE(12);
    const j = JSON.parse(b.toString('utf8', 20, 20 + n));
    const bin = b.subarray(20 + n + 8);
    let count = 0;
    for (const view of j.bufferViews) {
      const e = view.extensions?.EXT_meshopt_compression;
      if (!e) continue;
      MeshoptDecoder.decodeGltfBuffer(new Uint8Array(e.count * e.byteStride),
        e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength),
        e.mode, e.filter);
      count++;
    }
    console.log(file, count, 'decoded');
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
