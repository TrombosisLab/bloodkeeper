export /* Presentation only: values come in resolved. The simulation cannot choose a roll. */
function buildBloodkeeperTray(canvas, artwork) {
  const ctx=canvas.getContext('2d'), pi=Math.PI, dt=1/100;
  const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), mul=(a,k)=>a.map(x=>x*k);
  const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>mul(a,1/(Math.hypot(...a)||1)), up=[0,1,0];
  const quat=(axis,rad)=>[Math.cos(rad/2),...mul(unit(axis),Math.sin(rad/2))];
  const qm=(a,b)=>[a[0]*b[0]-dot(a.slice(1),b.slice(1)),...add(add(mul(b.slice(1),a[0]),mul(a.slice(1),b[0])),cross(a.slice(1),b.slice(1)))];
  const rot=(q,v)=>{const t=mul(cross(q.slice(1),v),2);return add(v,add(mul(t,q[0]),cross(q.slice(1),t)))};
  const lerp=(a,b,t)=>add(mul(a,1-t),mul(b,t)), qmix=(a,b,t)=>unit(lerp(a,dot(a,b)<0?mul(b,-1):b,t));
  const H=1.19, a=H*(1-Math.cos(pi/5))/(1+Math.cos(pi/5));
  const V=[[0,H,0],[0,-H,0],...Array.from({length:10},(_,i)=>[Math.cos(i*pi/5),i%2?-a:a,Math.sin(i*pi/5)])];
  const faces=Array.from({length:10},(_,i)=>{
    const ids=[i%2,2+i,2+(i+1)%10,2+(i+2)%10], vs=ids.map(k=>V[k]);
    const c=mul(vs.reduce(add),.25),long=unit(sub(vs[0],vs[2]));
    let n=unit(cross(sub(vs[1],vs[0]),sub(vs[2],vs[0])));
    if(dot(n,c)<0)n=mul(n,-1);
    return {ids,c,n,long,side:unit(cross(long,n))};
  });
  const faceArt=(type,v)=> type+'-'+(v===10?'critical-10':type==='hunger'&&v===1?'bestial-1':v>=6?'success-6-9':type==='hunger'?'fail-2-5':'fail-1-5');
  const sprites={}, ready=Promise.all(Object.entries(artwork.decals).map(([k,src])=>new Promise(done=>{
    const im=new Image(); im.onload=()=>{sprites[k]=im;done()}; im.onerror=done; im.src=src;
  })));
  const cam=unit([0,1,.40]), camUp=[0,cam[2],-cam[1]], light=unit([-.62,1,-.36]);
  const sc=v=>[v[0],-dot(v,camUp)]; let state, raf, revision=0;
  function motion(dice,seed,aspect,width=720,height=width/aspect,fromBottom=false){
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const lanes=Math.min(5,dice.length),waves=Math.ceil(dice.length/lanes);
    const s=Math.min(48,Math.min(width,height)*.087,Math.min(width,height)/(lanes*2.5+3),Math.max(width,height)/(waves*2.7+6),
      fromBottom?(height-8)/(4*cam[1]*(2+2.25*(waves-1))):Infinity);
    const bw=(width-8)/(2*s),bd=(height-8)/(2*s*cam[1]);
    const horizontal=!fromBottom && width>=height, length=horizontal?bw:bd, breadth=horizontal?bd:bw;
    const bodies=dice.map((d,i)=>{const wave=Math.floor(i/lanes),lane=i%lanes, count=Math.min(lanes,dice.length-wave*lanes);
      const fraction=count===1?0:(lane/(count-1)-.5)*2;
      const start=-length+1.55+2.25*wave, side=fraction*(breadth-1.65)*.8;
      const speed=length*(2.2+rand()*.7),drift=-fraction*breadth*(.33+rand()*.5)+(rand()-.5)*2;
      // In screen coordinates positive depth is down. Launch from the lower rim of the free area.
      return {d,p:[horizontal?start:side,2.1+rand()*.8,horizontal?side:(fromBottom?-start:start)],v:[horizontal?speed:drift,-.6,horizontal?drift:(fromBottom?-.82*speed:speed)],
        w:[6+rand()*7,(rand()-.5)*11,(rand()-.5)*17],q:quat([rand(),rand(),rand()],rand()*6),frames:[]};
    });
    function hit(b,r,n,depth,k){
      b.p=add(b.p,mul(n,depth+.00001));
      const vel=add(b.v,cross(b.w,r)),vn=dot(vel,n);
      if(vn>=0)return;
      const impulse=(dir,j)=>{b.v=add(b.v,mul(dir,j));b.w=add(b.w,mul(cross(r,dir),2.45*j))};
      const impulseN=-(1+k)*vn/(1+2.45*dot(cross(r,n),cross(r,n)));
      impulse(n,impulseN);
      const t=sub(vel,mul(n,vn)),tLen=Math.hypot(...t),td=unit(t);
      if(tLen>.001)impulse(td,-Math.min(.55*impulseN,tLen/(1+2.45*dot(cross(r,td),cross(r,td)))));
    }
    for(let step=0;step<195;step++){
      for(const b of bodies){
        b.frames.push({p:b.p,q:b.q}); b.v=add(b.v,[0,-24*dt,0]);b.p=add(b.p,mul(b.v,dt));
        b.q=unit(qm(quat(b.w,Math.hypot(...b.w)*dt),b.q));
        const vv=V.map(v=>rot(b.q,v));
        for(const [n,dist] of [[up,0],[[1,0,0],bw],[[-1,0,0],bw],[[0,0,1],bd],[[0,0,-1],bd]]){
          let r=vv.reduce((x,y)=>dot(x,n)<dot(y,n)?x:y),depth=-dist-dot(add(b.p,r),n);
          if(depth>0){hit(b,r,n,depth,Math.abs(dot(b.v,n))>1.8?.34:.035);
            if(n===up){b.w=mul(b.w,.965); b.v=mul(b.v,.98)}}
        }
      }
      for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
        const l=bodies[i],r=bodies[j],delta=sub(r.p,l.p),dist=Math.hypot(...delta);
        if(dist>=1.86||dist<.001)continue;
        const n=mul(delta,1/dist),off=mul(n,(1.86-dist)*.5);
        l.p=sub(l.p,off);r.p=add(r.p,off); const sp=dot(sub(r.v,l.v),n);
        if(sp<0){l.v=add(l.v,mul(n,.65*sp));r.v=sub(r.v,mul(n,.65*sp))}
      }
    }
    for(const b of bodies){
      const top=faces.reduce((best,f,i)=>dot(rot(b.q,f.n),up)>dot(rot(b.q,faces[best].n),up)?i:best,0);
      const n=rot(b.q,faces[top].n),axis=cross(n,up);
      const target=qm(quat(axis,Math.acos(Math.min(1,Math.max(-1,dot(n,up))))),b.q);
      for(let i=1;i<=27;i++){
        const t=i/27,s=t*t*(3-2*t),q=qmix(b.q,target,s),p=[...b.p];
        p[1]=Math.max(...V.map(v=>-rot(q,v)[1]))+(1-s)*Math.max(0,b.p[1]-Math.max(...V.map(v=>-rot(b.q,v)[1])));
        b.frames.push({q,p});
      }
      // Opposite faces sum to eleven; relabel the mesh BEFORE its first rendered frame.
      const order=[1,7,3,9,5,10,4,8,2,6]; // paired indices opposite are i and i+5
      const at=order.indexOf(b.d.value), inv=top%2!==at%2;
      b.labels=faces.map((_,i)=>order[(at+(inv?-1:1)*(i-top)+20)%10]);
      b.top=top;
    }
    return {bodies,bw,bd};
  }
  function paint(ms){
    if(!ctx||!state)return;
    const {scene}=state, box=canvas.getBoundingClientRect(),W=box.width,Hh=box.height;
    if(!W||!Hh)return;
    const dpr=Math.min(2,window.devicePixelRatio||1),sw=Math.round(W*dpr),sh=Math.round(Hh*dpr);
    if(canvas.width!==sw||canvas.height!==sh){canvas.width=sw;canvas.height=sh}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,Hh);
    const scale=Math.min((W-8)/(scene.bw*2),(Hh-8)/(scene.bd*2*cam[1]+1.3));
    const xy=v=>{const s=sc(v);return [W/2+s[0]*scale,Hh/2+(s[1]+.55)*scale]};
    const frame=Math.max(0,Math.min(ms/10,scene.bodies[0].frames.length-1));
    const bodies=scene.bodies.map(b=>{const l=b.frames[Math.floor(frame)],r=b.frames[Math.ceil(frame)],t=frame%1;return {...b,p:lerp(l.p,r.p,t),q:qmix(l.q,r.q,t)}});
    for(const b of bodies){
      const h=b.p[1], [x,y]=xy([b.p[0]+.14*h,0,b.p[2]+.10*h]);
      ctx.save();ctx.translate(x,y);ctx.scale(scale*(.95+.16*h),scale*(.72+.1*h));
      const sh=ctx.createRadialGradient(0,0,.1,0,0,1.3);sh.addColorStop(0,'rgba(0,0,0,'+Math.min(.74,.86/h)+')');sh.addColorStop(1,'transparent');ctx.fillStyle=sh;ctx.fillRect(-1.3,-1.3,2.6,2.6);ctx.restore();
    }
    const poly=(pts)=>{ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath()};
    for(const b of bodies.sort((a,b)=>dot(a.p,cam)-dot(b.p,cam))){
      const vs=V.map(v=>xy(add(b.p,rot(b.q,v)))), red=b.d.type==='hunger';
      faces.forEach((f,i)=>{
        const n=rot(b.q,f.n);if(dot(n,cam)<=0)return;
        const lum=Math.max(0,dot(n,light)),k=.22+.78*lum;
        const color=(base,inc=0)=>'rgb('+base.map(x=>Math.round(Math.max(0,Math.min(255,x*k+inc)))).join(',')+')';
        const base=red?[176,20,29]:[120,123,129], pts=f.ids.map(k=>vs[k]),cp=xy(add(b.p,rot(b.q,f.c)));
        poly(pts);ctx.fillStyle=color(base,8);ctx.fill();ctx.strokeStyle=color(base,2);ctx.lineWidth=.65;ctx.stroke();
        const inset=pts.map(p=>lerp(p,cp,.028));poly(inset);
        const gr=ctx.createLinearGradient(pts[0][0],pts[0][1],pts[2][0]+.001,pts[2][1]);gr.addColorStop(0,color(base,5));gr.addColorStop(1,color(base,-6));ctx.fillStyle=gr;ctx.fill();
        const right=sc(rot(b.q,f.side)),down=sc(mul(rot(b.q,f.long),-1));
        ctx.save();ctx.clip();ctx.transform(right[0]*scale,right[1]*scale,down[0]*scale,down[1]*scale,cp[0],cp[1]);
        ctx.globalAlpha=.78+lum*.21;
        const value=b.labels[i];
        if(b.d.numbered){
          ctx.scale(.01,.01);ctx.font='bold 80px Georgia, serif';ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.fillStyle='#fff2dc';ctx.fillText(String(value),0,3,73);
          if(value===6||value===9)ctx.fillRect(-13,36,26,4);
        }else{
          const glyph=sprites[faceArt(b.d.type,value)];
          if(glyph){const gh=.91,gw=gh*glyph.width/glyph.height;ctx.drawImage(glyph,-gw/2,-gh/2,gw,gh)}
        }
        ctx.restore();
      });
    }
  }
  const last=()=>state.scene.bodies[0].frames.length*10;
  function finish(){if(!state)return;cancelAnimationFrame(raf);state.ms=last();paint(state.ms);if(!state.done){state.done=true;state.complete?.()}}
  const resize=new ResizeObserver(()=>{if(state)paint(state.ms)});resize.observe(canvas);
  return {ready,start(dice,{seed=1,still=false,complete}={}){
    cancelAnimationFrame(raf);const id=++revision;
    if(!dice.length||dice.length>12||dice.some(d=>!['normal','hunger'].includes(d.type)||!Number.isInteger(d.value)||d.value<1||d.value>10)) throw Error('Reserva visual no válida');
    const rect=canvas.getBoundingClientRect(), fromBottom=getComputedStyle(canvas).getPropertyValue('--bk-roll-from-bottom').trim()==='1';
    state={scene:motion(dice,seed,rect.width/(rect.height||1),Math.max(1,rect.width),Math.max(1,rect.height),fromBottom),ms:0,done:false,complete};
    ready.then(()=>{if(id===revision&&state.done)paint(state.ms)});
    if(still||!ctx){finish();return}paint(0);
    ready.then(()=>{if(id!==revision||state.done)return;const start=performance.now();function tick(now){if(id!==revision||state.done)return;state.ms=now-start;if(state.ms>=last()){finish();return}paint(state.ms);raf=requestAnimationFrame(tick)}raf=requestAnimationFrame(tick)});
  },finish,dispose(){++revision;cancelAnimationFrame(raf);resize.disconnect();state=null}};
}
