// Textured CC0 architectural models, instanced in street and skyline layers.
window.ApexCity = (() => {
  const heights = {
    'realistic-city-building': 14, 'brick-apartment-building': 17,
    'art-deco-skyscraper': 54, 'glass-skyscraper-tower': 68,
    'modern-office-building': 22, 'hotel-building': 25,
    'downtown-storefront-row': 7, 'new-york-city-building': 31
  };
  function create(scene) {
    if (!window.ApexCityData) return null;
    const models = {}, loader = new THREE.GLTFLoader();
    let lastArgs = null, lastKey = '', completed = 0;
    const dummy = new THREE.Object3D(), tint = new THREE.Color();
    const near = ['realistic-city-building','brick-apartment-building','modern-office-building',
      'hotel-building','downtown-storefront-row'];
    const far = ['art-deco-skyscraper','glass-skyscraper-tower','new-york-city-building',
      'modern-office-building'];
    function random(n) { const v=Math.sin(n*127.1+311.7)*43758.5453; return v-Math.floor(v); }
    for (const [name, encoded] of Object.entries(window.ApexCityData)) {
      const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
      loader.parse(bytes.buffer,'',gltf=>{
        const root=gltf.scene; root.updateMatrixWorld(true);
        const box=new THREE.Box3().setFromObject(root);
        const size=box.getSize(new THREE.Vector3()), center=box.getCenter(new THREE.Vector3());
        const scale=heights[name]/size.y;
        const normalize=new THREE.Matrix4().makeScale(scale,scale,scale);
        normalize.setPosition(-center.x*scale,-box.min.y*scale,-center.z*scale);
        const parts=[];
        root.traverse(node=>{
          if (!node.isMesh) return;
          const geo=node.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(normalize,node.matrixWorld));
          function reducedGeometry(level) {
            const lod=window.ApexCityLods?.[name]?.[level];
            if(!lod || !node.geometry.index) return geo;
            const raw=Uint8Array.from(atob(lod),c=>c.charCodeAt(0));
            const reduced=geo.clone();
            reduced.setIndex(new THREE.BufferAttribute(new Uint32Array(raw.buffer),1));
            return reduced;
          }
          for(const mat of (Array.isArray(node.material) ? node.material : [node.material])) {
            mat.userData.weatherSurface=true;
          }
          const meshes=[reducedGeometry(0),geo,reducedGeometry(1)].map((geometry,level)=>{
            const mesh=new THREE.InstancedMesh(geometry,node.material,64);
            mesh.count=0; mesh.frustumCulled=false; mesh.castShadow=level===1; mesh.receiveShadow=true;
            scene.add(mesh); return mesh;
          });
          parts.push(meshes);
        });
        models[name]={parts,width:size.x*scale,depth:size.z*scale,counts:[0,0,0]};
        completed++; lastKey='';
        if(lastArgs) update(...lastArgs);
      },undefined,error=>{
        console.warn('City model failed to load',name,error);
        completed++; lastKey=''; if(lastArgs) update(...lastArgs);
      });
    }
    // A shallow paved base anchors each model to the terrain.
    const pads=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
      new THREE.MeshStandardMaterial({color:0x777975,roughness:.94}),160);
    pads.count=0; pads.frustumCulled=false; pads.receiveShadow=true; scene.add(pads);
    function update(mode,playerZ,curve,height,detail=0) {
      lastArgs=[mode,playerZ,curve,height,detail];
      const cell=Math.floor(playerZ/28), key=mode+':'+cell+':'+detail;
      if(key===lastKey) return;
      lastKey=key;
      for(const model of Object.values(models)) {
        model.counts=[0,0,0];
        for(const pair of model.parts) for(const mesh of pair) mesh.count=0;
      }
      let padCount=0;
      if(mode==='city') for(let slot=cell-12;slot<=cell+2;slot++) for(const side of [-1,1]) {
        const seed=slot*13+side*71;
        for(let row=0;row<2;row++) {
          if(random(seed+row*31)<(row?.22:.12)) continue;
          const list=row?far:near;
          const name=list[Math.floor(random(seed+9+row*17)*list.length)];
          const model=models[name]; if(!model) continue;
          const scale=.88+random(seed+12+row)*.22;
          const z=slot*28+(random(seed+4)-.5)*3;
          if(z>playerZ+35 || z<playerZ-[230,190,155][detail]) continue;
          const offset=side*((row?49:15)+model.depth*scale/2+random(seed+3)*4);
          const x=curve(z)+offset, y=height(z,offset);
          const distance=Math.abs(z-playerZ);
          const level=distance<[55,42,32][detail]?1:distance<[85,62,45][detail]?0:2;
          const index=model.counts[level]++;
          if(index>=64) continue;
          dummy.position.set(x,y-.08,z);
          dummy.rotation.set(0,-side*Math.PI/2,0);
          const sx=scale*(.87+random(seed+41+row)*.24);
          const sy=scale*(.82+random(seed+52+row)*.38);
          const sz=scale*(.92+random(seed+63+row)*.15);
          dummy.scale.set(sx,sy,sz); dummy.updateMatrix();
          const warmth=random(seed+79+row), value=.82+random(seed+87+row)*.18;
          tint.setRGB(value*(.94+.06*warmth),value*(.97+.03*warmth),value*(1-.08*warmth));
          for(const pair of model.parts) {
            pair[level].setMatrixAt(index,dummy.matrix);
            pair[level].setColorAt(index,tint);
          }
          if(padCount<160) {
            dummy.position.set(x,y-.16,z);
            dummy.scale.set(model.depth*sz+2,.38,model.width*sx+2);
            dummy.rotation.set(0,0,0); dummy.updateMatrix(); pads.setMatrixAt(padCount++,dummy.matrix);
          }
        }
      }
      pads.count=padCount; pads.instanceMatrix.needsUpdate=true;
      for(const model of Object.values(models)) for(const pair of model.parts) for(let s=0;s<3;s++) {
        pair[s].count=Math.min(64,model.counts[s]); pair[s].instanceMatrix.needsUpdate=true;
        if(pair[s].instanceColor) pair[s].instanceColor.needsUpdate=true;
      }
    }
    return {update, get models(){return models;}, get available(){return Object.keys(models).length>0;},
      get finished(){return completed===Object.keys(window.ApexCityData).length;}};
  }
  return {create};
})();
