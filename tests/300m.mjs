import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../pointoff/index.html',import.meta.url),'utf8');
vm.runInThisContext(html.slice(html.indexOf('function PointoffCore()'),html.indexOf('function pointoffWorkerMain()')));
const core=PointoffCore(),n=300000000,rec=20,offset=227,header=new Uint8Array(offset),d=new DataView(header.buffer);
header.set([76,65,83,70]);d.setUint8(24,1);d.setUint8(25,2);d.setUint16(94,offset,true);d.setUint32(96,offset,true);d.setUint16(105,rec,true);d.setUint32(107,n,true);
for(const k of [131,139,147])d.setFloat64(k,.001,true);
let reads=0,maxRead=0,lastEnd=0,peakRSS=0;
// Lazy synthetic LAS: actual core visits every one of 300 million records.
// No 6GB buffer/file is allocated by the fixture itself.
const file={size:offset+n*rec,slice(start,end){return {async arrayBuffer(){
  assert(end-start<=core.CHUNK_BYTES);reads++;maxRead=Math.max(maxRead,end-start);lastEnd=Math.max(lastEnd,end);
  const a=new Uint8Array(end-start),v=new DataView(a.buffer);
  if(start<offset){a.set(header.subarray(start,Math.min(end,offset)));return a.buffer;}
  for(let j=0;j<a.length/rec;j++){const index=(start-offset)/rec+j,key=index%10000,p=j*rec;v.setInt32(p,(key%100)*1000+100,true);v.setInt32(p+4,Math.floor(key/100)*1000+100,true);v.setInt32(p+8,index>=n-10000?9900:10100,true);a[p+14]=1;}
  return a.buffer;
}};}};
const started=Date.now();let lastLog=0;
const result=await core.process({file,mode:'preview'},{progress(p){peakRSS=Math.max(peakRSS,process.memoryUsage().rss);if(Date.now()-lastLog>20000){console.log(`${p.done}/${p.total}, RSS ${Math.round(peakRSS/1048576)} MiB`);lastLog=Date.now();}}});
assert.equal(result.header.numPoints,n);assert.equal(lastEnd,file.size);assert.equal(result.gridCount,10000);assert(result.grid.every(p=>p.z===9.9));assert(result.cloud.length<=50000);assert(result.gridCachePeak<=250000);
const tin={points:[{x:0,y:0,z:10},{x:101,y:0,z:10},{x:0,y:101,z:10},{x:101,y:101,z:10}],triangles:[[0,1,2],[1,3,2]]},elevation=core.buildTinIndex(tin);
for(const p of result.grid){const heatMM=(p.z-elevation(p.x,p.y))*elevation.normalInv*1000;assert(Math.abs(heatMM+100)<1e-9);}
const report={passed:true,points:n,logicalLASBytes:file.size,fixture:'lazy synthetic LAS, all records processed; not a real disk LAS benchmark',seconds:(Date.now()-started)/1000,reads,maxRead,peakRSS,displayPoints:result.cloud.length,gridCells:result.gridCount,heatMM:-100};
fs.writeFileSync(new URL('300m-report.json',import.meta.url),JSON.stringify(report,null,2));console.log(report);
