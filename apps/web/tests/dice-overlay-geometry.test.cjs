const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../src/features/dice/reveal',f),'utf8').replace('export ','');
const geometry=vm.runInNewContext(read('tray.mjs').replace('const resize=new ResizeObserver','return {V,faces,rot,dot,up,motion}; const resize=new ResizeObserver')+';buildBloodkeeperTray({getContext:()=>null},{decals:{}})');
const {V,faces,rot,dot,up,motion}=geometry;
test('D10 cerrado: 12 vértices, 20 aristas, 10 cometas planas con normales exteriores',()=>{
 const edges=new Map();assert.equal(V.length,12);assert.equal(faces.length,10);
 for(const f of faces){assert.equal(f.ids.length,4);assert(dot(f.c,f.n)>0);
  for(let j=0;j<4;j++){assert(Math.abs(dot(V[f.ids[j]],f.n)-dot(f.c,f.n))<1e-8);const edge=[f.ids[j],f.ids[(j+1)%4]].sort().join(':');edges.set(edge,(edges.get(edge)||0)+1);}
 }assert.equal(edges.size,20);assert([...edges.values()].every(n=>n===2));
});
test('todas las caras de ambos tipos llegan arriba con el valor suministrado, sin atravesar el suelo',()=>{
 for(const type of ['normal','hunger']){const dice=Array.from({length:10},(_,i)=>({value:i+1,type})),s=motion(dice,84,1.5);
 for(const b of s.bodies){const f=b.frames.at(-1);assert.equal(new Set(b.labels).size,10);assert.equal(b.labels[b.top],b.d.value);assert(dot(rot(f.q,faces[b.top].n),up)>.9999);
 const low=Math.min(...V.map(v=>rot(f.q,v)[1]+f.p[1]));assert(Math.abs(low)<.001);assert(Math.hypot(...b.frames[0].p.map((x,i)=>x-f.p[i]))>.5);
 }}
});
const model=vm.runInNewContext(read('presentation.mjs')+';bloodkeeperReveal');
test('la reserva recorre el eje largo del tapete en PC, tablet y móvil',()=>{
 for(const [w,h] of [[1440,790],[820,1070],[390,735],[844,280]]){
  const {bodies,bw,bd}=motion(Array.from({length:4},()=>({type:'normal',value:8})),84,w/h,w,h);
  const axis=w>=h?0:2,span=2*(axis===0?bw:bd);
  for(const b of bodies){const p=b.frames.map(f=>f.p[axis]);assert((Math.max(...p)-Math.min(...p))/span>.60,'recorrido insuficiente: '+w+'×'+h)}
 }
});
test('solo d10 usa diez caras numeradas y respeta cantidad, orden y valores recibidos',()=>{
 for(const count of [1,3,10,12]){
   const dice=Array.from({length:count},(_,i)=>({value:i%10+1,type:'normal'}));
   const payload={roll:{dice,totalSuccesses:0,specialResult:'none',isSuccessful:false}};
   const d10=model('d10',payload).dice;
   assert.equal(d10.length,count);assert(d10.every((d,i)=>d.numbered && d.asset===null && d.value===dice[i].value));
   assert(model('character',payload).dice.every(d=>!d.numbered&&d.asset));
 }
});
test('el total y el crítico vienen del servidor; calavera y críticos conservan su arte',()=>{
 let r=model('character',{roll:{dice:[{type:'normal',value:10},{type:'hunger',value:10},{type:'hunger',value:1}],specialResult:'messy_critical',totalSuccesses:4,isSuccessful:true}});
 assert.equal(r.title,'Crítico conflictivo · 4 éxitos');assert.equal(r.dice.map(d=>d.asset).join(','),'normal-critical-10,hunger-critical-10,hunger-bestial-1');
});
test('control y poder preservan dado usado, consecuencia y Hambre sin convertir 1 en fallo bestial',()=>{
 for(const mode of ['rouse','discipline']){const r=model(mode,{rolls:[1,3],selectedResult:3,success:false,hungerBefore:5,hungerAfter:5,consequence:{kind:'hungerFrenzyTestRequired',difficulty:4}});
 assert.equal(r.dice[0].asset,'normal-fail-1-5');assert.match(r.detail,/usado: 3 .*5 → 5.*dificultad 4/);}
});
