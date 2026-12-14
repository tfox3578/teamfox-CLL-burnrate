/* Burn Rate Estimator. Plain JavaScript, no build step.
   Builds T&M estimates (client pricing) from the price sheet in rates.js.
   Estimates save in this browser (localStorage); export/import estimate files to share. */
(function(){
'use strict';

/* ---------- storage ---------- */
const LS_KEY = 'burnrate.estimator.v1';
const blank = () => ({estimates:[], cur:null, tab:'build', localRates:null, localRatesBase:null, lastBackup:null, recent:[], company:{name:'SERVPRO Team Fox', line2:'306 Monmouth Road, Millstone, NJ', phone:'732-431-4440', email:'office@servproteamfox.com'}});
let S;
try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(LS_KEY)||'{}')); } catch(e){ S = blank(); }
function save(){ try{ localStorage.setItem(LS_KEY, JSON.stringify(S)); }catch(e){ toast('Could not save in this browser'); } }

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
const n = v => { const x = parseFloat(v); return isFinite(x) ? x : 0; };
const fmt$ = (v,dec=2) => (v<0?'-':'')+'$'+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec});
const fmt0 = v => fmt$(v,0);
const fmtN = v => (Math.round(v*100)/100).toLocaleString('en-US');
const fmtP = v => n(v).toLocaleString('en-US',{maximumFractionDigits:4});
const todayStr = () => { const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const dUTC = s => { const [y,m,d]=s.split('-').map(Number); return Date.UTC(y,m-1,d); };
const prettyDate = (s,opt={month:'short',day:'numeric',year:'numeric'}) => s ? new Date(dUTC(s)).toLocaleDateString('en-US',Object.assign({timeZone:'UTC'},opt)) : '';
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('on'); clearTimeout(toast.t); toast.t=setTimeout(()=>t.classList.remove('on'),1900); }
function hash(str){ let h=0x811c9dc5; for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,0x01000193); } return (h>>>0).toString(16).padStart(8,'0'); }
function download(name, text, type='text/plain'){ const b=new Blob([text],{type}); const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href); a.remove();},500); }
function pickFile(accept, cb){ const i=document.createElement('input'); i.type='file'; i.accept=accept; i.onchange=()=>{ if(i.files[0]) cb(i.files[0]); }; i.click(); }
const safeName = s => String(s||'estimate').replace(/[^\w .-]/g,'').trim() || 'estimate';
function slug(s){ return String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48); }

/* ---------- schedules ---------- */
const CATS = [
  {k:'mit', label:'Schedule A · Mitigation Labor', short:'Mit Labor', hex:'#3b6fd8'},
  {k:'con', label:'Schedule A · Construction Labor', short:'Const Labor', hex:'#5b7a99'},
  {k:'B', label:'Schedule B · Consumables', short:'Consumables', hex:'#2e9e8f'},
  {k:'C', label:'Schedule C · Equipment / Trucks', short:'Equipment', hex:'#e8661c'},
  {k:'D', label:'Schedule D · Subcontract', short:'Subcontract', hex:'#8a5cc7'},
  {k:'E', label:'Schedule E · Misc. Expenses', short:'Misc (E)', hex:'#b8860b'},
  {k:'PD', label:'Per Diem / Travel', short:'Per Diem', hex:'#c2447a'},
];
const CAT = Object.fromEntries(CATS.map(c=>[c.k,c]));
const KIND_LABEL = {labor:'Labor', cons:'Consumables', equip:'Equipment', pd:'Per Diem'};
function lineCat(l){ if(l.t==='labor') return l.group==='Construction'?'con':'mit'; return {cons:'B',equip:'C',misc:'D',exp:'E',pd:'PD'}[l.t]; }
const ONE_TIME_PD = /airfare|mobiliz/i;

/* ---------- rate sheets ---------- */
function repoSheets(){ return window.RATE_SHEETS || {}; }
function sheets(){ return S.localRates || repoSheets(); }
function years(){ return Object.keys(sheets()).sort(); }
function sheetFor(year){ return sheets()[year] || sheets()[years().slice(-1)[0]] || {items:[]}; }
function sheetChecksum(year){ const s=sheets()[year]; return s ? hash(JSON.stringify(s.items)) : '--------'; }
function localEditsPending(){ return !!S.localRates; }
function repoChangedSinceEdit(){ return S.localRates && S.localRatesBase && S.localRatesBase !== hash(JSON.stringify(repoSheets())); }
function beginLocalEdit(){ if(!S.localRates){ S.localRates = JSON.parse(JSON.stringify(repoSheets())); S.localRatesBase = hash(JSON.stringify(repoSheets())); } }

/* ---------- estimates ---------- */
function est(){ return S.estimates.find(e=>e.id===S.cur) || null; }
function newEstimate(){
  const y = String(new Date().getFullYear());
  return { id:uid(), name:'', number:'', client:'', contact:'', address:'', carrier:'', preparedBy:'Tyler Fox', date:todayStr(), validDays:30,
    days:10, rateYear: sheets()[y] ? y : (years().slice(-1)[0]||y), premium:false, smallTools:0, miscMarkup:20, expMarkup:20, weeklyEquip:false,
    quickCons:false, consPct:20, contingency:0, status:'Draft', rev:0, scope:'', assumptions:defaultAssumptions(), template:false,
    showRates:false, showDetail:true, taxState:'', taxArea:'', taxRate:0, taxSched:{}, taxExempt:'', taxCert:'', auto:Object.assign({},(window.AUTO_RULES||{}).defaults), autoOff:{}, lines:[], created:new Date().toISOString(), appVersion:window.APP_VERSION };
}
function defaultAssumptions(){ return 'Billed on a time and material basis per the attached rate schedules. Final invoice reflects actual labor, equipment, consumables, subcontract and other expenses.\nPricing assumes normal working hours unless after-hours work is noted.\nChanges in scope, site conditions or duration will change the final cost.'; }
function estLabel(e){ return (e.name||'Untitled estimate') + (e.rev?` (Rev ${e.rev})`:''); }

/* ---------- math ---------- */
function expMarkup(e){ return e.expMarkup==null ? 20 : n(e.expMarkup); }
function laborRate(e,l){ return e.premium ? (l.premium ?? l.rate) : l.rate; }
function AR(){ return window.AUTO_RULES||{defaults:{},items:{},ppe:[],filters:{sizes:{}},drying:{lgrFactor:{}}}; }
function initAuto(e){ e.auto=Object.assign({}, AR().defaults, e.auto||{}); e.auto.ratio=Object.assign({rs:1,sl:2,gl:6}, (AR().defaults||{}).ratio, e.auto.ratio||{}); e.autoOff=e.autoOff||{}; return e.auto; }
const isoAdd=(iso,k)=>new Date(dUTC(iso)+k*864e5).toISOString().slice(0,10);
const dow=iso=>new Date(dUTC(iso)).getUTCDay();
function offDay(e,d){ const ww=Math.min(7,Math.max(1,n(initAuto(e).workWeek)||7)); const w=dow(d); return ww>=7?false : ww===6? w===0 : (w===0||w===6); }
function calDates(start,cnt){ const o=[]; for(let i=0;i<cnt && i<1000;i++) o.push(isoAdd(start,i)); return o; }
function workDatesFrom(e,cnt){ const o=[]; let d=e.startDate; for(let i=0;o.length<cnt && i<2000;i++,d=isoAdd(d,1)) if(!offDay(e,d)) o.push(d); return o; }
function phaseStart(e,i){ let d=e.startDate; for(let j=0;j<i;j++) d=isoAdd(d,n(e.phases[j].days)); return d; }
function phaseDates(e,i){ return calDates(phaseStart(e,i), n((e.phases[i]||{}).days)); }
function workDays(e){ if(e.startDate) return Math.max(1, calDates(e.startDate,n(e.days)).filter(d=>!offDay(e,d)).length);
  const ww=Math.min(7,Math.max(1,n(initAuto(e).workWeek)||7)); return Math.max(1,Math.ceil(n(e.days)*ww/7)); }
function rangeLabel(ds){ if(!ds.length) return ''; const f=x=>prettyDate(x,{month:'short',day:'numeric'}); if(ds.length===1) return f(ds[0]); const a0=ds[0], b0=ds[ds.length-1]; return a0.slice(0,7)===b0.slice(0,7) ? `${f(a0)}–${Number(b0.slice(8))}` : `${f(a0)}–${f(b0)}`; }
function isFee(l){ return l.t==='labor' && (l.fee || /management fee/i.test(l.name||'')); }
/* regular and OT hours for a labor line, from the schedule rules */
function laborSplit(e,l){
  const a=initAuto(e), W=n(l.workers), d=n(l.days), h=n(l.hrs), extra=n(l.ot);
  if(isFee(l) || l.travel) return {reg:W*d*h, ot:0};
  const ww=Math.min(7,Math.max(1,n(a.workWeek)||7)), after=n(a.otAfter)||24;
  const regDay=Math.min(h,after), otDay=Math.max(0,h-after)+extra;
  if(e.startDate){ // real calendar: OT on actual Saturdays / Sundays
    const ds = (usePh(e) && Array.isArray(l.ph)) ? workDatesOfPhases(e,l.ph) : workDatesFrom(e,d);
    let reg=0, ot=0; ds.forEach(x=>{ const we=dow(x)===0||dow(x)===6; if(a.weekendOT && we) ot+=h+extra; else { reg+=regDay; ot+=otDay; } });
    return {reg:W*reg, ot:W*ot}; }
  if(a.weekendOT && ww>5){ const wkd=d*5/ww, wke=d-wkd; return {reg:W*wkd*regDay, ot:W*(wkd*otDay + wke*(h+extra))}; }
  return {reg:W*d*regDay, ot:W*d*otDay};
}
function equipDays(e,l){ const d=n(l.days); return (e.weeklyEquip && l.weekly) ? Math.ceil(d/7)*5 : d; }
function lineCost(e,l){
  switch(l.t){
    case 'labor': { const r=laborRate(e,l); const sp=laborSplit(e,l); if(isFee(l) || l.travel) return sp.reg*r; let c=sp.reg*r + sp.ot*r*1.5; if(l.group!=='Construction') c*=1+n(e.smallTools)/100; return c; }
    case 'equip': return n(l.qty)*equipDays(e,l)*n(l.rate);
    case 'pd': return n(l.qty)*n(l.days||1)*n(l.rate);
    case 'cons': return n(l.qty)*n(l.rate);
    case 'misc': return n(l.cost)*(1+n(e.miscMarkup)/100);
    case 'exp': return n(l.qty)*n(l.cost)*(1+expMarkup(e)/100);
  } return 0;
}
function compute(e){
  const tot={}; CATS.forEach(c=>tot[c.k]=0);
  let hours=0, consLines=0;
  e.lines.forEach(l=>{ const c=lineCost(e,l), k=lineCat(l); if(k==='B'){ consLines+=c; } else tot[k]+=c; if(l.t==='labor' && !isFee(l)){ const sp=laborSplit(e,l); hours+=sp.reg+sp.ot; } });
  const consQuick = tot.mit*n(e.consPct)/100;
  tot.B = e.quickCons ? consQuick : consLines;
  const sub = CATS.reduce((s,c)=>s+tot[c.k],0);
  const cont = sub*n(e.contingency)/100;
  const ts = e.taxSched||{};
  const taxableSub = e.taxState ? CATS.reduce((s,c)=>s+(ts[c.k]?tot[c.k]:0),0) : 0;
  const taxBase = taxableSub*(1+n(e.contingency)/100);
  const tax = (e.taxState && !e.taxExempt) ? taxBase*n(e.taxRate)/100 : 0;
  const total = sub+cont+tax;
  const days = Math.max(1,n(e.days));
  const nteBuf = e.nteBuf==null ? 10 : n(e.nteBuf);
  const nte = total>0 ? Math.ceil(total*(1+nteBuf/100)/1000)*1000 : 0;
  return {tot, sub, cont, tax, taxBase, total, perDay: total/days, days, hours, consLines, consQuick, nte, nteBuf};
}

/* ---------- phases ---------- */
const DEFAULT_PHASES=()=>[{name:'Demo / Extraction',days:2},{name:'Drying',days:4},{name:'Final cleaning / Equipment removal',days:1}];
function usePh(e){ return !!(e.usePhases && e.phases && e.phases.length); }
function wwOf(e){ return Math.min(7,Math.max(1,n(initAuto(e).workWeek)||7)); }
function phWD(e,cal){ return cal>0 ? Math.max(1,Math.ceil(cal*wwOf(e)/7)) : 0; }
function workDatesOfPhases(e,idxs){ return [].concat(...idxs.slice().sort((x,y)=>x-y).map(i=>phaseDates(e,i))).filter(d=>!offDay(e,d)); }
function phaseWD(e,idxs){ if(e.startDate) return workDatesOfPhases(e,idxs).length; return phWD(e, idxs.reduce((s2,i)=>s2+n((e.phases[i]||{}).days),0)); }
function lineIn(l,p){ return !Array.isArray(l.ph) || l.ph.includes(p); }
function syncPhases(e){
  if(!usePh(e)) return;
  e.days=Math.max(1,e.phases.reduce((s,x)=>s+n(x.days),0));
  e.lines.forEach(l=>{ if(!Array.isArray(l.ph) || l.days==null) return;
    if(l.t==='pd' && ONE_TIME_PD.test(l.name||'')) return;
    const cal=l.ph.reduce((s,i)=>s+n((e.phases[i]||{}).days),0);
    l.days = (l.t==='labor' || (l.t==='equip' && /vehicle/i.test(l.name||''))) ? phaseWD(e,l.ph) : cal; });
}

/* ---------- auto items ---------- */
function applyAuto(e){
  const a=initAuto(e), off=e.autoOff, Rl=AR(), I=Rl.items||{};
  syncPhases(e);
  const sh=sheetFor(e.rateYear), get=id=>sh.items.find(x=>x.id===id && !x.retired);
  const keep=e.lines.filter(l=>!l.auto), out=[];
  const has=id=>keep.some(l=>l.id===id);
  const add=(key,id,props,dupOK)=>{ const it=get(id); if(off[key]||!it||(!dupOK&&has(id))) return; out.push(Object.assign(makeLine(e,it),props,{auto:key})); };
  const crewRe=new RegExp(Rl.fieldCrew||'Technician','i');
  const crewLines=keep.filter(l=>l.t==='labor' && !isFee(l) && crewRe.test(l.name||''));
  const crew=crewLines.reduce((s,l)=>s+n(l.workers),0);
  const crewHrs=crewLines.length?Math.max(...crewLines.map(l=>n(l.hrs))):8;
  const WD=crewLines.reduce((s,l)=>s+n(l.workers)*n(l.days),0);
  const wd=workDays(e);
  // staffing per phase (or the whole job when phases are off), ratio runs PM > supervisors > techs
  const P = usePh(e) ? e.phases.map((x,i)=>({i, name:x.name, cal:n(x.days)})) : [{i:null, cal:n(e.days)}];
  let peak=0;
  if(crew>0) P.forEach(ph=>{
    const inP = ph.i==null ? crewLines : crewLines.filter(l=>lineIn(l,ph.i));
    const c = inP.reduce((s,l)=>s+n(l.workers),0); if(!c) return; peak=Math.max(peak,c);
    const days = ph.i==null ? Math.max(...inP.map(l=>n(l.days))) : phaseWD(e,[ph.i]);
    const tag = ph.i==null ? '' : ':'+ph.i, phx = ph.i==null ? {} : {ph:[ph.i]};
    const q=a.ratio, field=Math.max(1,n(q.sl)+n(q.gl)), lvl=k=>n(q[k])>0 ? Math.max(1,Math.ceil(c*n(q[k])/field)) : 0;
    if(a.onSup && lvl('rs')) add('sup'+tag, I.sup, Object.assign({workers:lvl('rs'), hrs:crewHrs, days}, phx));

    const rsAuto = (a.onSup && !off['sup'+tag] && !has(I.sup)) ? lvl('rs') : 0;
    const rsManual = keep.filter(l=>l.id===I.sup && (ph.i==null || lineIn(l,ph.i))).reduce((s2,l)=>s2+n(l.workers),0);
    const riders = c + rsAuto + rsManual;
    if(a.onTrucks) add('truck'+tag, I.truck, Object.assign({qty:Math.ceil(riders/Math.max(1,n(a.truckPerCrew)||3)), days}, phx));
  });
  if(crew>0){
    if(a.onPM && n(a.pmHrs)>0) add('pm', I.pm, {workers:1, hrs:n(a.pmHrs), days:wd});
    if(a.onPC && n(a.pcHrs)>0) add('pc', I.pc, {workers:1, hrs:n(a.pcHrs), days:wd});
    if(a.onHSO && peak>=n(a.hsoMinCrew)) add('hso', I.hso, {workers:1, hrs:n(a.hsoHrs), days:wd});
    if(a.onPPE){ const cat=n(a.waterCat)>=3?'cat3':'cat12';
      (Rl.ppe||[]).forEach(r=>{ if(r.when!=='all' && r.when!==cat) return;
        const q = r.qty==='perWorker'? peak*n(r.n) : r.qty==='perWorkerDay'? WD*n(r.n) : Math.ceil(WD/Math.max(1,n(r.n)));
        if(q>0) add('ppe:'+r.item, r.item, {qty:q}); });
      // demo gloves: leather work gloves per field worker per demo day
      let demoPD=0; const di2 = usePh(e) ? e.phases.findIndex(x=>/demo/i.test(x.name||'')) : -1;
      if(di2>=0) demoPD = crewLines.filter(l=>lineIn(l,di2)).reduce((s2,l)=>s2+n(l.workers),0) * phaseWD(e,[di2]);
      else if(!usePh(e)) demoPD = crewLines.reduce((s2,l)=>s2+n(l.workers)*Math.min(n(l.days), n(a.demoDays)),0);
      if(demoPD>0) add('ppe:demo-gloves', 'cons-safety-gloves-leather-safety-work-each', {qty:Math.ceil(demoPD*(n(a.demoGloves)||1))}); }
  }
  if(a.onMgrVehicles && I.mgrVehicle){ const mre=new RegExp(Rl.items.mgrRoles||'^(Project Manager|Project Coordinator)$','i'), seen={};
    keep.concat(out).filter(l=>l.t==='labor' && !l.travel && mre.test(l.name||'') && n(l.workers)>0 && n(l.days)>0).forEach(l=>{
      const base='veh:'+(l.auto||l.id); seen[base]=(seen[base]||0)+1; const key=base+(seen[base]>1?'#'+seen[base]:'');
      add(key, I.mgrVehicle, Object.assign({qty:n(l.workers), days:n(l.days)}, Array.isArray(l.ph)?{ph:l.ph.slice()}:{}), true); }); }
  if(n(a.sqft)>0 && Rl.antimicrobial){ add('amb', Rl.antimicrobial.item, {qty:Math.ceil(n(a.sqft)/Math.max(1,n(Rl.antimicrobial.sqftPerGallon)||1000))}); }
  if(a.onDrying && n(a.sqft)>0){
    const D=Rl.drying||{}, vol=n(a.sqft)*(n(a.height)||8);
    const di = usePh(e) ? e.phases.findIndex(x=>/dry/i.test(x.name||'')) : -1;
    const dd = di>=0 ? n(e.phases[di].days) : Math.min(n(e.days), Math.max(1,n(a.dryDays)||1));
    const dph = di>=0 ? {ph:[di]} : {};
    const fac=n(D.cfPerPint)||50;
    const am = Math.ceil(n(a.sqft)/Math.max(1,n(D.sqftPerAirMover)||70));
    add('dry-am', I.airMover, Object.assign({qty:am, days:dd}, dph));
    add('dry-lgr', I.lgr, Object.assign({qty:Math.max(1,Math.ceil(vol/fac/Math.max(1,n(a.lgrPints)||110))), days:dd}, dph));
    if(a.scrubbers || n(a.waterCat)>=3) add('dry-scrub', I.scrubber, Object.assign({qty:Math.max(1,Math.ceil(vol*(n(a.ach)||2)/60/(n(D.scrubberCfm)||1000))), days:dd}, dph));
  }
  // drying monitoring: 1 RS + 1 RT, hrs per drying day, when no crew is on the job during drying
  if(a.onMonitor!==false){
    const isDryEq=l=>l.t==='equip' && /drying|air movers/i.test(l.group||'');
    const di3 = usePh(e) ? e.phases.findIndex(x=>/dry/i.test(x.name||'')) : -1;
    const supRe=/restoration supervisor/i;
    let need=false, mdays=0, mph={};
    if(di3>=0){ const eq=keep.concat(out).some(l=>isDryEq(l) && lineIn(l,di3));
      const crewIn=keep.some(l=>l.t==='labor' && !isFee(l) && (crewRe.test(l.name||'')||supRe.test(l.name||'')) && lineIn(l,di3));
      need = eq && !crewIn; mdays=phaseWD(e,[di3]); mph={ph:[di3]}; }
    else if(!usePh(e)){ const eq=keep.concat(out).filter(isDryEq); need = eq.length>0 && crew===0; mdays = eq.length ? phWD(e, Math.max(...eq.map(l=>n(l.days)))) : 0; }
    if(need && mdays>0){ const h=n(a.monitorHrs)||3;
      add('mon-rs', I.sup, Object.assign({workers:1, hrs:h, days:mdays}, mph), true);
      add('mon-rt', I.rt||'labor-mitigation-restoration-technician', Object.assign({workers:1, hrs:h, days:mdays}, mph), true);
      add('mon-van', I.truck, Object.assign({qty:1, days:mdays}, mph), true); }
  }
  // equipment pickup crew for the final / removal phase: 1 RS + 1 RT per N pieces
  if(a.onPickup!==false && usePh(e)){
    let fi=e.phases.findIndex(x=>/remov|pick ?up|final/i.test(x.name||'')); if(fi<0) fi=e.phases.length-1;
    const staffed=keep.some(l=>l.t==='labor' && !isFee(l) && lineIn(l,fi) && !(/project manager|project coordinator|management/i.test(l.name||'')));
    const pieces=keep.concat(out).filter(l=>l.t==='equip' && !/vehicle/i.test(l.name||'') && (!Array.isArray(l.ph) || l.ph.some(x=>x<fi))).reduce((s2,l)=>s2+n(l.qty),0);
    const fdays=phaseWD(e,[fi]);
    if(!staffed && pieces>0 && fdays>0){ const rt=Math.ceil(pieces/Math.max(1,n(a.piecesPerTech)||30)), h=n(a.pickupHrs)||8, fph={ph:[fi]};
      add('pick-rs', I.sup, Object.assign({workers:1, hrs:h, days:fdays}, fph), true);
      add('pick-rt', I.rt||'labor-mitigation-restoration-technician', Object.assign({workers:rt, hrs:h, days:fdays}, fph), true);
      add('pick-van', I.truck, Object.assign({qty:Math.ceil((1+rt)/Math.max(1,n(a.truckPerCrew)||3)), days:fdays}, fph), true); }
  }
  if(a.onFilters){ const F=Rl.filters||{sizes:{}}, need={};
    keep.concat(out).filter(l=>l.t==='equip' && /scrubber/i.test(l.name||'')).forEach(l=>{
      const sz=/2000/.test(l.name)?'2000':/1000/.test(l.name)?'1000':'500', S2=F.sizes[sz]; if(!S2) return;
      const q=n(l.qty), d=n(l.days), ud=q*d; if(!ud) return;
      need[S2.hepa]=(need[S2.hepa]||0)+q*Math.ceil(d/Math.max(1,n(F.hepaDays)||30));
      need[S2.pre]=(need[S2.pre]||0)+Math.ceil(ud/Math.max(1,n(F.prefilterDays)||2));
      need[S2.sec]=(need[S2.sec]||0)+Math.ceil(ud/Math.max(1,n(F.secondaryDays)||7)); });
    Object.entries(need).forEach(([id,q])=>add('filt:'+id, id, {qty:q})); }
  if(n(e.pdMeal)>0){ const pdays=keep.concat(out).filter(l=>l.t==='labor' && !isFee(l) && !l.travel).reduce((s2,l)=>s2+n(l.workers)*n(l.days),0);
    if(pdays>0) add('pd-meals', 'pd-per-diem-per-person-diem-daily-rate', {qty:pdays, days:1, rate:n(e.pdMeal), unit:'person-day'}); }
  if(n(e.pdLodging)>0){ const mre2=new RegExp((Rl.items||{}).mgrRoles||'^(Project Manager|Project Coordinator)$','i'); let crewPN=0, mgrRN=0;
    keep.concat(out).filter(l=>l.t==='labor' && !isFee(l) && !l.travel).forEach(l=>{ const pn=n(l.workers)*Math.max(0,n(l.days)-1); if(mre2.test(l.name||'')) mgrRN+=pn; else crewPN+=pn; });
    const rn=Math.ceil(crewPN/Math.max(1,n(e.roomShare)||2)) + mgrRN;
    if(rn>0) add('pd-lodging', 'pd-per-diem-lodging-billing-rate', {qty:rn, days:1, rate:n(e.pdLodging), unit:'room-night'}); }
  const th = e.travelHrs==null ? 2 : n(e.travelHrs);
  if(n(e.pdLodging)>0 && th>0){ const seenT={};
    keep.concat(out).filter(l=>l.t==='labor' && !isFee(l) && !l.travel && n(l.workers)>0).forEach(l=>{
      const base='trav:'+(l.auto||l.id); seenT[base]=(seenT[base]||0)+1; const key=base+(seenT[base]>1?'#'+seenT[base]:'');
      const it=get(l.id); if(!it||off[key]) return;
      out.push(Object.assign(makeLine(e,it),{workers:n(l.workers), hrs:th*2, days:1, ot:0, travel:true, auto:key, premium:l.premium, rate:l.rate})); delete out[out.length-1].ph; }); }
  e.lines=keep.concat(out);
  return out.length;
}
const AUTO_WHY = {sup:'Restoration Supervisors from your RS : SL : GL ratio', pm:'PM hours per work day', pc:'Project Coordinator hours per work day', hso:'Safety officer for a large crew', truck:'Crew vans, 3 people per van', 'dry-am':'Affected sq ft / 70', 'dry-lgr':'Cubic ft / 50 / 110 pints per dehu', 'dry-scrub':'Air scrubbers from room volume'};
function autoWhy(k){ if(k.startsWith('trav:')) return 'Travel in and out at the regular rate (lodging jobs)'; if(k==='pick-rs'||k==='pick-rt') return 'Equipment pickup: 1 RS + 1 RT per 30 pieces'; if(k==='pick-van') return 'Vans for the pickup crew'; if(k==='mon-rs'||k==='mon-rt') return 'Drying monitoring, 3 hrs per drying day (no crew on site)'; if(k==='mon-van') return 'Van for the drying monitoring visit'; if(k==='amb') return 'SERVPROXIDE, 1 gallon per 1,000 affected sq ft'; if(k==='pd-lodging') return 'Schedule A crew sharing rooms, PM / Sr. PM / PC in their own, work days minus 1'; if(k==='ppe:demo-gloves') return 'Leather work gloves, 1 pair per field worker per demo day'; if(k==='pd-meals') return 'Everyone on Schedule A x their days, at your meals rate'; if(k.startsWith('veh:')) return 'Own vehicle to and from the site each day (PM / Sr. PM / PC)'; const base=k.split(':')[0]; if(['sup','truck'].includes(base) && k.includes(':')) return AUTO_WHY[base]; return AUTO_WHY[k] || (k.startsWith('ppe:')?'PPE for the field crew':k.startsWith('filt:')?'Filters for the air scrubbers':'Auto item'); }
function warnings(e){
  const w=[], L=e.lines, a=initAuto(e);
  const crewRe=new RegExp(AR().fieldCrew||'Technician','i');
  const crew=L.some(l=>l.t==='labor'&&!isFee(l)&&crewRe.test(l.name||''));
  if(crew && !L.some(l=>l.t==='labor'&&/supervisor|project manager|foreman/i.test(l.name||''))) w.push('Field crew with no supervisor or project manager on the estimate.');
  if(L.some(l=>l.t==='equip') && !L.some(l=>l.t==='labor'&&!isFee(l))) w.push('Equipment is running but no labor is set to monitor it.');
  L.filter(l=>l.t==='labor'&&n(l.hrs)+n(l.ot)>12).forEach(l=>w.push(`${l.name}: ${fmtN(n(l.hrs)+n(l.ot))} hrs a day is a long shift.`));
  L.filter(l=>['labor','equip','cons','pd'].includes(l.t) && !n(l.rate)).forEach(l=>w.push(`${l.name} has a $0 rate.`));
  L.filter(l=>l.t==='misc'||l.t==='exp').filter(l=>!n(l.cost)).forEach(l=>w.push(`${l.t==='misc'?'Subcontract':'Expense'} "${l.name||'no description'}" has no cost.`));
  L.filter(l=>l.days!=null && n(l.days)>n(e.days)).forEach(l=>w.push(`${l.name||'A line'} runs ${fmtN(n(l.days))} days, longer than the ${e.days}-day estimate.`));
  if(!e.weeklyEquip && L.some(l=>l.t==='equip'&&l.weekly&&n(l.days)>=7)) w.push('Air or drying equipment runs 7+ days. Check whether the weekly rate applies.');
  if(!e.taxState) w.push('No sales tax state picked.');
  if(!e.client || !e.address) w.push('Client or project address is missing (Setup).');
  return w;
}

/* ---------- sales tax ---------- */
function taxStates(){ return (window.TAX_RATES&&window.TAX_RATES.states)||{}; }
function setTaxState(e, st){
  e.taxState=st||''; e.taxExempt=e.taxExempt||'';
  const def=taxStates()[st];
  if(def){ e.taxArea=def.areas[0].name; e.taxRate=def.areas[0].rate; e.taxSched=Object.assign({},def.taxable); }
  else { e.taxArea=''; e.taxRate=0; e.taxSched={}; }
}
function taxLabel(e){ const d=taxStates()[e.taxState]; if(!d) return ''; return `${e.taxState} sales tax${e.taxArea&&d.areas.length>1?' ('+e.taxArea+')':''} ${fmtP(e.taxRate)}%`; }
const EXEMPT = {'':'Not exempt', capital:'Capital improvement certificate', org:'Exempt organization / government'};
function taxControls(e, compact){
  const states=taxStates(), d=states[e.taxState];
  let h=`<div class="row small" style="gap:6px"><span style="font-weight:700">Sales tax</span><select data-ef="taxState" class="btn sm"><option value="">No tax</option>${Object.entries(states).map(([k,v])=>`<option value="${k}" ${e.taxState===k?'selected':''}>${k} · ${esc(v.name)}</option>`).join('')}</select>`;
  if(d){
    if(d.areas.length>1) h+=`<select data-ef="taxArea" class="btn sm">${d.areas.map(a=>`<option ${e.taxArea===a.name?'selected':''} value="${esc(a.name)}">${esc(a.name)} ${fmtP(a.rate)}%</option>`).join('')}<option value="__other" ${d.areas.every(a=>a.name!==e.taxArea)?'selected':''}>Other (enter rate)</option></select>`;
    h+=`<span class="step"><input data-ef="taxRate" inputmode="decimal" value="${e.taxRate}" style="width:64px"><span class="cap">%</span></span>`;
  }
  h+='</div>';
  if(d){
    h+=`<div class="small muted" style="margin-top:8px">Taxed schedules</div><div class="chips" style="padding-top:4px;flex-wrap:wrap">${CATS.map(k=>`<button class="chip ${e.taxSched&&e.taxSched[k.k]?'on':''}" data-act="taxSched" data-v="${k.k}">${k.short}</button>`).join('')}</div>`;
    h+=`<div class="row small" style="margin-top:8px;gap:6px"><select data-ef="taxExempt" class="btn sm">${Object.entries(EXEMPT).map(([k,v])=>`<option value="${k}" ${e.taxExempt===k?'selected':''}>${v}</option>`).join('')}</select>${e.taxExempt?`<input data-ef="taxCert" value="${esc(e.taxCert)}" placeholder="Certificate #" style="border:1px solid var(--line);border-radius:8px;padding:6px 8px;width:140px">`:''}</div>`;
    if(!compact) h+=`<p class="small muted" style="margin:8px 0 0">${esc(d.note)} Rates as of ${esc(window.TAX_RATES.asOf)}.</p>`;
  }
  return h;
}

/* ---------- shell ---------- */
const TABS = [['build','Build'],['quote','Client Estimate'],['setup','Setup'],['rates','Rate Sheet']];
function render(){
  const e = est();
  $('#ver').textContent = `${window.APP_VERSION} · build ${window.APP_BUILD}`;
  const sw = $('#projectSwitch');
  const list = S.estimates.filter(x=>!x.template);
  sw.innerHTML = S.estimates.length ? `<select id="estSel"><option value="">All estimates</option>${S.estimates.map(x=>`<option value="${x.id}" ${x.id===S.cur?'selected':''}>${x.template?'Template: ':''}${esc(estLabel(x))}</option>`).join('')}</select>` : '';
  const tabs = $('#tabs');
  if(e){ tabs.classList.remove('hidden'); tabs.innerHTML = TABS.map(([k,l])=>`<button class="${S.tab===k?'on':''}" data-act="tab" data-v="${k}">${l}</button>`).join(''); }
  else if(S.tab==='rates'){ tabs.classList.remove('hidden'); tabs.innerHTML=`<button data-act="home">← Estimates</button><button class="on">Rate Sheet</button>`; }
  else tabs.classList.add('hidden');
  document.querySelectorAll('.daytotal').forEach(x=>x.remove());
  const v=$('#view');
  if(!e && S.tab!=='rates'){ v.innerHTML=viewHome(); return; }
  if(S.tab==='rates'){ v.innerHTML=viewRates(); return; }
  applyAuto(e); save();
  if(S.tab==='quote'){ v.innerHTML=viewQuote(e); return; }
  if(S.tab==='setup'){ v.innerHTML=viewSetup(e); return; }
  v.innerHTML=viewBuild(e); document.body.insertAdjacentHTML('beforeend', totalBar(e));
}

/* ---------- HOME ---------- */
const STATUS_PILL = {Draft:'', Sent:'warn', Won:'ok', Lost:'bad'};
function estCard(x){
  const c=compute(x);
  return `<div class="card pcard" data-act="open" data-v="${x.id}">
    <div class="row"><h3>${esc(estLabel(x))}</h3><span class="spacer"></span>${x.template?'<span class="pill">Template</span>':`<span class="pill ${STATUS_PILL[x.status]||''}">${esc(x.status)}</span>`}</div>
    <div class="muted small">${esc([x.number,x.client].filter(Boolean).join(' · ')||(x.template?'Starting point for new estimates':'No client yet'))}</div>
    <div class="row" style="margin-top:10px"><div><div class="small muted">Estimate</div><b style="font-size:20px">${fmt0(c.total)}</b></div><span class="spacer"></span>
    <div class="num"><div class="small muted">${x.days} days · ${fmt0(c.perDay)}/day</div><span class="small">${x.template?'':prettyDate(x.date)}</span></div></div>
    ${x.template?`<div class="row" style="margin-top:10px"><button class="btn sm pri" data-act="fromTemplate" data-v="${x.id}">Use template</button></div>`:''}</div>`;
}
function viewHome(){
  const ests=S.estimates.filter(x=>!x.template), tpls=S.estimates.filter(x=>x.template);
  const backupOld = S.estimates.length && (!S.lastBackup || (Date.now()-new Date(S.lastBackup))/864e5 > 14);
  return `<div class="row"><h1>Estimates</h1><span class="spacer"></span>
    <button class="btn" data-act="goRates">Rate Sheet</button><button class="btn" data-act="importEst">Import estimate file</button><button class="btn pri" data-act="newEst">+ New estimate</button></div>
  ${backupOld?`<div class="card" style="border-left:4px solid var(--warn)"><div class="row"><div><b>Back up your estimates.</b> <span class="muted">They live in this browser. Save a backup to the Commercial Large Loss folder.</span></div><span class="spacer"></span><button class="btn" data-act="backupAll">Download backup</button></div></div>`:''}
  ${ests.length?`<div class="grid plist">${ests.map(estCard).join('')}</div>`:`<div class="card empty"><h2>No estimates yet</h2><p>Start one from scratch${tpls.length?' or from a template':''}.</p><button class="btn pri" data-act="newEst">+ New estimate</button></div>`}
  ${tpls.length?`<h2 style="margin-top:20px">Templates</h2><div class="grid plist">${tpls.map(estCard).join('')}</div>`:`<p class="small muted">Tip: on any estimate, Setup › Save as template turns a typical job (say, a 10,000 sq ft Category 2 water loss) into a starting point.</p>`}
  ${S.estimates.length?`<div class="row noprint"><button class="btn sm ghost" data-act="backupAll">Download backup of everything</button><button class="btn sm ghost" data-act="restoreAll">Restore from backup</button></div>`:''}`;
}

/* ---------- BUILD ---------- */
const SECTIONS = [
  {k:'mit', kind:'labor', group:'Mitigation', title:'Schedule A · Mitigation Labor', add:'Add labor'},
  {k:'con', kind:'labor', group:'Construction', title:'Schedule A · Construction Labor', add:'Add labor'},
  {k:'C', kind:'equip', title:'Schedule C · Equipment / Trucks', add:'Add equipment'},
  {k:'B', kind:'cons', title:'Schedule B · Consumables', add:'Add consumables'},
  {k:'D', kind:'misc', title:'Schedule D · Subcontract', add:'Add subcontract'},
  {k:'E', kind:'exp', title:'Schedule E · Misc. Expenses', add:'Add expense'},
  {k:'PD', kind:'pd', title:'Per Diem / Travel', add:'Add per diem'},
];
function viewBuild(e){
  const c=compute(e);
  const secs=SECTIONS.map(s=>{
    const lines=e.lines.map((l,i)=>({l,i})).filter(({l})=>lineCat(l)===s.k);
    if(s.k==='con' && !lines.length && !e.showConst) return '';
    if(s.k==='PD' && !lines.length && !e.showPD && !n(e.pdMeal) && !n(e.pdLodging)) return '';
    const quick = s.k==='B' && e.quickCons;
    const sub = s.k==='B' ? c.tot.B : lines.reduce((a,{l})=>a+lineCost(e,l),0);
    return `<div class="card sec" style="border-left-color:${CAT[s.k].hex}">
      <div class="sec-h"><span class="t">${s.title}</span><span class="sub" data-sub="${s.k}">${fmt$(sub)}</span></div>
      ${s.k==='PD'?`<div class="row small" style="margin-top:8px;gap:8px"><b>Meals per diem</b><span class="step"><span class="cap">$</span><input data-ef="pdMeal" inputmode="decimal" value="${e.pdMeal||''}" placeholder="0" style="width:70px"><span class="cap">per person per day</span></span><span class="muted">Crew carries over from Schedule A.</span></div>
      <div class="row small" style="margin-top:6px;gap:8px"><b>Lodging</b><span class="step"><span class="cap">$</span><input data-ef="pdLodging" inputmode="decimal" value="${e.pdLodging||''}" placeholder="0" style="width:70px"><span class="cap">per room per night</span></span><span class="step"><input data-ef="roomShare" inputmode="numeric" value="${e.roomShare||2}" style="width:40px"><span class="cap">crew per room</span></span><span class="muted">PM / Sr. PM / PC get their own room.</span>
        <span class="step"><span class="cap">Travel</span><input data-ef="travelHrs" inputmode="decimal" value="${e.travelHrs==null?2:e.travelHrs}" style="width:44px"><span class="cap">hrs each way</span></span></div>`:''}
      ${s.k==='B'?`<label class="toggle small" style="margin-top:8px;font-weight:600"><input type="checkbox" data-ef="quickCons" ${e.quickCons?'checked':''}> Quick estimate: consumables at <input type="number" data-ef="consPct" value="${e.consPct}" style="width:60px;border:1px solid var(--line);border-radius:6px;padding:3px 5px"> % of mitigation labor</label>`:''}
      <div class="sec-body" ${quick?'style="opacity:.45"':''}>${lines.map(({l,i})=>lineRow(e,l,i)).join('')}
      ${quick&&lines.length?'<div class="small muted">Items below are ignored while quick estimate is on.</div>':''}
      <div class="row" style="margin-top:8px"><button class="btn sm" data-act="${s.kind==='misc'?'addMisc':s.kind==='exp'?'addExp':'picker'}" data-kind="${s.kind}" data-group="${s.group||''}">+ ${s.add}</button></div></div></div>`;
  }).join('');
  return `
  <div class="card">
    <div class="row"><div><h1 style="margin:0">${esc(estLabel(e))}</h1><div class="muted small">${esc([e.number,e.client,e.address].filter(Boolean).join(' · ')||'Fill in job info on Setup')}</div></div><span class="spacer"></span>
      <span class="pill ${STATUS_PILL[e.status]||''}">${esc(e.template?'Template':e.status)}</span></div>
    <div class="row" style="margin-top:14px;gap:16px">
      ${usePh(e)?`<div><div class="small muted" style="font-weight:600">Job length</div><div style="font-size:22px;font-weight:800;margin-top:2px">${e.days} days</div><div class="small muted">from phases</div></div>`:`<div><div class="small muted" style="font-weight:600">Estimated duration</div>${durStepper(e.days)}</div>`}
      <div><div class="small muted" style="font-weight:600">Start date</div><input type="date" data-ef="startDate" value="${e.startDate||''}" style="margin-top:4px;border:1px solid var(--line);border-radius:8px;padding:6px 8px">${e.startDate?`<div class="small muted">${rangeLabel(calDates(e.startDate,n(e.days)))}</div>`:'<div class="small muted">optional</div>'}</div>
      <label class="toggle small"><input type="checkbox" data-act="togglePhases" ${usePh(e)?'checked':''}> Use phases</label>
      <div><div class="small muted" style="font-weight:600">Work week</div><select data-auto="workWeek" class="btn sm" style="margin-top:4px">${[[5,'5 days (Mon–Fri)'],[6,'6 days (Sun off)'],[7,'7 days']].map(([x,t])=>`<option ${n(e.auto.workWeek)===x?'selected':''} value="${x}">${t}</option>`).join('')}</select><div class="small muted">${workDays(e)} work days</div></div>
      <div><div class="small muted" style="font-weight:600">OT after</div><span class="step" style="margin-top:4px"><input data-auto="otAfter" inputmode="decimal" value="${e.auto.otAfter}" style="width:44px"><span class="cap">hrs/day</span></span><label class="toggle small" style="margin-top:4px"><input type="checkbox" data-auto="weekendOT" ${e.auto.weekendOT?'checked':''}> Weekends at OT</label></div>
      <label class="toggle small"><input type="checkbox" data-ef="premium" ${e.premium?'checked':''}> Premium rates (75 mi NYC / storm)</label>
      <label class="toggle small"><input type="checkbox" data-ef="weeklyEquip" ${e.weeklyEquip?'checked':''}> Weekly rate on air &amp; drying (5 of 7 days)</label>
      <span class="spacer"></span><span class="small muted">Prices: ${esc(e.rateYear)} #${sheetChecksum(e.rateYear)}</span></div>
  </div>
  ${usePh(e)?phaseCard(e):''}
  ${warnCard(e)}
  ${dryCard(e)}
  <div class="grid two">
    <div>${secs}
      <div class="row" style="margin-bottom:14px">${!e.showConst&&!e.lines.some(l=>lineCat(l)==='con')?'<button class="btn sm ghost" data-act="showSec" data-v="showConst">+ Construction labor</button>':''}${!e.showPD&&!e.lines.some(l=>l.t==='pd')?'<button class="btn sm ghost" data-act="showSec" data-v="showPD">+ Per diem / travel</button>':''}</div>
    </div>
    <div><div class="card" style="position:sticky;top:118px">${totalsPanel(e,c)}</div></div>
  </div>`;
}
function phaseCard(e){
  return `<div class="card"><div class="row"><h3>Phases</h3><span class="small muted">Labor uses work days (${wwOf(e)}-day week), equipment uses calendar days. Tap the phase tags on each line.</span></div>
  ${e.phases.map((p,i)=>`<div class="row" style="margin-top:8px"><span class="pill" style="min-width:24px;text-align:center">${i+1}</span><input data-phn="${i}" value="${esc(p.name)}" style="flex:1;min-width:160px;border:1px solid var(--line);border-radius:8px;padding:7px 9px">
    <span class="step"><button data-act="phDays" data-p="${i}" data-v="-1">−</button><input data-phd="${i}" inputmode="numeric" value="${p.days}" style="width:46px"><span class="cap">days</span><button data-act="phDays" data-p="${i}" data-v="1">+</button></span>
    <span class="small muted" style="width:150px">${phaseWD(e,[i])} work day${phaseWD(e,[i])===1?'':'s'}${e.startDate&&n(p.days)?' · '+rangeLabel(phaseDates(e,i)):''}</span>${e.phases.length>1?`<button class="x" data-act="phDel" data-p="${i}" title="Remove phase">✕</button>`:''}</div>`).join('')}
  <div class="row" style="margin-top:10px"><button class="btn sm" data-act="phAdd">+ Add phase</button></div></div>`;
}
function warnCard(e){ const w=warnings(e); if(!w.length) return ''; return `<div class="card noprint" style="border-left:4px solid var(--warn)"><details ${w.length<=3?'open':''}><summary style="cursor:pointer;font-weight:700">${w.length} thing${w.length===1?'':'s'} to check before sending</summary><ul class="small" style="margin:8px 0 0;padding-left:18px">${w.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details></div>`; }
function dryCard(e){ const a=e.auto, offN=Object.keys(e.autoOff||{}).length, autoN=e.lines.filter(l=>l.auto).length;
  const sel=(k,opts)=>`<select data-auto="${k}" class="btn sm">${opts.map(([v,t])=>`<option value="${v}" ${String(a[k])===String(v)?'selected':''}>${t}</option>`).join('')}</select>`;
  const num=(k,w=44)=>`<input data-auto="${k}" inputmode="decimal" value="${a[k]}" style="width:${w}px">`;
  const rnum=k=>`<input data-ratio="${k}" inputmode="decimal" value="${a.ratio[k]}" style="width:38px">`;
  const rq=a.ratio, fillTxt=p=>`= ${Math.round(p*n(rq.sl)/Math.max(1,n(rq.rs)))} Skilled, ${Math.round(p*n(rq.gl)/Math.max(1,n(rq.rs)))} General Labor`;
  const staff=`<div class="small" style="margin-top:12px;font-weight:700">Staffing ratio (set at the start of the job). Enter your Skilled and General Labor; Restoration Supervisors follow.</div>
    <div class="row small" style="margin-top:6px;gap:10px">
      <span class="step"><span class="cap">RS</span>${rnum('rs')}<span class="cap">: SL</span>${rnum('sl')}<span class="cap">: GL</span>${rnum('gl')}</span>
      <span class="step"><span class="cap">PM</span>${num('pmHrs')}<span class="cap">hrs/day</span></span>
      <span class="step"><span class="cap">PC</span>${num('pcHrs')}<span class="cap">hrs/day</span></span>
      <span class="step"><span class="cap">Safety officer at</span>${num('hsoMinCrew')}<span class="cap">+ crew</span></span>
      <span class="step"><span class="cap">1 van per</span>${num('truckPerCrew')}<span class="cap">people</span></span>
      <label class="toggle small"><input type="checkbox" data-auto="onMgrVehicles" ${a.onMgrVehicles?'checked':''}> PM / Sr. PM / PC own vehicles</label>
    </div>
    <div class="row small" style="margin-top:8px;gap:8px"><span>Start from supervisors:</span><span class="step"><input id="fillPMs" inputmode="numeric" value="1" style="width:44px"><span class="cap">RS</span></span>
      <span class="muted" id="fillHint">${fillTxt(1)}</span><button class="btn sm" data-act="fillCrew">Fill crew</button></div>`;
  return `<div class="card"><div class="row"><h3>Site, crew and drying setup</h3><span class="small muted">Drives the auto items (tagged <span class="pill" style="background:#eaf1ff;color:#3b6fd8">Auto</span>). Delete any that don't fit this job.</span><span class="spacer"></span>
    ${offN?`<button class="btn sm" data-act="restoreAuto">Restore ${offN} removed auto item${offN===1?'':'s'}</button>`:''}<span class="pill">${autoN} auto</span></div>
    <div class="row small" style="margin-top:10px;gap:10px">
      <label>Water ${sel('waterCat',[[1,'Cat 1'],[2,'Cat 2'],[3,'Cat 3 / mold']])}</label>
      <label class="step"><span class="cap">Affected</span><input data-auto="sqft" inputmode="numeric" value="${a.sqft||''}" placeholder="0" style="width:80px"><span class="cap">sq ft</span></label>
      <label class="step"><span class="cap">Ceiling</span><input data-auto="height" inputmode="decimal" value="${a.height}" style="width:44px"><span class="cap">ft</span></label>
      ${usePh(e)&&e.phases.some(x=>/demo/i.test(x.name))?'':`<label class="step"><span class="cap">Demo</span><input data-auto="demoDays" inputmode="numeric" value="${a.demoDays}" style="width:44px"><span class="cap">days</span></label>`}
      ${usePh(e)&&e.phases.some(x=>/dry/i.test(x.name))?'':`<label class="step"><span class="cap">Drying</span><input data-auto="dryDays" inputmode="numeric" value="${a.dryDays}" style="width:44px"><span class="cap">days</span></label>`}
      <label class="toggle"><input type="checkbox" data-auto="scrubbers" ${a.scrubbers?'checked':''}> Air scrubbers${n(a.waterCat)>=3?' (on for Cat 3)':''}</label>
    </div>${staff}</div>`; }
function durStepper(d){ return `<span class="step" style="margin-top:4px"><button data-act="bumpDays" data-v="-1">−</button><input id="estDays" inputmode="numeric" value="${d}" style="width:60px;font-weight:700"><span class="cap">days</span><button data-act="bumpDays" data-v="1">+</button></span>`; }
function totalsPanel(e,c){
  return `<h2>Estimate total</h2>
  <div style="font-size:30px;font-weight:800;font-variant-numeric:tabular-nums" id="tpTotal">${fmt$(c.total)}</div>
  <div class="small muted" id="tpPer">${fmt$(c.perDay)} per day over ${c.days} days · ${fmtN(c.hours)} labor hrs</div>
  <div style="margin-top:12px" id="tpRows">${totalsRows(e,c)}</div>
  <div class="row small" style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px"><b>Suggested NTE</b><span class="step"><span class="cap">+</span><input data-ef="nteBuf" inputmode="decimal" value="${c.nteBuf}" style="width:40px"><span class="cap">%</span></span><span class="spacer"></span><b class="num" id="tpNte" style="font-size:16px">${fmt0(c.nte)}</b></div>
  <label class="toggle small" style="margin-top:4px"><input type="checkbox" data-ef="showNTE" ${e.showNTE?'checked':''}> Print NTE on the client estimate</label>
  <div style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">${taxControls(e,true)}</div>
  <div class="row" style="margin-top:12px"><button class="btn sm pri" data-act="tab" data-v="quote">Client estimate →</button><button class="btn sm" data-act="exportXlsx">Excel</button></div>`;
}
function totalsRows(e,c){
  const rows=CATS.filter(k=>c.tot[k.k]>0).map(k=>{ const pct=c.sub?c.tot[k.k]/c.sub:0; return `<div style="margin:8px 0"><div class="row small"><span>${k.short}${k.k==='B'&&e.quickCons?` (${n(e.consPct)}% of labor)`:''}</span><span class="spacer"></span><b class="num">${fmt$(c.tot[k.k])}</b></div><div class="bar" style="height:7px;margin-top:3px"><i style="width:${pct*100}%;background:${k.hex}"></i></div></div>`; }).join('');
  return (rows||'<div class="small muted">Add labor and equipment to start the estimate.</div>')
    + `<div class="row small" style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px"><span>Subtotal</span><span class="spacer"></span><b class="num">${fmt$(c.sub)}</b></div>`
    + `<div class="row small" style="margin-top:4px"><span>Contingency <input type="number" data-ef="contingency" value="${e.contingency}" style="width:54px;border:1px solid var(--line);border-radius:6px;padding:2px 4px"> %</span><span class="spacer"></span><span class="num">${fmt$(c.cont)}</span></div>`
    + (e.taxState?`<div class="row small" style="margin-top:4px"><span>${esc(taxLabel(e))}${e.taxExempt?' · exempt':''}</span><span class="spacer"></span><span class="num">${fmt$(c.tax)}</span></div>`:'');
}
function stepper(i,field,val,cap,stepv=1){ return `<span class="step"><button data-act="bump" data-i="${i}" data-f="${field}" data-v="${-stepv}">−</button><input inputmode="decimal" data-i="${i}" data-f="${field}" value="${val}">${cap?`<span class="cap">${cap}</span>`:''}<button data-act="bump" data-i="${i}" data-f="${field}" data-v="${stepv}">+</button></span>`; }
function lineRow(e,l,i){
  let ins='', sub='';
  if(l.t==='labor' && isFee(l)){ sub=`${fmt$(laborRate(e,l))} per person per hour, for customer or outside workers we direct`; ins=stepper(i,'workers',l.workers,'people')+stepper(i,'hrs',l.hrs,'hrs/day')+stepper(i,'days',l.days,'days'); }
  else if(l.t==='labor' && l.travel){ sub=`Travel · ${fmt$(laborRate(e,l))}/hr regular · ${fmtN(n(l.hrs)/2)} hrs each way`; ins=stepper(i,'workers',l.workers,'people')+stepper(i,'hrs',l.hrs,'hrs total'); }
  else if(l.t==='labor'){ const r=laborRate(e,l), sp=laborSplit(e,l); sub=`${fmt$(r)}/hr${e.premium?' premium':''} · OT ${fmt$(r*1.5)} · ${fmtN(sp.reg)} reg + ${fmtN(sp.ot)} OT hrs`; ins=stepper(i,'workers',l.workers,'crew')+stepper(i,'hrs',l.hrs,'hrs/day')+stepper(i,'ot',l.ot,'extra OT')+stepper(i,'days',l.days,'days'); }
  else if(l.t==='equip'){ sub=`${fmt$(l.rate)}/day${l.weekly&&e.weeklyEquip?` · weekly: ${equipDays(e,l)} billed days`:''}`; ins=stepper(i,'qty',l.qty,'units')+stepper(i,'days',l.days,'days'); }
  else if(l.t==='pd' && l.auto==='pd-meals'){ sub=`${fmt$(l.rate)} per person per day · ${fmtN(n(l.qty))} person-days from Schedule A`; ins=''; }
  else if(l.t==='pd' && l.auto==='pd-lodging'){ sub=`${fmt$(l.rate)} per room per night · ${fmtN(n(l.qty))} room-nights from Schedule A`; ins=''; }
  else if(l.t==='pd'){ sub=`${fmt$(l.rate)} / ${esc(l.unit||'each')}`; ins=(n(l.rate)?'':`<span class="step"><span class="cap">rate $</span><input inputmode="decimal" style="width:70px" data-i="${i}" data-f="rate" value="${l.rate}"></span>`)+stepper(i,'qty',l.qty,l.unit||'qty')+stepper(i,'days',l.days,'days'); }
  else if(l.t==='exp'){ sub=`+${fmtN(expMarkup(e))}% markup`; ins=`<input class="step" style="padding:7px;width:200px" data-i="${i}" data-f="name" value="${esc(l.name)}" placeholder="Dumpster, permit, parking, tolls…">`+stepper(i,'qty',l.qty,'qty')+`<span class="step"><span class="cap">$ each</span><input inputmode="decimal" style="width:90px" data-i="${i}" data-f="cost" value="${l.cost}"></span>`; }
  else if(l.t==='misc'){ sub=`+${n(e.miscMarkup)}% markup`; ins=`<input class="step" style="padding:7px;width:200px" data-i="${i}" data-f="name" value="${esc(l.name)}" placeholder="Subcontractor / scope"><span class="step"><span class="cap">$</span><input inputmode="decimal" style="width:96px" data-i="${i}" data-f="cost" value="${l.cost}"></span>`; }
  else { sub=`${fmt$(l.rate)} each`; ins=stepper(i,'qty',l.qty,'qty'); }
  return `<div class="line"><div class="nm"><b>${esc(l.t==='misc'?'Subcontract':l.t==='exp'?'Expense':l.name)}${l.travel?' (travel)':''}${l.custom?' <span class="pill">custom</span>':''}${l.auto?` <span class="pill" style="background:#eaf1ff;color:#3b6fd8" title="${esc(autoWhy(l.auto))}">Auto</span>`:''}</b><small>${sub}</small>${l.auto?`<small class="muted" style="display:block">${esc(autoWhy(l.auto))}</small>`:''}${usePh(e)&&l.days!=null&&!(l.t==='pd'&&ONE_TIME_PD.test(l.name||''))?`<div class="phchips">${e.phases.map((p,pi)=>`<button class="${Array.isArray(l.ph)?(l.ph.includes(pi)?'on':''):'off'}" data-act="linePh" data-i="${i}" data-p="${pi}" title="${esc(p.name)}">${pi+1}. ${esc(p.name.split(/[ /]/)[0])}</button>`).join('')}${Array.isArray(l.ph)?'':'<span class="small muted">custom days</span>'}</div>`:''}</div><div class="ins">${ins}</div><div class="row" style="gap:2px;justify-content:flex-end"><span class="cost" data-cost="${i}">${fmt$(lineCost(e,l))}</span><button class="x" data-act="rmLine" data-i="${i}" title="Remove">✕</button></div></div>`;
}
function totalBar(e){ const c=compute(e); return `<div class="daytotal noprint"><span>Estimate <b id="tbTotal">${fmt$(c.total)}</b></span><span style="color:#aeb6c2"><b id="tbPer" style="color:#fff">${fmt0(c.perDay)}</b> / day · ${c.days} days</span></div>`; }
let AUTO_DIRTY=false;
function autoSig(e){ return JSON.stringify(e.lines.filter(l=>l.auto).map(l=>[l.auto,l.qty,l.workers,l.days,l.hrs])); }
function refreshTotals(e){
  const before=autoSig(e); applyAuto(e); if(autoSig(e)!==before) AUTO_DIRTY=true;
  const c=compute(e);
  e.lines.forEach((l,i)=>{ const el=document.querySelector(`[data-cost="${i}"]`); if(el) el.textContent=fmt$(lineCost(e,l)); });
  SECTIONS.forEach(s=>{ const el=document.querySelector(`[data-sub="${s.k}"]`); if(el) el.textContent=fmt$(s.k==='B'?c.tot.B:e.lines.filter(l=>lineCat(l)===s.k).reduce((a,l)=>a+lineCost(e,l),0)); });
  const set=(id,t)=>{ const x=$(id); if(x) x.textContent=t; };
  set('#tpTotal',fmt$(c.total)); set('#tpPer',`${fmt$(c.perDay)} per day over ${c.days} days · ${fmtN(c.hours)} labor hrs`);
  set('#tbTotal',fmt$(c.total)); set('#tpNte',fmt0(c.nte)); set('#tbPer',fmt0(c.perDay));
  const tr=$('#tpRows'); if(tr && !tr.contains(document.activeElement)) tr.innerHTML=totalsRows(e,c);
}
function makeLine(e,it){
  const base={t:it.kind,id:it.id,name:it.name,group:it.group,rate:it.rate};
  if(usePh(e) && ['labor','equip','pd'].includes(it.kind) && !(it.kind==='pd' && ONE_TIME_PD.test(it.name))) base.ph=e.phases.map((x,i)=>i);
  if(it.kind==='labor') return Object.assign(base,{premium:it.premium??it.rate,workers:1,hrs:8,ot:0,days:workDays(e)}, /management fee/i.test(it.name)?{fee:true}:{});
  if(it.kind==='equip') return Object.assign(base,{qty:1,days:n(e.days),weekly:!!it.weekly});
  if(it.kind==='pd') return Object.assign(base,{qty:1,unit:it.unit,days:ONE_TIME_PD.test(it.name)?1:n(e.days)});
  return Object.assign(base,{qty:1});
}
function setDuration(e, nd){
  nd=Math.max(1,Math.round(n(nd))); const od=n(e.days); if(nd===od) return;
  const owd=workDays(e); e.days=nd; const nwd=workDays(e);
  let moved=0; e.lines.forEach(l=>{ if(l.auto||l.days==null) return;
    if(l.t==='labor'){ if(n(l.days)===owd){ l.days=nwd; moved++; } }
    else if(n(l.days)===od && !(l.t==='pd'&&ONE_TIME_PD.test(l.name))){ l.days=nd; moved++; } });
  save(); render(); if(moved) toast(`${moved} line${moved===1?'':'s'} moved (labor ${nwd} work days, equipment ${nd} days)`);
}
function setWorkWeek(e, ww){
  const owd=workDays(e); e.auto.workWeek=Math.min(7,Math.max(1,Math.round(n(ww)))); const nwd=workDays(e);
  let moved=0; e.lines.forEach(l=>{ if(!l.auto && l.t==='labor' && n(l.days)===owd){ l.days=nwd; moved++; } });
  save(); render(); if(moved) toast(`${moved} labor line${moved===1?'':'s'} moved to ${nwd} work days`);
}

/* ---------- picker ---------- */
let PK=null;
function openPicker(kind, group){ PK={kind, group:group||'', q:'', chip:'*'}; drawPicker(); }
function drawPicker(){
  const e=est(); const sh=sheetFor(e.rateYear);
  let items=sh.items.filter(x=>x.kind===PK.kind && !x.retired);
  if(PK.kind==='labor' && PK.group) items=items.filter(x=>x.group===PK.group);
  const groups=[...new Set(items.map(x=>x.group))];
  const q=PK.q.trim().toLowerCase();
  const list=items.filter(x=>(PK.chip==='*'||x.group===PK.chip) && (!q || (x.name+' '+x.group).toLowerCase().includes(q)));
  const onEst=new Set(e.lines.map(l=>l.id));
  const recent=S.recent.filter(id=>items.some(x=>x.id===id));
  const row=x=>`<div class="pick ${onEst.has(x.id)?'added':''}" data-act="pickItem" data-v="${esc(x.id)}"><span class="ck">${onEst.has(x.id)?'✓':'+'}</span><span>${esc(x.name)}${PK.chip==='*'&&!q?'':`<div class="small muted">${esc(x.group)}</div>`}</span><span class="pr">${fmt$(x.kind==='labor'&&e.premium?(x.premium??x.rate):x.rate)}${x.kind==='labor'?'/hr':x.kind==='equip'?'/day':''}</span></div>`;
  let body='';
  if(!q && PK.chip==='*'){
    if(recent.length) body+=`<div class="ghead">Recently used</div>`+recent.slice(0,8).map(id=>row(items.find(x=>x.id===id))).join('');
    groups.forEach(g=>{ body+=`<div class="ghead">${esc(g)}</div>`+list.filter(x=>x.group===g).map(row).join(''); });
  } else body=list.map(row).join('') || `<div class="empty">No match. Add it as a custom item below.</div>`;
  $('#modal').innerHTML=`<div class="sheet"><div class="sheet-h"><div class="row"><h2 style="margin:0">${KIND_LABEL[PK.kind]}${PK.group?' · '+PK.group:''}</h2><span class="spacer"></span><span class="small muted">${esc(sh.label||e.rateYear)}</span><button class="x" data-act="closeModal">✕</button></div>
    <input class="search" id="pkSearch" placeholder="Search ${KIND_LABEL[PK.kind].toLowerCase()}…" value="${esc(PK.q)}" autocomplete="off">
    ${groups.length>1?`<div class="chips"><button class="chip ${PK.chip==='*'?'on':''}" data-act="chip" data-v="*">All</button>${groups.map(g=>`<button class="chip ${PK.chip===g?'on':''}" data-act="chip" data-v="${esc(g)}">${esc(g)}</button>`).join('')}</div>`:''}</div>
    <div class="sheet-b">${body}</div>
    <div class="sheet-f"><button class="btn" data-act="customItem">+ Custom item</button><span class="spacer"></span><button class="btn pri" data-act="closeModal">Done</button></div></div>`;
  $('#modal').classList.remove('hidden');
}
function openCustom(){
  const k=PK.kind;
  $('#modal').innerHTML=`<div class="sheet"><div class="sheet-h"><div class="row"><h2 style="margin:0">Custom ${KIND_LABEL[k].toLowerCase()} item</h2><span class="spacer"></span><button class="x" data-act="closeModal">✕</button></div><div class="small muted">For something not on the price sheet. Add it to the Rate Sheet if you'll bill it again.</div></div>
    <div class="sheet-b"><div class="form" style="margin-top:10px"><label class="f">Name<input id="cuName"></label><label class="f">${k==='labor'?'Rate per hour':k==='equip'?'Rate per day':'Rate'} ($)<input id="cuRate" inputmode="decimal" value="0"></label></div></div>
    <div class="sheet-f"><button class="btn" data-act="backToPicker">Back</button><button class="btn pri" data-act="saveCustom">Add</button></div></div>`;
  setTimeout(()=>$('#cuName')?.focus(),30);
}
function closeModal(){ $('#modal').classList.add('hidden'); $('#modal').innerHTML=''; PK=null; render(); }
function dialog(title, bodyHtml, okLabel, onOk, danger){
  $('#modal').innerHTML=`<div class="sheet" style="max-width:460px"><div class="sheet-h"><h2 style="margin:0">${title}</h2></div><div class="sheet-b" style="padding-top:12px">${bodyHtml}</div><div class="sheet-f"><button class="btn" data-act="closeModal">Cancel</button><button class="btn ${danger?'danger':'pri'}" id="dlgOk">${okLabel}</button></div></div>`;
  $('#modal').classList.remove('hidden');
  $('#dlgOk').onclick=()=>{ const keep=onOk(); if(keep!==false) closeModal(); };
  setTimeout(()=>$('#modal input')?.focus(),30);
}

/* ---------- CLIENT ESTIMATE ---------- */
function viewQuote(e){
  const c=compute(e), co=S.company;
  const detail=CATS.map(k=>{
    let rows='';
    if(k.k==='B' && e.quickCons){ rows=`<tr><td>Consumables allowance (${n(e.consPct)}% of mitigation labor)</td><td></td>${e.showRates?'<td></td>':''}<td class="num">${fmt$(c.tot.B)}</td></tr>`; }
    else e.lines.filter(l=>lineCat(l)===k.k).forEach(l=>{
      let q='', r='';
      if(l.t==='labor' && l.travel){ q=`${fmtN(n(l.workers))} × ${fmtN(n(l.hrs))} travel hrs`; r=`${fmt$(laborRate(e,l))}/hr`; }
      else if(l.t==='labor'){ q=`${fmtN(n(l.workers))} × ${fmtN(n(l.hrs))} hrs × ${fmtN(n(l.days))} days${n(l.ot)?` + ${fmtN(n(l.ot))} OT hrs/day`:''}`; r=`${fmt$(laborRate(e,l))}/hr`; }
      else if(l.t==='equip'){ q=`${fmtN(n(l.qty))} × ${fmtN(equipDays(e,l))} days`; r=`${fmt$(l.rate)}/day`; }
      else if(l.t==='pd'){ q= l.unit==='person-day' ? `${fmtN(n(l.qty))} person-days` : l.unit==='room-night' ? `${fmtN(n(l.qty))} room-nights` : `${fmtN(n(l.qty))} ${esc(l.unit||'')} × ${fmtN(n(l.days||1))} days`; r=fmt$(l.rate); }
      else if(l.t==='cons'){ q=fmtN(n(l.qty)); r=fmt$(l.rate); }
      else if(l.t==='exp'){ q=fmtN(n(l.qty)); r=fmt$(l.cost); }
      rows+=`<tr><td>${esc(l.name||(l.t==='exp'?'Misc. expense':'Subcontract'))}${l.travel?' (travel)':''}</td><td class="small muted">${q}</td>${e.showRates?`<td class="num small">${r}</td>`:''}<td class="num">${fmt$(lineCost(e,l))}</td></tr>`;
    });
    if(!rows) return '';
    return `<tr><td colspan="${e.showRates?4:3}" style="background:#f7f8fa;font-weight:700">${k.label}<span style="float:right">${fmt$(c.tot[k.k])}</span></td></tr>${rows}`;
  }).join('');
  return `<div class="row noprint"><h1>Client estimate</h1><span class="spacer"></span>
    <label class="toggle small"><input type="checkbox" data-ef="showDetail" ${e.showDetail?'checked':''}> Line detail</label>
    <label class="toggle small"><input type="checkbox" data-ef="showRates" ${e.showRates?'checked':''}> Show unit rates</label>
    <button class="btn" data-act="exportXlsx">Export to Excel</button><button class="btn pri" data-act="print">Print / Save PDF</button></div>
  <div class="card quote">
    <div class="row" style="align-items:flex-start"><div><div style="font-size:20px;font-weight:800">${esc(co.name)}</div><div class="small muted">${esc(co.line2)}<br>${esc(co.phone)} · ${esc(co.email)}</div></div><span class="spacer"></span>
      <div class="num"><div style="font-size:22px;font-weight:800;color:var(--accent)">Estimate</div><div class="small">${esc(e.number?'#'+e.number:'')}${e.rev?` Rev ${e.rev}`:''}</div><div class="small muted">${prettyDate(e.date)}</div></div></div>
    <div class="form" style="margin-top:18px">
      <div><div class="small muted">Prepared for</div><b>${esc(e.client||'—')}</b>${e.contact?`<div class="small">${esc(e.contact)}</div>`:''}</div>
      <div><div class="small muted">Project</div><b>${esc(e.name||'—')}</b><div class="small">${esc(e.address)}</div></div>
      ${e.carrier?`<div><div class="small muted">Carrier / TPA</div><b>${esc(e.carrier)}</b></div>`:''}
      <div><div class="small muted">Estimated duration</div><b>${c.days} days</b>${e.startDate?`<div class="small">${rangeLabel(calDates(e.startDate,n(e.days)))}</div>`:''}${usePh(e)?`<div class="small">${e.phases.map((p,i)=>`${esc(p.name)}: ${e.startDate&&n(p.days)?rangeLabel(phaseDates(e,i)):n(p.days)+'d'}`).join(' · ')}</div>`:''}</div></div>
    ${e.scope?`<h3 style="margin-top:18px">Scope of work</h3><p style="white-space:pre-wrap;margin:6px 0 0">${esc(e.scope)}</p>`:''}
    <div class="scroll" style="margin-top:18px"><table>
      ${e.showDetail?`<tr><th>Item</th><th>Quantity</th>${e.showRates?'<th class="num">Rate</th>':''}<th class="num">Amount</th></tr>${detail}`
        :`<tr><th>Schedule</th><th class="num">Amount</th></tr>${CATS.filter(k=>c.tot[k.k]>0).map(k=>`<tr><td>${k.label}</td><td class="num">${fmt$(c.tot[k.k])}</td></tr>`).join('')}`}
    </table></div>
    <div style="margin-left:auto;max-width:340px;margin-top:14px">
      <div class="row"><span>Subtotal</span><span class="spacer"></span><span class="num">${fmt$(c.sub)}</span></div>
      ${c.cont?`<div class="row"><span>Contingency (${n(e.contingency)}%)</span><span class="spacer"></span><span class="num">${fmt$(c.cont)}</span></div>`:''}
      ${e.taxState?(e.taxExempt?`<div class="row small"><span>${esc(taxLabel(e))}: exempt${e.taxCert?' (cert. '+esc(e.taxCert)+')':''}</span><span class="spacer"></span><span class="num">${fmt$(0)}</span></div>`
        :`<div class="row"><span>${esc(taxLabel(e))}</span><span class="spacer"></span><span class="num">${fmt$(c.tax)}</span></div><div class="small muted num">on taxable amount ${fmt$(c.taxBase)}</div>`):''}
      <div class="row" style="border-top:2px solid var(--ink);margin-top:6px;padding-top:6px;font-size:20px;font-weight:800"><span>Estimated total</span><span class="spacer"></span><span class="num">${fmt$(c.total)}</span></div>
      <div class="small muted num">${fmt$(c.perDay)} per day average</div>
      ${e.showNTE&&c.nte?`<div class="row" style="margin-top:8px;padding:8px 10px;background:#f7f8fa;border-radius:8px;font-weight:700"><span>Not to exceed</span><span class="spacer"></span><span class="num">${fmt0(c.nte)}</span></div>`:''}</div>
    ${e.assumptions?`<h3 style="margin-top:20px">Terms and assumptions</h3><p class="small" style="white-space:pre-wrap;margin:6px 0 0">${esc(e.assumptions)}</p>`:''}
    <p class="small muted" style="margin-top:14px">Estimate valid ${n(e.validDays)||30} days from the date above. Prepared by ${esc(e.preparedBy)}.</p>
  </div>`;
}

/* ---------- SETUP ---------- */
function viewSetup(e){
  const f=(k,l,type='text',extra='')=>`<label class="f">${l}<input type="${type}" data-ef="${k}" value="${esc(e[k]??'')}" ${extra}></label>`;
  const co=S.company;
  return `<h1>Setup</h1>
  <div class="card"><h2>Job info</h2><div class="form">
    ${f('name','Project name')}${f('number','Estimate / job #')}${f('client','Prepared for (client)')}${f('contact','Client contact')}${f('address','Project address')}${f('carrier','Carrier / TPA')}${f('preparedBy','Prepared by')}${f('date','Estimate date','date')}
    <label class="f">Status<select data-ef="status">${['Draft','Sent','Won','Lost'].map(s=>`<option ${e.status===s?'selected':''}>${s}</option>`).join('')}</select></label></div>
    <label class="f" style="margin-top:12px">Scope of work (shows on the client estimate)<textarea data-ef="scope" rows="4">${esc(e.scope)}</textarea></label>
    <label class="f" style="margin-top:12px">Terms and assumptions<textarea data-ef="assumptions" rows="4">${esc(e.assumptions)}</textarea></label></div>
  <div class="card"><h2>Pricing</h2><div class="form">
    ${f('days','Estimated duration (days)','number','min="1"')}
    <label class="f">Price sheet<select data-ef="rateYear">${years().map(y=>`<option ${e.rateYear===y?'selected':''}>${y}</option>`).join('')}</select></label>
    ${f('smallTools','Small tools allowance % (mit labor)','number','step="0.5"')}${f('miscMarkup','Schedule D (subcontract) markup %','number')}<label class="f">Schedule E (misc. expense) markup %<input type="number" data-ef="expMarkup" value="${expMarkup(e)}"></label>${f('contingency','Contingency %','number')}${f('validDays','Estimate valid (days)','number')}</div>
    <div class="grid" style="margin-top:14px">
      <label class="toggle"><input type="checkbox" data-ef="premium" ${e.premium?'checked':''}> Premium rates: within 75 miles of NYC or a storm event</label>
      <label class="toggle"><input type="checkbox" data-ef="weeklyEquip" ${e.weeklyEquip?'checked':''}> Weekly rate on air movers, scrubbers and drying (5 days billed per 7)</label></div>
    <div class="row" style="margin-top:12px"><button class="btn sm" data-act="repriceAll">Reprice all lines to the ${esc(e.rateYear)} sheet</button><span class="small muted">Lines keep the rate they were added at until you do this.</span></div></div>
  <div class="card"><h2>Sales tax</h2>${taxControls(e,false)}</div>
  <div class="card"><h2>Copies, templates and sharing</h2>
    <div class="row"><button class="btn" data-act="revise">Create revision (Rev ${(e.rev||0)+1})</button><button class="btn" data-act="dupEst">Duplicate as new estimate</button>
    <button class="btn" data-act="toggleTemplate">${e.template?'Turn back into an estimate':'Save as template'}</button></div>
    <div class="row" style="margin-top:10px"><button class="btn" data-act="exportEst">Export estimate file</button><button class="btn" data-act="exportXlsx">Export to Excel</button><span class="spacer"></span><button class="btn danger" data-act="delEst">Delete</button></div></div>
  <div class="card"><h2>Company header</h2><p class="small muted" style="margin-top:0">Shows on every client estimate from this browser.</p><div class="form">
    <label class="f">Company<input data-co="name" value="${esc(co.name)}"></label><label class="f">Address<input data-co="line2" value="${esc(co.line2)}"></label><label class="f">Phone<input data-co="phone" value="${esc(co.phone)}"></label><label class="f">Email<input data-co="email" value="${esc(co.email)}"></label></div></div>`;
}

/* ---------- RATE SHEET ---------- */
let RS={year:null,q:'',kind:'labor'};
function viewRates(){
  const ys=years(); if(!RS.year||!sheets()[RS.year]) RS.year=ys[ys.length-1];
  const sh=sheets()[RS.year]||{items:[]};
  const q=RS.q.toLowerCase();
  const items=sh.items.map((x,i)=>({x,i})).filter(({x})=>x.kind===RS.kind && (!q||(x.name+' '+x.group).toLowerCase().includes(q)));
  const rows=items.map(({x,i})=>`<tr class="${x.retired?'retired':''}"><td><input class="nm" data-ri="${i}" data-rf="group" value="${esc(x.group)}"></td><td><input class="nm" data-ri="${i}" data-rf="name" value="${esc(x.name)}"></td>
    <td class="num"><input data-ri="${i}" data-rf="rate" inputmode="decimal" value="${x.rate}"></td>
    ${RS.kind==='labor'?`<td class="num"><input data-ri="${i}" data-rf="premium" inputmode="decimal" value="${x.premium??''}"></td>`:''}
    ${RS.kind==='equip'?`<td style="text-align:center"><input type="checkbox" data-ri="${i}" data-rf="weekly" ${x.weekly?'checked':''}></td>`:''}
    ${RS.kind==='pd'?`<td><input class="nm" data-ri="${i}" data-rf="unit" value="${esc(x.unit||'')}"></td>`:''}
    <td style="text-align:center"><input type="checkbox" data-ri="${i}" data-rf="retired" ${x.retired?'checked':''} title="Retired items are hidden from the picker but stay on old estimates"></td></tr>`).join('');
  return `<div class="row"><h1>Rate Sheet</h1><span class="spacer"></span>
    <select id="rsYear" class="btn">${ys.map(y=>`<option ${y===RS.year?'selected':''}>${y}</option>`).join('')}</select>
    <button class="btn" data-act="newYear">+ Start new year</button></div>
  ${localEditsPending()?`<div class="card" style="border-left:4px solid var(--warn)"><b>You have price changes saved only in this browser.</b> <span class="muted">Download rates.js and upload it to GitHub so the whole team gets them.</span>
    ${repoChangedSinceEdit()?'<div class="small" style="color:var(--bad);margin-top:6px">Heads up: the GitHub price sheet changed since you started editing. Downloading will overwrite those changes with yours.</div>':''}
    <div class="row" style="margin-top:10px"><button class="btn pri" data-act="dlRates">Download rates.js</button><button class="btn danger" data-act="discardRates">Discard my changes</button></div></div>`:''}
  <div class="card"><div class="row small muted"><span><b style="color:var(--ink)">${esc(sh.label||RS.year)}</b></span><span>Checksum #${sheetChecksum(RS.year)}</span><span>${sh.items.filter(x=>!x.retired).length} active items</span>${sh.source?`<span>Source: ${esc(sh.source)}</span>`:''}</div>
    <div class="row" style="margin-top:10px"><button class="btn sm" data-act="rsExport">Export to Excel</button><button class="btn sm" data-act="rsImport">Import from Excel</button><button class="btn sm" data-act="dlRates">Download rates.js</button></div></div>
  <div class="card"><div class="chips" style="padding-top:0">${Object.entries(KIND_LABEL).map(([k,l])=>`<button class="chip ${RS.kind===k?'on':''}" data-act="rsKind" data-v="${k}">${l} (${sh.items.filter(x=>x.kind===k).length})</button>`).join('')}</div>
    <input class="search" id="rsSearch" placeholder="Search items…" value="${esc(RS.q)}">
    <div class="scroll" style="margin-top:10px"><table class="rt"><tr><th>Group</th><th>Item</th><th class="num">Rate</th>${RS.kind==='labor'?'<th class="num">Premium</th>':''}${RS.kind==='equip'?'<th>Weekly</th>':''}${RS.kind==='pd'?'<th>Unit</th>':''}<th>Retired</th></tr>${rows}</table></div>
    <div class="row" style="margin-top:10px"><button class="btn sm" data-act="rsAdd">+ Add ${KIND_LABEL[RS.kind].toLowerCase()} item</button><span class="small muted">Changes affect new lines only. Lines already on an estimate keep their rate.</span></div></div>`;
}
function ratesJs(){ return `/* Burn Rate price sheets. Edit in the app (Rate Sheet tab), then use "Download rates.js" and commit it to GitHub.\n   Each estimate is tied to one year. Lines lock the rate they were added at. */\nwindow.RATE_SHEETS = ${JSON.stringify(sheets(),null,1)};\n`; }

/* ---------- Excel ---------- */
function needXLSX(){ if(window.XLSX) return true; toast('Excel library did not load'); return false; }
function exportEstXlsx(e){
  if(!needXLSX()) return;
  const c=compute(e), wb=XLSX.utils.book_new();
  const sum=[[estLabel(e)],['Estimate #',e.number],['Client',e.client],['Address',e.address],['Carrier / TPA',e.carrier],['Date',e.date],['Duration (days)',c.days],['Premium rates',e.premium?'Yes':'No'],['Price sheet',`${e.rateYear} #${sheetChecksum(e.rateYear)}`],[],
    ['Schedule','Amount'], ...CATS.map(k=>[k.label,+c.tot[k.k].toFixed(2)]), ['Subtotal',+c.sub.toFixed(2)], [`Contingency ${n(e.contingency)}%`,+c.cont.toFixed(2)], [e.taxState?taxLabel(e)+(e.taxExempt?' (exempt: '+EXEMPT[e.taxExempt]+(e.taxCert?' #'+e.taxCert:'')+')':''):'Sales tax (none)', +c.tax.toFixed(2)], ['Taxable amount', +c.taxBase.toFixed(2)], ['Estimated total',+c.total.toFixed(2)], ['Per day',+c.perDay.toFixed(2)], [`Suggested NTE (+${c.nteBuf}%, rounded up to $1,000)`, c.nte], [], ['Exported',new Date().toLocaleString(),`${window.APP_VERSION} build ${window.APP_BUILD}`]];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sum), 'Summary');
  const det=[['Schedule','Group','Item','Crew / Units / Qty','Hrs per day','OT hrs per day','Days','Rate','Amount']];
  e.lines.forEach(l=>det.push([CAT[lineCat(l)].label,l.group||'',l.name||(l.t==='exp'?'Misc. expense':'Subcontract'),l.t==='labor'?l.workers:l.t==='misc'?'':l.qty,l.hrs??'',l.ot??'',l.t==='equip'?equipDays(e,l):(l.days??''),l.t==='labor'?laborRate(e,l):(l.t==='misc'||l.t==='exp')?l.cost:l.rate,+lineCost(e,l).toFixed(2)]));
  if(e.quickCons) det.push(['Schedule B · Consumables','','Consumables allowance '+n(e.consPct)+'% of mit labor','','','','','',+c.tot.B.toFixed(2)]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(det), 'Line Detail');
  XLSX.writeFile(wb, `Estimate - ${safeName(estLabel(e))} - ${todayStr()}.xlsx`);
}

/* ---------- events ---------- */
function curLine(i){ return est().lines[+i]; }
document.addEventListener('click', ev=>{
  const b=ev.target.closest('[data-act]'); if(!b) return;
  const a=b.dataset.act, v=b.dataset.v, e=est();
  switch(a){
    case 'home': S.cur=null; S.tab='build'; save(); render(); break;
    case 'tab': S.tab=v; save(); render(); scrollTo(0,0); break;
    case 'open': if(ev.target.closest('[data-act=fromTemplate]')) break; S.cur=v; S.tab='build'; save(); render(); break;
    case 'goRates': S.cur=null; S.tab='rates'; render(); break;
    case 'newEst': { const ne=newEstimate(); S.estimates.unshift(ne); S.cur=ne.id; S.tab='setup'; save(); render(); setTimeout(()=>document.querySelector('[data-ef=name]')?.focus(),50); break; }
    case 'fromTemplate': { ev.stopPropagation(); const t=S.estimates.find(x=>x.id===v); const ne=JSON.parse(JSON.stringify(t)); Object.assign(ne,{id:uid(),template:false,name:'',number:'',client:'',contact:'',address:'',carrier:'',status:'Draft',rev:0,date:todayStr(),created:new Date().toISOString(),fromTemplate:t.name});
      S.estimates.unshift(ne); S.cur=ne.id; S.tab='setup'; save(); render(); toast('Started from '+(t.name||'template')); break; }
    case 'bumpDays': setDuration(e, n(e.days)+n(v)); break;
    case 'taxSched': e.taxSched=e.taxSched||{}; e.taxSched[v]=!e.taxSched[v]; save(); render(); break;
    case 'showSec': e[v]=true; save(); render(); break;
    case 'rmLine': { const l=e.lines[+b.dataset.i]; if(l&&l.auto){ e.autoOff[l.auto]=true; toast('Auto item removed. Restore it from Site and drying setup.'); } e.lines.splice(+b.dataset.i,1); save(); render(); break; }
    case 'togglePhases': if(!e.phases||!e.phases.length) e.phases=DEFAULT_PHASES();
      e.usePhases=!usePh(e);
      if(e.usePhases){ e.lines.forEach(l=>{ if(!l.auto && ['labor','equip','pd'].includes(l.t) && !(l.t==='pd'&&ONE_TIME_PD.test(l.name||''))) l.ph=e.phases.map((x,i)=>i); }); toast('Phases on. Tap the phase tags on each line.'); }
      else { e.lines.forEach(l=>delete l.ph); }
      save(); render(); break;
    case 'phDays': { const ph=e.phases[+b.dataset.p]; ph.days=Math.max(0,n(ph.days)+n(v)); save(); render(); break; }
    case 'phAdd': e.phases.push({name:'New phase',days:1}); save(); render(); break;
    case 'phDel': { const pi=+b.dataset.p; e.phases.splice(pi,1); e.lines.forEach(l=>{ if(Array.isArray(l.ph)) l.ph=l.ph.filter(x=>x!==pi).map(x=>x>pi?x-1:x); }); Object.keys(e.autoOff).forEach(k=>{ if(/:\d+$/.test(k)) delete e.autoOff[k]; }); save(); render(); break; }
    case 'linePh': { const l=e.lines[+b.dataset.i], pi=+b.dataset.p; if(l.auto){ e.autoOff[l.auto]=true; delete l.auto; }
      if(!Array.isArray(l.ph)) l.ph=[]; l.ph = l.ph.includes(pi) ? l.ph.filter(x=>x!==pi) : l.ph.concat(pi).sort();
      if(!l.ph.length){ toast('A line needs at least one phase'); l.ph=[pi]; } save(); render(); break; }
    case 'fillCrew': { const rs=Math.max(1,Math.round(n($('#fillPMs').value))); const a=initAuto(e), I=AR().items||{}, sh=sheetFor(e.rateYear), per=k=>Math.round(rs*n(a.ratio[k])/Math.max(1,n(a.ratio.rs)));
      [['sl',I.sl],['gl',I.gl]].forEach(([k,id])=>{ const cnt=per(k); const it=sh.items.find(x=>x.id===id); if(!it||!cnt) return;
        const ex=e.lines.find(l=>!l.auto && l.id===id && !Array.isArray(l.ph));
        if(ex && !usePh(e)) ex.workers=cnt; else e.lines.push(Object.assign(makeLine(e,it),{workers:cnt})); });
      Object.keys(e.autoOff).forEach(k=>{ if(/^sup(:|$)/.test(k)) delete e.autoOff[k]; });
      save(); render(); toast(`${per('sl')} Skilled + ${per('gl')} General Labor added. Supervisors follow the ratio.`); break; }
    case 'restoreAuto': e.autoOff={}; save(); render(); toast('Auto items restored'); break;
    case 'bump': { const l=curLine(b.dataset.i), f=b.dataset.f; if(l.auto){ e.autoOff[l.auto]=true; delete l.auto; } if(f==='days') delete l.ph; l[f]=Math.max(0, Math.round((n(l[f])+n(v))*100)/100); const inp=document.querySelector(`input[data-i="${b.dataset.i}"][data-f="${f}"]`); if(inp) inp.value=l[f]; save(); refreshTotals(e); if(AUTO_DIRTY){ AUTO_DIRTY=false; render(); } break; }
    case 'picker': openPicker(b.dataset.kind, b.dataset.group); setTimeout(()=>$('#pkSearch')?.focus(),30); break;
    case 'chip': PK.chip=v; drawPicker(); break;
    case 'pickItem': { const it=sheetFor(e.rateYear).items.find(x=>x.id===v); if(!it) break;
      if(!usePh(e) && e.lines.some(l=>l.id===it.id&&!l.auto)){ toast('Already on this estimate. Turn on phases to add it again for a different phase.'); break; }
      e.lines.push(makeLine(e,it)); S.recent=[it.id,...S.recent.filter(x=>x!==it.id)].slice(0,20); save(); toast('Added '+it.name); drawPicker(); break; }
    case 'customItem': openCustom(); break;
    case 'backToPicker': drawPicker(); break;
    case 'saveCustom': { const name=$('#cuName').value.trim(); if(!name){ toast('Give it a name'); break; } const rate=n($('#cuRate').value);
      e.lines.push(Object.assign(makeLine(e,{kind:PK.kind,id:'custom-'+uid(),name,group:PK.group||'Custom',rate,premium:rate}),{custom:true})); save(); closeModal(); break; }
    case 'addExp': e.lines.push({t:'exp',name:'',qty:1,cost:0,group:'Misc. Expenses'}); save(); render(); { const ins=[...document.querySelectorAll('input[data-f=name]')]; ins[ins.length-1]?.focus(); } break;
    case 'addMisc': e.lines.push({t:'misc',name:'',cost:0,group:'Subcontract'}); save(); render(); { const ins=[...document.querySelectorAll('input[data-f=name]')]; ins[ins.length-1]?.focus(); } break;
    case 'closeModal': closeModal(); break;
    case 'exportXlsx': exportEstXlsx(e); break;
    case 'print': window.print(); break;
    case 'repriceAll': { const sh=sheetFor(e.rateYear); let cnt=0, miss=0; e.lines.forEach(l=>{ if(!l.id||l.custom) return; const it=sh.items.find(x=>x.id===l.id); if(!it){ miss++; return; } l.rate=it.rate; if(l.t==='labor') l.premium=it.premium??it.rate; cnt++; });
      save(); render(); toast(`${cnt} line${cnt===1?'':'s'} repriced${miss?`, ${miss} not on the ${e.rateYear} sheet (kept old rate)`:''}`); break; }
    case 'revise': { const ne=JSON.parse(JSON.stringify(e)); ne.id=uid(); ne.rev=(e.rev||0)+1; ne.status='Draft'; ne.date=todayStr(); ne.created=new Date().toISOString(); S.estimates.unshift(ne); S.cur=ne.id; save(); render(); toast(`Rev ${ne.rev} created. The original is unchanged.`); break; }
    case 'dupEst': { const ne=JSON.parse(JSON.stringify(e)); Object.assign(ne,{id:uid(),name:(e.name||'Estimate')+' (copy)',rev:0,status:'Draft',template:false,date:todayStr()}); S.estimates.unshift(ne); S.cur=ne.id; save(); render(); toast('Duplicated'); break; }
    case 'toggleTemplate': e.template=!e.template; save(); render(); toast(e.template?'Saved as template':'Back to a regular estimate'); break;
    case 'exportEst': download(`Estimate - ${safeName(estLabel(e))}.burnrate.json`, JSON.stringify({type:'burnrate-estimate',app:window.APP_VERSION,estimate:e},null,1),'application/json'); toast('Estimate file downloaded'); break;
    case 'importEst': pickFile('.json', f=>f.text().then(t=>{ let d; try{ d=JSON.parse(t); }catch(_){ toast('Not a Burn Rate estimate file'); return; } const x=d.estimate||d; if(!Array.isArray(x.lines)){ toast('Not a Burn Rate estimate file'); return; }
        const ex=S.estimates.findIndex(y=>y.id===x.id);
        const finish=()=>{ if(ex>=0) S.estimates[ex]=x; else S.estimates.unshift(x); S.cur=x.id; S.tab='build'; save(); render(); toast('Estimate imported'); };
        if(ex>=0) dialog('Replace your copy?', `<p>"${esc(estLabel(x))}" is already here. Replace it with the imported file?</p>`, 'Replace', finish); else finish(); })); break;
    case 'backupAll': download(`Burn Rate estimates backup ${todayStr()}.json`, JSON.stringify({type:'burnrate-backup',app:window.APP_VERSION,estimates:S.estimates},null,1),'application/json'); S.lastBackup=new Date().toISOString(); save(); render(); break;
    case 'restoreAll': pickFile('.json', f=>f.text().then(t=>{ let d; try{ d=JSON.parse(t); }catch(_){ d=null; } if(!d||!Array.isArray(d.estimates)){ toast('Not a Burn Rate backup'); return; }
        dialog('Restore backup', `<p>Restore ${d.estimates.length} estimate(s)? Ones with the same ID will be replaced.</p>`, 'Restore', ()=>{ d.estimates.forEach(x=>{ const i=S.estimates.findIndex(y=>y.id===x.id); if(i>=0) S.estimates[i]=x; else S.estimates.push(x); }); save(); toast('Restored'); }); })); break;
    case 'delEst': dialog('Delete estimate', `<p>Delete "${esc(estLabel(e))}" from this browser? Export it first if you might need it.</p>`, 'Delete', ()=>{ S.estimates=S.estimates.filter(x=>x.id!==e.id); S.cur=null; save(); }, true); break;
    // rate sheet
    case 'rsKind': RS.kind=v; render(); break;
    case 'newYear': { const from=RS.year; const sug=String(Math.max(...years().map(Number))+1);
      dialog('Start a new price year', `<p class="small muted">Copies the ${esc(from)} sheet so you only change what's different.</p><label class="f">New year<input id="nyYear" value="${sug}" inputmode="numeric"></label>`, 'Create', ()=>{ const y=$('#nyYear').value.trim(); if(!/^\d{4}$/.test(y)){ toast('Enter a 4-digit year'); return false; } if(sheets()[y]){ toast('That year already exists'); return false; }
        beginLocalEdit(); const src=JSON.parse(JSON.stringify(S.localRates[from])); src.label=`${y} Price Sheet`; src.source=`Copied from ${from} on ${todayStr()}`; S.localRates[y]=src; RS.year=y; save(); toast(`${y} created from ${from}`); }); break; }
    case 'rsAdd': { beginLocalEdit(); const sh=S.localRates[RS.year]; const it={id:RS.kind+'-new-'+uid(),kind:RS.kind,group:sh.items.find(x=>x.kind===RS.kind)?.group||'General',name:'New item',rate:0}; if(RS.kind==='labor') it.premium=0; sh.items.push(it); RS.q=''; save(); render(); const ins=document.querySelectorAll('.rt input[data-rf=name]'); ins[ins.length-1]?.select(); break; }
    case 'dlRates': download('rates.js', ratesJs(), 'text/javascript'); toast('Upload rates.js to GitHub to share it'); break;
    case 'discardRates': dialog('Discard price changes', '<p>Throw away your local price changes and go back to the GitHub price sheet?</p>', 'Discard', ()=>{ S.localRates=null; S.localRatesBase=null; save(); }, true); break;
    case 'rsExport': { if(!needXLSX()) break; const sh=sheets()[RS.year]; const ws=XLSX.utils.json_to_sheet(sh.items.map(x=>({id:x.id,kind:x.kind,group:x.group,name:x.name,rate:x.rate,premium:x.premium??'',weekly:x.weekly?'Y':'',unit:x.unit||'',retired:x.retired?'Y':''})));
      const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Rates '+RS.year); XLSX.writeFile(wb,`Burn Rate prices ${RS.year}.xlsx`); break; }
    case 'rsImport': if(!needXLSX()) break; pickFile('.xlsx,.xls,.csv', f=>f.arrayBuffer().then(buf=>{ const wb=XLSX.read(buf); const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        const valid=rows.filter(r=>r.name && ['labor','cons','equip','pd'].includes(String(r.kind).trim()));
        if(!valid.length){ toast('No rows found. Use the columns from Export to Excel.'); return; }
        dialog('Import price sheet', `<p>Replace the ${esc(RS.year)} price sheet with ${valid.length} items from <b>${esc(f.name)}</b>?</p>`, 'Import', ()=>{
          beginLocalEdit(); const sh=S.localRates[RS.year]; const used=new Set();
          sh.items=valid.map(r=>{ const kind=String(r.kind).trim(); let id=r.id?String(r.id):kind+'-'+slug(r.group||'')+'-'+slug(r.name); while(used.has(id)) id+='-2'; used.add(id);
            const it={id,kind,group:String(r.group||'General'),name:String(r.name),rate:n(r.rate)}; if(kind==='labor') it.premium=(r.premium===''||r.premium==null)?n(r.rate):n(r.premium); if(kind==='equip'&&/^y/i.test(r.weekly||'')) it.weekly=true; if(kind==='pd') it.unit=r.unit||''; if(/^y/i.test(r.retired||'')) it.retired=true; return it; });
          sh.source=`Imported from ${f.name} on ${todayStr()}`; save(); toast('Price sheet imported'); }); })); break;
  }
});

document.addEventListener('input', ev=>{
  const t=ev.target, e=est();
  if(t.id==='fillPMs' && e){ const q=initAuto(e).ratio, p=Math.max(1,Math.round(n(t.value))), rs=Math.max(1,n(q.rs)); const h=$('#fillHint'); if(h) h.textContent=`= ${Math.round(p*n(q.sl)/rs)} Skilled, ${Math.round(p*n(q.gl)/rs)} General Labor`; return; }
  if(t.id==='pkSearch'){ PK.q=t.value; const pos=t.selectionStart; drawPicker(); const s=$('#pkSearch'); s.focus(); s.setSelectionRange(pos,pos); return; }
  if(t.id==='rsSearch'){ RS.q=t.value; const pos=t.selectionStart; render(); const s=$('#rsSearch'); s.focus(); s.setSelectionRange(pos,pos); return; }
  if(t.dataset.i!=null && e){ const l=e.lines[+t.dataset.i]; if(!l) return; const f=t.dataset.f; if(l.auto){ e.autoOff[l.auto]=true; delete l.auto; } if(f==='days') delete l.ph; l[f]= f==='name'? t.value : n(t.value); save(); refreshTotals(e); return; }
  if(e && t.dataset.ef && ['contingency','consPct'].includes(t.dataset.ef) && S.tab==='build'){ e[t.dataset.ef]=n(t.value); save(); refreshTotals(e); return; }
});
document.addEventListener('change', ev=>{
  const t=ev.target, e=est();
  if(t.id==='estSel'){ S.cur=t.value||null; S.tab='build'; save(); render(); return; }
  if(t.id==='estDays'){ setDuration(e, t.value); return; }
  if(t.dataset.phn!=null && e){ e.phases[+t.dataset.phn].name=t.value; save(); render(); return; }
  if(t.dataset.phd!=null && e){ e.phases[+t.dataset.phd].days=Math.max(0,Math.round(n(t.value))); save(); render(); return; }
  if(t.dataset.ratio && e){ initAuto(e).ratio[t.dataset.ratio]=Math.max(0,n(t.value)); save(); render(); return; }
  if(t.dataset.auto && e){ const k=t.dataset.auto; initAuto(e);
    if(k==='workWeek'){ setWorkWeek(e, t.value); return; }
    e.auto[k]= t.type==='checkbox' ? t.checked : n(t.value); save(); render(); return; }
  if(t.dataset.i!=null && e && AUTO_DIRTY){ AUTO_DIRTY=false; render(); return; }
  if(t.id==='rsYear'){ RS.year=t.value; render(); return; }
  if(t.dataset.co){ S.company[t.dataset.co]=t.value; save(); toast('Saved'); return; }
  if(t.dataset.ef && e){ const k=t.dataset.ef; const numeric=['days','smallTools','miscMarkup','expMarkup','pdMeal','pdLodging','roomShare','travelHrs','nteBuf','contingency','consPct','validDays'];
    if(k==='days'){ setDuration(e, t.value); return; }
    if(k==='startDate'){ const owd=workDays(e); e.startDate=t.value||''; const nwd=workDays(e); e.lines.forEach(l=>{ if(!l.auto && l.t==='labor' && !Array.isArray(l.ph) && n(l.days)===owd) l.days=nwd; }); save(); render(); return; }
    if(k==='taxState'){ setTaxState(e, t.value); save(); render(); return; }
    if(k==='taxArea'){ const d=taxStates()[e.taxState]; const a=d&&d.areas.find(x=>x.name===t.value); if(a){ e.taxArea=a.name; e.taxRate=a.rate; } else { e.taxArea='Other'; } save(); render(); if(!a) setTimeout(()=>document.querySelector('[data-ef=taxRate]')?.select(),30); return; }
    if(k==='taxRate'){ e.taxRate=n(t.value); const d=taxStates()[e.taxState]; const a=d&&d.areas.find(x=>x.name===e.taxArea); if(a && a.rate!==e.taxRate) e.taxArea='Other'; save(); render(); return; }
    if(k==='taxExempt'||k==='taxCert'){ e[k]=t.value; save(); render(); return; }
    e[k]= t.type==='checkbox'? t.checked : numeric.includes(k)? n(t.value) : t.value;
    save(); if(t.type==='checkbox'||S.tab!=='setup') render(); else if(k==='name') render(); else toast('Saved'); return; }
  if(t.dataset.ri!=null){ beginLocalEdit(); const it=S.localRates[RS.year].items[+t.dataset.ri]; const f=t.dataset.rf;
    if(t.type==='checkbox'){ if(t.checked) it[f]=true; else delete it[f]; } else if(['rate','premium'].includes(f)) it[f]=n(t.value); else it[f]=t.value;
    save(); render(); return; }
});
document.addEventListener('keydown', ev=>{
  if(ev.key==='Escape' && !$('#modal').classList.contains('hidden')) closeModal();
  if(ev.key==='Enter' && ev.target.id==='cuRate') document.querySelector('[data-act=saveCustom]')?.click();
});
$('#modal').addEventListener('click', ev=>{ if(ev.target.id==='modal') closeModal(); });

render();
})();
