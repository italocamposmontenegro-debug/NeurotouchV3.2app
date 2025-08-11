(function(){
'use strict';
const $ = (s)=>document.querySelector(s);
const nowISO = ()=>new Date().toISOString();
const logs=[]; const log=(task,metric,val,unit,params={})=>logs.push({ts:nowISO(),task,metric,val,unit,params});
const G = {thrCycle:30,targetRange:40,bpm:70,axis:'beta',patient:null};
// Load saved brand color
(function(){ try{ const c=localStorage.getItem('NT_brand_color'); if(c){ document.documentElement.style.setProperty('--accent', c); $('#brColor').value=c; } }catch(e){} })();

// Branding
$('#brApply')?.addEventListener('click', ()=>{ const c=$('#brColor').value; document.documentElement.style.setProperty('--accent', c); localStorage.setItem('NT_brand_color', c); });

// Permission + scope
let havePerm=false, Hz=0;
const hzEl=$('#hz'), accEl=$('#acc'), gyroEl=$('#gyro'), permState=$('#permState');
const scope=$('#scope'), sctx=scope? scope.getContext('2d'):null; let sData=[];
function resize(){ if(scope){ [scope.width,scope.height]=[scope.clientWidth,180]; } } resize(); addEventListener('resize',resize);
const toneEl=$('#tone'); const beep=()=>{ try{ toneEl.currentTime=0; toneEl.play().catch(()=>{});}catch(e){} };
$('#btnPerm')?.addEventListener('click', async ()=>{ try{ if(typeof DeviceMotionEvent!=='undefined' && typeof DeviceMotionEvent.requestPermission==='function'){ const st=await DeviceMotionEvent.requestPermission(); havePerm=(st==='granted'); } else { havePerm=true; } }catch(e){ havePerm=false; } permState.textContent='Estado: '+(havePerm?'concedido':'denegado'); });
let lastT=performance.now(), nSamp=0, bucketT=performance.now();
window.addEventListener('devicemotion',(e)=>{
  if(!havePerm||!sctx) return;
  const a=e.accelerationIncludingGravity||e.acceleration||{x:0,y:0,z:0}; const g=e.rotationRate||{beta:0,gamma:0};
  const t=performance.now(); const dt=(t-lastT)/1000; lastT=t; nSamp++; if(t-bucketT>1000){ Hz=nSamp/((t-bucketT)/1000); nSamp=0; bucketT=t; if(hzEl) hzEl.textContent=Hz.toFixed(1)+' Hz'; }
  const mag=Math.sqrt((a.x||0)**2+(a.y||0)**2+(a.z||0)**2); if(accEl) accEl.textContent=`${(a.x||0).toFixed(2)}, ${(a.y||0).toFixed(2)}, ${(a.z||0).toFixed(2)}`; if(gyroEl) gyroEl.textContent=`β ${(g.beta||0).toFixed(1)}, γ ${(g.gamma||0).toFixed(1)}`;
  sData.push(mag); if(sData.length>512) sData.shift(); sctx.clearRect(0,0,scope.width,scope.height); sctx.beginPath(); for(let i=0;i<sData.length;i++){ const x=i*(scope.width/512); const y=scope.height*0.5 - (sData[i]*8); sctx.lineTo(x,y); } sctx.strokeStyle='var(--accent)'; sctx.lineWidth=2; sctx.stroke();
},{passive:true});

// Utils
function bpFilterFactory(fs){ const HP=2, LP=15; const a_hp=Math.exp(-2*Math.PI*HP/fs); const a_lp=Math.exp(-2*Math.PI*LP/fs); let yhp=0, ylp=0; return (x)=>{ yhp=a_hp*yhp+(1-a_hp)*x; const y=x-yhp; ylp=a_lp*ylp+(1-a_lp)*y; return ylp; }; }
function estimatePeakFreq(samples, fs){ let crossings=0; for(let i=1;i<samples.length;i++){ if((samples[i-1]<=0 && samples[i]>0)||(samples[i-1]>=0 && samples[i]<0)) crossings++; } const T=samples.length/fs; return crossings/(2*T); }
function relPowerBand(raw,bp){ const m=raw.reduce((a,b)=>a+b,0)/raw.length; const vt=raw.reduce((a,b)=>a+(b-m)*(b-m),0)/raw.length; const mb=bp.reduce((a,b)=>a+b,0)/bp.length; const vb=bp.reduce((a,b)=>a+(b-mb)*(b-mb),0)/bp.length; return vt>0?100*vb/vt:0; }
function clamp(v,a,b){ return Math.max(a, Math.min(b,v)); }

// Tremor
const trPlot=$('#trPlot'), trctx=trPlot? trPlot.getContext('2d'):null; function trResize(){ if(trPlot){ [trPlot.width,trPlot.height]=[trPlot.clientWidth,180]; } } trResize(); addEventListener('resize',trResize);
let trRun=false, trBuf=[], trHz=50;
$('#trStart')?.addEventListener('click', ()=>{ if(!havePerm) return alert('Otorga permiso'); trRun=true; $('#trStart').disabled=true; $('#trStop').disabled=false; trBuf=[]; trHz=(Hz||50); });
$('#trStop')?.addEventListener('click', ()=>{ trRun=false; $('#trStart').disabled=false; $('#trStop').disabled=true; });
window.addEventListener('devicemotion',(e)=>{ if(!trRun||!trctx) return; const a=e.accelerationIncludingGravity||e.acceleration||{x:0,y:0,z:0}; const mag=Math.sqrt((a.x||0)**2+(a.y||0)**2+(a.z||0)**2); trBuf.push(mag); if(trBuf.length>trHz*10) trBuf.shift(); trctx.clearRect(0,0,trPlot.width,trPlot.height); trctx.beginPath(); for(let i=0;i<trBuf.length;i++){ const x=i*(trPlot.width/Math.max(1,trBuf.length-1)); const y=trPlot.height*0.5 - trBuf[i]*8; trctx.lineTo(x,y);} trctx.strokeStyle='#3db10f'; trctx.lineWidth=2; trctx.stroke(); },{passive:true});
setInterval(()=>{ if(!trRun||trBuf.length<Math.max(16,trHz*2)) return; const fs=trHz||50; const band=trBuf.map(bpFilterFactory(fs)); const f0=estimatePeakFreq(band.slice(-Math.min(band.length,fs*3)),fs); const pRel=relPowerBand(trBuf,band); const mb=band.reduce((a,b)=>a+b,0)/band.length; const vb=band.reduce((a,b)=>a+(b-mb)*(b-mb),0)/band.length; $('#trFp').textContent=(isFinite(f0)?f0.toFixed(2):'—')+' Hz'; $('#trPow').textContent=(isFinite(pRel)?pRel.toFixed(1):'—')+' %'; $('#trVar').textContent=isFinite(vb)?vb.toFixed(3):'—'; log('tremor','freq_pico_hz',Number((isFinite(f0)?f0:0).toFixed(3)),'Hz',{}); log('tremor','potencia_3_12_pct',Number((isFinite(pRel)?pRel:0).toFixed(2)),'%',{}); log('tremor','var_intra_bloque',Number((isFinite(vb)?vb:0).toFixed(5)),'u2',{}); },900);

// Amplitud–Velocidad
const amPlot=$('#amPlot'), amctx=amPlot? amPlot.getContext('2d'):null; function amResize(){ if(amPlot){ [amPlot.width,amPlot.height]=[amPlot.clientWidth,180]; } } amResize(); addEventListener('resize',amResize);
let amRun=false, angle=0, lastTime=null, vpkList=[], rangeList=[], lastSign=0, cycStartAngle=null, cycVpk=0;
$('#amStart')?.addEventListener('click', ()=>{ if(!havePerm) return alert('Otorga permiso'); amRun=true; $('#amStart').disabled=true; $('#amStop').disabled=false; angle=0; lastTime=null; vpkList=[]; rangeList=[]; lastSign=0; cycStartAngle=null; cycVpk=0; });
$('#amStop')?.addEventListener('click', ()=>{ amRun=false; $('#amStart').disabled=false; $('#amStop').disabled=true; });
window.addEventListener('devicemotion',(e)=>{
  if(!amRun||!amctx) return; const g=e.rotationRate||{beta:0,gamma:0};
  const axis=$('#amAxis').value; const dps=(axis==='beta'?(g.beta||0):(g.gamma||0));
  const t=performance.now(); const dt= lastTime? (t-lastTime)/1000 : 0; lastTime=t;
  angle += dps*dt; angle = clamp(angle,-720,720);
  const thr=parseFloat($('#amThresh').value||'30'); const sign=Math.abs(dps)>=thr ? (dps>0?1:-1):0;
  if(sign!=0){ cycVpk=Math.max(cycVpk,Math.abs(dps)); }
  if(lastSign==0&&sign!=0){ cycStartAngle=angle; }
  if(lastSign!=0&&sign==0&&cycStartAngle!=null){
    const r=Math.abs(angle-cycStartAngle);
    rangeList.push(r); vpkList.push(cycVpk); cycStartAngle=null; cycVpk=0;
    if(rangeList.length>40){ rangeList.shift(); vpkList.shift(); }
    const meanR=rangeList.reduce((a,b)=>a+b,0)/rangeList.length;
    const sdR=Math.sqrt(rangeList.reduce((a,b)=>a+(b-meanR)*(b-meanR),0)/Math.max(1,rangeList.length-1));
    const cv=meanR>0?(100*sdR/meanR):0;
    $('#amRange').textContent=meanR?meanR.toFixed(1)+' °':'—';
    $('#amVpk').textContent=vpkList.length?(vpkList.reduce((a,b)=>a+b,0)/vpkList.length).toFixed(0)+' °/s':'—';
    $('#amCV').textContent=isFinite(cv)?cv.toFixed(1)+' %':'—';
    log('amplitud','rango_deg',Number((meanR||0).toFixed(3)),'deg',{});
    log('amplitud','vel_pico_med_deg_s',Number(((vpkList.reduce((a,b)=>a+b,0)/Math.max(1,vpkList.length))||0).toFixed(2)),'deg/s',{});
    log('amplitud','cv_rango_pct',Number((cv||0).toFixed(2)),'%',{});
  }
  lastSign=sign;
  if(!window.__amData){ window.__amData={ang:[],spd:[]}; }
  const D=window.__amData; D.ang.push(angle); D.spd.push(dps);
  if(D.ang.length>512){ D.ang.shift(); D.spd.shift(); }
  amctx.clearRect(0,0,amPlot.width,amPlot.height);
  amctx.beginPath(); for(let i=0;i<D.ang.length;i++){ const x=i*(amPlot.width/512); const y=amPlot.height*0.5 - D.ang[i]; amctx.lineTo(x,y); } amctx.strokeStyle='var(--accent)'; amctx.lineWidth=2; amctx.stroke();
  amctx.beginPath(); for(let i=0;i<D.spd.length;i++){ const x=i*(amPlot.width/512); const y=amPlot.height*0.5 - D.spd[i]*0.5; amctx.lineTo(x,y); } amctx.strokeStyle='#3db10f'; amctx.lineWidth=1.5; amctx.stroke();
},{passive:true});

// Ritmo
const rhPlot=$('#rhPlot'), rhctx=rhPlot? rhPlot.getContext('2d'):null; const rhFlash=$('#rhFlash');
function rhResize(){ if(rhPlot){ [rhPlot.width,rhPlot.height]=[rhPlot.clientWidth,180]; } } rhResize(); addEventListener('resize',rhResize);
let rhRun=false, rhTimer=null, beatTimes=[], moveTimes=[], rhPeriod=1000;
function nearestBeatDiff(t){ if(beatTimes.length<1) return null; const first=beatTimes[0]; const k=Math.round((t-first)/rhPeriod); const b=first+k*rhPeriod; return t-b; }
function rhythmStats(){ if(moveTimes.length<3 || beatTimes.length<2) return {mean:null,sd:null,on:null}; const diffs=moveTimes.map(t=>nearestBeatDiff(t)).filter(x=>x!==null); if(!diffs.length) return {mean:null,sd:null,on:null}; const mean=diffs.reduce((a,b)=>a+b,0)/diffs.length; const sd=Math.sqrt(diffs.reduce((a,b)=>a+(b-mean)*(b-mean),0)/diffs.length); const on=100*diffs.filter(d=>Math.abs(d)<=80).length/diffs.length; return {mean,sd,on}; }
$('#rhStart')?.addEventListener('click', ()=>{
  if(!havePerm) return alert('Otorga permiso');
  rhRun=true; $('#rhStart').disabled=true; $('#rhStop').disabled=false; beatTimes=[]; moveTimes=[];
  const bpm=parseInt($('#rhBpm').value||'70',10); rhPeriod=60000/bpm; const first=performance.now(); beatTimes.push(first);
  if(rhTimer) clearInterval(rhTimer);
  rhTimer=setInterval(()=>{ const t=performance.now(); beatTimes.push(t); if(rhFlash){ rhFlash.style.background='var(--accent)'; setTimeout(()=>rhFlash.style.background='transparent',80);} try{ if($('#rhClick').value==='on'){ toneEl.currentTime=0; toneEl.play().catch(()=>{});} }catch(e){} if(beatTimes.length>1024) beatTimes.shift(); }, rhPeriod);
});
$('#rhStop')?.addEventListener('click', ()=>{ rhRun=false; $('#rhStart').disabled=false; $('#rhStop').disabled=true; clearInterval(rhTimer); rhTimer=null; });
window.addEventListener('devicemotion',(e)=>{
  if(!rhRun||!rhctx) return; const g=e.rotationRate||{beta:0,gamma:0};
  const axis=$('#rhAxis').value; const dps=(axis==='beta'?(g.beta||0):(g.gamma||0));
  const thr=parseFloat($('#rhThresh').value||'25'); const t=performance.now();
  if(Math.abs(dps)>=thr && Math.abs(dps)<=thr*1.2){ moveTimes.push(t); if(moveTimes.length>2048) moveTimes.shift(); const d=nearestBeatDiff(t); if(d!==null) log('ritmo','desfase_ms',Math.round(d),'ms',{bpm:$('#rhBpm').value, axis}); }
  rhctx.clearRect(0,0,rhPlot.width,rhPlot.height); rhctx.strokeStyle='#444'; rhctx.beginPath(); const now=performance.now(), W=rhPlot.width, windowMs=4000, left=now-windowMs; beatTimes.forEach(bt=>{ if(bt>=left){ const x=(bt-left)/windowMs*W; rhctx.moveTo(x,0); rhctx.lineTo(x,rhPlot.height); } }); rhctx.stroke(); rhctx.fillStyle='#3db10f'; moveTimes.forEach(mt=>{ if(mt>=left){ const x=(mt-left)/windowMs*W; rhctx.fillRect(x-2,rhPlot.height*0.2,4,rhPlot.height*0.6); } });
},{passive:true});
setInterval(()=>{ if(!rhRun) return; const s=rhythmStats(); $('#rhMean').textContent=(s.mean==null?'—':Math.round(s.mean))+' ms'; $('#rhSD').textContent=(s.sd==null?'—':Math.round(s.sd))+' ms'; $('#rhOn').textContent=(s.on==null?'—':s.on.toFixed(0))+' %'; if(s.mean!=null) log('ritmo','desfase_medio_ms',Math.round(s.mean),'ms',{}); if(s.sd!=null) log('ritmo','sd_desfase_ms',Math.round(s.sd),'ms',{}); if(s.on!=null) log('ritmo','porc_onbeat',Number(s.on.toFixed(1)),'%',{}); }, 1200);

// Sway
const swPlot=$('#swPlot'), swctx=swPlot? swPlot.getContext('2d'):null; function swResize(){ if(swPlot){ [swPlot.width,swPlot.height]=[swPlot.clientWidth,180]; } } swResize(); addEventListener('resize',swResize);
let swRun=false, pitch=0, roll=0, lastTS=null, pathLen=0; const SWBUF=[];
function pushSw(p,r){ SWBUF.push({p,r}); if(SWBUF.length>800) SWBUF.shift(); }
$('#swStart')?.addEventListener('click', ()=>{ if(!havePerm) return alert('Otorga permiso'); swRun=true; $('#swStart').disabled=true; $('#swStop').disabled=false; pitch=0; roll=0; lastTS=null; pathLen=0; SWBUF.length=0; });
$('#swStop')?.addEventListener('click', ()=>{ swRun=false; $('#swStart').disabled=false; $('#swStop').disabled=true; });
window.addEventListener('devicemotion',(e)=>{
  if(!swRun||!swctx) return; const g=e.rotationRate||{beta:0,gamma:0}; const t=performance.now(); const dt= lastTS? (t-lastTS)/1000 : 0; lastTS=t;
  pitch += (g.beta||0)*dt; roll += (g.gamma||0)*dt; pushSw(pitch, roll);
  if(SWBUF.length>1){ const a=SWBUF[SWBUF.length-2], b=SWBUF[SWBUF.length-1]; pathLen += Math.hypot(b.p-a.p, b.r-a.r); }
  swctx.clearRect(0,0,swPlot.width,swPlot.height); swctx.beginPath();
  for(let i=0;i<SWBUF.length;i++){ const x=swPlot.width*0.5 + SWBUF[i].r; const y=swPlot.height*0.5 - SWBUF[i].p; if(i===0) swctx.moveTo(x,y); else swctx.lineTo(x,y); }
  swctx.strokeStyle='var(--accent)'; swctx.lineWidth=2; swctx.stroke();
},{passive:true});
setInterval(()=>{
  if(!swRun || SWBUF.length<10) return;
  const mp = SWBUF.reduce((a,b)=>a+b.p,0)/SWBUF.length, mr = SWBUF.reduce((a,b)=>a+b.r,0)/SWBUF.length;
  const rp = Math.sqrt(SWBUF.reduce((a,b)=>a+(b.p-mp)*(b.p-mp),0)/SWBUF.length);
  const rr = Math.sqrt(SWBUF.reduce((a,b)=>a+(b.r-mr)*(b.r-mr),0)/SWBUF.length);
  const rms = Math.hypot(rp, rr);
  let sp=0,sr=0,spr=0; for(const v of SWBUF){ sp+=(v.p-mp)*(v.p-mp); sr+=(v.r-mr)*(v.r-mr); spr+=(v.p-mp)*(v.r-mr); } sp/=SWBUF.length; sr/=SWBUF.length; spr/=SWBUF.length;
  const det = sp*sr - spr*spr; const area = Math.max(0, Math.PI*Math.sqrt(Math.max(0,det)));
  $('#swRms').textContent = rms.toFixed(1)+' °'; $('#swPath').textContent = pathLen.toFixed(0)+' °'; $('#swArea').textContent = area.toFixed(1)+' u²';
  log('sway','rms_deg', Number(rms.toFixed(2)),'deg',{}); log('sway','path_deg', Number(pathLen.toFixed(1)),'deg',{}); log('sway','area_u2', Number(area.toFixed(2)),'u2',{});
}, 1000);

// Calibración (igual V3.1)
const cbPlot=$('#cbPlot'), cbctx=cbPlot? cbPlot.getContext('2d'):null; function cbResize(){ if(cbPlot){ [cbPlot.width,cbPlot.height]=[cbPlot.clientWidth,180]; } } cbResize(); addEventListener('resize',cbResize);
let cbRun=false, cbV=[], cbAng=[], cbAxis='beta', cbThr=30, cbRange=40, cbBpm=70;
$('#cbStart')?.addEventListener('click', ()=>{ if(!havePerm) return alert('Otorga permiso'); cbRun=true; $('#cbStart').disabled=true; $('#cbStop').disabled=false; $('#cbApply').disabled=true; cbV=[]; cbAng=[]; cbAxis=$('#cbAxis').value; });
$('#cbStop')?.addEventListener('click', ()=>{ cbRun=false; $('#cbStart').disabled=false; $('#cbStop').disabled=true; $('#cbApply').disabled=false; });
$('#cbApply')?.addEventListener('click', ()=>{ G.axis=cbAxis; G.thrCycle=Math.round(cbThr); G.targetRange=Math.round(cbRange); G.bpm=Math.round(cbBpm); $('#amThresh').value=G.thrCycle; $('#rhBpm').value=G.bpm; alert('Parámetros aplicados a la sesión.'); });
window.addEventListener('devicemotion',(e)=>{ if(!cbRun||!cbctx) return; const g=e.rotationRate||{beta:0,gamma:0}; const dps=(cbAxis==='beta'?(g.beta||0):(g.gamma||0)); cbV.push(Math.abs(dps)); if(cbV.length>2048) cbV.shift(); const ang=(cbAng.length? cbAng[cbAng.length-1]:0)+dps*(1/Math.max(1,Hz)); cbAng.push(ang); if(cbAng.length>2048) cbAng.shift(); cbctx.clearRect(0,0,cbPlot.width,cbPlot.height); cbctx.beginPath(); for(let i=0;i<cbV.length;i++){ const x=i*(cbPlot.width/2048); const y=cbPlot.height*0.5 - cbV[i]*0.5; cbctx.lineTo(x,y);} cbctx.strokeStyle='#3db10f'; cbctx.lineWidth=1.5; cbctx.stroke(); },{passive:true});
setInterval(()=>{ if(!cbRun||cbV.length<50) return; const arr=cbV.slice(-Math.min(1024,cbV.length)).slice().sort((a,b)=>a-b); const p80=arr[Math.floor(arr.length*0.8)]||30; cbThr=Math.max(10,Math.min(120,p80)); const A=cbAng.slice(-Math.min(1024,cbAng.length)).slice().sort((a,b)=>a-b); const q25=A[Math.floor(A.length*0.25)]||0, q75=A[Math.floor(A.length*0.75)]||0; cbRange=Math.max(20,Math.min(180,Math.abs(q75-q25))); let events=0,on=false,thr=cbThr; for(let i=1;i<cbV.length;i++){ const prev=cbV[i-1], cur=cbV[i]; if(!on && cur>=thr){ on=true; events++; } if(on && cur<thr*0.7){ on=false; } } const secs=Math.max(1, cbV.length/Math.max(1,Hz)); const cps=events/secs; cbBpm=Math.max(30,Math.min(180,Math.round(cps*60)))||70; $('#cbThr').textContent=Math.round(cbThr)+' °/s'; $('#cbRange').textContent=Math.round(cbRange)+' °'; $('#cbBpm').textContent=Math.round(cbBpm); },800);

// Sesión guiada (igual V3.1)
let ssRun=false, ssTO=null, ssBlocks=[], ssIdx=0, ssRemain=0;
function ssPresetOf(name){ if(name==='tronco'){ return [{m:'sway',dur:45},{m:'ritmo',dur:60},{m:'amplitud',dur:60}]; } return [{m:'tremor',dur:30},{m:'amplitud',dur:60},{m:'ritmo',dur:90},{m:'sway',dur:45}]; }
function ssShow(i){ $('#ssNow').textContent = i<ssBlocks.length? ssBlocks[i].m : '—'; $('#ssTime').textContent = ssRemain+' s'; }
function startModule(m){ if(m==='tremor') $('#trStart')?.click(); if(m==='amplitud'){ $('#amThresh').value=G.thrCycle; $('#amStart')?.click(); } if(m==='ritmo'){ $('#rhBpm').value=G.bpm; $('#rhStart')?.click(); } if(m==='sway') $('#swStart')?.click(); }
function stopModule(m){ if(m==='tremor') $('#trStop')?.click(); if(m==='amplitud') $('#amStop')?.click(); if(m==='ritmo') $('#rhStop')?.click(); if(m==='sway') $('#swStop')?.click(); }
function go(tabId){ document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active')); document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active')); document.querySelector(`.tab[data-tab="${tabId}"]`).classList.add('active'); document.getElementById(tabId).classList.add('active'); }
function ssTick(){ if(!ssRun) return; ssRemain--; ssShow(ssIdx); if(ssRemain<=0){ stopModule(ssBlocks[ssIdx].m); ssIdx++; if(ssIdx>=ssBlocks.length){ $('#ssState').textContent='Completada'; ssRun=false; clearInterval(ssTO); $('#ssStart').disabled=false; $('#ssStop').disabled=true; $('#ssRepeat').disabled=false; try{beep();}catch(e){} return; } startModule(ssBlocks[ssIdx].m); ssRemain=ssBlocks[ssIdx].dur; go(ssBlocks[ssIdx].m==='amplitud'?'amp':(ssBlocks[ssIdx].m==='ritmo'?'rhythm':ssBlocks[ssIdx].m)); } }
$('#ssStart')?.addEventListener('click', ()=>{ if(!havePerm) return alert('Otorga permiso'); ssBlocks=ssPresetOf($('#ssPreset').value); G.bpm=parseInt($('#ssBpm').value||String(G.bpm),10); ssIdx=0; ssRemain=ssBlocks[0].dur; ssRun=true; $('#ssState').textContent='En curso'; $('#ssStart').disabled=true; $('#ssStop').disabled=false; $('#ssRepeat').disabled=true; go(ssBlocks[0].m==='amplitud'?'amp':(ssBlocks[0].m==='ritmo'?'rhythm':ssBlocks[0].m)); startModule(ssBlocks[0].m); ssShow(0); if(ssTO) clearInterval(ssTO); ssTO=setInterval(ssTick,1000); });
$('#ssStop')?.addEventListener('click', ()=>{ ssRun=false; clearInterval(ssTO); $('#ssState').textContent='Detenida'; $('#ssStart').disabled=false; $('#ssStop').disabled=true; $('#ssRepeat').disabled=false; if(ssBlocks[ssIdx]) stopModule(ssBlocks[ssIdx].m); });
$('#ssRepeat')?.addEventListener('click', ()=>{ $('#ssStart').click(); });

// Export CSV
$('#btnExport')?.addEventListener('click', ()=>{ if(!logs.length) return alert('No hay datos'); const head=['timestamp','metrica','valor','unidad','params']; const rows=logs.map(l=>[l.ts,l.metric,l.val,l.unit,JSON.stringify(l.params)]); const csv=[head.join(','),...rows.map(r=>r.map(x=>`"${String(x).replace(/"/g,'""')}"`).join(','))].join('\n'); const blob=new Blob([csv],{type:'text/csv'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='neurotouch_v3_2_sesion.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),2000); });

// -------- Informe (HTML imprimible) --------
function mean(arr){ return arr.length? arr.reduce((a,b)=>a+b,0)/arr.length : NaN; }
function sd(arr){ const m=mean(arr); if(!arr.length) return NaN; return Math.sqrt(arr.reduce((a,b)=>a+(b-m)*(b-m),0)/arr.length); }
function pick(metric){ return logs.filter(l=>l.metric===metric).map(l=>Number(l.val)); }
function sectionHTML(title, items){ return `<h3>${title}</h3><ul>`+items.map(s=>`<li>${s}</li>`).join('')+`</ul>`; }

$('#rpBuild')?.addEventListener('click', ()=>{
  const pid = ($('#rpPid')?.value||'').trim();
  const ctx = ($('#rpCtx')?.value||'').trim();
  const date = new Date().toLocaleString();
  const f_pico = pick('freq_pico_hz'); const pot = pick('potencia_3_12_pct');
  const rango = pick('rango_deg'); const vpk = pick('vel_pico_med_deg_s'); const cv = pick('cv_rango_pct');
  const desf = pick('desfase_medio_ms'); const sd_desf = pick('sd_desfase_ms'); const onb = pick('porc_onbeat');
  const rms = pick('rms_deg'); const path = pick('path_deg'); const area = pick('area_u2');

  const html = `
  <div style="display:flex;align-items:center;gap:12px">
    <img src="branding/logo-256.png" style="width:56px;height:56px;border-radius:10px">
    <div>
      <div style="font-weight:900;font-size:18px">NeuroTouch — Informe de sesión</div>
      <div style="color:#888">Fecha: ${date} · Paciente: ${pid||'—'} · Contexto: ${ctx||'—'}</div>
    </div>
  </div>
  <hr>
  ${sectionHTML('Temblor', [
    `Frecuencia pico (Hz): media ${mean(f_pico).toFixed(2) || '—'} · SD ${sd(f_pico).toFixed(2) || '—'}`,
    `Potencia 3–12 Hz (%): media ${mean(pot).toFixed(1) || '—'} · SD ${sd(pot).toFixed(1) || '—'}`
  ])}
  ${sectionHTML('Amplitud–Velocidad', [
    `Rango (°): media ${mean(rango).toFixed(1) || '—'} · CV medio ${mean(cv).toFixed(1) || '—'}%`,
    `Velocidad pico (°/s): media ${mean(vpk).toFixed(0) || '—'}`
  ])}
  ${sectionHTML('Ritmo', [
    `Desfase medio (ms): ${mean(desf).toFixed(0) || '—'} · SD ${mean(sd_desf).toFixed(0) || '—'}`,
    `% on‑beat: ${mean(onb).toFixed(0) || '—'}%`
  ])}
  ${sectionHTML('Sway', [
    `RMS (°): ${mean(rms).toFixed(1) || '—'}`,
    `Path length (°): ${mean(path).toFixed(0) || '—'}`,
    `Área elíptica (u²): ${mean(area).toFixed(1) || '—'}`
  ])}
  <hr>
  <div style="font-size:12px;color:#888">Generado por NeuroTouch V3.2 · Este informe resume los datos de la sesión actual exportables como CSV.</div>
  `;
  $('#rpOut').innerHTML = html;
});
$('#rpPrint')?.addEventListener('click', ()=>{ window.print(); });
$('#rpClear')?.addEventListener('click', ()=>{ $('#rpOut').innerHTML=''; });
})();