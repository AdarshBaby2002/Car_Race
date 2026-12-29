// Photographic CC0 surface maps and instanced, simplified CC0 plant meshes.
window.ApexEnvironmentRuntime = (() => {
  function surfaceMaps(name) {
    const source = window.ApexEnvironment.maps[name];
    const loader = new THREE.TextureLoader();
    function map(uri, color) {
      const texture = loader.load(uri, loaded => {
        if (!color || name !== 'leafy_grass') return;
        const canvas = document.createElement('canvas');
        canvas.width = loaded.image.width; canvas.height = loaded.image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(loaded.image,0,0);
        const pixels = ctx.getImageData(0,0,canvas.width,canvas.height);
        for (let i=0;i<pixels.data.length;i+=4) {
          const r=pixels.data[i], g=pixels.data[i+1], b=pixels.data[i+2];
          const l=.25*r+.65*g+.10*b;
          pixels.data[i]=r*.18+l*.82*.82;
          pixels.data[i+1]=g*.18+l*1.01*.82;
          pixels.data[i+2]=b*.18+l*.64*.82;
        }
        ctx.putImageData(pixels,0,0);
        loaded.image = canvas; loaded.needsUpdate = true;
      });
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 8;
      if (color) texture.encoding = THREE.sRGBEncoding;
      return texture;
    }
    return {
      map: map(source.color, true),
      normalMap: map(source.normal, false),
      roughnessMap: map(source.rough, false)
    };
  }
  function plants(scene, treeCount, grassCount) {
    const result = { trees: null, treeVariants: {}, grass: null, grassVisible: true };
    const treeCounts = {};
    const farTreeVariants = {}, farCounts = {};
    let focusZ=0, trackCurve=()=>0, visibleGrassCount=0, detail=0;
    const canopyCanvas = document.createElement('canvas');
    canopyCanvas.width = canopyCanvas.height = 512;
    const canopyTexture = new THREE.CanvasTexture(canopyCanvas);
    canopyTexture.encoding = THREE.sRGBEncoding;
    canopyTexture.anisotropy = 4;
    const canopy = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),
      new THREE.MeshStandardMaterial({ map: canopyTexture, alphaTest: .28,
        side: THREE.DoubleSide, roughness: .95 }), treeCount * 24);
    canopy.count = 0; canopy.castShadow = true; canopy.receiveShadow = true;
    canopy.frustumCulled = false; scene.add(canopy);
    const farCanopy = new THREE.InstancedMesh(canopy.geometry,canopy.material,treeCount*24);
    farCanopy.count=0; farCanopy.frustumCulled=false; farCanopy.receiveShadow=true; scene.add(farCanopy);
    const atlas = new Image();
    atlas.onload = () => {
      const ctx = canopyCanvas.getContext('2d');
      let seed = 45783;
      const rand = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
      for (let cluster=0;cluster<9;cluster++) {
        const a=cluster*2.39996, radius=cluster ? 70+rand()*85 : 0;
        const cx=256+Math.cos(a)*radius, cy=256+Math.sin(a)*radius*.82;
        for (let leaf=0;leaf<32;leaf++) {
          const angle=rand()*Math.PI*2, dist=Math.sqrt(rand())*70;
          ctx.save();
          ctx.translate(cx+Math.cos(angle)*dist,cy+Math.sin(angle)*dist*.75);
          ctx.rotate(angle+(rand()-.5)*1.3);
          const size=25+rand()*25;
          ctx.drawImage(atlas,27,52,175,100,-size/2,-size*.29,size,size*.58);
          ctx.restore();
        }
      }
      canopyTexture.needsUpdate = true;
    };
    atlas.src = window.ApexEnvironment.leafAtlas;
    const card = new THREE.Object3D(), cardMatrix = new THREE.Matrix4();
    let canopyCount = 0, farCanopyCount = 0;
    const loader = new THREE.GLTFLoader();
    function load(key, count, height, castShadow) {
      const bytes = Uint8Array.from(atob(window.ApexEnvironment[key]), c => c.charCodeAt(0));
      loader.parse(bytes.buffer, '', gltf => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const center = box.getCenter(new THREE.Vector3());
        const scale = height / (box.max.y - box.min.y);
        const normalize = new THREE.Matrix4().makeScale(scale, scale, scale);
        normalize.setPosition(-center.x * scale, -box.min.y * scale, -center.z * scale);
        const meshes = [];
        const farMeshes = [];
        root.traverse(node => {
          if (!node.isMesh) return;
          const transform = new THREE.Matrix4().multiplyMatrices(normalize, node.matrixWorld);
          const geometry = node.geometry.clone().applyMatrix4(transform);
          const material = node.material.clone();
          if (key === 'grass' || material.name.includes('leaves') || material.name.includes('twigs')) {
            material.transparent = false;
            material.depthWrite = true;
            material.alphaTest = 0.4;
          }
          const inst = new THREE.InstancedMesh(geometry, material, count);
          inst.castShadow = castShadow;
          inst.receiveShadow = true;
          if (key === 'grass') inst.visible = result.grassVisible;
          inst.frustumCulled = false;
          // Keep instances offscreen until the first placement update.
          const hidden = new THREE.Matrix4().makeTranslation(0, -10000, 0);
          for (let i = 0; i < count; i++) inst.setMatrixAt(i, hidden);
          if (key !== 'grass') inst.count = 0;
          scene.add(inst);
          meshes.push(inst);
          if (key !== 'grass') {
            const far = new THREE.InstancedMesh(geometry,material,count);
            far.count=0; far.frustumCulled=false; far.receiveShadow=true;
            scene.add(far); farMeshes.push(far);
          }
        });
        if (key === 'grass') result.grass = meshes;
        else {
          result.treeVariants[key] = meshes;
          farTreeVariants[key] = farMeshes;
          if (key === 'tree') result.trees = meshes;
        }
      }, undefined, error => console.warn('Plant model failed to load', key, error));
    }
    load('tree', treeCount, 6.8, true);
    load('coastal', treeCount, 6.2, true);
    load('fir', treeCount, 8.5, true);
    load('grass', grassCount, 0.45, false);
    result.place = (meshes, index, matrix) => {
      if (!meshes) return;
      const e=matrix.elements, z=e[14];
      if (z > focusZ+18 || z < focusZ-[70,52,38][detail] || Math.abs(e[12]-trackCurve(z)) > 38) return;
      const slot=visibleGrassCount++;
      for (const mesh of meshes) {
        mesh.setMatrixAt(slot, matrix);
      }
    };
    result.beginTrees = (z,curve,budget=0) => {
      focusZ=z; trackCurve=curve; detail=budget; visibleGrassCount=0;
      canopyCount = farCanopyCount = 0;
      for (const key of Object.keys(result.treeVariants)) treeCounts[key] = farCounts[key] = 0;
    };
    result.placeTree = (index, matrix, variant) => {
      const e=matrix.elements, z=e[14], distance=focusZ-z;
      if (e[13] < -9000 || distance < -30 || distance > [185,145,110][detail] ||
          Math.abs(e[12]-trackCurve(z)) > Math.max(38,distance*1.1+26)) return;
      const selected = result.treeVariants[variant] ? variant : 'tree';
      const meshes = result.treeVariants[selected];
      if (!meshes) return;
      const near = distance < [60,45,32][detail];
      const slot = near ? treeCounts[selected]++ : farCounts[selected]++;
      for (const mesh of (near ? meshes : farTreeVariants[selected])) mesh.setMatrixAt(slot, matrix);
      // Use the authored tree foliage and its alpha textures directly.
      // Extra intersecting cards made the crowns look flat and noisy.
    };
    result.endTrees = () => {
      for (const mesh of result.grass || []) {
        mesh.count=visibleGrassCount; mesh.instanceMatrix.needsUpdate=true;
      }
      canopy.count = canopyCount;
      canopy.instanceMatrix.needsUpdate = true;
      farCanopy.count = farCanopyCount;
      farCanopy.instanceMatrix.needsUpdate = true;
      for (const [key, meshes] of Object.entries(result.treeVariants)) {
        for (const mesh of meshes) {
          mesh.count = treeCounts[key] || 0;
          mesh.instanceMatrix.needsUpdate = true;
        }
        for (const mesh of farTreeVariants[key] || []) {
          mesh.count = farCounts[key] || 0;
          mesh.instanceMatrix.needsUpdate = true;
        }
      }
    };
    return result;
  }
  return { surfaceMaps, plants };
})();
