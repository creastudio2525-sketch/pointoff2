import fs from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const base=new URL('../',import.meta.url);
const html=await fs.readFile(new URL('pointoff/index.html',base),'utf8');
vm.runInThisContext(html.slice(html.indexOf('function PointoffCore()'),html.indexOf('function pointoffWorkerMain()')));
const core=PointoffCore();let checks=0;
const check=(v,s)=>{assert.ok(v,s);checks++;console.log('PASS '+s);};
const tin={points:[null,{x:120000,y:400000,z:10},{x:120020,y:400000,z:12},{x:120020,y:400020,z:13},{x:120000,y:400020,z:11}],triangles:[[1,2,3],[1,3,4]]};
const file=new Blob([await fs.readFile(new URL('tests/sample.las',base))]);
const options={file,tin,mode:'analyze'};
const baseline=await core.process(options);
check(baseline.cloud.every(p=>p.group==='outside'||Math.abs(p.normalInv-1/Math.sqrt(1.0125))<1e-12),'Sloping surface normal factor is analytical 1/sqrt(1+.1²+.05²)');
const query=core.buildTinIndex({points:[{x:0,y:0,z:0},{x:2,y:0,z:2},{x:0,y:2,z:0}],triangles:[[0,1,2]]});
check(query(.5,.5)===.5&&Math.abs(query.normalInv-1/Math.sqrt(2))<1e-12,'45 degree plane returns perpendicular factor, not Z distance');
query(10,10);check(Number.isNaN(query.normalInv),'Outside clears previous face normal');
const region={center:[120000,400000,10],size:1,zScale:1,cosYaw:1,sinYaw:0,cosPitch:1,sinPitch:0,depthShift:0,bounds:[0,10,0,20]};
const edits=[{region,deltaMM:15},{region:{...region,bounds:[5,15,0,20]},deltaMM:-5}];
const adjusted=await core.process({...options,edits});
check(adjusted.cloud.every((p,i)=>Math.abs(p.z-baseline.cloud[i].z-((p.x<=120010?15:0)-(p.x>=120005&&p.x<=120015?5:0))/1000)<1e-8),'Overlapping rectangular edits add only to their complete selected regions');
const buffers=new Uint8Array(file.size);let maxWrite=0;
const result=await core.process({...options,edits,mode:'export',targets:['all']},{write:async(_,offset,data)=>{buffers.set(new Uint8Array(data),offset);maxWrite=Math.max(maxWrite,data.byteLength);}});
const saved=new DataView(buffers.buffer),header=result.header,original=new Uint8Array(await file.arrayBuffer());
check(adjusted.cloud.every(p=>Math.abs(saved.getInt32(header.offsetToPoints+p.index*header.pointRecordLength+8,true)*header.scale.z+header.offset.z-p.z)<1e-9),'Exported Z matches the edited preview for every point');
let unchanged=true;for(let i=header.offsetToPoints;i<buffers.length;i++){const field=(i-header.offsetToPoints)%header.pointRecordLength;if(field<8||field>11)unchanged&&=buffers[i]===original[i];}
check(unchanged,'All LAS record fields except Z preserved');
check(core.parseHeader(buffers.buffer,buffers.length).numPoints===baseline.header.numPoints,'Unified export keeps all point records');
check(Math.abs(saved.getFloat64(211,true)-Math.max(...adjusted.cloud.map(p=>p.z)))<1e-9,'Export patches Z maximum');
await assert.rejects(()=>core.process({...options,edits:[{region,deltaMM:1e15}]}),/保存範囲/);checks++;
// More than the display limit and an 8 MiB boundary: an unsampled point must still move.
const count=350001,rec=header.pointRecordLength,big=new Uint8Array(header.offsetToPoints+count*rec);
big.set(original.subarray(0,header.offsetToPoints));const hd=new DataView(big.buffer);hd.setUint32(107,count,true);
const seed=original.subarray(header.offsetToPoints,header.offsetToPoints+rec);
for(let i=0;i<count;i++)big.set(seed,header.offsetToPoints+i*rec);
const largeFile=new Blob([big]),shift=[{region,deltaMM:10}];
const large=await core.process({...options,file:largeFile,edits:shift});
check(large.cloud.length<=200000&&!large.cloud.some(p=>p.index===1),'Display sampling omits selected source point 1');
let testedHidden=false,writes=0;
await core.process({...options,file:largeFile,edits:shift,mode:'export',targets:['all']},{write:async(_,offset,data)=>{
 check(data.byteLength<=core.CHUNK_BYTES,'Bounded streamed output chunk '+(++writes));
 const pos=header.offsetToPoints+rec+8;
 if(offset<=pos&&offset+data.byteLength>pos){const z=new DataView(data).getInt32(pos-offset,true);check(z===new DataView(seed.buffer,seed.byteOffset,seed.length).getInt32(8,true)+10,'Unsampled selected source point receives correction on export');testedHidden=true;}
}});
check(testedHidden,'Verified source point absent from display');
console.log(`${checks} checks passed`);

const minimums=new Map();for(const p of baseline.cloud){const key=Math.floor(p.x)+','+Math.floor(p.y);minimums.set(key,Math.min(minimums.get(key)??Infinity,p.z));}
check(baseline.grid.length===minimums.size,'One cell for each nonempty 1m square');
check(baseline.grid.every(p=>p.z===minimums.get(Math.floor(p.x)+','+Math.floor(p.y))),'Every grid height is cell minimum');
check(baseline.grid.every(p=>Math.abs((p.x-Math.floor(p.x))-.5)<1e-9&&Math.abs((p.y-Math.floor(p.y))-.5)<1e-9),'Grid samples use cell centers');
const elevation=core.buildTinIndex(tin);check(baseline.grid.every(p=>{const z=elevation(p.x,p.y);return (Number.isNaN(z)&&Number.isNaN(p.designZ))||Math.abs(z-p.designZ)<1e-9}),'Grid design height queried at cell center');
const originalRaw=new DataView(seed.buffer,seed.byteOffset,seed.length).getInt32(8,true);
hd.setInt32(header.offsetToPoints+349999*rec+8,originalRaw-200,true);
const hiddenMinimum=await core.process({...options,file:new Blob([big]),mode:'preview'});
check(!hiddenMinimum.cloud.some(p=>p.index===349999),'Minimum fixture is omitted from point preview');
check(hiddenMinimum.grid.length===1&&Math.abs(hiddenMinimum.grid[0].z-((originalRaw-200)*header.scale.z+header.offset.z))<1e-9,'Preview grid includes unsampled minimum across chunks');
const corrected=await core.process({...options,file:new Blob([big]),corrections:{high:{min:20,max:30,seed:42},low:{min:-30,max:-20,seed:43}}});
let exact=Infinity;for(let i=0;i<count;i++){const z=(i===349999?originalRaw-200:originalRaw)*header.scale.z+header.offset.z,x=baseline.cloud[0].x,y=baseline.cloud[0].y,dz=(z-elevation(x,y))*1000,c=dz>75?{min:20,max:30,seed:42}:dz<-75?{min:-30,max:-20,seed:43}:null;const finalZ=c?core.quantizeZ(elevation(x,y)+(c.min+core.randomAt(i,c.seed)*(c.max-c.min))/1000,header.scale.z,header.offset.z):z;exact=Math.min(exact,finalZ);}
check(Math.abs(corrected.grid[0].z-exact)<1e-9,'Corrected grid uses all corrected source heights');
console.log('Grid and streaming checks complete: '+checks);

const swappedGrid=await core.process({...options,swapXY:true});
check(swappedGrid.grid.every(p=>p.z===minimums.get(Math.floor(p.y)+','+Math.floor(p.x))),'XY swap transposes grid minima correctly');
const neg=new Uint8Array(original.slice(0,header.offsetToPoints+3*rec));const nv=new DataView(neg.buffer);nv.setUint32(107,3,true);
for(let i=0;i<3;i++){neg.set(seed,header.offsetToPoints+i*rec);nv.setInt32(header.offsetToPoints+i*rec,Math.round(([-1.1,-.9,-.1][i]-header.offset.x)/header.scale.x),true);nv.setInt32(header.offsetToPoints+i*rec+4,Math.round((-.5-header.offset.y)/header.scale.y),true);nv.setInt32(header.offsetToPoints+i*rec+8,originalRaw-i,true);}
const negative=await core.process({file:new Blob([neg]),mode:'preview'});
check(negative.grid.length===2&&negative.grid.some(p=>p.x===-1.5)&&negative.grid.some(p=>p.x===-.5),'Negative XY uses floor-aligned metre cells');
console.log('Total checks '+checks);

