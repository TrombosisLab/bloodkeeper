const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/features/dice/reveal/tray.mjs'),'utf8');
const motion=vm.runInNewContext(source.replace('export ','').replace('const resize=new ResizeObserver','return motion; const resize=new ResizeObserver')+';buildBloodkeeperTray({getContext:()=>null},{decals:{}})');
test('el impulso móvil nace en la mitad inferior, incluso en horizontal y con varias filas',()=>{
  for(const [w,h] of [[320,380],[390,648],[844,245]])for(const n of [1,4,12]){
    const run=motion(Array.from({length:n},()=>({value:7,type:'normal'})),11,w/h,w,h,true);
    for(const {frames} of run.bodies){
      const z=frames[0].p[2];
      assert(z>0 && z<run.bd);
      assert(frames[3].p[2]<z);
      assert(frames.at(-1).p[2]<z,'cada dado termina más arriba de donde salió');
    }
  }
});
