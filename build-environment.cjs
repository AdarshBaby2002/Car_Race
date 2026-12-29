// Pack selected Poly Haven CC0 glTF plants into compact, self-contained GLBs.
const fs = require('fs');
const path = require('path');
const simplify = require('./assets/environment-source/meshopt_simplifier.js');
const root = path.join(__dirname, 'assets/environment-source');
const componentBytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function packPlant(name, selectedNode, triangleTargets) {
  const dir = path.join(root, name);
  const source = JSON.parse(fs.readFileSync(path.join(dir, name + '.gltf')));
  const input = fs.readFileSync(path.join(dir, source.buffers[0].uri));
  const node = source.nodes[selectedNode];
  const mesh = source.meshes[node.mesh];
  const chunks = [], views = [], accessors = [];
  let length = 0;
  function append(bytes, target) {
    const padding = (4 - length % 4) % 4;
    if (padding) { chunks.push(Buffer.alloc(padding)); length += padding; }
    const view = { buffer: 0, byteOffset: length, byteLength: bytes.length };
    if (target) view.target = target;
    chunks.push(bytes);
    length += bytes.length;
    views.push(view);
    return views.length - 1;
  }
  function rawAccessor(index) {
    const a = source.accessors[index], v = source.bufferViews[a.bufferView];
    const stride = componentBytes[a.componentType] * components[a.type];
    const result = Buffer.alloc(a.count * stride);
    const start = (v.byteOffset || 0) + (a.byteOffset || 0);
    for (let i = 0; i < a.count; i++) {
      const offset = start + i * (v.byteStride || stride);
      input.copy(result, i * stride, offset, offset + stride);
    }
    return { a, bytes: result, stride };
  }
  const primitives = mesh.primitives.map((p, pi) => {
    const attrs = Object.fromEntries(Object.entries(p.attributes).map(([k,v]) => [k, rawAccessor(v)]));
    const pos = attrs.POSITION;
    const positions = new Float32Array(pos.a.count * 3);
    for (let i = 0; i < positions.length; i++) positions[i] = pos.bytes.readFloatLE(i * 4);
    const idx = rawAccessor(p.indices);
    const indices = new Uint32Array(idx.a.count);
    for (let i = 0; i < indices.length; i++) {
      indices[i] = idx.a.componentType === 5123 ? idx.bytes.readUInt16LE(i * 2) :
        idx.a.componentType === 5125 ? idx.bytes.readUInt32LE(i * 4) : idx.bytes[i];
    }
    const target = Math.min(indices.length, triangleTargets[pi] * 3);
    const [reduced] = simplify.simplify(indices, positions, 3, target, 0.08);
    const remap = new Map(), old = [];
    const mapped = Uint32Array.from(reduced, index => {
      if (!remap.has(index)) { remap.set(index, old.length); old.push(index); }
      return remap.get(index);
    });
    const newAttrs = {};
    for (const [key, attr] of Object.entries(attrs)) {
      const bytes = Buffer.alloc(old.length * attr.stride);
      old.forEach((index, i) => attr.bytes.copy(bytes, i * attr.stride, index * attr.stride, (index + 1) * attr.stride));
      const a = { ...attr.a, bufferView: append(bytes, 34962), count: old.length };
      delete a.byteOffset;
      // Original bounds still enclose the simplified geometry.
      accessors.push(a);
      newAttrs[key] = accessors.length - 1;
    }
    const ib = Buffer.alloc(mapped.length * 4);
    mapped.forEach((value, i) => ib.writeUInt32LE(value, i * 4));
    accessors.push({ bufferView: append(ib, 34963), componentType: 5125, count: mapped.length, type: 'SCALAR' });
    console.log(name, pi, indices.length / 3, '->', mapped.length / 3, 'triangles');
    return { ...p, attributes: newAttrs, indices: accessors.length - 1 };
  });
  const images = source.images.map(image => {
    const leaf = (['tree_small_02', 'island_tree_02'].includes(name) && image.uri.includes('leaves_diff')) ||
      (name === 'fir_sapling_medium' && image.uri.includes('twigs_diff')) ||
      (name === 'grass_medium_01' && image.uri.includes('diff'));
    const uri = leaf ? image.uri.replace(/\.jpg$/i, '.png') : image.uri;
    const data = fs.readFileSync(path.join(dir, decodeURIComponent(uri)));
    return { bufferView: append(data), mimeType: leaf ? 'image/png' : 'image/jpeg', name: image.name || uri };
  });
  const gltf = {
    ...source, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ ...node, mesh: 0 }], meshes: [{ ...mesh, primitives }],
    images, accessors, bufferViews: views, buffers: [{ byteLength: length }]
  };
  const json = Buffer.from(JSON.stringify(gltf));
  const jsonPadded = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const bin = Buffer.concat(chunks);
  const binPadded = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]);
  const header = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  header.writeUInt32LE(0x46546c67); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonPadded.length + 8 + binPadded.length, 8);
  jh.writeUInt32LE(jsonPadded.length); jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(binPadded.length); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jh, jsonPadded, bh, binPadded]);
}

(async () => {
  await simplify.ready;
  const tree = packPlant('tree_small_02', 0, [1800, 9000, 2200]);
  const coastal = packPlant('island_tree_02', 0, [2200, 10000, 2000]);
  const fir = packPlant('fir_sapling_medium', 0, [1400, 7000, 1200]);
  const grass = packPlant('grass_medium_01', 9, [900]);
  function texture(name, type) {
    return 'data:image/jpeg;base64,' + fs.readFileSync(path.join(root, name, 'textures', name + '_' + type + '_1k.jpg')).toString('base64');
  }
  const maps = {};
  for (const name of ['aerial_asphalt_01', 'forest_floor']) {
    maps[name] = {
      color: texture(name, 'diff'), normal: texture(name, 'nor_gl'),
      rough: texture(name, name === 'forest_floor' ? 'arm' : 'rough')
    };
  }
  for (const name of ['leafy_grass', 'asphalt_track']) {
    const readMap = file => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(root, name, file + '.jpg')).toString('base64');
    maps[name] = { color: readMap('Diffuse'), normal: readMap('nor_gl'), rough: readMap('Rough') };
  }
  fs.writeFileSync(path.join(__dirname, 'environment-data.js'),
    'window.ApexEnvironment = ' + JSON.stringify({
      maps, leafAtlas: 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'tree_small_02/textures/tree_small_02_leaves_diff_1k.png')).toString('base64'),
      tree: tree.toString('base64'), coastal: coastal.toString('base64'),
      fir: fir.toString('base64'), grass: grass.toString('base64')
    }) + ';');
})().catch(error => { console.error(error); process.exitCode = 1; });
