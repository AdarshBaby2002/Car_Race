// Load the authored GLBs without rebuilding or merging their body panels.
window.ApexFleet = (() => {
  const models = {
    spectral: { name: 'Spectral GT RS', yaw: Math.PI / 2 },
    concept: { name: 'Car Concept', yaw: Math.PI },
    lamborghini: { name: 'Lamborghini Aventador', yaw: Math.PI },
    porsche: { name: 'Porsche 911 Carrera 4S', yaw: Math.PI },
    bmw: { name: 'BMW M4 Competition', yaw: Math.PI },
    bugatti: { name: 'Bugatti Chiron', yaw: Math.PI / 2 }
  };
  const cache = new Map();
  const surfaceLensCache = new Map();
  // A soft, elongated reflection is used for wet asphalt without a second scene render.
  function makeGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(64,64,1,64,64,62);
    gradient.addColorStop(0,'rgba(255,255,255,0.85)');
    gradient.addColorStop(.38,'rgba(255,255,255,0.34)');
    gradient.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=gradient; ctx.fillRect(0,0,128,128);
    return new THREE.CanvasTexture(canvas);
  }
  const glowTexture = makeGlowTexture();
  function createLightRig(target, bounds, lampMaterials, anchors) {
    const rig=new THREE.Group();
    const spot=new THREE.SpotLight(0xfff1d7,0,48,.25,.85,1.6);
    const front=anchors.head.length
      ? new THREE.Vector3().addVectors(
          anchors.head.reduce((a,b)=>a.x<b.x?a:b),
          anchors.head.reduce((a,b)=>a.x>b.x?a:b)).multiplyScalar(.5)
      : new THREE.Vector3(0,bounds.max.y*.5,bounds.min.z);
    spot.visible=false;
    spot.position.copy(front);
    spot.target.position.set(front.x,0, bounds.min.z-25);
    rig.add(spot,spot.target);
    // Wet-road reflections start directly beneath each rear lamp.
    const rearGlows=[];
    const rearAnchors=[-1,1].map(side=>{
      const group=anchors.tail.filter(p=>Math.sign(p.x)===side);
      if(!group.length) return null;
      return group.reduce((sum,p)=>sum.add(p),new THREE.Vector3()).multiplyScalar(1/group.length);
    }).filter(Boolean);
    for(const anchor of rearAnchors) {
      const mat=new THREE.MeshBasicMaterial({map:glowTexture,color:0xff160c,transparent:true,
        opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2});
      const plane=new THREE.Mesh(new THREE.PlaneGeometry(.55,2.4),mat);
      plane.rotation.x=-Math.PI/2;
      plane.position.set(anchor.x,.025,anchor.z+1.0);
      rig.add(plane); rearGlows.push(plane);
    }
    target.add(rig);
    return {rig,spot,rearGlows,lampMaterials,patchMaterials:anchors.patchMaterials || {head:[],tail:[]}};
  }
  function updateLights(target, headlights, braking, wet) {
    const lights=target.userData.vehicleLights;
    if(!lights) return;
    for(const mat of [...lights.lampMaterials.head,...lights.patchMaterials.head])
      mat.emissiveIntensity=headlights ? 2 : 0;
    for(const mat of [...lights.lampMaterials.tail,...lights.patchMaterials.tail])
      mat.emissiveIntensity=braking ? 3 : headlights ? .8 : .12;
    for(const mat of lights.patchMaterials.head) mat.visible=!!headlights;
    for(const mat of lights.patchMaterials.tail) mat.visible=!!(headlights || braking);
    lights.spot.intensity=headlights && target.userData.isFleetPlayer ? 55 : 0;
    lights.spot.visible=lights.spot.intensity>0;
    for(const glow of lights.rearGlows)
      glow.material.opacity=wet ? (braking ? .18 : headlights ? .055 : 0) : 0;
  }
  // Some models bake the lamps into the body mesh. Project small lens patches
  // onto the actual front/rear surface, using the fitted model's coordinates.
  function addSurfaceLenses(fitted,bounds,anchors,id) {
    const size=bounds.getSize(new THREE.Vector3());
    const ray=new THREE.Raycaster();
    const patches={head:[],tail:[]};
    const cached=surfaceLensCache.get(id), samples={};
    for(const kind of ['head','tail']) {
      if(anchors[kind].length) continue;
      const direction=kind==='head' ? 1 : -1;
      for(const side of [-1,1]) {
        const points=[];
        for(let row=0;row<2;row++) for(let col=0;col<5;col++) {
          const x=side*size.x*(.23+col*.038);
          const y=size.y*((kind==='head' ? .52 : .64)+row*.025+col*.008);
          const sampleKey=kind+':'+side+':'+row+':'+col;
          if(cached && sampleKey in cached) {
            points.push(cached[sampleKey] ? new THREE.Vector3(...cached[sampleKey]) : null);
          } else {
            ray.set(new THREE.Vector3(x,y,direction>0 ? bounds.min.z-1 : bounds.max.z+1),
              new THREE.Vector3(0,0,direction));
            const hit=ray.intersectObject(fitted,true)[0];
            const point=hit ? hit.point.clone().add(new THREE.Vector3(0,0,-direction*.006)) : null;
            points.push(point); samples[sampleKey]=point ? point.toArray() : null;
          }
        }
        if(points.some(p=>!p)) continue;
        const geometry=new THREE.BufferGeometry();
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(points.flatMap(p=>p.toArray()),3));
        const indices=[];
        for(let c=0;c<4;c++) indices.push(c,c+1,c+5,c+1,c+6,c+5);
        geometry.setIndex(indices); geometry.computeVertexNormals();
        const mat=new THREE.MeshStandardMaterial({color:kind==='head' ? 0xc9d9e9 : 0x650909,
          emissive:kind==='head' ? 0xfff1d7 : 0xff1008,emissiveIntensity:0,side:THREE.DoubleSide});
        fitted.add(new THREE.Mesh(geometry,mat));
        mat.visible=false;
        patches[kind].push(mat);
        anchors[kind].push(points[2].clone());
      }
    }
    if(!cached) surfaceLensCache.set(id,samples);
    anchors.patchMaterials=patches;
  }

  const decoder = new THREE.DRACOLoader().setDecoderConfig({ type: 'js' });
  decoder._loadLibrary = () => Promise.resolve(window.ApexDracoDecoder);
  function loadModel(id) {
    if (!models[id] || !window.ApexCarModels[id]) return Promise.reject(new Error('Unknown car'));
    if (!cache.has(id)) {
      cache.set(id, new Promise((resolve, reject) => {
        const loader = new THREE.GLTFLoader();
        loader.setDRACOLoader(decoder);
        loader.setMeshoptDecoder(window.MeshoptDecoder);
        const bytes = Uint8Array.from(atob(window.ApexCarModels[id]), c => c.charCodeAt(0));
        loader.parse(bytes.buffer, '', gltf => resolve(gltf.scene), reject);
      }).catch(error => {
        cache.delete(id);
        throw error;
      }));
    }
    return cache.get(id);
  }
  function install(target, id) {
    const request = (target.userData.fleetRequest || 0) + 1;
    target.userData.fleetRequest = request;
    return loadModel(id).then(source => {
      if (request !== target.userData.fleetRequest) return;
      const car = source.clone(true);
      const orientation = new THREE.Group();
      orientation.rotation.y = models[id].yaw;
      orientation.add(car);
      const fitted = new THREE.Group();
      fitted.add(orientation);
      let bounds = new THREE.Box3().setFromObject(fitted);
      const size = bounds.getSize(new THREE.Vector3());
      const scale = 4.45 / Math.max(size.x, size.z);
      if (!Number.isFinite(scale) || scale <= 0) throw new Error('Invalid car bounds');
      orientation.scale.setScalar(scale);
      bounds = new THREE.Box3().setFromObject(fitted);
      const center = bounds.getCenter(new THREE.Vector3());
      orientation.position.set(-center.x, -bounds.min.y, -center.z);
      fitted.updateMatrixWorld(true);
      const wheelNodes = [];
      car.traverse(node => {
        if (/^wheel_[fr][lr]$/i.test(node.name)) wheelNodes.push(node);
      });
      const spins = [];
      for (const node of wheelNodes) {
        const wheelBox = new THREE.Box3().setFromObject(node);
        if (wheelBox.isEmpty()) continue;
        const pivot = new THREE.Group();
        pivot.position.copy(wheelBox.getCenter(new THREE.Vector3()));
        fitted.add(pivot);
        fitted.updateMatrixWorld(true);
        pivot.attach(node);
        spins.push(pivot);
      }
      const paintMaterials = new Map();
      function upgradePaint(material) {
        if (!material) return material;
        // These assets include authored PBR layers and texture maps.
        if (id === 'spectral' || id === 'concept') return material;
        const name = material.name || '';
        const isRim = /rim|alloy/i.test(name);
        const isGlass = /glass|window|windshield/i.test(name);
        const isExcluded = /matte|carbon|tire|tyre|wheel|rim|alloy|rubber|trim|plastic|grill|mesh|light|brake|caliper|interior|seat|dash|exhaust|chrome/i.test(name);
        const isPaint = !isExcluded && /paint|body|chassis|exterior|lamborginhi|porsche|bmw|bugatti|coat|metal/i.test(name);
        if (!isPaint && !isGlass && !isRim) return material;
        if (paintMaterials.has(material)) return paintMaterials.get(material);
        const paint = new THREE.MeshPhysicalMaterial();
        for (const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap','side','transparent','opacity']) {
          if (material[key] !== undefined) paint[key] = material[key];
        }
        if (material.color) paint.color.copy(material.color);
        if (material.normalScale) paint.normalScale.copy(material.normalScale);
        if (isRim) {
          paint.color.multiplyScalar(0.48);
          paint.metalness = 0.8;
          paint.roughness = 0.3;
          paint.envMapIntensity = 0.85;
        } else if (isGlass) {
          paint.metalness = 0.08;
          paint.roughness = 0.04;
          paint.clearcoat = 1.0;
          paint.clearcoatRoughness = 0.02;
          paint.envMapIntensity = 0.85;
        } else {
          paint.metalness = 0.65;
          paint.roughness = 0.16;
          paint.clearcoat = 1.0;
          paint.clearcoatRoughness = 0.15;
          paint.envMapIntensity = 0.85;
        }
        paint.name = material.name;
        paintMaterials.set(material, paint);
        return paint;
      }
      const lampMaterials={head:[],tail:[]}, lampCache=new Map();
      const anchors={head:[],tail:[]};
      fitted.updateMatrixWorld(true);
      function prepareLamp(material,node) {
        if(!material) return material;
        const name=material.name || '';
        let kind=/headlight|headlamp|lamphead/i.test(name) ? 'head'
          : /brakelight|taillight|tail lamp|tail_lamp|lamptail|redlight/i.test(name) ? 'tail' : null;
        // Porsche uses a shared "lights" material at both ends.
        if(!kind && /^lights$/i.test(name)) {
          const box=new THREE.Box3().setFromObject(node);
          kind=box.getCenter(new THREE.Vector3()).z<0 ? 'head' : 'tail';
        }
        if(!kind || !material.emissive) return material;
        const box=new THREE.Box3().setFromObject(node);
        if(!box.isEmpty()) anchors[kind].push(box.getCenter(new THREE.Vector3()));
        const key=material.uuid+kind;
        if(lampCache.has(key)) return lampCache.get(key);
        const copy=material.clone();
        copy.emissive.setHex(kind==='head' ? 0xfff1d7 : 0xff1008);
        copy.emissiveIntensity=kind==='head' ? 0 : .12;
        lampCache.set(key,copy); lampMaterials[kind].push(copy);
        return copy;
      }
      car.traverse(node => {
        if (node.isMesh) {
          node.material = Array.isArray(node.material) ? node.material.map(upgradePaint) : upgradePaint(node.material);
          node.material=Array.isArray(node.material) ? node.material.map(m=>prepareLamp(m,node)) : prepareLamp(node.material,node);
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      const lightBounds=new THREE.Box3().setFromObject(fitted);
      if(!anchors.head.length || !anchors.tail.length) addSurfaceLenses(fitted,lightBounds,anchors,id);
      if (target.userData.fleetModel) target.remove(target.userData.fleetModel);
      target.userData.chassisGroup.visible = false;
      for (const wheel of target.userData.wheels) {
        if (wheel.parent) wheel.parent.visible = false;
      }
      target.add(fitted);
      if(target.userData.vehicleLights) target.remove(target.userData.vehicleLights.rig);
      target.userData.vehicleLights=createLightRig(target,lightBounds,lampMaterials,anchors);
      target.userData.fleetModel = fitted;
      target.userData.fleetId = id;
      target.userData.fleetWheels = spins;
      window.dispatchEvent(new Event('apex-model-loaded'));
      if (target.userData.isFleetPlayer) {
        document.getElementById('fleetStatus').textContent = models[id].name;
      }
    }).catch(error => {
      console.error('Unable to load ' + models[id].name, error);
      throw error;
    });
  }
  return { models, install, updateLights };
})();
