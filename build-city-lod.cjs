const fs=require('fs'), path=require('path');
const simplify=require('./assets/environment-source/meshopt_simplifier.js');
(async()=>{
  await simplify.ready;
  const dir=path.join(__dirname,'assets/models/city'), output={};
  for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.glb'))) {
    const b=fs.readFileSync(path.join(dir,file)), jsonLength=b.readUInt32LE(12);
    const g=JSON.parse(b.subarray(20,20+jsonLength)), binStart=20+jsonLength+8;
    const primitive=g.meshes[0].primitives[0];
    function data(index) {
      const a=g.accessors[index], view=g.bufferViews[a.bufferView];
      return {a,offset:binStart+(view.byteOffset||0)+(a.byteOffset||0)};
    }
    const p=data(primitive.attributes.POSITION), ix=data(primitive.indices);
    const pos=new Float32Array(p.a.count*3), indices=new Uint32Array(ix.a.count);
    for(let i=0;i<pos.length;i++) pos[i]=b.readFloatLE(p.offset+i*4);
    for(let i=0;i<indices.length;i++) indices[i]=ix.a.componentType===5125?
      b.readUInt32LE(ix.offset+i*4):b.readUInt16LE(ix.offset+i*2);
    output[file.slice(0,-4)]=[3500,700].map(target=>{
      const [reduced]=target<1000
        ? simplify.simplifySloppy(indices,pos,3,null,target*3,1)
        : simplify.simplify(indices,pos,3,target*3,1);
      const bytes=Buffer.alloc(reduced.length*4);
      reduced.forEach((v,i)=>bytes.writeUInt32LE(v,i*4));
      console.log(file,target,'=>',reduced.length/3);
      return bytes.toString('base64');
    });
  }
  fs.writeFileSync(path.join(__dirname,'city-lod-data.js'),'window.ApexCityLods = '+JSON.stringify(output)+';');
})().catch(e=>{console.error(e);process.exitCode=1});
