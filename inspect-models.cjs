const fs = require('fs');
const THREE = require('./assets/models/three.min.js');
for (const file of ['lamborghini-aventador.glb','porsche-911.glb','bmw-m4-web.glb','bugatti-chiron.glb']) {
  const b = fs.readFileSync('assets/models/' + file);
  const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  const found = [];
  function walk(i, parent) {
    const n = j.nodes[i];
    const m = n.matrix ? new THREE.Matrix4().fromArray(n.matrix) :
      new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0,0,0])),
        new THREE.Quaternion(...(n.rotation || [0,0,0,1])),
        new THREE.Vector3(...(n.scale || [1,1,1])));
    m.premultiply(parent);
    const materialName = n.mesh !== undefined ? (j.materials[j.meshes[n.mesh].primitives[0].material]?.name || '') : '';
    if (n.mesh !== undefined && (/front|rear|head|tail|wheel|bumper|light|body/i.test(n.name || '') || /head|tail|light|paint/i.test(materialName))) {
      const a = j.accessors[j.meshes[n.mesh].primitives[0].attributes.POSITION];
      if (a.min && a.max) {
        const box = new THREE.Box3(new THREE.Vector3(...a.min), new THREE.Vector3(...a.max)).applyMatrix4(m);
        const c = box.getCenter(new THREE.Vector3());
        found.push([n.name, materialName, ...c.toArray().map(v => +v.toFixed(2))]);
      }
    }
    for (const child of n.children || []) walk(child, m);
  }
  for (const root of j.scenes[j.scene || 0].nodes) walk(root, new THREE.Matrix4());
  console.log(file, found.slice(0, 18));
}
