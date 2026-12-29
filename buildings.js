// Instanced buildings with distinct structural systems, in world metres.
window.ApexBuildings = (() => {
  function create(scene) {
    const cityModels = window.ApexCity?.create(scene);
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const archShape = new THREE.Shape();
    archShape.moveTo(-.5,0); archShape.lineTo(.5,0); archShape.lineTo(.5,.72);
    archShape.quadraticCurveTo(.5,1,0,1); archShape.quadraticCurveTo(-.5,1,-.5,.72);
    archShape.closePath();
    const arch = new THREE.ShapeGeometry(archShape, 8);
    const auv = arch.attributes.uv, ap = arch.attributes.position;
    for (let i=0;i<auv.count;i++) auv.setXY(i,ap.getX(i)+.5,ap.getY(i));
    const roof = new THREE.BufferGeometry();
    roof.setAttribute('position',new THREE.Float32BufferAttribute([
      -.5,0,-.5, .5,0,-.5, 0,1,-.5, -.5,0,.5, 0,1,.5, .5,0,.5,
      -.5,0,-.5, 0,1,-.5, 0,1,.5, -.5,0,.5,
      .5,0,-.5, .5,0,.5, 0,1,.5, 0,1,-.5
    ],3));
    roof.setIndex([0,2,1,3,5,4,6,7,8,6,8,9,10,11,12,10,12,13]);
    roof.computeVertexNormals();
    const ruv = [];
    for (let i=0;i<14;i++) ruv.push(roof.attributes.position.getZ(i)+.5,roof.attributes.position.getX(i)+.5);
    roof.setAttribute('uv',new THREE.Float32BufferAttribute(ruv,2));
    function random(n) { const v=Math.sin(n*127.1+311.7)*43758.5453; return v-Math.floor(v); }
    function texture(kind) {
      const c=document.createElement('canvas'); c.width=c.height=512;
      const p=c.getContext('2d');
      p.fillStyle=kind==='brick' ? '#a69b8e' : '#e1dfd9'; p.fillRect(0,0,512,512);
      if (kind==='brick' || kind==='tile') {
        const bw=kind==='brick'?32:64, bh=kind==='brick'?12:32;
        for (let y=0,row=0;y<512;y+=bh,row++) for(let x=-bw;x<512;x+=bw) {
          const v=(kind==='brick'?162:174)+Math.floor(random(row*113+x)*43);
          p.fillStyle='rgb('+v+','+(v-3)+','+(v-6)+')';
          p.fillRect(x+(row%2)*bw/2+1,y+1,bw-2,bh-2);
        }
      }
      const d=p.getImageData(0,0,512,512);
      for(let i=0;i<d.data.length;i+=4) {
        const n=Math.floor(random(i*.031+9)*15)-7;
        for(let k=0;k<3;k++) d.data[i+k]+=n;
      }
      p.putImageData(d,0,0);
      const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding; t.anisotropy=4; return t;
    }
    function glassTexture() {
      const c=document.createElement('canvas'); c.width=c.height=256;
      const p=c.getContext('2d'), g=p.createLinearGradient(0,0,25,256);
      g.addColorStop(0,'#a3b8c3'); g.addColorStop(.42,'#698696');
      g.addColorStop(.49,'#627986'); g.addColorStop(.5,'#455864'); g.addColorStop(1,'#34434c');
      p.fillStyle=g; p.fillRect(0,0,256,256);
      const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding; return t;
    }
    function signTexture(label,background) {
      const c=document.createElement('canvas'); c.width=512; c.height=128;
      const p=c.getContext('2d'); p.fillStyle=background; p.fillRect(0,0,512,128);
      p.fillStyle='#eee6d4'; p.font='bold 52px sans-serif'; p.textAlign='center'; p.textBaseline='middle';
      p.fillText(label,256,66,480);
      const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding; return t;
    }
    const mats={
      wall:new THREE.MeshStandardMaterial({map:texture('wall'),roughness:.88}),
      brick:new THREE.MeshStandardMaterial({map:texture('brick'),roughness:.93}),
      trim:new THREE.MeshStandardMaterial({roughness:.68}),
      glass:new THREE.MeshStandardMaterial({map:glassTexture(),roughness:.24,metalness:.34}),
      roof:new THREE.MeshStandardMaterial({map:texture('tile'),roughness:.85,side:THREE.DoubleSide}),
      pave:new THREE.MeshStandardMaterial({roughness:.95}),
      archFrame:new THREE.MeshStandardMaterial({roughness:.75,side:THREE.DoubleSide}),
      archGlass:new THREE.MeshStandardMaterial({map:glassTexture(),roughness:.25,metalness:.3,side:THREE.DoubleSide})
    };
    const signs=[['MARKET','#365348'],['CAFE','#67483a'],['HOTEL','#34495c'],['STUDIO','#4d4547']];
    signs.forEach(([label,bg],i)=>mats['sign'+i]=new THREE.MeshStandardMaterial({
      map:signTexture(label,bg),roughness:.8,side:THREE.DoubleSide
    }));
    for(const mat of Object.values(mats)) mat.userData.weatherSurface=true;
    const limits={wall:1800,brick:1000,trim:34000,glass:30000,roof:500,pave:1200,
      archFrame:7000,archGlass:7000,sign0:500,sign1:500,sign2:500,sign3:500};
    const batches={}, counts={};
    for(const key of Object.keys(limits)) {
      const geo=key==='roof'?roof:key.startsWith('arch')?arch:key.startsWith('sign')?new THREE.PlaneGeometry(1,1):cube;
      const mesh=new THREE.InstancedMesh(geo,mats[key],limits[key]);
      mesh.count=0; mesh.frustumCulled=false;
      mesh.castShadow=!['glass','archGlass'].includes(key); mesh.receiveShadow=true;
      scene.add(mesh); batches[key]=mesh;
    }
    const dummy=new THREE.Object3D(), tint=new THREE.Color();
    function part(key,x,y,z,sx,sy,sz,color,yaw=0) {
      const i=counts[key]++;
      if(i>=limits[key]) return;
      dummy.position.set(x,y,z); dummy.rotation.set(0,yaw,0); dummy.scale.set(sx,sy,sz);
      dummy.updateMatrix(); batches[key].setMatrixAt(i,dummy.matrix);
      batches[key].setColorAt(i,tint.setHex(color));
    }
    const stone=[0xc5b8a3,0xb2aa99,0xd0c7b7,0x9b968a];
    const brick=[0x986349,0x815744,0xa37b58,0x755647];
    const metal=[0x65767d,0x8d999b,0x53656d];
    const choose=(a,n)=>a[Math.floor(random(n)*a.length)];
    // Facade-local coordinates. u runs horizontally, out is the distance from the wall.
    function facade(x,z,w,d,axis,face) {
      return (key,u,y,width,height,depth,color,out=0,yawOverride=null)=>{
        const px=axis==='x'?x+face*(w/2+out):x+u;
        const pz=axis==='z'?z+face*(d/2+out):z+u;
        const yaw=axis==='x'?face*Math.PI/2:(face===1?0:Math.PI);
        if(key.startsWith('arch') || key.startsWith('sign')) {
          part(key,px,y,pz,width,height,1,color,yawOverride??yaw);
        } else if(axis==='x') part(key,px,y,pz,depth,height,width,color);
        else part(key,px,y,pz,width,height,depth,color);
      };
    }
    function faces(x,z,w,d,fn) {
      for(const axis of ['x','z']) for(const face of [-1,1])
        fn(facade(x,z,w,d,axis,face),axis==='x'?d:w,axis,face);
    }
    function windows(x,z,w,d,base,floors,fh,style,seed) {
      faces(x,z,w,d,(panel,span,axis,face)=>{
        const cols=Math.max(2,Math.floor(span/(style==='historic'?2.7:3.1)));
        const bay=span/cols;
        for(let f=0;f<floors;f++) {
          const y=base+f*fh+fh*.53;
          if(style==='ribbon' || style==='curtain') {
            panel('glass',0,y,span-.24,fh*(style==='curtain'?.89:.59),.07,0xdce4e7,.045);
            for(let c=1;c<cols;c++) panel('trim',-span/2+c*bay,y,.065,fh*.9,.11,0x7a878a,.10);
            panel('trim',0,base+(f+1)*fh-.08,span+.16,.16,.17,style==='curtain'?0x52616a:0xb3b1a8,.08);
          } else for(let c=0;c<cols;c++) {
            const u=(c+.5)*bay-span/2;
            const shade=random(seed+f*43+c*7+face+(axis==='x'?17:0))<.24?0xb6c3c8:0xe2e7e8;
            if(style==='historic' && f===0) {
              const aw=bay*.74, ah=fh*.82, bottom=base+.12;
              panel('archFrame',u,bottom,aw+.16,ah+.10,0,0x514b43,.08);
              panel('archGlass',u,bottom+.10,aw-.12,ah-.12,0,shade,.105);
            } else {
              const ww=bay*(style==='deco'?.48:.64), hh=fh*.61;
              panel('trim',u,y,ww+.17,hh+.16,.12,0x514e48,.05);
              panel('glass',u,y,ww,hh,.07,shade,.13);
              if(style==='historic' || style==='home')
                panel('trim',u,y-hh/2-.09,ww+.30,.12,.24,0xb5a994,.12);
            }
          }
        }
      });
    }
    function roofDetails(x,z,w,d,top,seed) {
      part('trim',x,top+.10,z,w+.36,.20,d+.36,0x747775);
      part('wall',x,top+.58,z,w*.37,.9,d*.32,0x777c7a);
      for(let i=0;i<2;i++) part('trim',x-w*.23+i*w*.16,top+.35,z+d*.20,1.1,.5,1.2,0x626969);
    }
    function cityBuilding(x,z,w,d,base,style,seed,side) {
      const fh=3.15;
      const wall=choose(stone,seed+4), masonry=choose(brick,seed+5);
      part('pave',x,base-.18,z,w+3,.45,d+3,0x797a75);
      if(style==='curtain' || style==='deco') {
        const floors=style==='curtain'?12+Math.floor(random(seed+6)*12):7+Math.floor(random(seed+6)*7);
        const podium=3, pw=w, pd=d, ph=podium*fh;
        part(style==='deco'?'wall':'wall',x,base+ph/2-1,z,pw,ph+2,pd,wall);
        windows(x,z,pw,pd,base,podium,fh,style==='curtain'?'ribbon':'historic',seed);
        const tw=w*.72, td=d*.75, th=(floors-podium)*fh;
        part('wall',x,base+ph+th/2,z,tw,th,td,style==='curtain'?0x71838a:wall);
        windows(x,z,tw,td,base+ph,floors-podium,fh,style,seed+30);
        part('trim',x,base+ph,z,pw+.5,.28,pd+.5,wall);
        if(style==='deco') {
          faces(x,z,tw,td,(panel,span)=>{
            for(let j=0;j<=4;j++) panel('trim',-span/2+j*span/4,base+ph+th/2,.23,th,.22,wall,.16);
          });
        }
        const top=base+ph+th, capW=tw*.65, capD=td*.65;
        part('wall',x,top+1.25,z,capW,2.5,capD,wall);
        roofDetails(x,z,capW,capD,top+2.5,seed);
      } else {
        const floors=style==='historic'?3+Math.floor(random(seed+6)*3):
          style==='ribbon'?4+Math.floor(random(seed+6)*5):2+Math.floor(random(seed+6)*4);
        const h=floors*fh;
        part(style==='historic'?'brick':'wall',x,base+(h-2)/2,z,w,h+2,d,style==='historic'?masonry:wall);
        windows(x,z,w,d,base,floors,fh,style,seed);
        if(style==='historic') {
          part('trim',x,base+h-.15,z,w+.55,.36,d+.55,wall);
          part('trim',x,base+h+.18,z,w+.8,.22,d+.8,0x766c60);
          for(let f=1;f<floors;f++) part('trim',x,base+f*fh,z,w+.10,.12,d+.10,wall);
        }
        roofDetails(x,z,w,d,base+h+.25,seed);
      }
      // Shopfront canopy and a sign on the street-facing podium.
      const front=x-side*(w/2+.18), yaw=-side*Math.PI/2;
      part('trim',front-side*.42,base+2.7,z,1.05,.16,Math.min(d*.72,8),choose(metal,seed));
      part('sign'+Math.floor(random(seed+13)*4),front-side*.06,base+2.94,z,Math.min(d*.53,5.2),.70,1,0xffffff,yaw);
    }
    function house(x,z,w,d,base,seed,forest) {
      const wall=choose(stone,seed), style=Math.floor(random(seed+9)*(forest?2:3));
      if(style===2) {
        // Contemporary villa with a recessed upper storey and terrace.
        part('wall',x,base+.75,z,w,4.7,d,wall);
        windows(x,z,w,d,base,1,3.1,'ribbon',seed);
        const ux=x+w*.12, uz=z-d*.13, uw=w*.68, ud=d*.67;
        part('wall',ux,base+4.45,uz,uw,2.9,ud,wall);
        windows(ux,uz,uw,ud,base+3.1,1,2.8,'ribbon',seed+10);
        part('trim',x,base+3.12,z,w+.55,.24,d+.55,0xb9b3a7);
        roofDetails(ux,uz,uw,ud,base+5.9,seed);
        part('pave',x-w*.14,base-.10,z,w+2,.3,d+2,0x898478);
        return;
      }
      const h=style===1?5.8:3.1;
      part(style===1?'brick':'wall',x,base+(h-1.6)/2,z,w,h+1.6,d,style===1?choose(brick,seed):wall);
      windows(x,z,w,d,base,style===1?2:1,h/(style===1?2:1),'home',seed);
      part('trim',x,base+h-.05,z,w+.6,.2,d+.6,0x817569);
      part('roof',x,base+h,z,w+1,style===1?2.5:1.8,d+1,
        choose([0x63554b,0x555e60,0x805c49],seed));
      part('brick',x+w*.23,base+h+1.5,z-d*.2,.75,2.2,.75,0x886955);
      part('trim',x-w/2-.08,base+1.07,z,.16,2.14,1.1,0x51483d);
      if(!forest && style===0) {
        part('trim',x-w/2-.65,base+.12,z,1.6,.25,d*.62,0x7e7569);
        part('roof',x-w/2-.65,base+2.6,z,2,.65,d*.7,0x65584c);
        for(const end of [-1,1]) part('trim',x-w/2-1.4,base+1.3,z+end*d*.29,.13,2.6,.13,0x736657);
      }
    }
    let lastKey='';
    function update(mode,playerZ,curve,height,detail=0) {
      cityModels?.update(mode,playerZ,curve,height,detail);
      const cell=Math.floor(playerZ/28), key=mode+':'+cell;
      if(key===lastKey) return;
      lastKey=key;
      for(const k of Object.keys(batches)) counts[k]=0;
      if(mode==='city' && cityModels && (cityModels.available || !cityModels.finished)) {
        for(const mesh of Object.values(batches)) mesh.count=0;
        return;
      }
      for(let slot=cell-15;slot<=cell+2;slot++) for(const side of [-1,1]) {
        const seed=slot*13+side*71;
        const z=slot*28+(random(seed)-.5)*5;
        if(mode==='city') {
          for(let row=0;row<2;row++) {
            if(row===0 && random(seed+2)<.18) continue;
            if(row===1 && random(seed+3)<.35) continue;
            const offset=side*(row?58+random(seed+4)*13:24+random(seed+4)*8);
            const x=curve(z)+offset, base=height(z,offset);
            const w=10+random(seed+5+row)*5, d=13+random(seed+6+row)*7;
            const styles=row?['curtain','deco','ribbon']:['historic','ribbon','mixed','historic','deco'];
            const style=choose(styles,seed+8+row);
            cityBuilding(x,z,w,d,base,style==='mixed'?'ribbon':style,seed+row*1000,side);
          }
        } else {
          if(random(seed+2)<(mode==='forest'?.83:.48)) continue;
          const offset=side*(32+random(seed+4)*30);
          house(curve(z)+offset,z,7+random(seed+5)*4,8+random(seed+6)*5,height(z,offset),seed,mode==='forest');
        }
      }
      for(const k of Object.keys(batches)) {
        const mesh=batches[k]; mesh.count=Math.min(counts[k],limits[k]);
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
      }
    }
    return {update, get cityModels(){return cityModels;}};
  }
  return {create};
})();
