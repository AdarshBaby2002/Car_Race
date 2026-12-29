// Distance-parameterized point-to-point road.
window.ApexCircuit = (() => {
  const length=6000, up=new THREE.Vector3(0,1,0);
  // Positive z is behind the timing line in the simulation coordinate system.
  const gridSlots=[
    {z:3,lane:-3.2},{z:8.5,lane:3.2},{z:14,lane:-3.2},
    {z:19.5,lane:3.2},{z:25,lane:-3.2},{z:30.5,lane:3.2}
  ];
  const points=[
    // An asymmetric road circuit with long straights and a few broad bends.
    [0,0,0], [0,1,-145], [14,2,-260], [72,3,-330],
    [170,3,-350], [275,2,-315], [325,1,-235],
    [335,0,-100], [380,0,35], [370,1,120],
    [280,2,200], [145,3,250], [90,2,360],
    [100,1,480], [170,0,590]
  ];
  const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),false,'centripetal');
  path.arcLengthDivisions=3000;
  const factor=length/path.getLength();
  for(const p of path.points) { p.x*=factor; p.z*=factor; }
  path.updateArcLengths();
  function exactFrame(progress) {
    const u=Math.max(0,Math.min(1,progress/length)), p=path.getPointAt(u), f=path.getTangentAt(u);
    const yaw=Math.atan2(-f.x,-f.z);
    const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    return {p,f,right,yaw};
  }
  // Cache the spline for frequent per-frame vehicle and particle queries.
  const frameCache=Array.from({length:4097},(_,i)=>exactFrame(i*length/4096));
  function frame(progress) {
    const u=Math.max(0,Math.min(4096,progress/length*4096)), i=Math.min(4095,Math.floor(u)), t=u-i;
    const a=frameCache[i], b=frameCache[i+1];
    const p=a.p.clone().lerp(b.p,t), f=a.f.clone().lerp(b.f,t).normalize();
    if(progress<0) p.addScaledVector(f,progress);
    if(progress>length) p.addScaledVector(f,progress-length);
    const yaw=Math.atan2(-f.x,-f.z);
    return {p,f,yaw,right:new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw))};
  }
  function turn(progress, distance) {
    const a=frame(progress).yaw, b=frame(progress+distance).yaw;
    return Math.atan2(Math.sin(b-a),Math.cos(b-a));
  }
  // A short lookup table keeps particle placement inexpensive on wet laps.
  function mapParticle(x,y,z,out) {
    const f=frame(-z);
    out.copy(f.p).addScaledVector(f.right,x); out.y+=y;
    return out;
  }
  function create({sourceScene,sky,hemi,sun,roadMaterial,groundMaterial,shoulderMaterial,
      plants,buildings,roadWidth,startLightMaterials}) {
    const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera();
    scene.fog=sourceScene.fog;
    const dome=sky.clone(); scene.add(dome);
    const ambient=hemi.clone(), key=sun.clone();
    scene.add(ambient,key,key.target);
    const group=new THREE.Group(); scene.add(group);
    const scenery=new THREE.Group(); scene.add(scenery);
    const grandPrixDetails=new THREE.Group(), roadDetails=new THREE.Group();
    group.add(grandPrixDetails,roadDetails);
    const ground=groundMaterial.clone();
    // PlaneGeometry has no vertex colors. The ribbon material uses them,
    // which otherwise makes the city floor render black.
    ground.vertexColors=false;
    ground.color.set(0xffffff);
    for(const k of ['map','normalMap','roughnessMap']) if(ground[k]) {
      ground[k]=ground[k].clone(); ground[k].repeat.set(900,900); ground[k].needsUpdate=true;
    }
    ground.onBeforeCompile=()=>{};
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(16000,16000),ground);
    floor.rotation.x=-Math.PI/2; floor.position.y=-2.2; floor.receiveShadow=true; scene.add(floor);
    const N=800;
    const roadChunks=[];
    function strip(a,b,ha,hb,material,uvWidth=1) {
      const stripGroup=new THREE.Group(); group.add(stripGroup);
      // Small road sections allow the renderer to cull distant geometry.
      for(let first=0;first<N;first+=20) {
        const pos=[],uv=[],idx=[], last=Math.min(N,first+20);
        for(let i=first;i<=last;i++) {
          const t=i/N, distance=-40+t*(length+70), f=frame(distance);
          for(const [off,h,u] of [[a,ha,0],[b,hb,uvWidth]]) {
            const p=f.p.clone().addScaledVector(f.right,off); p.y+=h;
            pos.push(p.x,p.y,p.z); uv.push(u,distance/4);
          }
          if(i<last) { const j=(i-first)*2; idx.push(j,j+1,j+2,j+1,j+3,j+2); }
        }
        const geo=new THREE.BufferGeometry();
        geo.setIndex(idx); geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
        geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); geo.computeVertexNormals();
        geo.computeBoundingSphere();
        const mesh=new THREE.Mesh(geo,material); mesh.receiveShadow=true; stripGroup.add(mesh);
        roadChunks.push({mesh,center:geo.boundingSphere.center});
      }
      return stripGroup;
    }
    const half=roadWidth/2;
    const road=strip(-half,half,0,0,roadMaterial,roadWidth/4);
    const runoff=new THREE.MeshStandardMaterial({color:0x727b80,roughness:.92,side:THREE.DoubleSide});
    grandPrixDetails.add(strip(-half-5,-half,-.06,0,runoff,1));
    grandPrixDetails.add(strip(half,half+5,0,-.06,runoff,1));
    roadDetails.add(strip(-half-1.6,-half,-.04,0,shoulderMaterial,.4));
    roadDetails.add(strip(half,half+1.6,0,-.04,shoulderMaterial,.4));
    const verge=new THREE.MeshStandardMaterial({color:0x657d45,roughness:1,side:THREE.DoubleSide});
    grandPrixDetails.add(strip(-half-15,-half-5,-9,-.06,verge,3));
    grandPrixDetails.add(strip(half+5,half+15,-.06,-9,verge,3));
    roadDetails.add(strip(-half-15,-half-1.6,-9,-.04,verge,3));
    roadDetails.add(strip(half+1.6,half+15,-.04,-9,verge,3));
    const paint=new THREE.MeshStandardMaterial({color:0xe3e0d3,roughness:.77,side:THREE.DoubleSide});
    strip(-half+.24,-half+.38,.035,.035,paint);
    strip(half-.38,half-.24,.035,.035,paint);
    // Rubber deposits follow the racing line through braking zones and bends.
    const wearCanvas=document.createElement('canvas'); wearCanvas.width=128; wearCanvas.height=512;
    const wearCtx=wearCanvas.getContext('2d'), wearPixels=wearCtx.createImageData(128,512);
    let wearSeed=8173;
    const wearRandom=()=>{wearSeed=(wearSeed*16807)%2147483647; return wearSeed/2147483647;};
    const strands=Array.from({length:128},()=>.25+wearRandom()*.75);
    for(let y=0;y<512;y++) for(let x=0;x<128;x++) {
      const i=(y*128+x)*4;
      const edge=Math.pow(Math.sin(Math.PI*x/127),1.4)*Math.pow(Math.sin(Math.PI*y/511),.65);
      wearPixels.data[i]=25; wearPixels.data[i+1]=24; wearPixels.data[i+2]=23;
      wearPixels.data[i+3]=Math.round(255*edge*strands[x]*(.45+wearRandom()*.55));
    }
    wearCtx.putImageData(wearPixels,0,0);
    const wearMap=new THREE.CanvasTexture(wearCanvas); wearMap.encoding=THREE.sRGBEncoding;
    const wearMat=new THREE.MeshStandardMaterial({map:wearMap,transparent:true,opacity:.3,
      roughness:.8,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
    const wearPos=[],wearUv=[],wearIdx=[];
    for(let d=0;d<length;d+=80) {
      const bend=turn(d+18,25);
      if(Math.abs(bend)<.09) continue;
      for(const wheel of [-1,1]) {
        const base=wearPos.length/3;
        for(let j=0;j<=32;j++) {
          const t=j/32, f=frame(d-12+t*54);
          const line= Math.sign(bend)*(-1.8+3.6*t) + wheel*.85;
          for(const side of [-1,1]) {
            const p=f.p.clone().addScaledVector(f.right,line+side*(.28+.12*Math.sin(t*Math.PI)));
            p.y+=.028; wearPos.push(p.x,p.y,p.z); wearUv.push((side+1)/2,t);
          }
          if(j<32) {const k=base+j*2; wearIdx.push(k,k+1,k+2,k+1,k+3,k+2);}
        }
      }
    }
    if(wearPos.length) {
      const geo=new THREE.BufferGeometry(); geo.setIndex(wearIdx);
      geo.setAttribute('position',new THREE.Float32BufferAttribute(wearPos,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(wearUv,2)); geo.computeVertexNormals();
      const wear=new THREE.Mesh(geo,wearMat); wear.receiveShadow=true; group.add(wear);
    }
    // Feathered resurfacing patches break up the asphalt at real-world scale.
    const patchCanvas=document.createElement('canvas'); patchCanvas.width=128; patchCanvas.height=128;
    const patchCtx=patchCanvas.getContext('2d'), patchImage=patchCtx.createImageData(128,128);
    for(let y=0;y<128;y++) for(let x=0;x<128;x++) {
      const i=(y*128+x)*4, edge=Math.min(x,y,127-x,127-y);
      const a=Math.min(1,edge/12)*(.65+wearRandom()*.35);
      const c=30+Math.floor(wearRandom()*17);
      patchImage.data.set([c,c+1,c+2,Math.round(255*a)],i);
    }
    patchCtx.putImageData(patchImage,0,0);
    const patchTex=new THREE.CanvasTexture(patchCanvas); patchTex.encoding=THREE.sRGBEncoding;
    const patchPos=[],patchUV=[],patchIndices=[];
    for(let d=25;d<length-15;d+=38+wearRandom()*55) {
      const base=patchPos.length/3, offset=(wearRandom()-.5)*(roadWidth-4);
      const width=.65+wearRandom()*1.25, span=2+wearRandom()*5;
      for(let j=0;j<=4;j++) {
        const f=frame(d+j*span/4);
        for(const side of [-1,1]) {
          const p=f.p.clone().addScaledVector(f.right,offset+side*width);
          p.y+=.021; patchPos.push(p.x,p.y,p.z); patchUV.push((side+1)/2,j/4);
        }
        if(j<4) {const k=base+j*2; patchIndices.push(k,k+1,k+2,k+1,k+3,k+2);}
      }
    }
    const patchGeo=new THREE.BufferGeometry();
    patchGeo.setIndex(patchIndices);
    patchGeo.setAttribute('position',new THREE.Float32BufferAttribute(patchPos,3));
    patchGeo.setAttribute('uv',new THREE.Float32BufferAttribute(patchUV,2));
    patchGeo.computeVertexNormals();
    const patches=new THREE.Mesh(patchGeo,new THREE.MeshStandardMaterial({map:patchTex,
      transparent:true,opacity:.28,roughness:.86,depthWrite:false,side:THREE.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-1}));
    patches.receiveShadow=true; group.add(patches);
    let instanceParent=group;
    // Keep lightweight placement data for the route. GPU instance buffers are
    // created only near the camera and released after leaving the area.
    const streamSets=[], cellSize=160, loadRadius=360, unloadRadius=520;
    let lastStreamX=Infinity,lastStreamZ=Infinity;
    function instances(geo,mat,transforms,shadow=false) {
      if(!transforms.length) return;
      const root=new THREE.Group(), cells=new Map();
      for(const m of transforms) {
        const x=Math.floor(m.elements[12]/cellSize), z=Math.floor(m.elements[14]/cellSize);
        const key=x+','+z;
        if(!cells.has(key)) cells.set(key,{x:(x+.5)*cellSize,z:(z+.5)*cellSize,matrices:[],mesh:null});
        cells.get(key).matrices.push(m);
      }
      instanceParent.add(root);
      streamSets.push({root,cells,geo,mat,shadow});
      lastStreamX=Infinity;
      return root;
    }
    function updateStreaming(position) {
      if((position.x-lastStreamX)**2+(position.z-lastStreamZ)**2<25**2) return;
      lastStreamX=position.x; lastStreamZ=position.z;
      for(const chunk of roadChunks) {
        const dx=chunk.center.x-position.x, dz=chunk.center.z-position.z;
        chunk.mesh.visible=dx*dx+dz*dz<700**2;
      }
      for(let i=streamSets.length-1;i>=0;i--) {
        const set=streamSets[i];
        let ancestor=set.root;
        while(ancestor && ancestor!==scene) ancestor=ancestor.parent;
        if(!ancestor) {
          for(const cell of set.cells.values()) cell.mesh?.dispose?.();
          streamSets.splice(i,1); continue;
        }
        for(const cell of set.cells.values()) {
          const dx=cell.x-position.x, dz=cell.z-position.z, distance2=dx*dx+dz*dz;
          // Include the cell's half diagonal so objects never pop at its edge.
          if(!cell.mesh && distance2<(loadRadius+cellSize*.71)**2) {
            const mesh=new THREE.InstancedMesh(set.geo,set.mat,cell.matrices.length);
            cell.matrices.forEach((m,j)=>mesh.setMatrixAt(j,m));
            mesh.instanceMatrix.needsUpdate=true;
            mesh.castShadow=set.shadow; mesh.receiveShadow=true;
            set.root.add(mesh); cell.mesh=mesh;
          } else if(cell.mesh && distance2>(unloadRadius+cellSize*.71)**2) {
            set.root.remove(cell.mesh); cell.mesh.dispose?.(); cell.mesh=null;
          }
        }
      }
    }
    const dummy=new THREE.Object3D();
    function matrix(p,yaw,sx=1,sy=1,sz=1) {
      dummy.position.copy(p); dummy.rotation.set(0,yaw,0); dummy.scale.set(sx,sy,sz);
      dummy.updateMatrix(); return dummy.matrix.clone();
    }
    const posts=[], rails=[];
    // Alternating painted kerbs follow the circuit continuously.
    const kerbRed=new THREE.MeshStandardMaterial({color:0xb83029,roughness:.78,side:THREE.DoubleSide});
    const kerbWhite=new THREE.MeshStandardMaterial({color:0xe7e3d7,roughness:.78,side:THREE.DoubleSide});
    const redKerbs=[],whiteKerbs=[];
    for(let d=0;d<length;d+=2) {
      const f=frame(d+1);
      for(const side of [-1,1]) {
        const p=f.p.clone().addScaledVector(f.right,side*(half+.38)); p.y+=.025;
        (Math.floor(d/2)%2 ? redKerbs : whiteKerbs).push(matrix(p,f.yaw,.72,.09,2.04));
      }
    }
    const unitBox=new THREE.BoxGeometry(1,1,1);
    // Raised reflective road studs sit just inside the edge lines.
    const studBases=[],studFaces=[],drains=[];
    for(let d=4;d<length;d+=12) {
      const f=frame(d);
      for(const side of [-1,1]) {
        const p=f.p.clone().addScaledVector(f.right,side*(half-.58));
        p.y+=.045;
        studBases.push(matrix(p,f.yaw,.16,.045,.23));
        studFaces.push(matrix(p.clone().add(new THREE.Vector3(0,.025,0)),f.yaw,.11,.025,.13));
      }
    }
    instances(unitBox,new THREE.MeshStandardMaterial({color:0x666a6c,metalness:.35,roughness:.6}),studBases);
    instances(unitBox,new THREE.MeshStandardMaterial({color:0xe0c99a,emissive:0x33290e,roughness:.3}),studFaces);
    // Drainage grates along the road shoulder, away from the racing surface.
    for(let d=18;d<length;d+=24) {
      const f=frame(d);
      for(const side of [-1,1]) {
        for(let bar=0;bar<6;bar++) {
          const g=frame(d+bar*.13), p=g.p.clone().addScaledVector(g.right,side*(half+1.05));
          p.y+=.015;
          drains.push(matrix(p,g.yaw,.48,.035,.055));
        }
      }
    }
    roadDetails.add(instances(unitBox,new THREE.MeshStandardMaterial({
      color:0x41474a,metalness:.5,roughness:.65}),drains));
    grandPrixDetails.add(instances(unitBox,kerbRed,redKerbs));
    grandPrixDetails.add(instances(unitBox,kerbWhite,whiteKerbs));
    // Staggered starting boxes, with a short painted front line in each slot.
    const grid=[];
    for(const {z,lane} of gridSlots) {
      const d=-z, f=frame(d);
      for(const side of [-1,1]) {
        const p=f.p.clone().addScaledVector(f.right,lane+side*1.3); p.y+=.035;
        grid.push(matrix(p,f.yaw,.085,.018,4.8));
      }
      const front=frame(d+2.4), p=front.p.clone().addScaledVector(front.right,lane); p.y+=.035;
      grid.push(matrix(p,front.yaw,2.7,.018,.10));
    }
    group.add(instances(unitBox,paint,grid));
    const dashes=[];
    for(let d=0;d<length;d+=8) {
      if(d<12 || d>length-38) continue;
      const f=frame(d);
      for(const side of [-1,1]) {
        const p=f.p.clone().addScaledVector(f.right,side*roadWidth/6); p.y+=.04;
        dashes.push(matrix(p,f.yaw,.12,.025,3));
      }
    }
    roadDetails.add(instances(unitBox,paint,dashes));
    const steel=new THREE.MeshStandardMaterial({color:0x8b9295,metalness:.55,roughness:.42});
    const lampPositions=[], lampPosts=[], lampHeads=[];
    for(let d=12;d<length;d+=32) {
      const f=frame(d), side=Math.floor(d/32)%2 ? 1 : -1;
      const p=f.p.clone().addScaledVector(f.right,side*(half+1.5));
      lampPosts.push(matrix(p.clone().add(new THREE.Vector3(0,3.4,0)),f.yaw,.12,6.8,.12));
      const head=p.clone().addScaledVector(f.right,-side*.7); head.y+=6.8;
      lampHeads.push(matrix(head,f.yaw,1.2,.18,.45)); lampPositions.push(head);
    }
    instances(new THREE.BoxGeometry(1,1,1),steel,lampPosts,true);
    const bulbMat=new THREE.MeshStandardMaterial({color:0xd7ceba,emissive:0xffd29a,emissiveIntensity:0});
    instances(new THREE.BoxGeometry(1,1,1),bulbMat,lampHeads);
    const localLamps=Array.from({length:2},()=>{
      const light=new THREE.PointLight(0xffd29a,0,20,2); scene.add(light); return light;
    });
    for(let d=0;d<length;d+=5) {
      const f=frame(d);
      for(const side of [-1,1]) {
        if(side===1 && d>=10 && d<=145) continue;
        let p=f.p.clone().addScaledVector(f.right,side*(half+5)); p.y+=.38;
        posts.push(matrix(p,f.yaw,.13,.95,.13));
        p=f.p.clone().addScaledVector(f.right,side*(half+5)); p.y+=.78;
        rails.push(matrix(p,f.yaw,.12,.24,5.12));
      }
    }
    grandPrixDetails.add(instances(unitBox,steel,posts,true));
    grandPrixDetails.add(instances(unitBox,steel,rails,true));
    const roadPosts=[],roadRails=[];
    for(let d=0;d<length;d+=5) {
      const f=frame(d);
      for(const side of [-1,1]) {
        const p=f.p.clone().addScaledVector(f.right,side*(half+1.25));
        roadPosts.push(matrix(p.clone().add(new THREE.Vector3(0,.38,0)),f.yaw,.13,.95,.13));
        roadRails.push(matrix(p.clone().add(new THREE.Vector3(0,.78,0)),f.yaw,.12,.24,5.12));
      }
    }
    roadDetails.add(instances(unitBox,steel,roadPosts,true));
    roadDetails.add(instances(unitBox,steel,roadRails,true));
    const signCanvas=document.createElement('canvas'); signCanvas.width=128; signCanvas.height=96;
    const signCtx=signCanvas.getContext('2d');
    signCtx.fillStyle='#e6b83c'; signCtx.fillRect(0,0,128,96);
    signCtx.fillStyle='#22272b';
    for(const x of [8,59]) {
      signCtx.beginPath(); signCtx.moveTo(x,12); signCtx.lineTo(x+20,12);
      signCtx.lineTo(x+48,48); signCtx.lineTo(x+20,84); signCtx.lineTo(x,84);
      signCtx.lineTo(x+27,48); signCtx.closePath(); signCtx.fill();
    }
    const signTex=new THREE.CanvasTexture(signCanvas); signTex.encoding=THREE.sRGBEncoding;
    const signMat=new THREE.MeshStandardMaterial({map:signTex,roughness:.65,side:THREE.DoubleSide});
    const signPosts=[], leftSigns=[], rightSigns=[];
    for(let d=25;d<length;d+=32) {
      const bend=turn(d,16);
      if(Math.abs(bend)<.045) continue;
      const f=frame(d), side=bend>0 ? -1 : 1;
      const p=f.p.clone().addScaledVector(f.right,side*(half+2.2));
      signPosts.push(matrix(p.clone().add(new THREE.Vector3(0,1,0)),f.yaw,.10,2,.10));
      p.y+=1.9;
      (side===1 ? rightSigns : leftSigns).push(matrix(p,f.yaw+(side===1 ? 0 : Math.PI),1,1,1));
    }
    instances(new THREE.BoxGeometry(1,1,1),steel,signPosts);
    const signGeo=new THREE.PlaneGeometry(1.3,.95);
    instances(signGeo,signMat,rightSigns);
    const leftGeo=signGeo.clone(); leftGeo.scale(-1,1,1);
    instances(leftGeo,signMat,leftSigns);
    // Distance boards give braking zones a readable scale on approach.
    const bends=[];
    for(let d=0;d<length;d+=10) {
      const curvature=Math.abs(turn(d,25));
      if(curvature>.13 && curvature>=Math.abs(turn(d-10,25)) &&
          curvature>Math.abs(turn(d+10,25)) &&
          bends.every(b=>Math.abs(((d-b+length*1.5)%length)-length/2)>100)) bends.push(d);
    }
    for(const distance of [150,100,50]) {
      const label=document.createElement('canvas'); label.width=128; label.height=96;
      const c=label.getContext('2d');
      c.fillStyle='#e5e3d9'; c.fillRect(0,0,128,96);
      c.fillStyle='#242a30'; c.font='bold 52px sans-serif'; c.textAlign='center';
      c.textBaseline='middle'; c.fillText(String(distance),64,49);
      const texture=new THREE.CanvasTexture(label); texture.encoding=THREE.sRGBEncoding;
      const material=new THREE.MeshStandardMaterial({map:texture,roughness:.8,side:THREE.DoubleSide});
      const boards=[];
      for(const bend of bends) {
        const f=frame(bend-distance), p=f.p.clone().addScaledVector(f.right,-half-1.1);
        p.y+=1.65;
        boards.push(matrix(p,f.yaw,1,1,1));
      }
      instances(new THREE.PlaneGeometry(1.4,1.05),material,boards);
    }
    // Checkerboard is a single physical line, crossed on every lap.
    const canvas=document.createElement('canvas'); canvas.width=256; canvas.height=32;
    const ctx=canvas.getContext('2d');
    for(let x=0;x<16;x++) for(let y=0;y<2;y++) {
      ctx.fillStyle=(x+y)%2 ? '#e5e5de' : '#22252a'; ctx.fillRect(x*16,y*16,16,16);
    }
    const tex=new THREE.CanvasTexture(canvas); tex.encoding=THREE.sRGBEncoding;
    const line=new THREE.Mesh(new THREE.PlaneGeometry(roadWidth,2.5),
      new THREE.MeshStandardMaterial({map:tex,side:THREE.DoubleSide}));
    const start=frame(0);
    line.rotation.order='YXZ'; line.rotation.y=start.yaw; line.rotation.x=-Math.PI/2;
    line.position.copy(start.p); line.position.y+=.06; group.add(line);
    const gate=new THREE.Group();
    for(const x of [-half-1,half+1]) {
      const post=new THREE.Mesh(new THREE.BoxGeometry(.35,6,.35),steel);
      post.position.set(x,3,0); gate.add(post);
    }
    const beam=new THREE.Mesh(new THREE.BoxGeometry(roadWidth+3,.65,.45),steel);
    beam.position.y=6; gate.add(beam);
    // Five paired signal columns hang above the starting straight.
    const housing=new THREE.MeshStandardMaterial({color:0x20252b,roughness:.65});
    const lampGeometry=new THREE.CircleGeometry(.21,20);
    const signalAssembly=new THREE.Group(); gate.add(signalAssembly);
    for(let i=0;i<5;i++) {
      const x=(i-2)*.72;
      const box=new THREE.Mesh(new THREE.BoxGeometry(.65,1.35,.42),housing);
      box.position.set(x,5.65,0); signalAssembly.add(box);
      for(const y of [5.34,5.96]) {
        const lamp=new THREE.Mesh(lampGeometry,startLightMaterials[Math.floor(i*3/5)]);
        lamp.position.set(x,y,.22); signalAssembly.add(lamp);
      }
    }
    gate.position.copy(start.p); gate.rotation.y=start.yaw; group.add(gate);
    const finish=frame(length), finishLine=line.clone();
    finishLine.position.copy(finish.p); finishLine.position.y+=.06;
    finishLine.rotation.y=finish.yaw; group.add(finishLine);
    const finishGate=gate.clone();
    finishGate.remove(finishGate.children[3]);
    finishGate.position.copy(finish.p); finishGate.rotation.y=finish.yaw; group.add(finishGate);
    // Populate scenery only after the shared authored models have loaded.
    let sceneryKey='', mode='country';
    function random(n) { const x=Math.sin(n*127.1+31.7)*43758.5453; return x-Math.floor(x); }
    const samples=Array.from({length:1201},(_,i)=>frame(i*length/1200).p);
    function distanceToTrack(x,z) {
      let d=Infinity;
      for(const p of samples) d=Math.min(d,(p.x-x)**2+(p.z-z)**2);
      return Math.sqrt(d);
    }
    const venue=new THREE.Group(); scene.add(venue);
    // Pit lane connects to the main straight with tapered entry and exit.
    {
      const positions=[],uvs=[],indices=[];
      for(let i=0;i<=80;i++) {
        const d=12+i*1.65, f=frame(d);
        const blend=Math.min(1,i/12,(80-i)/12);
        for(const [offset,u] of [[half+4,0],[half+4+Math.max(.03,8*blend),1]]) {
          const p=f.p.clone().addScaledVector(f.right,offset); p.y-=.035;
          positions.push(p.x,p.y,p.z); uvs.push(u,d/4);
        }
        if(i<80) { const j=i*2; indices.push(j,j+1,j+2,j+1,j+3,j+2); }
      }
      const geo=new THREE.BufferGeometry();
      geo.setIndex(indices); geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2)); geo.computeVertexNormals();
      const pit=new THREE.Mesh(geo,roadMaterial); pit.receiveShadow=true; venue.add(pit);
    }
    // Pit complex and covered grandstands beside the start/finish straight.
    const venueParts={concrete:[],glass:[],roof:[],seat:[],accent:[]};
    function venueBox(d,offset,y,sx,sy,sz,kind) {
      const f=frame(d), p=f.p.clone().addScaledVector(f.right,offset);
      p.y+=y;
      venueParts[kind].push(matrix(p,f.yaw,sx,sy,sz));
    }
    for(let d=35;d<=105;d+=10) {
      const f=frame(d), center=f.p.clone().addScaledVector(f.right,24);
      if(distanceToTrack(center.x,center.z)<17) continue;
      venueBox(d,24,-.5,10,4,10.1,'concrete');
      venueBox(d,24,2.6,10,2.5,10.1,'glass');
      venueBox(d,24,4,11,.38,10.3,'roof');
      venueBox(d,18.9,0,.15,2.6,8.6,'roof');
      venueBox(d,18.75,1.6,.22,.35,9.5,'accent');
    }
    for(let d=40;d<=100;d+=10) {
      const f=frame(d), center=f.p.clone().addScaledVector(f.right,-24);
      if(distanceToTrack(center.x,center.z)<17) continue;
      venueBox(d,-24,-1,11,2,10,'concrete');
      for(let row=0;row<6;row++) {
        venueBox(d,-19-row*1.25,row*.6+.1,1.3,.55,9.8,'concrete');
        venueBox(d,-19-row*1.25,row*.6+.48,.8,.22,9.5,'seat');
      }
      venueBox(d,-30,3,.22,7,.22,'roof');
      venueBox(d,-19,4.2,.2,2,.2,'roof');
      venueBox(d,-24,5.2,13,.3,10.2,'roof');
    }
    const venueMats={
      concrete:new THREE.MeshStandardMaterial({color:0x9a9992,roughness:.88}),
      glass:new THREE.MeshStandardMaterial({color:0x426574,metalness:.35,roughness:.24}),
      roof:steel,
      seat:new THREE.MeshStandardMaterial({color:0x297b9e,roughness:.8}),
      accent:kerbRed
    };
    for(const [kind,transforms] of Object.entries(venueParts)) {
      const mesh=instances(unitBox,venueMats[kind],transforms,true);
      if(mesh) venue.add(mesh);
    }
    // Only generated terrain scenery is cleared when changing environments.
    // Track furniture and markings must survive every scenery rebuild.
    instanceParent=scenery;
    function populate(terrain) {
      mode=terrain;
      const isRoadMode=mode==='city' || mode==='country';
      roadDetails.visible=isRoadMode;
      grandPrixDetails.visible=!isRoadMode;
      venue.visible=mode==='grandprix';
      const variants=plants?.treeVariants || {}, models=buildings?.cityModels?.models || {};
      const key=mode+Object.keys(variants).join(',')+Object.keys(models).join(',');
      if(key===sceneryKey) return;
      sceneryKey=key;
      for(const k of ['map','normalMap','roughnessMap']) {
        if(ground[k]) ground[k].dispose();
        ground[k]=groundMaterial[k] ? groundMaterial[k].clone() : null;
        if(ground[k]) { ground[k].repeat.set(900,900); ground[k].needsUpdate=true; }
      }
      ground.needsUpdate=true;
      for(const child of [...scenery.children]) scenery.remove(child);
      const trees={tree:[],fir:[],coastal:[]};
      if(mode!=='city' && mode!=='grandprix') for(let i=0;i<(mode==='forest'?120:65);i++) {
        const f=frame(i*length/(mode==='forest'?120:65));
        const off=(i%2?1:-1)*(22+random(i*7+1)*(mode==='forest'?180:95));
        const p=f.p.clone().addScaledVector(f.right,off);
        const x=p.x, z=p.z;
        if(distanceToTrack(x,z)<19 || (mode==='country' && random(i*7+3)<.22)) continue;
        const type=['tree','fir','coastal'][Math.floor(random(i*7+4)*3)];
        const s=.72+random(i*7+5)*.75;
        trees[type].push(matrix(new THREE.Vector3(x,-2.2,z),random(i*7+6)*Math.PI*2,s,s,s));
      }
      for(const [type,transforms] of Object.entries(trees))
        for(const part of variants[type] || []) instances(part.geometry,part.material,transforms,true);
      const distant=[];
      if(mode==='forest') for(let i=0;i<550;i++) {
        const x=(random(i*9+4000)-.5)*1300, z=(random(i*9+4001)-.5)*1300;
        if(distanceToTrack(x,z)<55) continue;
        const s=.7+random(i*9+4002)*1.2;
        distant.push(matrix(new THREE.Vector3(x,-2.2,z),random(i+7000)*6.28,s,s,s));
      }
      if(distant.length) {
        const crown=new THREE.IcosahedronGeometry(1,1);
        crown.scale(3,4.5,3); crown.translate(0,6,0);
        instances(crown,new THREE.MeshStandardMaterial({color:0x405e32,roughness:1}),distant);
        const trunk=new THREE.CylinderGeometry(.18,.32,5,6); trunk.translate(0,2.5,0);
        instances(trunk,new THREE.MeshStandardMaterial({color:0x604631,roughness:1}),distant);
      }
      const occupied=[];
      const isFree=(x,z,r)=>distanceToTrack(x,z)>half+6+r &&
        occupied.every(o=>(o.x-x)**2+(o.z-z)**2>(o.r+r)**2);
      if(mode!=='forest' && mode!=='grandprix') {
        const names=Object.keys(models).filter(n=>mode==='city' || /brick|realistic|hotel/.test(n));
        const placements=Object.fromEntries(names.map(n=>[n,[]]));
        const foundations=[];
        const count=mode==='city' ? 720 : 36;
        if(names.length) for(let i=0;i<count;i++) {
          const f=frame(i*length/count);
          const side=i%2 ? 1 : -1;
          // Stagger street frontage and two deeper blocks behind it.
          const row=Math.floor(i/2)%3;
          const off=side*(mode==='city' ? [29,72,132][row]+random(i+44)*[12,25,55][row] : 40+random(i+44)*200);
          const p=f.p.clone().addScaledVector(f.right,off); p.y=-2.2;
          const pool=mode==='city' && row===0
            ? names.filter(n=>!/skyscraper/.test(n)) : names;
          const choices=pool.length ? pool : names;
          const n=choices[Math.floor(random(i+19)*choices.length)], m=models[n];
          const s=mode==='city' ? .8+random(i+5)*.45 : .48+random(i+5)*.2;
          const radius=Math.hypot(m.width,m.depth)*s*.5;
          if(!isFree(p.x,p.z,radius+1.5)) continue;
          occupied.push({x:p.x,z:p.z,r:radius});
          const yaw=f.yaw+side*Math.PI/2;
          placements[n].push(matrix(p,yaw,s,s,s));
          if(mode==='city') foundations.push(matrix(p.clone().add(new THREE.Vector3(0,.025,0)),
            yaw,m.width*s+2,.18,m.depth*s+2));
        }
        for(const [name,transforms] of Object.entries(placements))
          for(const part of models[name].parts) instances(part[0].geometry,part[0].material,transforms,true);
        if(foundations.length) instances(unitBox,new THREE.MeshStandardMaterial({
          color:0x99958c,roughness:.94}),foundations);
      }
      if(mode==='city') {
        const lawns=[],paths=[],benches=[],parkTrees={tree:[],fir:[],coastal:[]};
        const lawnMat=new THREE.MeshStandardMaterial({color:0x647d42,roughness:1,
          side:THREE.DoubleSide});
        // Grass plots occupy gaps between buildings, with paths and trees.
        for(let i=0;i<200;i++) {
          const f=frame(i*length/200), side=i%2 ? 1 : -1;
          const p=f.p.clone().addScaledVector(f.right,side*(22+random(i+810)*150));
          const size=5+random(i+811)*7, radius=size*Math.SQRT2;
          if(!isFree(p.x,p.z,radius)) continue;
          occupied.push({x:p.x,z:p.z,r:radius});
          p.y=-2.12;
          lawns.push(matrix(p,f.yaw,size*2,.12,size*2));
          const pathP=p.clone(); pathP.y=-2.045;
          paths.push(matrix(pathP,f.yaw,1.25,.035,size*2));
          for(let j=0;j<4;j++) {
            const a=j*Math.PI/2+Math.PI/4;
            const q=new THREE.Vector3(p.x+Math.cos(a)*size*.65,-2.04,p.z+Math.sin(a)*size*.65);
            const s=.55+random(i*5+j+910)*.35;
            parkTrees[j===0?'fir':'tree'].push(matrix(q,random(i*5+j+912)*6.28,s,s,s));
          }
          const b=p.clone().addScaledVector(f.right,1.3); b.y=-1.65;
          benches.push(matrix(b,f.yaw,.5,.16,1.5));
        }
        instances(unitBox,lawnMat,lawns);
        instances(unitBox,new THREE.MeshStandardMaterial({color:0xb4aa96,roughness:.95}),paths);
        instances(unitBox,new THREE.MeshStandardMaterial({color:0x76543b,roughness:.85}),benches);
        const planters=[];
        for(let d=8;d<length;d+=14) {
          const f=frame(d);
          for(const side of [-1,1]) {
            const p=f.p.clone().addScaledVector(f.right,side*(half+10));
            if(!isFree(p.x,p.z,2.1)) continue;
            occupied.push({x:p.x,z:p.z,r:2.1});
            p.y=-2.08;
            planters.push(matrix(p,f.yaw,3.2,.22,3.2));
            const s=.42+random(d+side+1900)*.15;
            parkTrees.tree.push(matrix(p.clone().add(new THREE.Vector3(0,.12,0)),f.yaw,s,s,s));
          }
        }
        instances(unitBox,lawnMat,planters);
        for(const [type,transforms] of Object.entries(parkTrees))
          for(const part of variants[type] || []) instances(part.geometry,part.material,transforms,true);
      }
    }
    let cars=[];
    function syncCar(source,index,progress,offset,virtualYaw,extraYaw=0) {
      let entry=cars[index];
      const signature=source.userData.fleetModel || source;
      if(!entry || entry.signature!==signature) {
        if(entry) scene.remove(entry.root);
        // Vehicle userData contains references to live Object3Ds. Avoid serializing
        // those references when Three.js copies userData during cloning.
        const data=[];
        source.traverse(node=>{data.push([node,node.userData]);node.userData={};});
        let root;
        try { root=source.clone(true); }
        finally { for(const [node,value] of data) node.userData=value; }
        const map=new Map();
        function pair(a,b) { map.set(a,b); for(let i=0;i<a.children.length;i++) pair(a.children[i],b.children[i]); }
        pair(source,root);
        for(const [a,b] of map) if(a.isSpotLight && map.has(a.target)) b.target=map.get(a.target);
        const dynamic=[source.userData.chassisGroup,source.userData.fleetModel,
          ...(source.userData.wheels||[]),...(source.userData.fleetWheels||[])];
        for(const [a] of map) if(a.isLight) dynamic.push(a);
        entry={root,signature,pairs:dynamic.filter(a=>map.has(a)).map(a=>[a,map.get(a)])};
        cars[index]=entry; scene.add(root);
      }
      const f=frame(progress), root=entry.root;
      root.position.copy(f.p).addScaledVector(f.right,offset);
      root.rotation.set(0,f.yaw+extraYaw,source.rotation.z);
      root.visible=source.visible;
      for(const [a,b] of entry.pairs) {
        b.position.copy(a.position); b.quaternion.copy(a.quaternion); b.visible=a.visible;
        if(a.isLight) b.intensity=a.intensity;
      }
    }
    const q=new THREE.Quaternion(), rel=new THREE.Vector3();
    function update({virtualCamera,player,playerZ,playerOffset,playerYaw,roadYaw,virtualCenter,rivals,terrain}) {
      populate(terrain);
      const f=frame(-playerZ), delta=f.yaw-roadYaw;
      q.setFromAxisAngle(up,delta);
      camera.copy(virtualCamera);
      rel.copy(virtualCamera.position).sub(virtualCenter).applyQuaternion(q);
      camera.position.copy(f.p).add(rel);
      camera.quaternion.copy(q).multiply(virtualCamera.quaternion);
      camera.updateMatrixWorld(true);
      updateStreaming(camera.position);
      dome.position.copy(camera.position);
      ambient.color.copy(hemi.color); ambient.groundColor.copy(hemi.groundColor); ambient.intensity=hemi.intensity;
      key.color.copy(sun.color); key.intensity=sun.intensity;
      key.position.copy(f.p).add(new THREE.Vector3(55,85,-35));
      key.target.position.copy(f.p);
      key.castShadow=sun.castShadow;
      if(!key.shadow.mapSize.equals(sun.shadow.mapSize)) {
        key.shadow.map?.dispose(); key.shadow.map=null;
        key.shadow.mapSize.copy(sun.shadow.mapSize);
      }
      scene.environment=sourceScene.environment;
      const lampsOn=sun.intensity<.6;
      bulbMat.emissiveIntensity=lampsOn ? 2 : 0;
      if(lampsOn) {
        const nearest=lampPositions.slice().sort((a,b)=>a.distanceToSquared(f.p)-b.distanceToSquared(f.p));
        localLamps.forEach((light,i)=>{light.position.copy(nearest[i]); light.intensity=28; light.visible=true;});
      } else for(const light of localLamps) light.visible=false;
      syncCar(player,0,-playerZ,playerOffset,roadYaw,playerYaw-roadYaw);
      rivals.forEach((r,i)=>syncCar(r.mesh,i+1,-r.z,r.laneOffset,0,r.yawOffset));
    }
    function minimap(ctx,w,h,progress,rivals) {
      const all=samples, minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x));
      const minZ=Math.min(...all.map(p=>p.z)),maxZ=Math.max(...all.map(p=>p.z));
      const scale=Math.min((w-24)/(maxX-minX),(h-24)/(maxZ-minZ));
      const project=p=>[w/2+(p.x-(minX+maxX)/2)*scale,h/2+(p.z-(minZ+maxZ)/2)*scale];
      ctx.clearRect(0,0,w,h); ctx.beginPath(); ctx.strokeStyle='#8497aa'; ctx.lineWidth=5; ctx.lineJoin='round';
      all.forEach((p,i)=>{const [x,y]=project(p); if(i) ctx.lineTo(x,y); else ctx.moveTo(x,y);});
      ctx.stroke();
      function dot(p,color,r) {const [x,y]=project(p);ctx.beginPath();ctx.fillStyle=color;ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
      dot(frame(0).p,'#ffffff',3);
      rivals.forEach(r=>dot(frame(-r.z).p,'#38bdf8',3));
      dot(frame(progress).p,'#f97316',4.5);
    }
    return {scene,camera,road,update,minimap};
  }
  return {length,gridSlots,frame,turn,mapParticle,create};
})();
