const frame=document.querySelector('iframe'),out=document.getElementById('results');
frame.onload=async()=>{
 const w=frame.contentWindow,d=w.document,run=s=>w.eval(s);let pass=0,fail=0;
 const check=(v,s)=>{v?pass++:fail++;out.textContent+=`\n${v?'PASS':'FAIL'} ${s}`;};
 const wait=async()=>{for(let i=0;i<4000;i++){if(!run('busy'))return;await new Promise(r=>setTimeout(r,10));}throw Error('Timeout');};
 const click=id=>d.getElementById(id).click();
 const load=async(id,name)=>{const dt=new w.DataTransfer();dt.items.add(new w.File([await(await fetch(name)).arrayBuffer()],name));d.getElementById(id).files=dt.files;d.getElementById(id).dispatchEvent(new w.Event('change'));await wait();};
 try{
 check(run('caseStates.length===6 && caseDefaults.every((v,i)=>v.every((n,k)=>Number(caseConfig(i)[k])===n))'),'All 20 defaults');
 await load('landxmlInput','sample.xml');await load('lasInput','sample.las');check(run('swapXY===false'),'LAS defaults to XY OFF');
 click('viewZeroCase');await wait();check(run('activeCase===5 && previewCloud.every(p=>p.z===p.originalZ) && editCursor===0'),'Case0 before classification is uncorrected');click('runCases');check(!d.getElementById('loadingOverlay').hidden,'Loading shown');const overlay=w.getComputedStyle(d.getElementById('loadingOverlay'));check(overlay.backdropFilter==='none'&&overlay.right==='16px'&&overlay.bottom==='16px','Bottom-right no blur');await wait();
 check(run('caseStates.slice(0,5).every(c=>c.session&&c.cursor===1)'),'One button computed five cases');
 check(run('caseStates.slice(0,5).every((c,i)=>c.session.highTol===caseDefaults[i][0] && c.session.result.buckets.high.maxDiff<=caseDefaults[i][0]+.001 && c.session.result.buckets.high.minDiff>=caseDefaults[i][1]-.001 && c.session.result.buckets.low.minDiff>=caseDefaults[i][2]-.001 && c.session.result.buckets.low.maxDiff<=caseDefaults[i][3]+.001)'),'Every case uses its own correction range');
 check(run('caseStates[5].session.result.cloud.every(p=>p.z===p.originalZ)'),'Case0 unchanged by common correction'); const original=run('caseStates.map(c=>c.session.result.cloud.map(p=>p.z))');
 click('viewCase1');check(run('activeCase===1 && previewCloud===caseStates[1].session.result.cloud'),'Switch shows case2');click('heatUndo');await wait();check(run('previewCloud.every(p=>p.z===p.originalZ)'),'Case2 undo');click('viewCase0');check(run('previewCloud.map(p=>p.z)').every((z,i)=>z===original[0][i]),'Case1 unaffected by case2 undo');click('viewCase1');click('heatRedo');await wait();check(run('previewCloud.map(p=>p.z)').every((z,i)=>z===original[1][i]),'Case2 redo exact');
 run('selectHeatRegion({...heatRegion(viewer,0,0,viewer.canvas.clientWidth,viewer.canvas.clientHeight),bounds:[-10,10,-10,10]})');run('moveHeat(1)');const moved=run('previewCloud.map(p=>p.z)');click('viewCase2');click('viewCase1');check(run('previewCloud.map(p=>p.z)').every((z,i)=>z===moved[i]),'Manual edits survive case switches');click('heatUndo');await wait();check(run('previewCloud.map(p=>p.z)').every((z,i)=>z===original[1][i]),'Manual edit undo stays in selected case');
 run(`window.saved=null;window.showSaveFilePicker=async options=>{window.saveName=options.suggestedName;return {createWritable:async()=>({write:async({position,data})=>{const n=new Uint8Array(Math.max(saved?.length||0,position+data.byteLength));if(saved)n.set(saved);n.set(new Uint8Array(data),position);saved=n;},truncate:async()=>{},close:async()=>{},abort:async()=>{}})}};`);
 for(let i=0;i<5;i++){click('saveCase'+i);await wait();check(run('(()=>{const h=session.result.header,d=new DataView(saved.buffer);return d.getUint32(107,true)===1682&&previewCloud.every(p=>Math.abs(d.getInt32(h.offsetToPoints+p.index*h.pointRecordLength+8,true)*h.scale.z+h.offset.z-p.z)<1e-9)})()'),`Case${i+1} export all records matches its heights`);}
 check(run("saveName==='7-2 計測点群データ_出来形_ケース5.las'"),'Individual save has case suffix');
 run(`window.bulkFiles=new Map();window.bulkDirectories=new Map();window.bulkClosed=[];window.pickerCount=0;window.failBulk=false;window.showDirectoryPicker=async()=>{pickerCount++;return {getDirectoryHandle:async(folder,options)=>{if(!options?.create&&!bulkDirectories.has(folder))throw new DOMException('missing','NotFoundError');if(!bulkDirectories.has(folder))bulkDirectories.set(folder,new Map());bulkFiles=bulkDirectories.get(folder);return {removeEntry:async name=>bulkFiles.delete(name),getFileHandle:async(name,options)=>{if(!options?.create&&!bulkFiles.has(name))throw new DOMException('missing','NotFoundError');if(!bulkFiles.has(name))bulkFiles.set(name,new Uint8Array());return {createWritable:async()=>({write:async({position,data})=>{if(failBulk&&name.includes('ケース2'))throw new Error('test disk failure');const old=bulkFiles.get(name),bytes=new Uint8Array(Math.max(old.length,position+data.byteLength));bytes.set(old);bytes.set(new Uint8Array(data),position);bulkFiles.set(name,bytes);},truncate:async size=>bulkFiles.set(name,bulkFiles.get(name).slice(0,size)),close:async()=>bulkClosed.push(name),abort:async()=>{}})}}}}}};`);
 const selected=run('activeCase');click('saveAllCases');await wait();
 check(run('pickerCount===1&&bulkClosed.length===5'),'One folder picker saves all five cases');
 check(run(`caseStates.slice(0,5).every((c,i)=>{const bytes=bulkFiles.get(caseOutputName(i)),h=c.session.result.header,v=new DataView(bytes.buffer);return v.getUint32(107,true)===1682&&c.session.result.cloud.every(p=>Math.abs(v.getInt32(h.offsetToPoints+p.index*h.pointRecordLength+8,true)*h.scale.z+h.offset.z-p.z)<1e-9)})`),'Every bulk LAS matches its own corrected case');
 check(run('activeCase')===selected,'Bulk save preserves displayed case');
 click('saveAllCases');await wait();check(run('bulkDirectories.size===2&&[...bulkDirectories.values()].every(files=>files.size===5)'),'Each bulk save creates a separate timestamp folder');
 run('bulkFiles=new Map();bulkClosed=[];failBulk=true');click('saveAllCases');await wait();check(run('bulkClosed.length===1&&bulkFiles.size===1&&!busy'),'Write failure retains completed case and removes incomplete file');click('dismissError');
 run(`window.showDirectoryPicker=async()=>{throw new DOMException('cancel','AbortError')}`);click('saveAllCases');await wait();check(run('!busy&&bulkFiles.size===1'),'Folder picker cancellation leaves results intact');
 d.getElementById('case0-high').value='80';d.getElementById('case0-high').dispatchEvent(new w.Event('input'));check(d.getElementById('saveCase0').disabled&&!d.getElementById('saveCase1').disabled&&d.getElementById('saveAllCases').disabled,'Stale case cannot save individually or in batch');
 click('correctCases');await wait();check(run('caseStates[0].session.highTol===80&&caseStates.every(c=>c.session)'),'Common correction applies edited values');
 const seeds=run('caseStates.map(c=>c.session.corrections.high?.seed)');d.getElementById('case2-high').value='-100';click('runCases');await wait();check(run('caseStates.map(c=>c.session.corrections.high?.seed)').every((v,i)=>v===seeds[i]),'Invalid case rejects whole batch atomically');d.getElementById('case2-high').value=String(run('caseDefaults[2][0]'));click('dismissError');
 click('runCases');click('loadingCancel');await wait();check(run('caseStates.map(c=>c.session.corrections.high?.seed)').every((v,i)=>v===seeds[i]),'Cancellation preserves all cases');
 for(const [width,height]of [[1920,1080],[1366,768],[1280,720]]){frame.style.width=width+'px';frame.style.height=height+'px';await new Promise(r=>setTimeout(r,150));check(d.documentElement.scrollHeight<=height+1&&d.documentElement.scrollWidth<=width+1,`${width}x${height} no page scroll`);check(['case0-high','case1-lowAdjust','case2-lowAdjust','saveCase0','saveCase2','runCases','viewCase2','viewer3d'].every(id=>{const a=d.getElementById(id).getBoundingClientRect();return a.width>0&&a.height>0&&a.bottom<=height;}),'All case controls visible');}
 
 
 
 
 check(run('viewer.gl.getError()===viewer.gl.NO_ERROR'),'Healthy WebGL');
 check(d.getElementById('heatGeometry').value==='grid','Grid is initial heatmap mode');
 check(run('viewer.layers.some(l=>l.type==="grid"&&l.mode===viewer.gl.TRIANGLES&&l.count===viewer.gridCells.length*6)'),'Real 1m grid tiles');
 check([...d.querySelectorAll('.case-inputs tbody tr')].slice(0,4).map(r=>r.querySelector('th').textContent).join('|')==='高いNG ＞|高いNG補正下限|低いNG補正上限|低いNG ＜','Input order and names');
 check(d.getElementById('correctCases').getClientRects().length===0,'Correction button removed');
 check(['heatGeometry','viewZeroCase','heatUndo','cloudColorMode','specPreset','simaPointColor','measureToggle'].every(id=>d.querySelector('.property-toolbar').contains(d.getElementById(id))),'Controls in left property toolbar');
 check(d.querySelector('.chart-side-legend').getBoundingClientRect().left>=d.getElementById('beforeChart').getBoundingClientRect().right-1,'Chart legend on right');
 check(d.querySelector('.chart-side-legend').getBoundingClientRect().bottom<=d.querySelector('.before-stats').getBoundingClientRect().top,'Chart legend does not overlap statistics');
 d.getElementById('heatGeometry').value='points';d.getElementById('heatGeometry').dispatchEvent(new w.Event('change'));check(run('!gridEnabled()'),'Points selectable');
 d.getElementById('heatGeometry').value='grid';d.getElementById('heatGeometry').dispatchEvent(new w.Event('change'));check(run('gridEnabled()'),'Grid selectable');
 
 for(let i=0;i<5;i++){const expected=run(`(()=>{const values=caseStates[${i}].session.result.cloud.filter(p=>Number.isFinite(p.designZ)).map(p=>(p.z-p.designZ)*1000);return [values.reduce((a,b)=>a+b,0)/values.length,Math.max(...values),Math.min(...values)]})()`);check(['mean','max','min'].every((k,j)=>Math.abs(Number(d.getElementById('save-'+k+'-'+i).textContent)-expected[j])<.051),'Case'+(i+1)+' corrected stats match all fixture points');}
 check(run('(()=>{const v=correctedSummary({buckets:{high:{inside:0},ok:{inside:0},low:{inside:0}}});return Number.isNaN(v.mean)&&Number.isNaN(v.max)&&Number.isNaN(v.min)})()'),'Empty design area has no stats');
 check(['viewerStatus','pivotStatus','selectionStatus','logArea'].every(id=>d.getElementById(id).getClientRects().length===0),'Requested status and log removed from display');
 run('viewer.pivot={...previewCloud[0]};viewer.drawMarkers();');
 const pin=d.getElementById('rotationPin'),ps=w.getComputedStyle(pin);check(pin.textContent.trim()===''&&Math.abs(parseFloat(ps.width)-2)<.1&&Math.abs(parseFloat(ps.height)-26)<.1&&ps.borderRadius==='0px'&&w.getComputedStyle(pin,'::before').display==='none','Rotation pivot is a plain rod');
 check(d.getElementById('save-min-4').getBoundingClientRect().bottom<=d.getElementById('saveCase4').getBoundingClientRect().top,'Stats above save');
 check(d.getElementById('saveCase4').getBoundingClientRect().bottom<=d.getElementById('runCases').getBoundingClientRect().top,'Save and run controls do not overlap');
 
 click('viewZeroCase');check(run('activeCase===5&&previewCloud.every(p=>p.z===p.originalZ)'),'Switch back to original heatmap');
 check(d.getElementById('heatUndo').disabled&&d.getElementById('heatRedo').disabled,'Case0 has no correction history');
 const zs=run('previewCloud.map(p=>p.z)');
 for(let i=0;i<12;i++){const p=run('specificationPresets['+i+']');d.getElementById('specPreset').value=String(i);d.getElementById('specPreset').dispatchEvent(new w.Event('change'));check(run('heatSpec.high')===p[3]&&run('heatSpec.low')===-p[3]&&d.getElementById('specComment').textContent.includes(p[4]),'Preset '+(i+1)+' limits and comment');}
 check(run('previewCloud.map(p=>p.z)').every((z,i)=>z===zs[i]),'Presets do not change point heights');
 d.getElementById('specHigh').value='200';d.getElementById('specHigh').dispatchEvent(new w.Event('input'));check(d.getElementById('specPreset').value==='custom'&&run('heatSpec.high===200'),'Manual limit selects custom');
 
 check(w.getComputedStyle(d.getElementById('case4-high')).textAlign==='center','Case textboxes centered');
 check(['heatPrepare','heatSelect','heatUp','heatDown'].every(id=>d.getElementById(id).getClientRects().length===0),'Removed controls not visible');
 check(d.getElementById('heatUndo').getBoundingClientRect().height>=33.9&&d.getElementById('heatUndo').getBoundingClientRect().top<400,'Large undo at top');
 check(run('(()=>{const v=measureValues({x:0,y:0,z:0},{x:3,y:4,z:5});return v.horizontal===5&&Math.abs(v.distance-Math.sqrt(50))<1e-9&&v.dz===5&&v.angle===45&&v.percent===100&&v.ratio===1})()'),'Analytical 3-4-5 measurement');
 check(run('slopeWari(1.23)==="1割2分3厘（1:1.230）"'),'Wari-bu-rin format');
 check(run('measureValues({x:0,y:0,z:0},{x:0,y:0,z:2}).angle===90'),'Vertical measurement');
 check(run('Number.isNaN(measureValues({x:1,y:1,z:1},{x:1,y:1,z:1}).angle)'),'Coincident points undefined slope');
 click('measureToggle');run('recordMeasurement({x:0,y:0,z:0,kind:"test"});recordMeasurement({x:3,y:4,z:5,kind:"test"});viewer.zScale=10;renderMeasurement();viewer.requestDraw();');
 check(d.getElementById('measureResults').textContent.includes('7.071 m')&&d.getElementById('measureResults').textContent.includes('45.000°'),'Displayed measurement independent of Z scale');
 
 click('viewCase1');check(run('measurePoints.length===0'),'Switching case clears stale measurements');
 run(`viewer.zScale=1;viewer.fit();const c=viewer.canvas,r=c.getBoundingClientRect(),capture=c.setPointerCapture;c.setPointerCapture=()=>{};for(const p of [previewCloud[0],previewCloud[40]]){const q=viewer.project(p);for(const type of ['pointerdown','pointerup'])c.dispatchEvent(new PointerEvent(type,{clientX:r.left+q.x,clientY:r.top+q.y,button:0,buttons:type==='pointerdown'?1:0,pointerId:8,bubbles:true}));}c.setPointerCapture=capture;`);
 check(run('measurePoints.length===2'),'Two 3D pointer clicks capture measurement points');
 check(d.getElementById('measureResults').textContent.includes('高低差 B−A'),'Pointer measurement renders results');
 check(d.documentElement.scrollHeight<=720+1,'Measurement results fit at 1280x720');check(d.querySelector('.property-toolbar').scrollHeight<=d.querySelector('.property-toolbar').clientHeight+1,'Default properties and measurement need no internal scroll');
 check(d.getElementById('errorNotice').hidden,'No runtime error notice');
 check(d.querySelectorAll('.case-inputs tbody th br').length===2,'Correction labels split on two lines');
 check([...d.querySelectorAll('.case-inputs th,.case-inputs button,.before-stats th')].every(e=>Number(w.getComputedStyle(e).fontWeight)>=700),'Requested labels and save bold');
 check([...d.querySelectorAll('#heatLegend .heat-band span,#heatLegend .heat-band b')].every(e=>w.getComputedStyle(e).fontSize==='12px'&&Number(w.getComputedStyle(e).fontWeight)>=700),'Legend enlarged and bold');
 check(run(`(()=>{const v=viewer,c=v.canvas;v.yaw=.7;v.pitch=.4;v.zScale=5;v.zoom=2;v.pan=[.23,-.14];const x=c.clientWidth*.73,y=c.clientHeight*.28,p=v.unproject(x,y,0),center=JSON.stringify(v.center),pivot=JSON.stringify(v.pivot);for(const factor of [1.15,1/1.15,10000,.0000001]){v.changeZoomAt(factor,x,y);const q=v.project(p);if(Math.hypot(q.x-x,q.y-y)>1e-7)return false;}return JSON.stringify(v.center)===center&&JSON.stringify(v.pivot)===pivot&&v.yaw===.7&&v.pitch===.4})()`),'Cursor anchor stable through rotation, Z exaggeration and zoom clamps');
 check(run(`(()=>{const v=viewer,c=v.canvas,r=c.getBoundingClientRect();v.zoom=2;v.pan=[.1,.2];const x=Math.round(r.left+c.clientWidth*.81)-r.left,y=Math.round(r.top+c.clientHeight*.21)-r.top,p=v.unproject(x,y,0);for(const deltaY of [-100,100]){c.dispatchEvent(new WheelEvent('wheel',{clientX:r.left+x,clientY:r.top+y,deltaY,cancelable:true}));const q=v.project(p);if(Math.hypot(q.x-x,q.y-y)>1e-7)return false;}return Math.abs(v.zoom-2)<1e-9})()`),'Real wheel event uses canvas-relative mouse position both directions');
 
 
 await load('lasInput','sample.las');check(run('caseStates.every(c=>!c.session)&&editCursor===-1'),'New LAS clears all case results and histories');
 }catch(e){check(false,e.stack);}
 out.textContent+=`\n${pass} passed, ${fail} failed`;
};

