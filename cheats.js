(function launch(install) {
  const found = [], rows = [];
  function visit(w, path) {
    try {
      const d = w.document;
      const canvases = d.querySelectorAll('canvas').length;
      rows.push({path, canvases, scripts:d.scripts.length, state:d.readyState});
      if (canvases) found.push({w,path,game:!!(d.getElementById('c')&&d.getElementById('hotbar')&&d.getElementById('saveBtn'))});
    } catch (_) { rows.push({path, access:'blocked'}); }
    try { for(let i=0;i<w.frames.length;i++) visit(w.frames[i],path+'.frames['+i+']'); } catch (_) {}
  }
  visit(window,'window');
  if(found.some(x=>x.game))for(let i=found.length-1;i>=0;i--)if(!found[i].game)found.splice(i,1);
  console.table(rows);
  if (found.length !== 1) {
    console.warn('[capture] '+(found.length ? 'Multiple canvas frames. Select the game context and rerun.' : 'No accessible canvas. Select the game context in DevTools and rerun after loading.'));
    return;
  }
  const {w,path} = found[0];
  if (w === window) return install();
  let run;
  try { run = w.Function('return ('+install.toString()+')()'); }
  catch (e) { console.warn('[capture] Select '+path+' in DevTools and rerun directly.',e.message); return; }
  if (window.__CHEATS__?.scanPlayer) window.__CHEATS__.destroy();
  run();
  if (w.__CHEATS__?.diag) console.info('[capture] Installed in '+path+'. Check with JSON.stringify('+path+'.__CHEATS__.diag())');
})(function install() {
  // Fatal reporter: runs even if everything below explodes. Inline styles only,
  // so a blocked stylesheet or missing <head> cannot hide it.
  function cheatFatal(e) {
    try {
      let host = document.body || document.documentElement;
      if (!host) return;
      const old = document.getElementById('cheatFatal');
      if (old) old.remove();
      const box = document.createElement('div');
      box.id = 'cheatFatal';
      box.style.cssText = 'position:fixed!important;left:8px;bottom:8px!important;z-index:2147483647!important;max-width:92vw;max-height:60vh;overflow:auto;padding:10px;background:#3a0d0d;color:#ffb4b4;border:2px solid #ff5555;font:12px/1.45 monospace;white-space:pre-wrap;text-align:left';
      box.textContent = '[cheats] stopped with an error:\n' + (e && (e.stack || e.message) || String(e));
      host.appendChild(box);
    } catch (_) {}
    try { console.error('[cheats] stopped', e); } catch (_) {}
  }
  if (window.__CHEATS__ && window.__CHEATS__.destroy) {
    try { window.__CHEATS__.destroy(); } catch (_) {}
  }
  try {

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };

  // ================= captured game objects =================
  const cap = { P: null, PR: null, M: null, SAVE: null, PROJ: null, JOBS: null, REC: null, scene: null, camera: null };

  const isP = o => o && typeof o === 'object' && o.stats && typeof o.stats.maxHp === 'number' && typeof o.hp === 'number' && o.pos && typeof o.pos.x === 'number' && ('skillCd' in o || (typeof o.mp === 'number' && typeof o.stats.maxMp === 'number' && typeof o.pos.z === 'number' && !('type' in o && 'st' in o)));
  const isPR = o => o && typeof o === 'object' && typeof o.lv === 'number' && typeof o.xp === 'number' && 'arch' in o && 'adv' in o && (Array.isArray(o.sk)||Array.isArray(o.bar?.sk)||Array.isArray(o.iv?.bag));
  const isMob = o => o && typeof o === 'object' && typeof o.hp === 'number' && typeof o.maxHp === 'number' && o.pos && 'type' in o && 'st' in o && o !== cap.P && o !== cap.PR;
  const isSave = o => o && typeof o === 'object' && typeof o.gold === 'number' && Array.isArray(o.slots);
  const isProj=o=>o&&o.pos?.clone&&o.vel&&o.mesh&&o.hit instanceof Set&&(o.owner==='player'||o.owner==='mob');
  const isJob = o => o && typeof o === 'object' && typeof o.id === 'string' && typeof o.arch === 'string' && Array.isArray(o.all);
  const isRec = o => o && typeof o === 'object' && typeof o.id === 'string' && Array.isArray(o.g) && 'cat' in o;
  const isMine=p=>p.owner==='player'&&p.h?.src!=='ally';
  const probe = x => { if (!x || typeof x !== 'object') return; if (!cap.P && isP(x)) cap.P = x; else if (!cap.PR && isPR(x)) cap.PR = x; };
  const sniff = (r, t, a) => { if (cap.P && cap.PR) return; probe(r); probe(t); if (a) for (let i = 0; i < a.length && i < 4; i++) probe(a[i]); };

  const getP = () => (cap.P && isP(cap.P)) ? cap.P : null;
  const getSave = () => cap.SAVE || null;
  const getPR = () => {
    if(cap.SAVE?.slots?.length){const active=cap.SAVE.slots.find(s=>s?.id===cap.SAVE.cur);if(active){cap.PR=active;return active;}}
    if (cap.PR) return cap.PR;
    const s = cap.SAVE;
    if (s && Array.isArray(s.slots)) return s.slots.find(x => x && x.id === s.cur) || s.slots[0] || null;
    return null;
  };
  const getMobs = () => tracked();

  // ================= state =================
  const T = { insta:false, chain:false, lock: false, god: false, revive: false, regen: false, mp: false, cd: false, overkill: false, hp1: false, freeze: false,
    aura: false, magnet: false, fly: false, noclip: false, air: false, noKb: false, sprint: false, goldflow: false,
    range: false, clones: false, infbag: false, infsk: false };
  const V={maxHp:null,maxMp:null,atk:null,def:null,crit:null,critDmg:null,spd:null,flySpeed:.5,goldRate:1000};
  const custom=Object.create(null);
  const B = { on: false, bounce: 3, speed: 2, count: 1, spread: 0.14 };
  const st = { flyY: null, nc: null, origCd: null, filled: false, gt: 0, last: performance.now(), gSaves: 0, combo: false };
  const TP = { stop: false, busy: false };
  const JH = { stop: false, busy: false, done: 0 };
  const STATK = ['maxHp', 'maxMp', 'atk', 'def', 'crit', 'critDmg'];
  const RANGE_KEYS = ['range', 'reach', 'dist', 'distance', 'area', 'aoe', 'atkRange', 'skillRange', 'castRange'];
  const RANGE_BASE = 1;

  function scaleStatRange(r) {
    const k = rangeK();
    if (k === 1) return;
    for (const key of RANGE_KEYS) {
      if (typeof r[key] !== 'number') continue;
      let base = r.__rgBase;
      if (!base) {
        base = {};
        try { Object.defineProperty(r, '__rgBase', { value: base, enumerable: false, configurable: true, writable: true }); }
        catch (e) { r.__rgBase = base; }
      }
      if (base[key] == null) base[key] = r[key];
      r[key] = base[key] * k;
    }
  }

  function restoreStatRange(r) {
    const base = r.__rgBase;
    if (!base) return;
    for (const key in base) r[key] = base[key];
    try { delete r.__rgBase; } catch (e) {}
  }

  const fields10=[...STATK,'spd'], original10=new WeakMap(), levels10=new WeakMap();
  let calc10=null,owner10=null,pending10=null,preview10=false;
  function raw10(stats){
    if(!stats)return {};
    let rec=original10.get(stats);
    if(!rec){rec={base:{...stats},written:{}};original10.set(stats,rec);}
    for(const k of Object.keys(stats))if(!Object.is(stats[k],rec.written[k]))rec.base[k]=stats[k];
    return rec.base;
  }
  function unwrite10(r){
    if(!r)return;
    const rec=original10.get(r);
    if(!rec)return;
    const base=raw10(r);
    for(const k of Object.keys(rec.written))if(Object.is(r[k],rec.written[k])){
      if(Object.hasOwn(base,k))r[k]=base[k];else delete r[k];
    }
    rec.written={};if(r.__rgBase)delete r.__rgBase;
  }
  function inject(r){
    if(!r||preview10)return;
    unwrite10(r);
    if(!T.lock&&!T.overkill&&!T.sprint&&!T.range)return;
    const base=raw10(r);
    if(T.lock){
      for(const k of STATK)if(V[k]!=null&&k in r)r[k]=V[k];
      for(const k of Object.keys(custom))r[k]=custom[k];
    }
    if(T.sprint&&V.spd!=null)r.spd=V.spd;
    if(T.overkill)r.atk=1e6;
    if(T.range)scaleStatRange(r);
    const rec=original10.get(r);
    for(const k of Object.keys(r))if(!Object.is(r[k],base[k]))rec.written[k]=r[k];
  }
  function projection10(pr,lv){
    if(!calc10||!pr)return null;
    try{
      preview10=true;
      const clone=structuredClone(pr);
      clone.lv=lv;
      const snap=levels10.get(pr);
      if(snap)clone.ap={...snap.ap};
      return Reflect.apply(calc10,undefined,[clone,true]);
    }catch{return null;}finally{preview10=false;}
  }
  let vitals10=null;
  function vital10(p,k,n){
    const pr=getPR();
    if(!vitals10||vitals10.p!==p||vitals10.pr!==pr)vitals10={p,pr};
    const old=vitals10[k];
    const before=old?Math.max(0,old.before+(p[k]-old.after)):p[k];
    vitals10[k]={before,after:n};p[k]=n;
  }
  function restoreLevel10(pr){
    const snap=levels10.get(pr);
    if(!snap)return;
    if(pr.lv===snap.set){
      pr.lv=snap.lv;pr.xp=snap.xp+Math.max(0,pr.xp||0);pr.ap={...snap.ap};
    }
    levels10.delete(pr);
  }
  function camo10(){
    const p=getP(),pr=getPR();
    pending10=null;$('warn10').hidden=true;
    if(owner10)restoreLevel10(owner10);
    restoreLevel10(pr);
    for(const k of ['lock','sprint','overkill','god','mp','regen','revive','range','cd'])setT(k,false);
    for(const k in custom)delete custom[k];
    $('jhStatOn').checked=false;
    $('abilityR').value=$('durationX').value=1;live.duration=1;
    $('cv').value=$('ck').value='';
    if(p){
      unwrite10(p.stats);
      if(calc10&&pr){
        try{const fresh=Reflect.apply(calc10,undefined,[pr,true]);if(fresh?.maxHp)p.stats=fresh;}catch{}
      }
      if(vitals10?.p===p&&vitals10.pr===pr&&!p.dead){
        for(const k of ['hp','mp']){
          const record=vitals10[k];if(record)p[k]=Math.max(k==='hp'?1:0,record.before+(p[k]-record.after));
        }
      }
      p.hp=Math.min(p.hp,p.stats.maxHp);p.mp=Math.min(p.mp,p.stats.maxMp);
    }
    vitals10=null;for(const k of fields10){V[k]=null;field10(k).value='';}
    $('lv').value='';sync10();say('Stat overrides cleared. Gear and inventory kept.');
  }
  // ================= hooks =================
  const oApply = Function.prototype.apply, oCall = Function.prototype.call, oStr = JSON.stringify;
  const arrNames = ['forEach', 'filter', 'some', 'find', 'map', 'every', 'indexOf', 'push', 'unshift', 'splice', 'concat'];
  const oArr = {};
  let callHooked = false, arrHooked = false;
  let threeHooks = [];

  const live={use:null,probing:false,fx:null,gold:null,xp:1,duration:1,shots:0,kills:0,page:null,paid:0};
  const observed=new Map(),pending=new Map(),launched=new WeakSet(),chains=new Set();
  const alive=m=>isMob(m)&&m.st&&Number.isFinite(m.st.dotAcc)&&!m.dead&&m.hp>0&&!m.pv&&!m.arp&&!m.bp&&!m.fp&&!m.dawn;
  const signatures=new WeakMap();
  let dying=null;
  function kind(fn){
    if(signatures.has(fn))return signatures.get(fn);
    const src=Function.prototype.toString.call(fn);
    const k=src.includes('TC.dealt.get(m)')&&src.includes('src!==')?'damage':
      src.includes('function ivAdd(')&&src.includes('ivFullWarn')?'pickup':
      src.includes('function grAdd(')&&src.includes('g.bag.push')?'gear':
      src.includes('glwHas(sk)')&&src.includes('_rf.apply')?'fx':
      src.includes('const before=SAVE.gold;_ag(')?'gold':
      src.includes('tgIn(P.pos,2)')&&src.includes('_gx.call')?'xp':'';
    signatures.set(fn,k);return k;
  }
  function dispatch(fn,t,a){
    const first=a?.[0],second=a?.[1];
    if((live.probing||(!live.use&&first?.fx))&&Function.prototype.toString.call(fn).includes('SWG.skT=G.t')){
      live.use=fn;if(live.probing)return;
    }
    if(T.infbag&&typeof first==='string'&&Number.isSafeInteger(second)&&second>0&&kind(fn)==='pickup'){
      const d=getPR()?.iv;
      if(d?.bag?.length>=81){
        const start=category8({k:first})*27;
        let free=0;
        for(let i=start;i<start+27;i++)if(!d.bag[i])free+=64;
        if(second>free&&second<=1000000){
          pickup8(d,first,second);
          clearTimeout(live.bagSave);live.bagSave=setTimeout(saveGame,1500);
          return second;
        }
      }
    }
    if(T.infbag&&first?.gear&&second?.s&&kind(fn)==='gear')room8(first.iv?.bag);
    if(first&&typeof first==='object'){
      if(isMob(first)&&first.st&&Number.isFinite(first.st.dotAcc)){
        if(!first.dead)observed.set(first,performance.now());
        if(Number.isFinite(second)&&kind(fn)==='damage'&&alive(first)&&a[3]!=='tcEcho'&&a[3]!=='ally'){
          const hp=first.hp;live.damage=fn;const r=Reflect.apply(fn,t,a);
          if(alive(first)&&hp>first.hp&&damage9.length<2048)damage9.push({t:performance.now(),m:first,d:hp-first.hp});
          return r;
        }
        if(!dying&&typeof second==='string'&&typeof a[2]==='boolean'){
          dying=first;
          try{return Reflect.apply(fn,t,a);}finally{dying=null;try{if(first.dead&&(fun11.round||$('pop11').checked))defeat11(first);}catch{}}
        }
      }else if(typeof first.t==='string'&&Array.isArray(second?.fx)&&kind(fn)==='fx'){
        live.fx=fn;live.effects=(live.effects||0)+1;
        if(live.duration!==1||T.range){
          const args=Array.from(a);args[0]=scaled9(first);return Reflect.apply(fn,t,args);
        }
      }
    }else if(dying&&typeof first==='number'&&second&&typeof second.x==='number'){
      const k=kind(fn);
      if((k==='gold'&&live.gold!==null)||(k==='xp'&&live.xp!==1)){
        const args=Array.from(a);args[0]=k==='gold'?live.gold:first*live.xp;
        if(k==='gold')live.paid++;
        return Reflect.apply(fn,t,args);
      }
    }
    return Reflect.apply(fn,t,a==null?[]:a);
  }
  function tracked(){
    const now=performance.now(),out=new Set();
    for(const [m,time] of observed){
      if(m.dead||now-time>1200)observed.delete(m);else if(alive(m))out.add(m);
    }
    if(cap.M)for(const m of cap.M)if(alive(m)&&m.mesh?.parent)out.add(m);
    return Array.from(out);
  }
  function strike(m){
    if(!alive(m)||pending.has(m))return;
    const s=m.st,prior={burnT:s.burnT,burnDps:s.burnDps,dotAcc:s.dotAcc,stunT:s.stunT};
    const power=Math.max(1,m.maxHp,m.hp)*8;
    pending.set(m,{prior,power,time:performance.now()});
    s.stunT=Math.max(s.stunT||0,.24);s.burnT=Math.max(s.burnT||0,.16);
    s.burnDps=power;s.dotAcc=.5;
  }
  function settle(now,clear=false){
    for(const [m,h] of pending){
      if(m.dead){live.kills++;pending.delete(m);continue;}
      if(!clear&&now-h.time<300)continue;
      if(m.st?.burnDps===h.power)Object.assign(m.st,h.prior);
      pending.delete(m);
    }
  }
  function queueShot(pj){
    if(!T.chain||!isProj(pj)||!isMine(pj)||launched.has(pj))return;
    launched.add(pj);live.shots++;
    const limit=Math.max(1,Math.floor(num($('hops').value,12)));
    chains.add({pos:pj.pos.clone(),limit,seen:new Set(),next:0,expires:performance.now()+3000});
  }

  Function.prototype.apply = function (t, a) {
    const active=a?.[1]===true&&isPR(a[0])&&Function.prototype.toString.call(this).includes('PV.gb')&&Function.prototype.toString.call(this).includes('_cs.apply');
    const r = dispatch(this,t,a);
    if(active&&r?.maxHp&&!preview10){
      calc10=this;
      if(a[0]===getPR()&&(!owner10||owner10===a[0]))inject(r);
    }
    sniff(r, t, a);
    return r;
  };
  function hookCall() {
    if (callHooked) return; callHooked = true;
    Function.prototype.call = function (t, ...a) {
      const r = Reflect.apply(this, t, a);
      sniff(r, t, a);
      return r;
    };
  }
  function unhookCall() { if (!callHooked) return; callHooked = false; Function.prototype.call = oCall; }

  function lookAt(self, a) {
    const f = self && self.length ? self[0] : null;
    const x = a && a.length ? a[0] : null;
    const cand = x || f;
    if (!cap.M && ((f && isMob(f)) || (x && isMob(x)))) cap.M = self;
    if (!cap.PROJ && Array.isArray(self) && ((f && isProj(f)) || (cand && isProj(cand)))) cap.PROJ = self;
    if(!cap.PR&&isPR(f)&&self.length===1)cap.PR=f;
    if (f && isJob(f) && (!cap.JOBS || self.length>cap.JOBS.length)) cap.JOBS = self;
    if (!cap.REC && f && isRec(f)) cap.REC = self;
  }
  function hookArr() {
    if (arrHooked) return; arrHooked = true;
    for (const n of arrNames) {
      oArr[n] = Array.prototype[n];
      Array.prototype[n] = function (...a) {
        lookAt(this, a);
        if (T.chain && Array.isArray(this) && (n==='push'||n==='unshift'||n==='splice')) {
          try { for (let i=n==='splice'?2:0;i<a.length;i++) if(isProj(a[i])) {cap.PROJ=this;queueShot(a[i]);} } catch (_) {}
        }
        return Reflect.apply(oArr[n], this, a);
      };
    }
  }
  function restoreArr(n) { if (oArr[n] && Array.prototype[n] !== oArr[n]) Array.prototype[n] = oArr[n]; }
  function unhookArr() { if (!arrHooked) return; arrHooked = false; for (const n of arrNames) restoreArr(n); }

  JSON.stringify = function (v, ...r) {
    if (v && typeof v === 'object' && (!cap.SAVE||v===cap.SAVE||isSave(v)&&v.slots.includes(cap.PR)) && !Array.isArray(v)) {
      if (isSave(v)) cap.SAVE = v;
      else {
        let n = 0;
        for (const k in v) { if (++n > 12) break; try { if (isSave(v[k])) { cap.SAVE = v[k]; break; } } catch (e) {} }
      }
    }
    return Reflect.apply(oStr, JSON, [v, ...r]);
  };

  function hookThree() {
    if (typeof THREE === 'undefined' || !THREE.Object3D) return;
    const proto = THREE.Object3D.prototype;
    const oAdd = proto.add;
    proto.add = function () {
      if (this.isScene && (!cap.scene || this.children.length > cap.scene.children.length)) cap.scene = this;
      return Reflect.apply(oAdd, this, arguments);
    };
    threeHooks.push(() => { proto.add = oAdd; });
    if (THREE.Camera && THREE.Camera.prototype.updateMatrixWorld) {
      const cproto = THREE.Camera.prototype;
      const oUpd = cproto.updateMatrixWorld;
      cproto.updateMatrixWorld = function () {
        if (this.isPerspectiveCamera) cap.camera = this;
        return Reflect.apply(oUpd, this, arguments);
      };
      threeHooks.push(() => { cproto.updateMatrixWorld = oUpd; });
    }
  }
  function unhookThree() { for (const f of threeHooks) { try { f(); } catch (e) {} } threeHooks = []; }

  try { hookCall(); } catch (e) {}
  try { hookArr(); } catch (e) {}
  try { hookThree(); } catch (e) {}

  const poll = setInterval(() => {
    if (cap.P && !getP()) { cap.P = null; hookCall(); }
    if (getP()) unhookCall();
    if (!T.chain && cap.M && cap.PROJ) { restoreArr('push'); restoreArr('indexOf'); restoreArr('unshift'); restoreArr('splice'); restoreArr('concat'); }
    if (!T.chain && cap.M && cap.PROJ && cap.JOBS?.length>=17 && cap.REC) unhookArr();
    if(!live.use||!cap.JOBS||!getPR())link9();
    refreshListsIfNeeded();
    syncLists9();sync10();
    if(cap.SAVE)getPR();
    if (T.infbag) mergeInventory();
    if(T.infsk)setInfSkills(true);
  }, 400);

  // ================= basic actions =================
  function applyNow(fill) {
    const p = getP(); if (!p) return false;
    inject(p.stats); if (fill) { vital10(p,'hp',p.stats.maxHp);vital10(p,'mp',p.stats.maxMp); } return true;
  }
  function setNoCd(on) {
    const p = getP(); if (!p) return;
    if (on) {
      if (st.origCd == null) st.origCd = p.skillCd;
      p.skillCd = new Proxy({}, { get: () => 0, set: () => true, has: () => true, ownKeys: () => [],
        getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true, value: 0 }) });
    } else if (st.origCd != null) { p.skillCd = st.origCd; st.origCd = null; }
  }
  function saveGame() {
    try { if (typeof save === 'function') { save(); return; } } catch (e) {}
    try { const b = document.getElementById('saveBtn'); if (b&&b.dataset.s!=='auth') b.click(); } catch (e) {}
  }

  function gameSave() {
    try { if (typeof SAVE === 'object' && SAVE && typeof SAVE.gold === 'number') return SAVE; } catch (e) {}
    const s = getSave();
    return s && typeof s.gold === 'number' ? s : null;
  }

  // ================= synthetic game keys 1-9 =================
  function fireKey(type, i) {
    const e = new KeyboardEvent(type, {
      code: 'Digit' + i, key: String(i), keyCode: 48 + i, which: 48 + i, bubbles: true, cancelable: true
    });
    e.__cheatSynthetic = true;
    (document.querySelector('canvas') || document.body).dispatchEvent(e);
  }
  function checkedKeys() {
    return Array.from(panel.querySelectorAll('[data-k]')).filter(c => c.checked).map(c => Number(c.dataset.k));
  }
  function fireKeysNow() {
    for (const i of checkedKeys()) { fireKey('keydown', i); fireKey('keyup', i); }
  }
  async function pressSkillKeys() {
    const gap = Math.max(0, num($('tpKeyDelay').value, 30));
    const hold = Math.max(0, num($('tpHold').value, 20));
    const rounds = Math.max(1, Math.floor(num($('tpRounds').value, 1)));
    const keys = checkedKeys();
    for (let r = 0; r < rounds; r++) {
      for (const i of keys) {
        if (TP.stop) return;
        fireKey('keydown', i);
        if (hold) await wait(hold);
        fireKey('keyup', i);
        if (gap) await wait(gap);
      }
    }
  }

  // ================= hotkeys (numpad) =================
  const HOTKEY_ACTIONS = {
    none: '-',
    'skill:0': 'Press game key 1', 'skill:1': 'Press game key 2', 'skill:2': 'Press game key 3',
    'skill:3': 'Press game key 4', 'skill:4': 'Press game key 5', 'skill:5': 'Press game key 6',
    'skill:6': 'Press game key 7', 'skill:7': 'Press game key 8', 'skill:8': 'Press game key 9',
    formation: 'Ghost formation', keys: 'Press chosen keys', tpLook: 'Teleport to look', magic: 'Magic circle',
    jump: 'Jump hunt', clearGhosts: 'Clear ghosts', heal: 'Heal + refill', god: 'Toggle god', fly: 'Toggle fly', noclip: 'Toggle noclip',
    aura: 'Toggle aura', hp1: 'Toggle mobs 1-HP', freeze: 'Toggle freeze',
    allon: 'ALL ON', apply: 'Apply + fill', level: 'Set level', save: 'Save game'
  };
  const DEFAULT_HOTKEYS = { 1: 'tpLook', 2: 'magic', 3: 'formation', 4: 'jump', 5: 'heal', 6: 'god', 7: 'fly', 8: 'aura', 9: 'allon' };
  let HOTKEYS = { ...DEFAULT_HOTKEYS };
  try {
    const savedHK = JSON.parse(localStorage.getItem('__cheatHotkeys3'));
    if (savedHK && typeof savedHK === 'object') HOTKEYS = { ...DEFAULT_HOTKEYS, ...savedHK };
  } catch (e) {}
  function saveHotkeys() { try { localStorage.setItem('__cheatHotkeys3', JSON.stringify(HOTKEYS)); } catch (e) {} }

  function runHotkey(action) {
    if (!action || action === 'none') return;
    if (action.startsWith('skill:')) { const i = (Number(action.split(':')[1]) || 0) + 1; fireKey('keydown', i); fireKey('keyup', i); return; }
    if (action === 'formation') { ghostFormation().then(say); return; }
    if (action === 'keys') { pressSkillKeys(); return; }
    if (action === 'tpLook') { say(teleportToLook()); return; }
    if (action === 'magic') { magicCircle().then(say); return; }
    if (action === 'jump') { jumpHunt().then(say); return; }
    if (action === 'clearGhosts') { clearGhosts(); return; }
    if (action === 'heal') { applyNow(true); return; }
    if (action === 'god') { setT('god', !T.god); return; }
    if (action === 'fly') { setT('fly', !T.fly); return; }
    if (action === 'noclip') { setT('noclip', !T.noclip); return; }
    if (action === 'aura') { setT('aura', !T.aura); return; }
    if (action === 'hp1') { setT('hp1', !T.hp1); return; }
    if (action === 'freeze') { setT('freeze', !T.freeze); return; }
    if (action === 'allon') { $('allon').click(); return; }
    if (action === 'apply') { $('apply').click(); return; }
    if (action === 'level') { $('setlv').click(); return; }
    if (action === 'save') { saveGame(); }
  }

  const held = {};
  const HK = { KeyF: 'fly', KeyG: 'god', KeyN: 'noclip', KeyK: 'aura', KeyC: 'cd' };
  const kd = e => {
    if (e.__cheatSynthetic) return;

    held[e.code] = true;
    if (e.code === 'Insert' || e.code === 'F8' || (e.altKey && e.code === 'KeyH')) {
      if (e.repeat) return;
      e.preventDefault();
      togglePanel();
      return;
    }
    if(e.altKey&&e.code==='KeyJ'&&!e.repeat){e.preventDefault();$('burst11').click();return;}
    if (e.altKey && HK[e.code]) {
      e.preventDefault();
      setT(HK[e.code], !T[HK[e.code]]);
      return;
    }
    if (!e.repeat && /^Numpad[1-9]$/.test(e.code)) {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const action = HOTKEYS[Number(e.code.slice(6))];
      if (action && action !== 'none') { e.preventDefault(); runHotkey(action); }
      return;
    }
    if (T.air && e.code === 'Space' && !e.repeat) {
      const p = getP();
      if (p && !p.onGround && p.vel) p.vel.y = Math.max(p.vel.y, 9);
    }
  };
  const ku = e => { if (!e.__cheatSynthetic) held[e.code] = false; };
  addEventListener('keydown', kd); addEventListener('keyup', ku, { passive: true });

  // ================= world raycasting =================
  let rc = null, tmpO = null, tmpD = null, wmCache = [], wmT = 0;

  function worldMeshes() {
    const now = performance.now();
    if (now - wmT < 1500 && wmCache.length) return wmCache;
    wmT = now; wmCache = [];
    const sc = cap.scene;
    if (!sc || typeof THREE === 'undefined') return wmCache;
    sc.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.visible) return;
      if (o.userData && o.userData.__ghost) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.side === THREE.BackSide) return;
      const g = o.geometry;
      if (!g.boundingSphere) { try { g.computeBoundingSphere(); } catch (e) { return; } }
      if (g.boundingSphere && g.boundingSphere.radius >= 5) wmCache.push(o);
    });
    return wmCache;
  }

  function rayWorld(ox, oy, oz, dx, dy, dz, max) {
    if (typeof THREE === 'undefined' || !THREE.Raycaster) return null;
    const list = worldMeshes();
    if (!list.length) return null;
    if (!rc) { rc = new THREE.Raycaster(); tmpO = new THREE.Vector3(); tmpD = new THREE.Vector3(); }
    tmpO.set(ox, oy, oz);
    tmpD.set(dx, dy, dz).normalize();
    rc.set(tmpO, tmpD);
    rc.near = 0; rc.far = max;
    const hits = rc.intersectObjects(list, false);
    if (!hits.length) return null;
    const h = hits[0];
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    return { dist: h.distance, point: h.point, normal: n };
  }

  function groundAt(x, z, fromY) {
    const h = rayWorld(x, fromY + 1.7, z, 0, -1, 0, 14);
    return h ? h.point.y : null;
  }

  function blocked(cx, cy, cz, x, y, z) {
    const dx = x - cx, dy = y - cy, dz = z - cz;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.2) return false;
    return !!rayWorld(cx, cy + 1.2, cz, dx, dy, dz, d - 0.2);
  }

  function preparePoints(pts, cx, cy, cz) {
    const out = [];
    for (const pt of pts) {
      let y = cy;
      const gy = groundAt(pt.x, pt.z, cy);
      if (gy != null) {
        if (gy - cy > 2.2 || cy - gy > 6) continue;
        y = gy + 0.02;
      }
      if (blocked(cx, cy, cz, pt.x, y, pt.z)) continue;
      out.push({ x: pt.x, y: y, z: pt.z });
    }
    return out;
  }

  // ================= bullets =================
  function bulletsTick(dt) {
    const arr = cap.PROJ;
    if (!arr || !B.on) return;
    const look = Math.max(dt * 1.5, 0.03);
    for (let i = 0; i < arr.length; i++) {
      const pj = arr[i];
      if (!pj || !isMine(pj) || !pj.vel || !pj.pos) continue;
      if (!pj._cx) {
        pj._cx = 1; pj._b = 0;
        if (B.speed !== 1) pj.vel.multiplyScalar(B.speed);
        if (B.count > 1) {
          const Up = new pj.vel.constructor(0, 1, 0);
          for (let k = 1; k < B.count; k++) {
            const side = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
            const c = Object.assign(Object.create(Object.getPrototypeOf(pj)), pj);
            c.pos = pj.pos.clone();
            c.vel = pj.vel.clone().applyAxisAngle(Up, side * B.spread);
            if (pj.hit instanceof Set) c.hit = new Set();
            c.mesh=pj.mesh.clone();c.mesh.geometry=pj.mesh.geometry.clone();c.mesh.material=pj.mesh.material.clone();pj.mesh.parent?.add(c.mesh);c.fxh=null;c.glow=null;
            if (pj.g && pj.g.clone) { c.g = pj.g.clone(); if (pj.g.parent) pj.g.parent.add(c.g); }
            c._cx = 1; c._b = 0;
            arr.push(c);
          }
        }
      }
      if (!T.chain && B.bounce > 0 && pj._b < B.bounce) {
        const sp = pj.vel.length();
        if (sp > 0.01) {
          const h = rayWorld(pj.pos.x, pj.pos.y, pj.pos.z, pj.vel.x, pj.vel.y, pj.vel.z, sp * look + 0.15);
          if (h) {
            const n = h.normal, d = pj.vel.x * n.x + pj.vel.y * n.y + pj.vel.z * n.z;
            if (d < 0) {
              pj.vel.x -= 2 * d * n.x; pj.vel.y -= 2 * d * n.y; pj.vel.z -= 2 * d * n.z;
              pj.pos.x += n.x * 0.1; pj.pos.y += n.y * 0.1; pj.pos.z += n.z * 0.1;
              pj._b++;
              if (typeof pj.life === 'number') pj.life += 0.35;
            }
          }
        }
      }
    }
  }

  function rangeTick() {
    const arr = cap.PROJ;
    if (!arr || !arr.length) return;
    const k = rangeK();
    if (k === 1 && live.duration===1) return;
    for (let i = 0; i < arr.length; i++) {
      const pj = arr[i];
      if (!pj || pj._rg || !isMine(pj)) continue;
      pj._rg = 1;
      if (typeof pj.life === 'number') pj.life *= pj.h?.src==='skill'?live.duration:k;
      for (const key of RANGE_KEYS) if (typeof pj[key] === 'number') pj[key] *= k;
    }
  }

  // ================= ghosts =================
  const ghosts = [];

  function findPlayerAvatar(scene, p) {
    const skip = new Set();
    for (const m of getMobs()) if (m && m.mesh) skip.add(m.mesh);
    let best = null, bd = 1e9;
    const test = o => {
      if (!o || !o.position || o.isScene || o.isLight || o.isCamera) return;
      if (skip.has(o) || (o.userData && o.userData.__ghost)) return;
      const dx = o.position.x - p.pos.x, dz = o.position.z - p.pos.z, dy = o.position.y - p.pos.y;
      const d = Math.hypot(dx, dz) + Math.abs(dy) * 0.5;
      if (d > 0.8 || d >= bd) return;
      let meshes = 0;
      o.traverse(c => { if (c.isMesh) meshes++; });
      if (meshes < 4) return;
      bd = d; best = o;
    };
    for (const o of scene.children) {
      test(o);
      if (o && o.children) for (const c of o.children) test(c);
    }
    return best;
  }

  function makeFallbackGhost() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x8ad8ff, transparent: true, opacity: 0.35, depthWrite: false });
    const part = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      g.add(m);
    };
    part(0.5, 0.7, 0.3, 0, 1.05, 0);
    part(0.4, 0.4, 0.4, 0, 1.6, 0);
    part(0.2, 0.7, 0.25, -0.36, 1.05, 0);
    part(0.2, 0.7, 0.25, 0.36, 1.05, 0);
    part(0.22, 0.7, 0.25, -0.14, 0.35, 0);
    part(0.22, 0.7, 0.25, 0.14, 0.35, 0);
    return g;
  }

  function spawnGhost(x, y, z, yaw) {
    const scene = cap.scene, p = getP();
    if (!scene || !p || typeof THREE === 'undefined') return null;

    let obj = null, ownGeo = false;
    try {
      const src = findPlayerAvatar(scene, p);
      if (src) obj = src.clone(true);
    } catch (e) {}
    if (!obj) { obj = makeFallbackGhost(); ownGeo = true; }

    const mats = [];
    const tint = new THREE.Color(0x8ad8ff);
    obj.visible = true;
    obj.userData.__ghost = true;
    obj.traverse(o => {
      if (!o.isMesh && !o.isSprite) return;
      o.userData.noShadow = true;
      o.frustumCulled = false;
      o.visible = true;
      const fix = m => {
        const c = m.clone();
        c.transparent = true;
        c.depthWrite = false;
        if (c.color && c.color.lerp) c.color.lerp(tint, 0.55);
        mats.push(c);
        return c;
      };
      if (Array.isArray(o.material)) o.material = o.material.map(fix);
      else if (o.material) o.material = fix(o.material);
    });

    const life = Math.max(50, num($('tpGhostLife').value, 1200));
    const opacity = Math.max(0, num($('tpGhostOpacity').value, 0.35));
    const scale = Math.max(0.01, num($('tpGhostScale').value, 1));

    for (const m of mats) m.opacity = opacity;
    obj.position.set(x, y, z);
    obj.scale.multiplyScalar(scale);
    obj.rotation.y = (yaw == null ? p.yaw : yaw) + Math.PI;
    scene.add(obj);

    const gh = { obj, mats, ownGeo, life, maxLife: life, opacity, baseY: y, t: 0, seed: Math.random() * 10 };
    ghosts.push(gh);
    return gh;
  }

  function disposeGhost(g) {
    try {
      if (g.obj.parent) g.obj.parent.remove(g.obj);
      g.mats.forEach(m => m.dispose());
      if (g.ownGeo) g.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    } catch (e) {}
  }
  function updateGhosts(dt) {
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i];
      g.t += dt;
      g.life -= dt * 1000;
      const k = Math.max(0, Math.min(1, g.life / g.maxLife));
      g.obj.position.y = g.baseY + Math.sin(g.t * 6 + g.seed) * 0.06;
      for (const m of g.mats) m.opacity = g.opacity * Math.pow(k, 1.4);
      if (g.life <= 0) { disposeGhost(g); ghosts.splice(i, 1); }
    }
  }
  function clearGhosts() {
    for (const g of ghosts) disposeGhost(g);
    ghosts.length = 0;
  }

  // ================= main loop =================
  let raf = 0;
  function frame(now) {
    const dt = Math.min(0.1, ((now || performance.now()) - st.last) / 1000 || 0.016); st.last = now || performance.now();
    const p = getP(), M = getMobs();
    record9(p,now);
    if (p) {
      const s = p.stats;
      if(owner10!==getPR())sync10();
      if (T.lock||T.overkill||T.sprint||T.range||original10.has(s)) {
        inject(s);
        if (!st.filled && V.maxHp != null && s.maxHp === V.maxHp) { vital10(p,'hp',s.maxHp);vital10(p,'mp',s.maxMp); st.filled = true; }
      }
      if (p.dead && T.revive) { p.dead = false; p.hp = s.maxHp; const dl = document.getElementById('death'); if (dl) dl.hidden = true; }
      if (T.god) { vital10(p,'hp',s.maxHp);vital10(p,'mp',s.maxMp); }
      if (T.regen && p.hp < s.maxHp) vital10(p,'hp',Math.min(s.maxHp,p.hp+s.maxHp*.02));
      if (T.mp) vital10(p,'mp',s.maxMp);
      if (T.noKb && p.mxKbT) p.mxKbT = 0;

      const up = (held.Space ? 1 : 0) - ((held.ShiftLeft || held.ShiftRight) ? 1 : 0);
      if (T.noclip && !p.dead && !TP.busy) {
        const near = st.nc && Math.hypot(p.pos.x - st.nc.x, p.pos.y - st.nc.y, p.pos.z - st.nc.z) < 40;
        if (!near) st.nc = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
        const f = (held.KeyW ? 1 : 0) - (held.KeyS ? 1 : 0), r = (held.KeyD ? 1 : 0) - (held.KeyA ? 1 : 0), sp = V.flySpeed;
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
        st.nc.x += (fx * f + rx * r) * sp; st.nc.z += (fz * f + rz * r) * sp; st.nc.y += up * sp;
        p.pos.x = st.nc.x; p.pos.y = st.nc.y; p.pos.z = st.nc.z;
        if (p.vel) { p.vel.x = 0; p.vel.y = 0; p.vel.z = 0; }
        p.onGround = false;
      } else if (T.fly && !p.dead && !TP.busy) {
        if (st.flyY == null || Math.abs(p.pos.y - st.flyY) > 40) st.flyY = p.pos.y;
        st.flyY += up * V.flySpeed; p.pos.y = st.flyY;
        if (p.vel) p.vel.y = 0; p.onGround = false;
      }

      if (M.length && (T.hp1 || T.freeze || T.aura || T.magnet)) {
        const auraR = abilityR();
        for (let i = 0; i < M.length; i++) {
          const m = M[i];
          if (!m || m.dead || m.hp <= 0 || !m.pos) continue;
          const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, d = Math.hypot(dx, dz);
          if (T.aura && d <= auraR) {
            strike(m);
            continue;
          }
          if (T.hp1) m.hp = Math.min(m.hp, 0.01);
          if (T.freeze && m.st) m.st.stunT = Math.max(m.st.stunT || 0, 1);
          if (T.magnet && d > 3 && d < 60) { m.pos.x -= dx * 0.06; m.pos.z -= dz * 0.06; }
        }
      }
    }
    if (T.goldflow && st.last - st.gt > 1000) {
      st.gt = st.last;
      goldAdd(V.goldRate, true);
      if (++st.gSaves % 10 === 0) saveGame();
    }
    try { combatTick(performance.now()); } catch (err) { if (!st.combatError) console.warn('[combat]',err); st.combatError=true; }
    if (B.on) { try { bulletsTick(dt); } catch (e) {} }
    if (T.range||live.duration!==1) { try { rangeTick(); } catch (e) {} }
    if (T.clones) { try { clonesTick(dt); } catch (e) {} } else if (clones.length) clearClones();
    try { maybeAutoCombo(); } catch (e) {}
    try { updateGhosts(dt); } catch (e) {}
    try{tick11(p,M,now,dt);}catch(e){clear11();console.warn("Playground",e);say("Playground stopped: "+e.message);}
    status(p);
    raf = requestAnimationFrame(frame);
  }

  // ================= UI =================
  const TOG = [
    ['insta','Insta kill','Stun and kill every loaded monster'], ['chain','Chain shots','Each shot chains through walls to the nearest enemies'],
    ['lock', 'Force stats', 'Overrides stats on every recalc'], ['god', 'God mode', 'Alt+G'],
    ['revive', 'Auto-revive', 'Instantly un-dies you'], ['regen', 'Fast regen', '2% max HP per frame'],
    ['mp', 'Infinite MP', ''], ['cd', 'No cooldown', 'Alt+C'],
    ['overkill', 'Overkill ATK', 'ATK = 1,000,000'], ['hp1', 'Mobs 1-HP', 'Any hit kills, rewards kept'],
    ['freeze', 'Freeze mobs', 'Keeps enemies stunned'], ['aura', 'Vaporize aura', 'Alt+K, removes mobs in radius'],
    ['magnet', 'Mob magnet', 'Pulls enemies to you'], ['fly', 'Fly', 'Alt+F, Space up / Shift down'],
    ['noclip', 'Noclip', 'Alt+N, WASD + Space/Shift'], ['air', 'Air jump', 'Jump again in mid-air'],
    ['noKb', 'No knockback', ''], ['sprint', 'Speed boost', 'Uses the Speed value'], ['goldflow', 'Gold flow', 'Adds gold every second'],
    ['range', 'Range boost', 'Scales shots and range stats by Ability radius'], ['clones', 'Clones', 'Hunt and attack nearby enemies'],
    ['infbag', 'Infinite backpack', 'Press I for extra slots in each category'], ['infsk', 'Infinite skill bar', '[ and ] change jobs · number keys cast']
  ];
  const VF = [['maxHp', 'Max HP'], ['maxMp', 'Max MP'], ['atk', 'ATK'], ['def', 'DEF'], ['crit', 'Crit (1=100%)'], ['critDmg', 'Crit DMG (5=500%)'],
    ['spd', 'Speed (x)'], ['flySpeed', 'Fly speed'], ['goldRate', 'Gold/sec']];
  const MATS = ['stick', 'coal', 'ironore', 'iron', 'goldore', 'gold', 'crystal', 'star', 'slime', 'bone', 'string', 'hide', 'ice', 'magma', 'shard'];
  const JOB_FALLBACK = [
    ['sword', 'warrior'], ['guard', 'warrior'], ['berserker', 'warrior'], ['lancer', 'warrior'],
    ['mage', 'mage'], ['cleric', 'mage'], ['chrono', 'mage'],
    ['ranger', 'archer'], ['beast', 'archer'], ['bard', 'archer'],
    ['assassin', 'thief'], ['phantom', 'thief'], ['trapper', 'thief'],
    ['miner', 'crafter'], ['builder', 'crafter'], ['gunsmith', 'crafter'], ['coder', 'crafter']
  ];

  const style = document.createElement('style');
  style.textContent = `#cheatPanel{position:fixed;top:10px;right:10px;z-index:99999;width:250px;background:rgba(16,12,24,.93);color:#e8dcc0;border:1px solid #000;font:11px/1.3 system-ui;border-radius:6px;overflow:hidden;user-select:none;opacity:.62;transition:opacity .15s}
#cheatPanel:hover{opacity:1}#cheatPanel .hd{padding:4px 7px;background:#2a1a08;color:#ffd24a;font-weight:700;display:flex;gap:6px;align-items:center;cursor:move}
#cheatPanel .hd b{flex:1;font-size:11px}#cheatPanel .hd i{cursor:pointer;font-style:normal;padding:0 3px;color:#aaa}#cheatPanel .hd i:hover{color:#fff}
#cheatPanel .bd{padding:6px;display:grid;gap:5px;max-height:80vh;overflow:auto}#cheatPanel .s{font-size:10px;text-align:center}
#cheatPanel .m{font-size:10px;text-align:center;color:#ffd24a;min-height:12px}
#cheatPanel .t{display:grid;grid-template-columns:1fr 1fr;gap:3px;margin-top:4px}
#cheatPanel .c{display:flex;gap:4px;align-items:center;background:#241a30;padding:3px 5px;border-radius:4px;cursor:pointer;white-space:nowrap;overflow:hidden}
#cheatPanel .c input{accent-color:#ffd24a;margin:0}#cheatPanel .c:has(input:checked){background:#4a3a14;color:#ffd24a}
#cheatPanel details summary{cursor:pointer;color:#8a7aa0;font-size:10px;letter-spacing:1px}
#cheatPanel .f{display:grid;grid-template-columns:1fr 62px;gap:3px 6px;margin-top:4px;align-items:center}
#cheatPanel .f2{display:grid;grid-template-columns:1fr 1fr;gap:3px;margin-top:4px}
#cheatPanel input[type=number],#cheatPanel input[type=text]{width:100%;box-sizing:border-box;background:#0f0a18;border:1px solid #4a3a5a;color:#fff;padding:1px 4px;border-radius:3px;font-size:11px}
#cheatPanel select{width:100%;box-sizing:border-box;background:#0f0a18;border:1px solid #4a3a5a;color:#fff;padding:1px;border-radius:3px;font-size:11px;min-width:0}
#cheatPanel .g{display:grid;grid-template-columns:1fr 1fr;gap:3px;margin-top:4px}
#cheatPanel button{background:#ffd24a;border:1px solid #000;color:#2a1a08;font-weight:700;padding:3px;border-radius:4px;cursor:pointer;font-size:10px}`;
  document.head.appendChild(style);

  const togHtml = TOG.map(([id, n, tip]) =>
    `<label class="c" title="${tip}"><input type="checkbox" data-t="${id}" ${T[id] ? 'checked' : ''}><span>${n}</span></label>`).join('');
  const valHtml = VF.map(([k, n]) =>
    `<span>${n}</span><input type="number" step="any" data-v="${k}" value="${V[k]??''}">`).join('');
  const keyHtml = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i =>
    `<label class="c"><input type="checkbox" data-k="${i}" checked><span>Key ${i}</span></label>`).join('');

  const panel = document.createElement('div'); panel.id = 'cheatPanel';
  panel.innerHTML = `<div class="hd"><b>V11 · Auto</b><i id="remove7">Remove</i><i id="min" title="collapse">-</i><i id="hide" title="Hide all (Alt+H, F8 or Insert to show)">Hide · Alt+H</i></div>
  <div class="bd" id="bd"><div class="s" id="s">...</div><div class="m" id="msg"></div>
  <div class="g"><button id="camouflage">Camouflage</button><button id="grow10">Preview level stats</button></div>
  <div id="warn10" hidden style="background:#40232a;color:#ffdaba;padding:8px"><b>Review changes</b><div id="why10" style="white-space:pre-wrap"></div><div class="g"><button id="cancel10">Cancel</button><button id="yes10">Proceed</button></div></div>
  <details open id="fun11"><summary>PLAYGROUND</summary>
  <div class="g">
  <label class="c"><input type="checkbox" id="comet11">Comet trail</label>
  <label class="c"><input type="checkbox" id="orbit11">Crystal orbit</label>
  <label class="c"><input type="checkbox" id="radar11">Monster radar</label>
  <label class="c"><input type="checkbox" id="pop11">Victory sparks</label>
  </div>
  <div class="g"><select id="palette11" aria-label="Effect colors"><option value="aurora">Aurora</option><option value="ember">Solar flare</option><option value="candy">Cotton candy</option><option value="rainbow">Rainbow</option></select>
  <button id="burst11">Fireworks · Alt+J</button></div>
  <div class="g"><button id="hunt11">Start 60s hunt</button><button id="clear11">Playground off</button></div>
  <div id="score11" style="font:11px system-ui;color:#a9f3de;padding:4px">Chain defeats within 4s. Radar covers 40 blocks.</div></details>
  <div class="t">${togHtml}</div>
  <details open><summary>MONSTER REWARDS &amp; SHOTS</summary>
  <div class="f"><span>Gold per kill</span><input type="number" min="0" id="killGold" placeholder="Default">
  <span>XP multiplier ×</span><input type="number" id="killXP" min="0" step="any" value="1">
  <span>Hits per shot</span><input type="number" id="hops" min="1" value="12"></div>
  <button id="rewardSet">Apply rewards</button></details>
  <details><summary>GEAR LEVELS</summary><select style="width:100%" id="piece"><option>Scan equipped gear and bag</option></select>
  <div class="f"><span>New level</span><input type="number" id="pieceLv" min="0" value="1"></div>
  <div class="g"><button id="gearScan">Scan gear</button><button id="pieceSet">Set level</button></div></details>
  <details open><summary>VALUES</summary><small>Blank follows live stats. Estimated values use current gear and buffs. Level changes may autosave.</small><button id="apply10">Apply stats + level</button><div class="f">${valHtml}
  <span>Ability duration ×</span><input type="number" id="durationX" step="any" min="0.01" value="1">
  <span>Ability radius ×</span><input type="number" id="abilityR" value="1" min="0.1" step="any">
  <span>Level (any)</span><input type="number" step="any" id="lv" placeholder="any"><span><input type="text" id="ck" placeholder="stat key"></span><input type="number" step="any" id="cv" placeholder="any"></div>
  <div class="g"><button id="setlv">Set level</button><button id="cset">Set custom</button><button id="cclr">Clear customs</button><button id="reset">Reset values</button></div></details>
  <details><summary>MATERIALS / ITEMS</summary><div class="f2"><select id="matSel"></select><input type="number" id="matQty" value="64" step="any"></div>
  <div class="f2"><input type="text" id="matCustom" placeholder="or type a key, e.g. m:iron"><span></span></div>
  <div class="g"><button id="grant">Give</button><button id="matrefresh">Refresh lists</button></div></details>
  <details><summary>GEAR (recipe materials)</summary><div class="f2"><select id="gearSel"></select><input type="number" id="gearQty" value="1" step="any"></div>
  <div class="g"><button id="craft">Give materials</button><button id="gearHelp">How it works</button></div></details>
  <details><summary>JOB</summary><div class="f2"><select id="jobSel"></select><select id="tierSel"><option value="2">T2</option><option value="3">T3</option><option value="4">T4</option></select></div>
  <div class="t"><label class="c"><input type="checkbox" id="autoReload" checked><span>Reload after</span></label></div>
  <div class="g"><button id="switchJob">Switch job</button><button id="finishTrials">Finish trials</button></div></details>
  <details><summary>MULTI JOB</summary>
  <div style="margin-top:4px"><select id="multiSel" multiple size="7" style="width:100%;box-sizing:border-box"></select></div>
  <div class="g"><button id="multiGo">Combine jobs</button><button id="multiForget">Forget</button></div>
  <small style="font-size:10px;color:#8a7aa0">Ctrl or Shift-click several jobs. The first pick is the main job.</small></details>
  <details><summary>CLONES</summary>
  <div class="f">
    <span>Count (max 30)</span><input type="number" id="clCount" value="3" step="1">
    <span>Hunt range</span><input type="number" id="clRange" value="20" step="any">
    <span>Orbit radius</span><input type="number" id="clOrbit" value="3" step="any">
    <span>Move speed</span><input type="number" id="clSpeed" value="8" step="any">
    <span>Opacity</span><input type="number" id="clOpacity" value="0.5" step="any">
  </div>
  <div class="t">
    <label class="c"><input type="checkbox" id="clHunt" checked><span>Chase enemies</span></label>
    <label class="c"><input type="checkbox" id="clKill" checked><span>Kill</span></label>
    <label class="c"><input type="checkbox" id="clFreeze"><span>Freeze</span></label>
    <label class="c"><input type="checkbox" id="clPull"><span>Pull</span></label>
  </div>
  <div class="g"><button id="clApply">Apply</button><button id="clClear">Clear clones</button></div></details>
  <div class="g"><button id="relink9">Relink &amp; refresh</button><button id="unleash9">Unleash all skills</button></div><div id="burstInfo9"></div>
  <details open><summary>WORLD &amp; QUESTS</summary>
  <div class="g"><button id="world8">Unlock every world</button><button id="quest8">Finish quests</button></div>
  <div class="g"><button id="temple10">Unlock every temple</button><button id="templeQ10">Unlock temple quests</button></div>
  <button id="templeDone10">Finish temple quests</button><div id="templeInfo10">Access grants tools and keys. Quests starts five regional lines. Finish clears those lines and all trials.</div>
  <small>Changes shared progress. Unlock sets Lv 180 minimum, opens hidden routes and grants a dragon if missing. Both change shared progress. Quest skips omit XP and gold.</small></details>
  <details open><summary>INFINITE · SLOTS &amp; BACKPACK</summary>
  <div id="pageInfo">Enable Infinite skill bar</div>
  <div class="g"><button id="prevPage">[ Previous</button><button id="nextPage">Next ]</button></div>
  <div id="skillGrid" class="g"></div>
  <div id="bagInfo">Enable Infinite backpack</div>
  <select id="bagItem"></select><div class="f"><span>Swap with slot</span><input id="bagSlot" type="number" min="1" value="1"></div>
  <div class="g"><button id="bagList">List items</button><button id="bagSwap">Swap slots</button></div>
  <div class="f2"><select id="castSel"></select><button id="castGo">Cast skill</button></div>
  <div class="g"><button id="castRefresh">Refresh skills</button><button id="infHelp">How it works</button></div></details>
  <details><summary>BULLETS</summary><div class="f"><span>Bounces</span><input type="number" id="bBounce" value="3" step="any"><span>Speed x</span><input type="number" id="bSpeed" value="2" step="any"><span>Shots (any)</span><input type="number" id="bCount" value="1" step="any"><span>Deg between</span><input type="number" id="bDeg" value="8" step="any"></div>
  <div class="g"><button id="bApply">Apply</button><button id="bOff">Off</button><button id="bScan">Scan shots</button><button id="bRing">360 ring</button></div></details>
  <details><summary>JUMP HUNT</summary>
    <div class="f">
      <span>Loops</span><input type="number" id="jhLoops" value="10" step="1">
      <span>Jump height</span><input type="number" id="jhHeight" value="0" step="any">
      <span>Move speed x</span><input type="number" id="jhSpeed" value="1" step="any">
      <span>Delay ms</span><input type="number" id="jhDelay" value="0" step="any">
      <span>Jump stat key</span><input type="text" id="jhStat" placeholder="e.g. jump">
    </div>
    <div class="t">
      <label class="c"><input type="checkbox" id="jhForever"><span>Go forever</span></label>
      <label class="c"><input type="checkbox" id="jhInstant" checked><span>Instant</span></label>
      <label class="c"><input type="checkbox" id="jhKill" checked><span>Kill on land</span></label>
      <label class="c"><input type="checkbox" id="jhStatOn"><span>Height as stat</span></label>
    </div>
    <div class="g"><button id="jhStart">Start jump</button><button id="jhStop">Stop</button></div>
  </details>
  <details><summary>TELEPORT / MAGIC / GHOSTS</summary>
    <div class="f">
      <span>Look range</span><input type="number" id="tpRange" value="40" step="any">
      <span>Radius</span><input type="number" id="tpRadius" value="4" step="any">
      <span>Points</span><input type="number" id="tpCount" value="8" step="any">
      <span>Delay ms</span><input type="number" id="tpDelay" value="120" step="any">
      <span>Move speed x</span><input type="number" id="tpSpeed" value="1" step="any">
      <span>Height offset</span><input type="number" id="tpY" value="0" step="any">
      <span>Key gap ms</span><input type="number" id="tpKeyDelay" value="30" step="any">
      <span>Key hold ms</span><input type="number" id="tpHold" value="20" step="any">
      <span>Key rounds</span><input type="number" id="tpRounds" value="1" step="any">
      <span>Ghost life ms</span><input type="number" id="tpGhostLife" value="1200" step="any">
      <span>Ghost opacity</span><input type="number" id="tpGhostOpacity" value="0.35" step="any">
      <span>Ghost scale</span><input type="number" id="tpGhostScale" value="1" step="any">
      <span>Bursts</span><input type="number" id="tpBursts" value="1" step="any">
      <span>Burst gap ms</span><input type="number" id="tpBurstGap" value="250" step="any">
    </div>
    <div class="f2">
      <select id="tpPattern">
        <option value="circle">Circle</option><option value="double">Double ring</option>
        <option value="star">Star</option><option value="spiral">Spiral</option>
        <option value="square">Square</option><option value="cross">Cross</option>
        <option value="random">Random</option><option value="magic">Magic sigil</option>
      </select>
      <select id="tpOrder">
        <option value="forward">Forward</option><option value="reverse">Reverse</option>
        <option value="alternate">Alternate</option><option value="random">Random</option>
      </select>
      <select id="tpFace">
        <option value="outward">Face outward</option><option value="inward">Face inward</option><option value="same">Same as player</option>
      </select>
    </div>
    <div class="t">${keyHtml}</div>
    <div class="t">
      <label class="c"><input type="checkbox" id="tpKeys" checked><span>Press game keys</span></label>
      <label class="c"><input type="checkbox" id="tpGhost" checked><span>Spawn ghosts</span></label>
      <label class="c"><input type="checkbox" id="tpKill" checked><span>Kill mobs</span></label>
      <label class="c"><input type="checkbox" id="tpFreeze"><span>Freeze</span></label>
      <label class="c"><input type="checkbox" id="tpPull"><span>Pull</span></label>
      <label class="c"><input type="checkbox" id="tpHeal" checked><span>Heal</span></label>
      <label class="c"><input type="checkbox" id="tpGod"><span>God during</span></label>
      <label class="c"><input type="checkbox" id="tpRestore" checked><span>Return</span></label>
      <label class="c"><input type="checkbox" id="tpAll"><span>All cheats</span></label>
    </div>
    <div class="g"><button id="tpLook">Teleport to look</button><button id="tpCircle">Magic circle</button><button id="tpForm">Ghost formation</button><button id="tpStop">Stop</button><button id="tpKeysNow">Press keys now</button><button id="tpClear">Clear ghosts</button></div>
  </details>
  <details><summary>HOTKEYS (Numpad 1-9)</summary><div id="hkList" class="f2"></div>
  <div class="g"><button id="hkDefault">Defaults</button><button id="hkClear">Clear</button></div></details>
  <details><summary>ACTIONS</summary><div class="f2"><input type="number" id="goldAmt" value="100000" step="any"><button id="gold">Add gold</button></div>
  <div class="g"><button id="allon">ALL ON</button><button id="apply">Apply+Fill</button><button id="full">Heal</button><button id="up">Tele +30</button><button id="saveb">Save game</button><button id="dump">Dump</button><button id="recap">Re-capture</button></div></details></div>`;
  (document.body || document.documentElement).appendChild(panel);
  // Critical layout inline, so the panel is visible even if the injected
  // stylesheet is blocked (strict CSP) or stripped by the page.
  panel.style.cssText = 'position:fixed!important;z-index:2147483646!important;top:10px;right:10px;width:250px;max-height:96vh;overflow:auto;background:rgba(16,12,24,.95);color:#e8dcc0;border:1px solid #000;border-radius:6px;font:11px/1.3 system-ui,sans-serif;';

  // Always-visible badge: proves the script ran and re-opens the panel
  // (also resets its position if the panel was dragged off-screen).
  const badge = document.createElement('div');
  badge.id = 'cheatBadge';
  badge.textContent = 'CHEATS';
  badge.style.cssText = 'position:fixed!important;left:8px!important;bottom:8px!important;z-index:2147483647!important;padding:2px 6px;background:#ffd24a;color:#2a1a08;border:1px solid #000;border-radius:4px;font:700 10px/1.4 system-ui,sans-serif;cursor:pointer;user-select:none';
  function togglePanel() {
    const hidden = panel.style.display === 'none';
    panel.style.display = hidden ? '' : 'none';
    badge.style.display = hidden ? '' : 'none';
    if (hidden) {
      panel.style.top = '10px'; panel.style.right = '10px';
      panel.style.left = 'auto'; panel.style.bottom = 'auto';
    }
  };
  badge.onclick = togglePanel;
  (document.body || document.documentElement).appendChild(badge);

  const $ = id => panel.querySelector('#' + id);
  for(const event of ['pointerdown','mousedown','mouseup','click','wheel'])panel.addEventListener(event,e=>e.stopPropagation());
  panel.addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))e.stopPropagation();});
  const sEl = $('s'), mEl = $('msg');
  let msgTimer = 0;
  function say(text) {
    if (!text) return;
    mEl.textContent = String(text);
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { mEl.textContent = ''; }, 5000);
  }
  function status(p) {
    const flag = (ok, n) => n + (ok ? ':ok' : ':-');
    sEl.textContent = (p ? 'HP ' + Math.round(p.hp) + '/' + Math.round(p.stats.maxHp) + ' | ' : 'Walk to link player | ')
      + [flag(cap.M, 'mobs'), flag(cap.scene, 'scene'), flag(cap.PROJ, 'shots'), flag(cap.JOBS, 'jobs'), flag(getSave(), 'save')].join(' ')
      + ' | '+live.shots+' chains · '+live.kills+' kills · '+(!cap.JOBS?'open Character (角色)':(live.use||live.fx)?'skills ready':'press Relink')
      + ' | ghosts ' + ghosts.length + ' | clones ' + clones.length;
    sEl.style.color = p ? '#8be08a' : '#ffb070';
  }
  function setT(id, v) {
    if(id==='overkill'&&v&&!T.overkill){
      const el=panel.querySelector('[data-t="overkill"]');if(el)el.checked=false;
      ask10(['Overkill sets ATK to 1,000,000.'],()=>{T.overkill=true;if(el)el.checked=true;applyNow(false);});return;
    }
    T[id] = v;
    const el = panel.querySelector('[data-t="' + id + '"]');
    if (el) el.checked = v;
    if (id === 'chain') { chains.clear(); if (v) { unhookArr(); hookArr(); } }
    if (id === 'cd') setNoCd(v);
    if (id === 'fly') { const p = getP(); st.flyY = v && p ? p.pos.y : null; }
    if (id === 'noclip') st.nc = null;
    if (id === 'god' && v) applyNow(true);
    if (id === 'lock') st.filled = false;
    if (id === 'range') st.filled = false;
    if (id === 'infbag') setInfBag(v);
    if (id === 'infsk') { const m = setInfSkills(v); if (m) say(m); }
    if (id === 'clones') { if (v) readCloneOpts(); else clearClones(); }
  }
  panel.querySelectorAll('[data-t]').forEach(el => { el.onchange = () => {setT(el.dataset.t, el.checked);el.blur();}; });
  for(const k of ['goldRate','flySpeed']){
    const el=panel.querySelector('[data-v="'+k+'"]');el.onchange=()=>{if(Number.isFinite(el.valueAsNumber))V[k]=el.valueAsNumber;};
  }
  // Playground is session-only. Reuse one particle buffer for all bursts.
  const fun11={fx:null,hud:null,round:null,best:0,lastDraw:-Infinity,seen:new WeakSet(),watch:new Set()};
  const switches11=['comet11','orbit11','radar11','pop11'];
  function color11(c,i,t){
    const mode=$('palette11').value;
    const h=mode==='rainbow'?i*.161+t*.13:({aurora:.45,ember:.975,candy:.76}[mode]??.45)+(i%7)*.025;
    return c.setHSL(h%1,.96,.62);
  }
  function dispose11(){
    const f=fun11.fx;if(!f)return;
    f.root.parent?.remove(f.root);
    for(const x of f.resources)x.dispose();
    fun11.fx=null;
  }
  function setup11(){
    const A=window.THREE,scene=cap.scene;if(!A||!scene)return null;
    if(fun11.fx?.root.parent===scene)return fun11.fx;
    dispose11();
    const root=new A.Group(),geo=new A.BufferGeometry(),n=320;
    const xyz=new A.BufferAttribute(new Float32Array(n*3),3),rgb=new A.BufferAttribute(new Float32Array(n*3),3);
    geo.setAttribute('position',xyz);geo.setAttribute('color',rgb);geo.setDrawRange(0,0);
    const mat=new A.PointsMaterial({size:.15,vertexColors:true,transparent:true,depthWrite:false,blending:A.AdditiveBlending});
    const cloud=new A.Points(geo,mat);cloud.frustumCulled=false;root.add(cloud);
    const stone=new A.OctahedronGeometry(.145),resources=[geo,mat,stone],gems=[];
    for(let i=0;i<6;i++){
      const m=new A.MeshBasicMaterial({transparent:true,opacity:.87,depthWrite:false});
      const mesh=new A.Mesh(stone,m);mesh.scale.y=1.8;resources.push(m);gems.push(mesh);root.add(mesh);
    }
    scene.add(root);
    return fun11.fx={root,geo,xyz,rgb,gems,resources,particles:[],last:null,color:new A.Color(),owner:getPR()};
  }
  function spark11(f,o,x,y,z,life,gravity){
    if(f.particles.length>=320)f.particles.shift();
    f.particles.push({x:o.x,y:o.y,z:o.z,vx:x,vy:y,vz:z,life,age:0,gravity});
  }
  function fireworks11(pos,small=false){
    const f=setup11();if(!f||!pos)return say('Walk to link the scene and player first.');
    const n=small?22:92,v=small?2.3:5;
    for(let i=0;i<n;i++){
      const y=1-2*(i+.5)/n,a=i*2.39996,r=Math.sqrt(1-y*y),speed=v*(.58+Math.random()*.42);
      spark11(f,{x:pos.x,y:pos.y+(small?1:3.2),z:pos.z},Math.cos(a)*r*speed,y*speed+1.5,Math.sin(a)*r*speed,small?.65:1.45,small?3:5);
    }
  }
  function animate11(p,dt,t){
    const orbit=$('orbit11').checked,trail=$('comet11').checked;
    if(!orbit&&!trail&&!fun11.fx?.particles.length){dispose11();return;}
    const f=setup11();if(!f)return;
    if(f.owner!==getPR()){dispose11();return;}
    const o=p.pos;
    f.gems.forEach((m,i)=>{
      m.visible=orbit;if(!orbit)return;
      const a=t*1.8+i*Math.PI/3;
      m.position.set(o.x+1.35*Math.cos(a),o.y+1.15+.45*Math.sin(2*a+t),o.z+1.35*Math.sin(a));
      m.rotation.set(.24*Math.sin(a),a*2,.3*Math.cos(a));color11(m.material.color,i,t);
    });
    if(trail){
      const d=f.last?.distanceTo(o)??0;
      if(f.last&&d<5&&d>.055){
        const n=Math.min(16,Math.ceil(d/.1));
        for(let i=0;i<n;i++){
          const a=f.last.clone().lerp(o,i/n);a.y+=.18;
          spark11(f,a,(Math.random()-.5)*.4,.35+Math.random()*.4,(Math.random()-.5)*.4,.88,.35);
        }
      }
      if(!f.last||d>.055)f.last=o.clone();
    }else f.last=null;
    let j=0;
    for(const x of f.particles){
      x.age+=dt;if(x.age>=x.life)continue;
      x.vy-=x.gravity*dt;x.x+=x.vx*dt;x.y+=x.vy*dt;x.z+=x.vz*dt;
      f.xyz.setXYZ(j,x.x,x.y,x.z);
      const c=color11(f.color,j,t),fade=1-x.age/x.life;
      f.rgb.setXYZ(j,c.r*fade,c.g*fade,c.b*fade);f.particles[j++]=x;
    }
    f.particles.length=j;f.geo.setDrawRange(0,j);f.xyz.needsUpdate=f.rgb.needsUpdate=true;
  }
  function defeat11(m){
    if(!m?.dead||m.pv||m.arp||m.bp||m.fp||m.dawn||fun11.seen.has(m))return;
    fun11.seen.add(m);
    const h=fun11.round;
    if(h&&!h.paused&&h.owner===getPR()){
      h.count++;h.chain=h.left>=h.last-4?h.chain+1:1;h.last=h.left;h.peak=Math.max(h.peak,h.chain);
    }
    if($('pop11').checked&&m.pos)fireworks11(m.pos,true);
  }
  function end11(finished){
    const h=fun11.round;if(!h)return;
    if(finished)fun11.best=Math.max(fun11.best,h.count);
    $('score11').textContent=(finished?'Finished':'Stopped')+' · '+h.count+' defeats · '+h.peak+' streak · Best '+fun11.best;
    $('hunt11').textContent='Start 60s hunt';fun11.round=null;fun11.watch.clear();
  }
  function hud11(p,mobs,now){
    const h=fun11.round,radar=$('radar11').checked;
    if(!radar&&!h){fun11.hud?.remove();fun11.hud=null;return;}
    if(now-fun11.lastDraw<65)return;
    fun11.lastDraw=now;
    if(!fun11.hud){
      const c=fun11.hud=document.createElement('canvas');c.width=360;c.height=404;
      c.style.cssText='position:fixed;left:12px;top:23%;width:min(180px,32vw);pointer-events:none;z-index:2147483645';
      document.body.appendChild(c);
    }
    const c=fun11.hud,x=c.getContext('2d');x.setTransform(2,0,0,2,0,0);x.clearRect(0,0,180,202);
    const circle=(a,b,r,col,fill)=>{x.beginPath();x.arc(a,b,r,0,Math.PI*2);x.strokeStyle=x.fillStyle=col;fill?x.fill():x.stroke();};
    x.font='bold 12px system-ui';x.textAlign='center';
    if(radar){
      circle(90,81,74,'#09172de6',true);circle(90,81,74,'#85ebde');circle(90,81,37,'#395069');
      const co=Math.cos(p.yaw||0),si=Math.sin(p.yaw||0);let count=0;
      for(const m of mobs){
        if(!m.pos||m.dead)continue;
        const a=m.pos.x-p.pos.x,b=m.pos.z-p.pos.z;if(a*a+b*b>1600)continue;
        circle(90+(a*co-b*si)*1.72,81+(a*si+b*co)*1.72,3.2,'#ff9777',true);count++;
      }
      x.fillStyle='#72fff1';x.fillText('▲',90,85);x.fillText(count+' nearby',90,139);
    }
    if(h){
      const label=(h.paused?'Paused':Math.ceil(h.left)+'s')+' · '+h.count+' KOs · ×'+(h.left<h.last-4?0:h.chain);
      x.fillStyle='#10182aee';x.fillRect(1,162,178,30);x.fillStyle='#8cffe1';x.fillText(label,90,181);
      x.fillRect(1,192,178*h.left/60,3);$('score11').textContent=label+' · Best '+fun11.best;
    }
  }
  function tick11(p,mobs,now,dt){
    const h=fun11.round;
    if(!p||p.dead||h&&h.owner!==getPR()){end11(false);dispose11();fun11.hud?.remove();fun11.hud=null;return;}
    if(!h&&!fun11.fx&&!fun11.hud&&!switches11.some(k=>$(k).checked))return;
    const paused=paused9()||document.hidden;
    if(h){
      h.paused=paused;
      if(!paused)h.left-=Math.min(.5,Math.max(0,(now-h.at)/1000));
      h.at=now;if(h.left<=0)end11(true);
    }
    if(fun11.round||$('pop11').checked){
      for(const m of fun11.watch)if(m.dead)defeat11(m);
      fun11.watch=new Set(mobs);
    }else fun11.watch.clear();
    animate11(p,dt,now/1000);hud11(p,mobs,now);
  }
  function clear11(){
    end11(false);dispose11();fun11.hud?.remove();fun11.hud=null;fun11.watch.clear();
    for(const k of switches11)$(k).checked=false;
  }
  $('hunt11').onclick=()=>{
    if(fun11.round)return end11(false);
    if(!getP()||getP().dead)return say('Walk to link a living player first.');
    fun11.round={owner:getPR(),at:performance.now(),left:60,count:0,last:60,chain:0,peak:0,paused:paused9()};
    $('hunt11').textContent='Stop hunt';
  };
  $('burst11').onclick=()=>fireworks11(getP()?.pos);
  $('clear11').onclick=clear11;
  function trace(a,b) {
    if (!cap.scene || !window.THREE || !THREE.Line) return;
    try {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x,a.y,a.z),new THREE.Vector3(b.x,b.y||0,b.z)]);
      const mat = new THREE.LineBasicMaterial({color:0x74ecff,transparent:true,opacity:0.83,depthTest:false});
      const line = new THREE.Line(geo,mat);
      cap.scene.add(line);
      setTimeout(()=>{line.parent?.remove(line); geo.dispose(); mat.dispose();},85);
    } catch (_) {}
  }
  function combatTick(now){
    settle(now);
    if(!T.chain&&!T.insta){chains.clear();return;}
    const list=getMobs();
    if(T.chain){
      if(cap.PROJ)for(const p of cap.PROJ)queueShot(p);
      for(const c of chains){
        if(now>=c.expires){chains.delete(c);continue;}
        if(now<c.next)continue;
        let target=null,best=Infinity;
        for(const m of list){
          if(!alive(m)||pending.has(m)||c.seen.has(m))continue;
          const d=c.pos.distanceToSquared(m.pos);
          if(d<best){target=m;best=d;}
        }
        if(!target){if(c.seen.size)chains.delete(c);continue;}
        const end=target.pos.clone();end.y+=target.h*.5;
        trace(c.pos,end);c.pos=end;c.seen.add(target);strike(target);c.next=now+32;
        if(c.seen.size>=c.limit)chains.delete(c);
      }
    }else chains.clear();
    if(T.insta)for(const m of list)strike(m);
  }
  $('rewardSet').onclick=()=>{
    const g=$('killGold'),xp=$('killXP').valueAsNumber;
    if((g.value!==''&&(!Number.isSafeInteger(g.valueAsNumber)||g.valueAsNumber<0))||!Number.isFinite(xp)||xp<0)return say('Use nonnegative values.');
    live.gold=g.value===''?null:g.valueAsNumber;live.xp=xp;say('Monster rewards applied.');
  };
  let gearList=[];
  function readGear(){
    const sel=$('piece'),g=getPR()?.gear;sel.textContent='';gearList=[];
    if(!g?.bag?.length)return addOpt(sel,'','No gear owned yet');
    const names={w:'Weapon',o:'Offhand',h:'Head',c:'Chest',p:'Legs'};
    for(const it of g.bag)if(it&&it.u&&Number.isFinite(it.lv)){
      gearList.push(it);addOpt(sel,it.u,(g.eq?.[it.s]===it.u?'★ ':'')+(names[it.s]||it.s)+' · '+(it.b||it.u)+' · Lv '+it.lv+' · '+it.u);
    }
  }
  $('gearScan').onclick=readGear;
  $('pieceSet').onclick=()=>{
    const item=gearList.find(x=>x.u===$('piece').value),n=$('pieceLv').valueAsNumber;
    if(!item||!getPR()?.gear?.bag.includes(item)||!Number.isSafeInteger(n)||n<1)return say('Scan gear and enter a positive whole level.');
    item.lv=n;readGear();$('piece').value=item.u;say('Set Lv '+n+'. Reopen gear to refresh.');
  };
  function abilityR() { return Math.max(0.5, num($('abilityR').value, 1)); }
  function rangeK() { return T.range ? Math.max(0.1, abilityR() / RANGE_BASE) : 1; }

  function addOpt(parent, value, text) {
    const o = document.createElement('option');
    o.value = value; o.textContent = text; parent.appendChild(o);
  }

  // ----- inventory data -----
  function bagKeys() {
    const out = new Set();
    const PR = getPR();
    const d = PR && PR.iv;
    if (d) for (const arr of [d.bag, d.hot]) if (Array.isArray(arr)) for (const s of arr) if (s && typeof s.k === 'string') out.add(s.k);
    return Array.from(out);
  }
  function addItem(key, qty) {
    const PR = getPR();
    if (!PR) return 'Waiting for your profile. Take a hit or open a menu once.';
    const d = PR.iv;
    if (!d || !Array.isArray(d.bag)) return 'Open your bag once so it exists, then try again.';
    if(T.infbag)mergeInventory();
    qty = Math.trunc(qty);
    if (!qty) return 'Quantity is 0.';
    if(/^b[0-9]+$/.test(key)){d.bb??={};d.bb[key]=Math.max(0,(d.bb[key]||0)+qty);return 'Blocks: '+d.bb[key];}
    const MAXS = stackMax();
    if (qty < 0) {
      let need = -qty, removed = 0;
      for (const arr of [d.bag, d.hot]) {
        if (!Array.isArray(arr)) continue;
        for (let i = 0; i < arr.length && need > 0; i++) {
          const s = arr[i];
          if (s && s.k === key) { const t = Math.min(need, s.n); s.n -= t; need -= t; removed += t; if (s.n <= 0) arr[i] = null; }
        }
      }
      return 'Removed ' + removed + ' x ' + key + '.';
    }
    if(T.infbag&&qty>1000000)return 'Add up to 1,000,000 at a time.';
    if(T.infbag&&Number.isSafeInteger(qty)&&d.bag.length>=81){pickup8(d,key,qty);saveGame();return 'Added '+qty+' × '+key;}
    let left = qty;
    for (const arr of [d.bag, d.hot]) {
      if (!Array.isArray(arr)) continue;
      for (const s of arr) {
        if (left <= 0) break;
        if (s && s.k === key && s.n < MAXS && Object.keys(s).every(k=>k==='k'||k==='n')) { const t = Math.min(left, MAXS - s.n); s.n += t; left -= t; }
      }
    }
    const lo = key.charAt(0) === 'm' ? 27 : 54;
    const hi = key.charAt(0) === 'm' ? 54 : 81;
    for (let i = lo; i < hi && i < d.bag.length && left > 0; i++) {
      if (!d.bag[i]) { const t = Math.min(left, MAXS); d.bag[i] = { k: key, n: t }; left -= t; }
    }
    for (let i = 0; i < d.bag.length && left > 0; i++) {
      if (!d.bag[i]) { const t = Math.min(left, MAXS); d.bag[i] = { k: key, n: t }; left -= t; }
    }
    saveGame();
    return 'Added ' + (qty - left) + ' x ' + key + (left > 0 ? ' (bag full, ' + left + ' did not fit).' : '.');
  }

  function everyJob() {
    const base = (cap.JOBS && cap.JOBS.length)
      ? Array.prototype.map.call(cap.JOBS, j => ({ id: j.id, arch: j.arch, name:j.name, all: j.all }))
      : JOB_FALLBACK.map(j => ({ id: j[0], arch: j[1], all: null }));
    const seen = {};
    for (const j of base) seen[j.id] = j;
    for (const j of JOB_FALLBACK) if (!seen[j[0]]) base.push({ id: j[0], arch: j[1], all: null });
    return base;
  }
  const lengths8={cvq:5,mtq:3,csq:5,snq:5,vlq:5,dpq:3,sciq:5,ctq:7,wgq:3};
  function complete8(s,k){
    const q=s[k]??={};q.i=Math.max(q.i||0,lengths8[k]);q.on=0;q.fin=1;q.p??={};
    if(k==='csq')q.sg=1;
    if(k==='vlq')q.bc??=[];
    if(k==='dpq'){q.tab??={};for(let i=0;i<9;i++)q.tab[i]=1;Object.assign(q,{mask:1,key:1,boss:1,plan:1});}
    if(k==='sciq'){q.card=Math.max(2,q.card||0);q.met=1;}
    if(k==='ctq')s.anemo=1;
    if(k==='wgq')s.wing=1;
  }
  function trial8(p){
    const q=p.q;if(!q?.npc)return;
    const first={warrior:8,mage:10,archer:5,thief:6,crafter:8};
    const second={warrior:15,mage:15,archer:12,thief:10,crafter:5};
    const n=[first[q.npc],second[q.npc],25,1][q.adv];
    if(n){q.c=Math.max(q.c||0,n);q.done=true;}
  }
  const temples10=["antenna", "backup", "bit", "brave", "bridge", "buoy", "circuit", "echo", "energy", "frost", "geotemple", "icemirror", "igloo", "jwassassin", "jwbard", "jwbeast", "jwberserker", "jwbuilder", "jwchrono", "jwcleric", "jwcoder", "jwguard", "jwgunsmith", "jwlancer", "jwmage", "jwminer", "jwphantom", "jwranger", "jwsword", "jwtrapper", "light", "lnfire", "lnmaze", "lock", "logic", "magnet", "mggate", "mgwell", "mist", "obsbridge", "push", "rbcube", "rfdebug", "rffreezer", "rfgarden", "rfloop", "rfsort", "salt", "scrap", "skprism", "skscale", "skwind", "steamlift", "sunruin", "thermal", "windcave", "wreck"];
  function templesApply10(s,p,mode){
    const shr=s.shr??={};shr.found??={};shr.done??={};shr.best??={};
    s.tools??={};for(const key of 'magnet pole gate lens vine frost lava wire egate fan hose pen'.split(' '))s.tools[key]||=1;
    s.anemo=1;
    const sea=s.dpq??={i:0,on:0,fin:0};sea.tab??={};sea.key=1;sea.mask=1;
    const sci=s.sciq??={i:0,on:0,fin:0,p:{}};sci.card=Math.max(3,sci.card||0);sci.met=1;
    let added=0;
    for(const id of temples10){
      shr.found[id]=1;
      if(mode===2){
        if(id.startsWith('jw'))(p.jtPass??={})[id.slice(2)]=1;
        if(!shr.done[id]){shr.done[id]=1;if(!id.startsWith('jw'))added++;}
      }
    }
    if(added)shr.badges=(shr.badges||0)+added;
    if(mode===1){
      for(const k of ['dpq','sciq','vlq','csq','ctq']){
        const q=s[k]??={i:0,on:0,fin:0,p:{}};
        q.p??={};if(k==='vlq')q.bc??=[];
        if(!q.fin&&q.i<lengths8[k])q.on=1;
      }
    }
    if(mode===2){
      for(const key of ['dpq','sciq','vlq','csq','ctq'])complete8(s,key);
      if(p.gear)(p.gear.col??={})['qtitle:riftrooms']||=1;
      s.ward??=[];for(const id of ['h10','h_geoeng'])if(!s.ward.includes(id))s.ward.push(id);
    }
    const count=temples10.filter(id=>shr.done[id]).length;
    $('templeInfo10').textContent=temples10.length+' discovered · '+count+' cleared. Re-enter the area to refresh.';
  }
  for(const [i,id] of ['temple10','templeQ10','templeDone10'].entries())$(id).onclick=()=>{
    if(!gameSave())saveGame();
    const s=gameSave(),p=getPR();
    if(!p||!s?.slots?.includes(p))return say('Use Save in the game and retry.');
    templesApply10(s,p,i);saveGame();say(['Temples discovered.','Current temple quest stages activated.','Temple records cleared.'][i]);
  };
  function extra9(s,p,world){
    templesApply10(s,p,world?0:2);
    for(const key of ['gs','fs','cs','sn','vo','skr']){const room=p[key]??={};room.solved=true;}
    (p.cs).lev=[true,true];p.cs.mapA=p.cs.mapB=true;
    const sky=p.skc??={};sky.done??={};sky.g??={};sky.m??={};sky.chest??={};
    for(const id of ['dipper','scorpius','summer','pegasus','orion','winter'])sky.done[id]=1;
    (p.tg??={}).open=1;s.anemo=1;
    const r=s.rift??={};r.t??=[];for(let i=0;i<7;i++)r.t[i]=1;
    if(p.gear){
      const rv=p.gear.rv??={};rv.door??={};
      for(const id of ["gIce", "gLava", "fCrystal", "fStar", "dWafer", "dSteel", "sThunder", "sGale"])rv.door[id]=1;
    }
    const d=s.dv??={};
    Object.assign(d,{s:6,m:6,c:6,cityStep:6,lv:3,tab:[1,1,1],fr:[1,1,1],fo:[1,1,1,1]});
    d.own??={g:{c:'CC',w:'WW',h:'HH'},n:'小龍',at:Date.now()};
    for(const k of ['k1','k2','k3','cityKills'])d[k]=Math.max(10,d[k]||0);
    d.trialWins=[0,1,2].map(i=>Math.max(1,d.trialWins?.[i]||0));
    d.innerKills=[0,1,2].map(i=>Math.max(12,d.innerKills?.[i]||0));
    d.nestWins=Math.max(1,d.nestWins||0);
    const sanct=s.sanct??={};sanct.entered=1;
    if(!world){
      sanct.sixth=1;sanct.wins=Math.max(1,sanct.wins||0);
      const now=new Date(),day=[now.getFullYear(),now.getMonth()+1,now.getDate()].join('-');
      const daily=s.dly?.day===day?s.dly:(s.dly={day,got:{}});
      daily.kill=Math.max(daily.kill||0,100);daily.elite=Math.max(daily.elite||0,5);
      Object.assign(daily.got??={},{k20:1,k50:1,k100:1,e1:1,e5:1});
      unlockEverything(p);
    }
  }
  function progress8(world){
    if(!gameSave())saveGame();
    const s=gameSave(),p=getPR();
    if(!s||!p||!s.slots?.includes(p))return 'Use the game Save button once to link this character.';
    extra9(s,p,world);
    if(world){
      const zones='grass forest cave coast metro snow volcano deep sci sky rift dragon'.split(' ');
      s.zclear??={};s.stn??={};p.zv??={};
      for(const z of zones){s.zclear[z]||=true;s.stn[z]||=1;p.zv[z]||=1;}
      s.tools??={};for(const k of 'magnet pole gate vine lens frost lava wire egate'.split(' '))s.tools[k]||=1;
      const dv=s.dvg??={};dv.p??={};for(const z of zones.slice(0,7))dv.p[z]=1;
      for(const k of ['cvq','csq','wgq','dpq','sciq'])complete8(s,k);
      p.lv=Math.max(p.lv,180);
    }else{
      for(const k in lengths8)complete8(s,k);
      s.zclear??={};for(const k of ['deep','sci','sky','rift'])s.zclear[k]||=true;
      s.ward??=[];for(const h of ['h_miner','h_douli','h_snowguide','h_scieng'])if(!s.ward.includes(h))s.ward.push(h);
      if(p.gear){p.gear.col??={};p.gear.col['deeplamp:mtChief']||=1;}
      trial8(p);
      const extra=cap.JOBS?.find(j=>j.id===p.job)?.all.filter(a=>a.q4);
      if(p.adv>=4&&extra?.length){const q=p.t4x??={};for(const a of extra)q[a.id]=1;q.st=extra.length;q.n=0;q.on=0;}
    }
    saveGame();
    return world?'Travel progress set. Reopen the map. Teacher limits still apply.':'Local quest, shrine, dragon and daily progress set. Reopen quests. Turn in completed trials at the trainer.';
  }
  $('world8').onclick=()=>say(progress8(true));
  $('quest8').onclick=()=>say(progress8(false));
  function unlockEverything(PR) {
    const jobs = everyJob();
    PR.jtPass = PR.jtPass || {};
    for (const j of jobs) {
      PR.jtPass[j.id] = 1;
      PR.jtPass['t3' + j.id] = 1;
      PR.jtPass['t2' + j.id] = 1;
    }
    PR.jtPass.t4=1;trial8(PR);
    return jobs;
  }

  let listsKey = '';
  function syncLists9(){
    const pr=getPR(),bag=pr?.iv?.bag;
    const key=(pr?.gear?.bag||[]).map(x=>x.u+':'+x.lv).join('|');
    if(key!==live.gearKey){live.gearKey=key;const v=$('piece').value;readGear();if(gearList.some(x=>x.u===v))$('piece').value=v;}
    if(!bag)return;
    const bk=bag.map(x=>x&&(x.k||x.g)+':'+x.n).join('|');
    if(bk!==live.bagKey){live.bagKey=bk;const v=$('bagItem').value;listBag();if(v&&bag[v])$('bagItem').value=v;else $('bagItem').onchange?.();}
  }
  function refreshLists() {
    const keep9=['jobSel','gearSel','matSel'].map(k=>[k,$(k).value]);
    const ms = $('matSel'); ms.textContent = '';
    const og1 = document.createElement('optgroup'); og1.label = 'Materials';
    MATS.forEach(k => addOpt(og1, 'm:' + k, k));
    ms.appendChild(og1);
    for(const [key,name] of Object.entries({hp1:'Health',hp2:'Large health',mp1:'Mana',mp2:'Large mana',elx:'Elixir',pow:'Power',tp:'Return scroll'}))addOpt(ms,'i:'+key,name);
    for(const k of ['b5','b7','b14','b15','b40'])addOpt(ms,k,'Block '+k);
    const found = bagKeys().filter(k => !MATS.some(m => 'm:' + m === k));
    if (found.length) {
      const og2 = document.createElement('optgroup'); og2.label = 'In your bag';
      found.forEach(k => addOpt(og2, k, k));
      ms.appendChild(og2);
    }
    const gs = $('gearSel'); gs.textContent = '';
    const recipes = cap.REC ? Array.prototype.filter.call(cap.REC, r => r && r.gear) : [];
    if (recipes.length) recipes.forEach(r => addOpt(gs, r.id, r.name || r.id));
    else addOpt(gs, '', '(open your bag once to load recipes)');
    const js = $('jobSel'); js.textContent = '';
    everyJob().forEach(j => addOpt(js, j.id, (j.name || j.id) + ' (' + j.arch + ')'));
    const msel = $('multiSel');
    if (msel) {
      const picked = new Set(Array.from(msel.selectedOptions).map(o => o.value));
      msel.textContent = '';
      everyJob().forEach(j => addOpt(msel, j.id, (j.name || j.id) + ' (' + j.arch + ')'));
      Array.from(msel.options).forEach(o => { if (picked.has(o.value)) o.selected = true; });
    }
    refreshCastList();
    for(const [k,v] of keep9)if(v&&[...$(k).options].some(o=>o.value===v))$(k).value=v;
    listsKey = [cap.REC ? cap.REC.length : 0, cap.JOBS ? cap.JOBS.length : 0, found.length].join('|');
  }
  function refreshListsIfNeeded() {
    const found = bagKeys().filter(k => !MATS.some(m => 'm:' + m === k));
    const key = [cap.REC ? cap.REC.length : 0, cap.JOBS ? cap.JOBS.length : 0, found.length].join('|');
    if (key !== listsKey) refreshLists();
  }
  $('matrefresh').onclick = refreshLists;

  $('grant').onclick = () => {
    const customKey = $('matCustom').value.trim();
    const key = customKey || $('matSel').value;
    if (!key) return say('Pick or type an item key first.');
    say(addItem(key, num($('matQty').value, 1)));
  };

  $('craft').onclick = () => {
    const id = $('gearSel').value;
    const recipes = cap.REC ? Array.prototype.filter.call(cap.REC, r => r && r.id === id) : [];
    const r = recipes[0];
    if (!r) return say('Open your bag once so the recipe list loads.');
    const times = Math.max(1, Math.floor(num($('gearQty').value, 1)));
    const counts = {};
    r.g.forEach(row => { if (Array.isArray(row)) row.forEach(k => { if (k) counts[k] = (counts[k] || 0) + 1; }); });
    for (const k in counts) addItem(k, counts[k] * times);
    say('Gave the materials for ' + times + ' x ' + (r.name || r.id) + ': craft it in your bag.');
  };
  $('gearHelp').onclick = () => say('Adds exactly the materials one recipe needs, times your count. Craft it normally in the bag.');

  // ----- job -----
  function changeJob(id, tier) {
    const PR = getPR();
    if (!PR) return 'Waiting for your profile. Take a hit or open a menu once.';
    const jobs = unlockEverything(PR);
    let job = null;
    for (const j of jobs) if (j.id === id) { job = j; break; }
    if (!job) job = { id: id, arch: (JOB_FALLBACK.find(j => j[0] === id) || [null, 'warrior'])[1], all: null };

    PR.arch = job.arch;
    PR.job = id;
    PR.adv = Math.max(2, Math.min(4, Math.floor(tier) || 2));

    if (job.all) {
      const ids = job.all.filter(s => s && !s.passive && (s.tier || 1) <= PR.adv).slice(0, 4).map(s => s.id);
      const len = Math.max(Array.isArray(PR.sk) ? PR.sk.length : 0, 4);
      const next = [];
      for (let i = 0; i < len; i++) next.push(ids[i] || null);
      PR.sk = next;
    }

    saveGame();
    if ($('autoReload').checked) {
      setTimeout(() => { location.reload(); }, 1800);
      return 'Job set to ' + id + ' (T' + PR.adv + '). Reloading in 2s.';
    }
    return 'Job set to ' + id + ' (T' + PR.adv + '). Reload the page to apply it.';
  }
  $('switchJob').onclick = () => say(changeJob($('jobSel').value, Number($('tierSel').value)));

  function finishTrials() {
    const PR = getPR();
    if (!PR) return 'Waiting for your profile. Take a hit or open a menu once.';
    unlockEverything(PR);
    saveGame();
    return 'All job trials marked as passed.';
  }
  $('finishTrials').onclick = () => say(finishTrials());

  // ----- multi job -----
  $('multiGo').onclick = () => say(combineJobs());
  $('multiForget').onclick = () => say(forgetMulti());

  // ----- clones -----
  function readCloneOpts() {
    CL.count = Math.max(0, Math.min(30, Math.floor(num($('clCount').value, 3))));
    CL.range = Math.max(1, num($('clRange').value, 20));
    CL.orbit = Math.max(0.2, num($('clOrbit').value, 3));
    CL.speed = Math.max(0.1, num($('clSpeed').value, 8));
    CL.opacity = Math.max(0, Math.min(1, num($('clOpacity').value, 0.5)));
    CL.hunt = $('clHunt').checked;
    CL.kill = $('clKill').checked;
    CL.freeze = $('clFreeze').checked;
    CL.pull = $('clPull').checked;
  }
  $('clApply').onclick = () => {
    readCloneOpts();
    setCloneOpacity();
    say('Clones: ' + CL.count + (T.clones ? ' active.' : ' set. Turn on the Clones toggle.'));
  };
  $('clClear').onclick = () => { clearClones(); say('Clones cleared.'); };

  // ----- infinite -----
  $('castRefresh').onclick = () => { refreshCastList(); say('Skill list refreshed.'); };
  $('castGo').onclick = () => say(castSkill($('castSel').value));
  $('infHelp').onclick=()=>say('Close game menus before casting. Use [ ] for jobs. Press I to swap overflow items into the main grid.');
  
  // ----- gold -----
  function refreshGoldHud(after) {
    try { if (typeof updatePots === 'function') { updatePots(); return; } } catch (e) {}
    const el = document.getElementById('goldTxt');
    if (el) el.textContent = after.toLocaleString();
  }

  function goldAdd(amount, quiet) {
    amount = Math.trunc(amount);
    if (!amount) return 'Enter a non-zero amount.';
    const s = gameSave();
    if (!s) return 'Game save not found yet. Press the in-game Save once, then retry.';
    if (amount > 0 && typeof addGold === 'function') {
      try { addGold(amount); } catch (e) { s.gold += amount; refreshGoldHud(s.gold); }
    } else {
      s.gold += amount;
      refreshGoldHud(s.gold);
    }
    if (!quiet) saveGame();
    return 'Added ' + amount.toLocaleString() + ' gold. Total ' + s.gold.toLocaleString() + '.';
  }

  // ================= clones =================
  const clones = [];
  const CL = { count: 3, hunt: true, kill: true, freeze: false, pull: false, range: 20, orbit: 3, speed: 8, opacity: 0.5 };

  function makeCloneFigure(tintHex, opacity) {
    const scene = cap.scene, p = getP();
    if (!scene || !p || typeof THREE === 'undefined') return null;
    let obj = null, ownGeo = false;
    try {
      const src = findPlayerAvatar(scene, p);
      if (src) obj = src.clone(true);
    } catch (e) {}
    if (!obj) { obj = makeFallbackGhost(); ownGeo = true; }
    const mats = [];
    const tint = new THREE.Color(tintHex);
    obj.visible = true;
    obj.userData.__clone = true;
    obj.traverse(o => {
      if (!o.isMesh && !o.isSprite) return;
      o.userData.noShadow = true;
      o.frustumCulled = false;
      o.visible = true;
      const fix = m => {
        const c = m.clone();
        c.transparent = true;
        c.depthWrite = false;
        if (c.color && c.color.lerp) c.color.lerp(tint, 0.6);
        c.opacity = opacity;
        mats.push(c);
        return c;
      };
      if (Array.isArray(o.material)) o.material = o.material.map(fix);
      else if (o.material) o.material = fix(o.material);
    });
    return { obj: obj, mats: mats, ownGeo: ownGeo };
  }

  function spawnClone(i) {
    const p = getP();
    if (!p) return null;
    const fig = makeCloneFigure(0xc8a6ff, CL.opacity);
    if (!fig) return null;
    const a = (i / Math.max(1, CL.count)) * Math.PI * 2;
    fig.obj.position.set(p.pos.x + Math.cos(a) * CL.orbit, p.pos.y, p.pos.z + Math.sin(a) * CL.orbit);
    cap.scene.add(fig.obj);
    const c = { obj: fig.obj, mats: fig.mats, ownGeo: fig.ownGeo };
    clones.push(c);
    return c;
  }

  function disposeClone(c) {
    try {
      if (c.obj.parent) c.obj.parent.remove(c.obj);
      c.mats.forEach(m => m.dispose());
      if (c.ownGeo) c.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    } catch (e) {}
  }
  function clearClones() {
    for (const c of clones) disposeClone(c);
    clones.length = 0;
  }
  function setCloneOpacity() {
    for (const c of clones) for (const m of c.mats) m.opacity = CL.opacity;
  }

  function clonesTick(dt) {
    const p = getP();
    if (!p) return;
    const want = Math.max(0, Math.min(30, Math.floor(CL.count)));
    while (clones.length < want) { if (!spawnClone(clones.length)) break; }
    while (clones.length > want) { const c = clones.pop(); disposeClone(c); }
    const now = performance.now() / 1000;
    const R = abilityR();
    const M = getMobs();
    const prey = [];
    if (CL.hunt && M.length) {
      for (const m of M) {
        if (!m || m.dead || m.hp <= 0 || !m.pos) continue;
        const d = Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z);
        if (d <= CL.range) prey.push({ m: m, d: d });
      }
      prey.sort((a, b) => a.d - b.d);
    }
    for (let i = 0; i < clones.length; i++) {
      const c = clones[i];
      if (!c.obj) continue;
      let tx, ty, tz;
      const hit = prey.length ? prey[i % prey.length].m : null;
      if (hit && !hit.dead) { tx = hit.pos.x; ty = hit.pos.y; tz = hit.pos.z; }
      else {
        const a = now * 0.8 + (i / Math.max(1, clones.length)) * Math.PI * 2;
        tx = p.pos.x + Math.cos(a) * CL.orbit;
        ty = p.pos.y;
        tz = p.pos.z + Math.sin(a) * CL.orbit;
      }
      const dx = tx - c.obj.position.x, dy = ty - c.obj.position.y, dz = tz - c.obj.position.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > 0.01) {
        const step = Math.min(d, Math.max(0.5, CL.speed) * dt);
        c.obj.position.x += (dx / d) * step;
        c.obj.position.y += (dy / d) * step;
        c.obj.position.z += (dz / d) * step;
      }
      c.obj.rotation.y = Math.atan2(-dx, -dz);
      const cx = c.obj.position.x, cz = c.obj.position.z;
      if (CL.kill) mobKillAt(cx, cz, R);
      if (CL.freeze) mobFreezeAt(cx, cz, R);
      if (CL.pull) mobPullAt(cx, cz, R * 1.5);
    }
  }

  // ================= multi job =================
  const MULTI_KEY = '__cheatMultiJob';

  function readMultiStore() {
    try { const o = JSON.parse(localStorage.getItem(MULTI_KEY)); return Array.isArray(o) ? o : null; } catch (e) { return null; }
  }
  function writeMultiStore(ids) {
    try { if (ids && ids.length) localStorage.setItem(MULTI_KEY, JSON.stringify(ids)); else localStorage.removeItem(MULTI_KEY); } catch (e) {}
  }
  function jobSkills(job, adv) {
    if (!job || !Array.isArray(job.all)) return [];
    return job.all.filter(s => s && !s.passive && (s.tier || 1) <= adv).map(s => s.id);
  }
  function writeBar(PR, ids) {
    const bar = Array.isArray(ids) ? ids.slice(0, 9) : [];
    PR.sk = bar.slice();
    if (!PR.bar) PR.bar = { mode: 'f', sk: Array(18).fill(null), rm: [] };
    if (!Array.isArray(PR.bar.sk)) PR.bar.sk = Array(18).fill(null);
    while (PR.bar.sk.length < 18) PR.bar.sk.push(null);
    for (let i = 0; i < 9; i++) PR.bar.sk[i] = bar[i] || null;
  }
  function applyMulti(PR, ids) {
    const jobs = everyJob();
    const adv = Math.max(2, Math.min(4, Math.floor(PR.adv) || 2));
    const main = jobs.find(j => j.id === ids[0]) || null;
    if (main) { PR.job = main.id; PR.arch = main.arch; }
    const merged = [];
    for (const id of ids) {
      const j = jobs.find(x => x.id === id);
      for (const sid of jobSkills(j, adv)) if (merged.indexOf(sid) < 0) merged.push(sid);
    }
    if (!merged.length) return 0;
    writeBar(PR, merged);
    return merged.length;
  }
  function combineJobs() {
    const PR = getPR();
    if (!PR) return 'Waiting for your profile. Take a hit or open a menu once.';
    const sel = $('multiSel');
    const ids = sel ? Array.from(sel.selectedOptions).map(o => o.value) : [];
    if (ids.length < 2) return 'Ctrl/Shift-click at least two jobs, then combine.';
    unlockEverything(PR);
    const n = applyMulti(PR, ids);
    if (n) writeMultiStore(ids);
    saveGame();
    try { if (typeof renderHotbar === 'function') renderHotbar(); } catch (e) {}
    try { if (typeof buildSkillBar === 'function') buildSkillBar(); } catch (e) {}
    if (!n) return 'Job data is not loaded yet. Open your bag once, then try again.';
    return 'Combined ' + ids.length + ' jobs into ' + ids[0] + ' with ' + n + ' skills.';
  }
  function forgetMulti() {
    writeMultiStore(null);
    return 'Job combo forgotten. Reload to get the plain job back.';
  }
  function maybeAutoCombo() {
    if (st.combo) return;
    const PR = getPR();
    if (!PR) return;
    st.combo = true;
    const ids = readMultiStore();
    if (!ids || !ids.length) return;
    if (applyMulti(PR, ids)) say('Job combo re-applied: ' + ids.join(' + ') + '.');
  }

  // ================= infinite bag / skills =================
  let pages=[],skillPage=0,catalog='';
  function allGameSkills(){
    const result=new Map();
    for(const job of cap.JOBS||[])for(const s of job?.all||[])if(s?.id&&playable(s))result.set(s.id,s);
    return [...result.values()];
  }
  function learnedSkills(){return allGameSkills();}
  const keys8='1234567890-=';
  const bar8=document.createElement('div');
  bar8.id='v8JobBar';
  style.textContent+=' #hotbar.v8hidden{display:none!important} #v8JobBar{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;width:min(76vw,850px);gap:3px;background:#101c2ff2;color:white;padding:5px;border-radius:9px;pointer-events:auto;font:bold 12px system-ui;max-height:30vh;overflow:auto} #v8JobBar button,#v8Extra button{font:600 12px system-ui;cursor:pointer;color:white;background:#244574;border:1px solid #80b7dd;border-radius:5px;padding:5px} #v8JobBar button:disabled{opacity:.6;cursor:default} #v8JobBar button:hover{background:#146367}';
  for(const t of ['pointerdown','mousedown','mouseup','click'])bar8.addEventListener(t,e=>e.stopPropagation());
  function button8(el,label,fn){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;b.disabled=!fn;el.append(b);return b;
  }
  const playable=s=>s&&!s.passive&&Array.isArray(s.fx)&&s.pool!=='el';
  function syncBar8(){
    const native=document.getElementById('hotbar');
    const combat=T.infsk&&getPR()?.bar?.mode!=='b';
    native?.classList.toggle('v8hidden',combat);
    bar8.style.display=combat?'flex':'none';
  }
  function showPage(i){
    if(!pages.length)return;
    skillPage=(i+pages.length)%pages.length;
    const job=pages[skillPage],grid=$('skillGrid'),native=document.getElementById('hotbar');
    live.page=job.all.filter(playable);
    const label=(skillPage+1)+'/'+pages.length+' · '+(job.name||job.id);
    $('pageInfo').textContent=label+((live.use||live.fx)?' · [ / ]':' · Press Relink');
    grid.replaceChildren();bar8.replaceChildren();
    button8(bar8,'[ ‹',()=>showPage(skillPage-1));bar8.append(label);button8(bar8,'› ]',()=>showPage(skillPage+1));
    for(const s of [...live.page,...job.all.filter(s=>s&&!playable(s))]){
      const n=live.page.indexOf(s),name=s.name||s.id;
      const fn=n<0?null:()=>say(castSkill(s.id));
      for(const el of [grid,bar8]){
        const b=button8(el,(n<0?(s.pool==='el'?'Element':'Passive'):keys8[n]||'•')+' '+name,fn);
        b.title=name+' · '+(s.mp||0)+' MP · '+(s.cd||0)+'s';
        if(fn)b.dataset.skill=s.id;
      }
    }
    if(native){native.after(bar8);syncBar8();}
  }
  function setInfSkills(on){
    T.infsk=on;
    if(on&&(!live.use||!cap.JOBS))link9();
    if(!on){live.page=null;pages=[];catalog='';$('skillGrid').replaceChildren();$('pageInfo').textContent='Original keys';bar8.remove();document.getElementById('hotbar')?.classList.remove('v8hidden');return '';}
    const jobs=(cap.JOBS||[]).filter(j=>j?.all?.length);
    if(!jobs.length)return $('pageInfo').textContent='Open Tab → Character (角色) to load skills.';
    const key=jobs.map(j=>j.id+':'+j.all.length).join('|')+!!(live.fx||live.use);
    if(key!==catalog||!bar8.isConnected){
      const id=pages[skillPage]?.id||getPR()?.job;
      catalog=key;pages=jobs;showPage(Math.max(0,pages.findIndex(j=>j.id===id)));refreshCastList();
      return $('pageInfo').textContent;
    }
    syncBar8();
    for(const b of bar8.querySelectorAll('[data-skill]'))b.disabled=!!(!T.cd&&getP()?.skillCd?.[b.dataset.skill]>0);
    return '';
  }
  function link9(force=false){
    const tab=t=>document.querySelector('#tabs [data-tab="'+t+'"]');
    if(!document.getElementById('hotbar')||(!force&&live.nextLink>performance.now()))return;
    live.nextLink=performance.now()+2000;
    if(!cap.JOBS?.length||!getPR()||force){
      const old=document.querySelector('#tabs .on')?.dataset.tab;
      if(document.getElementById('menu')?.hidden||force){
        tab('roster')?.click();
        if(!cap.JOBS?.length)tab('codex')?.click();
        if(old&&old!=='gm')tab(old)?.click();
      }
    }
    const pr=getPR();
    if(pr&&!pr.iv)tab('bag')?.click();
    if(!live.use&&pr?.bar?.mode!=='b'){
      const b=document.querySelector('#hotbar .slot[data-skid]');
      const slots=pr?.bar?.sk;
      const item=document.querySelector('#hotbar .slot.it');
      const index=[...document.querySelectorAll('#hotbar .slot:not(.hbUlt)')].indexOf(item);
      const fallback=cap.JOBS?.[0]?.all?.find(playable);
      if(!b&&!(slots&&item&&index>=0&&fallback))return;
      const old=slots?.[index],find=Array.prototype.find;
      try{
        live.probing=true;
        if(!b){
          slots[index]=fallback.id;
          Array.prototype.find=function(cb,...rest){
            if(typeof cb==='function'&&Function.prototype.toString.call(cb)==='s=>s.id===id'&&cb(fallback))return fallback;
            return Reflect.apply(find,this,[cb,...rest]);
          };
        }
        (b||item).dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true}));
      }finally{
        if(!b){slots[index]=old;Array.prototype.find=find;}
        live.probing=false;
      }
    }
  }
  function scaled9(f){
    if(!f||typeof f!=='object'||(!T.range&&live.duration===1))return f;
    const out={...f};
    for(const k of ['dur','duration','life','ttl','time','linger','stunDur','buffDur','dotDur','slowDur','freezeDur','rootDur','burnDur','shieldDur'])
      if(Number.isFinite(f[k])&&f[k]>0)out[k]=f[k]*live.duration;
    if(T.range)for(const k of ['r','radius','aoe','range','reach','distance','dist','width','len','length','fwd','blastR','hitR','castRange','seekR','chainR','pullR','healR','atkRange'])
      if(Number.isFinite(f[k])&&f[k]>0)out[k]=f[k]*rangeK();
    if(f.st&&typeof f.st==='object'){
      out.st={...f.st};
      for(const k of ['stun','freeze','burn','brk','slow','root','chill','poison','bleed','silence','shock','bind','blind','weak','sleep','dur'])
        if(Number.isFinite(f.st[k])&&f.st[k]>0)out.st[k]*=live.duration;
    }
    if(Array.isArray(f.fx))out.fx=f.fx.map(scaled9);
    return out;
  }
  const paused9=()=>!!document.querySelector('#zsCard:not([hidden]),#lookUI:not([hidden]),#q3d,#menu:not([hidden]),#dlg:not([hidden]),#gateOv:not([hidden])');
  const snapshots9=[],damage9=[];
  function record9(p,now){
    const prev=snapshots9.at(-1);
    if(!p||p.dead||!p.pos?.clone||paused9()||prev&&(prev.owner!==getPR()||prev.p!==p||prev.pos.distanceTo(p.pos)>35||now-prev.t>750)){
      snapshots9.length=damage9.length=0;return;
    }
    if(prev&&now-prev.t<90)return;
    snapshots9.push({p,owner:getPR(),t:now,pos:p.pos.clone(),hp:p.hp,yaw:p.yaw});
    while(snapshots9.length>1&&now-snapshots9[1].t>3000)snapshots9.shift();
    while(damage9.length&&now-damage9[0].t>3000)damage9.shift();
  }
  function rewind9(p,s,burst){
    const prev=snapshots9[0];
    if(!prev||prev.p!==p||prev.owner!==getPR()||performance.now()-prev.t<200)return 'Unconfirmed · building Rewind history';
    const origin=p.pos.clone();
    p.pos.copy(prev.pos);p.vel?.set(0,0,0);p.dashT=0;p.dashH=null;p.yaw=prev.yaw;
    p.hp=Math.max(p.hp,Math.min(prev.hp,p.stats.maxHp));
    if(!burst&&!T.mp)p.mp-=s.mp||0;
    if(!burst&&!T.cd)p.skillCd[s.id]=s.cd||0;
    snapshots9.length=0;
    const echo=new Map();
    for(const h of damage9.splice(0))if(alive(h.m)&&performance.now()-h.t<=3000)echo.set(h.m,(echo.get(h.m)||0)+h.d);
    for(const [m,d] of echo)if(alive(m)&&live.damage)Reflect.apply(live.damage,undefined,[m,d*.5,false,'tcEcho','ice']);
    trace(origin,p.pos.clone(),0x74ecff,450);
    return 'Cast '+s.name;
  }
  function castSkill(id,burst=false){
    if(paused9())return 'Close the game menu or story prompt first.';
    const s=live.page?.find(s=>s.id===id)||allGameSkills().find(s=>s.id===id),p=getP();
    if(!s||!getPR())return 'Waiting for your character. Open Character and press Relink.';
    if(p?.dead)return 'Revive first.';
    if(!live.use&&!live.fx)link9(true);
    if(!live.use&&!live.fx)return 'Switch to combat with X and press Relink.';
    if(!burst&&!T.cd&&p?.skillCd?.[id]>0)return 'Cooling down.';
    if(!burst&&!T.mp&&p&&p.mp<(s.mp||0))return 'Not enough MP.';
    try{
      if(id==='tc2'&&p&&(getPR().job!=='chrono'||getPR().adv<2))return rewind9(p,s,burst);
      if(live.use){
        const pr=getPR(),copy={...s,q4:0,gx:true,tier:Math.min(s.tier||0,pr.adv||0),mp:burst||T.mp?0:s.mp||0,cd:s.cd||0};
        if((burst||T.cd)&&p?.skillCd)p.skillCd[id]=0;
        if(document.getElementById('menu')?.hidden===false||document.getElementById('dlg')?.hidden===false)return 'Close the game menu first.';
        const before=live.effects||0;
        Reflect.apply(live.use,undefined,[copy]);
        if((live.effects||0)===before&&!(p?.skillCd?.[id]>0)&&(!T.cd||s.fx?.length))return 'Unconfirmed · '+s.name;
        if((burst||T.cd)&&p?.skillCd)p.skillCd[id]=0;
      }else{
        if(!p)return 'Walk to link the player.';
        for(const f of s.fx)Reflect.apply(live.fx,undefined,[scaled9(f),s,Math.max(1,Math.min(s.max||99,getPR()?.sp?.[id]||1))]);
        if(!burst&&!T.mp)p.mp-=s.mp||0;if(!burst&&!T.cd&&p.skillCd)p.skillCd[id]=s.cd||0;
      }
      return 'Cast '+(s.name||id);
    }catch(e){return 'Unavailable: '+e.message;}
  }
  let burstTimer=0;
  function stopBurst(){clearInterval(burstTimer);burstTimer=0;$('unleash9').textContent='Unleash all skills';}
  $('unleash9').onclick=()=>{
    if(burstTimer){stopBurst();$('burstInfo9').textContent='Stopped.';return say('Stopped.');}
    link9(true);
    const queue=allGameSkills().filter(playable);
    if(!queue.length||(!live.use&&!live.fx))return say('Waiting for the combat bar. Press Relink.');
    if(document.getElementById('menu')?.hidden===false)return say('Close the game menu first.');
    $('burstInfo9').textContent='Casting in sequence. Close game prompts to resume.';let i=0,retry=0;const owner=getPR(),total=queue.length,skipped=[];
    $('unleash9').textContent='Stop · 0/'+queue.length;burstTimer=setInterval(()=>{
      if(owner!==getPR()||getP()?.dead){stopBurst();$('burstInfo9').textContent='Stopped on character change or death.';return;}
      if(paused9()){ $('unleash9').textContent='Stop · paused '+i+'/'+queue.length;return;}
      const msg=castSkill(queue[i].id,true);
      if(msg.startsWith('Unconfirmed')&&retry++<24)return;
      if(!msg.startsWith('Cast ')){
        if(i<total)queue.push(queue[i]);
        else skipped.push((queue[i].name||queue[i].id)+' ('+msg+')');
      }
      i++;retry=0;
      $('unleash9').textContent='Stop · '+i+'/'+queue.length;
      if(i===queue.length){stopBurst();const result=(total-skipped.length)+'/'+total+' active skills confirmed'+(skipped.length?' · '+skipped.join(', '):'');$('burstInfo9').textContent=result;say(result);}
    },105);
  };
  $('relink9').onclick=()=>{link9(true);refreshLists();readGear();listBag();if(T.infsk)setInfSkills(true);say('Jobs '+(cap.JOBS?.length||0)+' · '+(live.use||live.fx?'skills linked':'waiting for combat')+' · '+(getPR()?.iv?'bag linked':'open bag'));};
  function digit(e){
    if(!T.infsk||!live.page||e.altKey||e.ctrlKey||e.metaKey||e.target?.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName))return;
    const dir=e.code==='BracketRight'||e.key===']'?1:e.code==='BracketLeft'||e.key==='['?-1:0;
    const i=['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal'].indexOf(e.code);
    if(!dir&&(i<0||getPR()?.bar?.mode==='b'||!document.getElementById('menu')?.hidden))return;
    e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;
    if(dir)showPage(skillPage+dir);else if(live.page[i])say(castSkill(live.page[i].id));
  }
  addEventListener('keydown',digit,true);
  $('prevPage').onclick=()=>showPage(skillPage-1);
  $('nextPage').onclick=()=>showPage(skillPage+1);
  $('durationX').oninput=()=>{const n=$('durationX').valueAsNumber;live.duration=Number.isFinite(n)&&n>0?n:1;};
  $('abilityR').oninput=()=>setT('range',true);
  const stackMax=()=>64;
  const category8=s=>s.g||s.gi?0:s.k?.startsWith('m:')?1:2;
  function slot8(bag,p,extra=false){
    for(let base=extra?81:0;;base+=81){
      const lo=base+27*p;
      for(let i=lo;i<lo+27;i++)if(!bag[i]){
        while(bag.length<=i)bag.push(...Array(81).fill(null));
        return i;
      }
    }
  }
  function pickup8(d,k,n){
    const p=category8({k});
    for(const arr of [d.hot||[],d.bag])for(const s of arr){
      if(s?.k!==k||s.n>=64||Object.keys(s).length!==2)continue;
      const m=Math.min(n,64-s.n);s.n+=m;n-=m;if(!n)return;
    }
    while(n>0){const m=Math.min(n,64);d.bag[slot8(d.bag,p)]={k,n:m};n-=m;}
  }
  function room8(bag){
    if(!bag?.length||bag.length<81)return;
    if(bag.slice(0,27).every(Boolean)){
      const i=slot8(bag,0,true);bag[i]=bag[26];bag[26]=null;
    }
  }
  let bagKey='',extra8=null;
  function mergeInventory(){
    const bag=getPR()?.iv?.bag;if(!Array.isArray(bag)||bag.length<81)return;
    const root=document.getElementById('tab-bag'),grid=root?.querySelector('.ivBag');
    const p=Number(root?.querySelector('[data-bgp].on')?.dataset.bgp??0);
    const items=[];let used=0;
    bag.forEach((s,i)=>{if(s){used++;if(i>=81&&category8(s)===p)items.push([s,i]);}});
    $('bagInfo').textContent=used+' occupied · expands automatically. Press I to see overflow.';
    if(!grid)return;
    const count=root.querySelector('.bgCnt');
    if(count){const txt=bag.filter(x=>x&&category8(x)===p).length+' / ∞';if(count.textContent!==txt)count.textContent=txt;count.classList.remove('full');}
    const key=p+'|'+items.map(([s,i])=>[i,s.k||s.g,s.n].join(':')).join(',');
    if(extra8?.isConnected&&bagKey===key)return;
    bagKey=key;extra8?.remove();extra8=document.createElement('div');extra8.id='v8Extra';
    extra8.style.cssText='max-height:135px;overflow:auto;padding:6px;background:#142741;color:white;border-radius:6px';
    extra8.append('∞  '+items.length+' extra · Click to swap into slot ');
    const sel=document.createElement('select');
    for(let j=0;j<27;j++)addOpt(sel,p*27+j,j+1);
    extra8.append(sel,document.createElement('br'));
    for(const [s,i] of items)button8(extra8,(s.k||s.g||'Gear')+' ×'+(s.n??1),()=>{
      if(getPR()?.iv?.bag!==bag||bag[i]!==s)return mergeInventory();
      const j=Number(sel.value);[bag[j],bag[i]]=[bag[i],bag[j]];
      root.querySelector('[data-bgp].on')?.click();mergeInventory();saveGame();
    });
    grid.before(extra8);
  }
  function tidy8(e){
    if(!T.infbag||!e.target.closest?.('#tab-bag [data-bgt]'))return;
    e.preventDefault();e.stopImmediatePropagation();
    const bag=getPR()?.iv?.bag;if(!bag)return;
    const items=bag.filter(Boolean).sort((a,b)=>String(a.k||a.g).localeCompare(String(b.k||b.g)));
    bag.fill(null);for(const s of items)bag[slot8(bag,category8(s))]=s;
    document.querySelector('#tab-bag [data-bgp].on')?.click();mergeInventory();saveGame();
  }
  document.addEventListener('click',tidy8,true);
  function listBag(){
    const bag=getPR()?.iv?.bag,sel=$('bagItem');sel.textContent='';
    if(!bag?.some(Boolean))return addOpt(sel,'','Bag empty · add an item');
    bag.forEach((s,i)=>{if(s)addOpt(sel,i,(i+1)+' · '+(s.k||s.g||'gear')+' ×'+(s.n??1));});
  }
  function setInfBag(on){T.infbag=on;if(on){link9(true);mergeInventory();listBag();}else{extra8?.remove();document.querySelector('#tab-bag [data-bgp].on')?.click();}}
  $('bagList').onclick=listBag;
  $('bagItem').onchange=()=>{const bag=getPR()?.iv?.bag,s=bag?.[Number($('bagItem').value)];if(s)$('bagSlot').value=1+category8(s)*27;};
  $('bagSwap').onclick=()=>{
    const bag=getPR()?.iv?.bag,i=Number($('bagItem').value),j=$('bagSlot').valueAsNumber-1;
    if(!bag||$('bagItem').value===''||!bag[i]||!Number.isInteger(j)||j<0||j>=bag.length||Math.floor(j/27)%3!==Math.floor(i/27)%3)return say('Pick a slot in the same category.');
    [bag[i],bag[j]]=[bag[j],bag[i]];listBag();say('Swapped. Reopen inventory.');
  };
  function refreshCastList() {
    const sel = $('castSel');
    if (!sel) return;
    const keep = sel.value;
    sel.textContent = '';
    const list = learnedSkills().filter(s => s && !s.passive);
    list.sort((a, b) => ((a.tier || 1) - (b.tier || 1)) || String(a.id).localeCompare(String(b.id)));
    for (const s of list) addOpt(sel, s.id, (s.name || s.id) + ' T' + (s.tier || 1));
    if (list.some(s => s.id === keep)) sel.value = keep;
    else if (list.length) sel.value = list[0].id;
  }

  // ----- bullets -----
  $('bApply').onclick = () => {
    B.bounce = num($('bBounce').value, 3);
    B.speed = num($('bSpeed').value, 1);
    B.count = Math.max(1, Math.floor(num($('bCount').value, 1)));
    B.spread = num($('bDeg').value, 8) * Math.PI / 180;
    B.on = true;
    say(cap.PROJ ? 'Bullet changes are on.' : 'Bullet changes are on. Fire one shot and they apply.');
  };
  $('bRing').onclick = () => {
    $('bCount').value = '360';
    $('bDeg').value = '1';
    $('bApply').click();
    say('360 shots, 1 degree apart, full circle.');
  };
  $('bOff').onclick = () => { B.on = false; say('Bullet changes are off.'); };
  $('bScan').onclick = () => {
    say(cap.PROJ ? 'Found ' + cap.PROJ.length + ' shots.' : 'No shot list yet. Fire one shot, then scan.');
  };

  // ----- jump hunt -----
  function nearestMob(cx, cz) {
    let best = null, bd = 1e9;
    for (const m of getMobs()) {
      if (!m || m.dead || m.hp <= 0 || !m.pos) continue;
      const d = Math.hypot(m.pos.x - cx, m.pos.z - cz);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }
  function applyJumpStat(height) {
    if (!$('jhStatOn').checked) return;
    const key = $('jhStat').value.trim();
    if (!key) return;
    if(fields10.includes(key)||!/^jump[a-z0-9_]*$/i.test(key))return;
    setT('lock',true);
    custom[key] = height;
    const p = getP();
    if (p) inject(p.stats);
  }
  async function arcJump(p, tx, ty, tz, height, speedX) {
    const sx = p.pos.x, sy = p.pos.y, sz = p.pos.z;
    const dist = Math.hypot(tx - sx, tz - sz);
    const apex = Math.max(height, dist * 0.35);
    const dur = Math.max(140, (dist / Math.max(0.1, TP_BASE_SPEED * Math.max(0.001, speedX))) * 1000);
    const t0 = performance.now();
    await new Promise(resolve => {
      const step = now => {
        const k = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - k, 3);
        const x = sx + (tx - sx) * e;
        const z = sz + (tz - sz) * e;
        const y = sy + (ty - sy) * e + Math.sin(k * Math.PI) * apex;
        p.pos.set(x, y, z);
        if (p.vel) p.vel.set(0, 0, 0);
        if (k < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  async function jumpHunt() {
    const p = getP();
    if (!p) return 'Player not linked yet. Click Re-capture, or walk and attack once.';
    if (JH.busy) return 'Already jumping.';
    JH.busy = true; JH.stop = false; JH.done = 0;
    setT('cd', true);
    setT('god', true);

    const forever = $('jhForever').checked;
    const loops = Math.max(1, Math.floor(num($('jhLoops').value, 10)));
    const height = Math.max(0, num($('jhHeight').value, 0));
    const delay = Math.max(0, num($('jhDelay').value, 0));
    const killR = abilityR();
    const instant = $('jhInstant').checked;

    let i = 0;
    while (!JH.stop && (forever || i < loops)) {
      const m = nearestMob(p.pos.x, p.pos.z);
      if (!m) {
        if (!forever) break;
        await wait(150);
        continue;
      }
      const gy = groundAt(m.pos.x, m.pos.z, m.pos.y + 1);
      const ty = gy != null ? gy : m.pos.y;

      if (instant) {
        p.pos.set(m.pos.x, ty, m.pos.z);
        if (p.vel) p.vel.set(0, 0, 0);
        applyJumpStat(height);
      } else {
        await arcJump(p, m.pos.x, ty, m.pos.z, height, num($('jhSpeed').value, 1));
        applyJumpStat(height);
      }

      fireKeysNow();
      if ($('jhKill').checked) mobKillAt(m.pos.x, m.pos.z, Math.max(1, killR));
      JH.done++; i++;
      if (delay > 0) await wait(delay);
    }

    JH.busy = false; JH.stop = false;
    return 'Jump hunt done: ' + JH.done + ' kills.';
  }
  $('jhStart').onclick = () => { jumpHunt().then(say); };
  $('jhStop').onclick = () => { JH.stop = true; };

  // ----- teleport -----
  const TP_BASE_SPEED = 18;

  function lookRay() {
    const p = getP();
    const cam = cap.camera;
    if (cam && typeof THREE !== 'undefined') {
      const o = new THREE.Vector3(), d = new THREE.Vector3();
      cam.getWorldPosition(o); cam.getWorldDirection(d);
      return { o: o, d: d.normalize() };
    }
    const yaw = p ? p.yaw || 0 : 0, pitch = p ? p.pitch || 0 : 0, cp = Math.cos(pitch);
    return {
      o: { x: p.pos.x, y: p.pos.y + 1.5, z: p.pos.z },
      d: { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp }
    };
  }

  function teleportToLook() {
    const p = getP();
    if (!p) return 'Player not linked yet. Click Re-capture, or walk and attack once.';
    const range = num($('tpRange').value, 40);
    const ray = lookRay();
    const o = ray.o, d = ray.d;
    const hit = rayWorld(o.x, o.y, o.z, d.x, d.y, d.z, range);
    let x, y, z;
    if (hit) {
      x = hit.point.x - d.x * 0.6; z = hit.point.z - d.z * 0.6;
      y = hit.normal.y > 0.5 ? hit.point.y + 0.02 : hit.point.y - 1.2;
    } else {
      x = o.x + d.x * range; y = o.y + d.y * range - 1.4; z = o.z + d.z * range;
    }
    const gy = groundAt(x, z, y + 1);
    if (gy != null && gy <= y + 2.5) y = Math.max(gy + 0.02, hit ? y : gy + 0.02);
    p.pos.set(x, y, z);
    if (p.vel) p.vel.set(0, 0, 0);
    return hit ? 'Teleported to where you are looking.' : 'Teleported to the end of your line of sight.';
  }

  function patternPoints(pattern, cx, cy, cz, radius, count) {
    const pts = [];
    const n = Math.max(1, Math.floor(count));
    const R = radius;
    if (pattern === 'double') {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        pts.push({ x: cx + Math.cos(a) * R, y: cy, z: cz + Math.sin(a) * R });
      }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.PI / n;
        pts.push({ x: cx + Math.cos(a) * R * 0.55, y: cy, z: cz + Math.sin(a) * R * 0.55 });
      }
    } else if (pattern === 'star') {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = i % 2 ? R * 0.45 : R;
        pts.push({ x: cx + Math.cos(a) * r, y: cy, z: cz + Math.sin(a) * r });
      }
    } else if (pattern === 'spiral') {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 4;
        const r = R * (0.15 + 0.85 * (i / n));
        pts.push({ x: cx + Math.cos(a) * r, y: cy, z: cz + Math.sin(a) * r });
      }
    } else if (pattern === 'square') {
      const side = Math.max(1, Math.floor(n / 4));
      for (let s = 0; s < 4; s++) {
        for (let i = 0; i < side; i++) {
          const k = i / side;
          let x = cx, z = cz;
          if (s === 0) { x = cx - R + 2 * R * k; z = cz - R; }
          if (s === 1) { x = cx + R; z = cz - R + 2 * R * k; }
          if (s === 2) { x = cx + R - 2 * R * k; z = cz + R; }
          if (s === 3) { x = cx - R; z = cz + R - 2 * R * k; }
          pts.push({ x: x, y: cy, z: z });
        }
      }
    } else if (pattern === 'cross') {
      for (let i = 0; i < n; i++) {
        const k = (i / n) * 4;
        const arm = Math.floor(k) % 4;
        const t = k % 1;
        const r = t * R;
        if (arm === 0) pts.push({ x: cx + r, y: cy, z: cz });
        if (arm === 1) pts.push({ x: cx, y: cy, z: cz + r });
        if (arm === 2) pts.push({ x: cx - r, y: cy, z: cz });
        if (arm === 3) pts.push({ x: cx, y: cy, z: cz - r });
      }
    } else if (pattern === 'random') {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * R;
        pts.push({ x: cx + Math.cos(a) * r, y: cy, z: cz + Math.sin(a) * r });
      }
    } else if (pattern === 'magic') {
      const m = Math.max(6, Math.floor(n / 3));
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2;
        pts.push({ x: cx + Math.cos(a) * R, y: cy, z: cz + Math.sin(a) * R });
      }
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2 + Math.PI / m;
        pts.push({ x: cx + Math.cos(a) * R * 0.62, y: cy, z: cz + Math.sin(a) * R * 0.62 });
      }
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2;
        const r = i % 2 ? R * 0.28 : R * 0.88;
        pts.push({ x: cx + Math.cos(a) * r, y: cy, z: cz + Math.sin(a) * r });
      }
    } else {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        pts.push({ x: cx + Math.cos(a) * R, y: cy, z: cz + Math.sin(a) * R });
      }
    }
    return pts;
  }

  function orderPoints(pts, order) {
    const arr = pts.slice();
    if (order === 'reverse') return arr.reverse();
    if (order === 'random') {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      return arr;
    }
    if (order === 'alternate') {
      const out = [];
      let l = 0, r = arr.length - 1;
      while (l <= r) {
        out.push(arr[l++]);
        if (l <= r) out.push(arr[r--]);
      }
      return out;
    }
    return arr;
  }

  function mobKillAt(x, z, r) {
    for (const m of getMobs().slice()) {
      if (!alive(m)) continue;
      if (Math.hypot(m.pos.x - x, m.pos.z - z) > r) continue;
      strike(m);
    }
  }
  function mobFreezeAt(x, z, r) {
    for (const m of getMobs()) {
      if (!m || m.dead || !m.pos || !m.st) continue;
      if (Math.hypot(m.pos.x - x, m.pos.z - z) > r) continue;
      m.st.stunT = Math.max(m.st.stunT || 0, 2);
    }
  }
  function mobPullAt(x, z, r) {
    for (const m of getMobs()) {
      if (!m || m.dead || m.hp <= 0 || !m.pos) continue;
      const dx = x - m.pos.x, dz = z - m.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > r || d < 0.1) continue;
      m.pos.x += dx * 0.6;
      m.pos.z += dz * 0.6;
    }
  }

  async function glideTo(p, x, y, z, speedX) {
    const sx = p.pos.x, sy = p.pos.y, sz = p.pos.z;
    const dist = Math.hypot(x - sx, y - sy, z - sz);
    const speed = Math.max(0.001, TP_BASE_SPEED * Math.max(0.001, speedX));
    const dur = Math.max(0, (dist / speed) * 1000);
    if (dur < 1) { p.pos.set(x, y, z); return; }
    const t0 = performance.now();
    await new Promise(resolve => {
      const step = now => {
        const k = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - k, 3);
        p.pos.set(sx + (x - sx) * e, sy + (y - sy) * e, sz + (z - sz) * e);
        if (k < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  function readOpts() {
    return {
      radius: num($('tpRadius').value, abilityR()),
      count: Math.floor(num($('tpCount').value, 8)),
      delay: Math.max(0, num($('tpDelay').value, 120)),
      speedX: num($('tpSpeed').value, 1),
      yOff: num($('tpY').value, 0),
      pattern: $('tpPattern').value,
      order: $('tpOrder').value,
      face: $('tpFace').value,
      bursts: Math.max(1, Math.floor(num($('tpBursts').value, 1))),
      burstGap: Math.max(0, num($('tpBurstGap').value, 250)),
      keys: $('tpKeys').checked,
      ghost: $('tpGhost').checked,
      kill: $('tpKill').checked,
      freeze: $('tpFreeze').checked,
      pull: $('tpPull').checked,
      heal: $('tpHeal').checked,
      god: $('tpGod').checked,
      restore: $('tpRestore').checked,
      all: $('tpAll').checked
    };
  }

  function prepEffects(o) {
    if (o.all) {
      for (const k in T) setT(k, true);
      setT('fly', false);
      setT('noclip', false);
    }
    if (o.god || o.all) setT('god', true);
    if (o.keys || o.all) setT('cd', true);
  }

  function pointEffects(o, p, pt) {
    const r = abilityR();
    if (o.kill || o.all) mobKillAt(pt.x, pt.z, r);
    if (o.freeze || o.all) mobFreezeAt(pt.x, pt.z, r);
    if (o.pull || o.all) mobPullAt(pt.x, pt.z, r * 1.5);
    if (o.heal || o.god || o.all) { p.hp = p.stats.maxHp; p.mp = p.stats.maxMp; }
  }

  async function magicCircle() {
    const p = getP();
    if (!p) return 'Player not linked yet. Click Re-capture, or walk and attack once.';
    if (TP.busy) return 'Already running.';
    TP.busy = true; TP.stop = false;

    const o = readOpts();
    const cx = p.pos.x, cy = p.pos.y, cz = p.pos.z;
    prepEffects(o);

    let pts = orderPoints(patternPoints(o.pattern, cx, cy, cz, o.radius, o.count), o.order);
    pts = preparePoints(pts, cx, cy, cz);
    if (!pts.length) { TP.busy = false; return 'Every point is inside a wall. Lower the radius or move.'; }

    for (const pt of pts) {
      if (TP.stop) break;
      await glideTo(p, pt.x, pt.y + o.yOff, pt.z, o.speedX);
      if (p.vel) p.vel.set(0, 0, 0);
      if (o.ghost || o.all) spawnGhost(pt.x, pt.y + o.yOff, pt.z, p.yaw);
      if (o.keys) await pressSkillKeys();
      pointEffects(o, p, pt);
      if (o.delay > 0) await wait(o.delay);
    }

    if (!TP.stop && o.restore) await glideTo(p, cx, cy, cz, o.speedX);
    if (o.god) setT('god', false);

    TP.busy = false; TP.stop = false;
    return 'Magic circle complete: ' + pts.length + ' points.';
  }

  async function ghostFormation() {
    const p = getP();
    if (!p) return 'Player not linked yet. Click Re-capture, or walk and attack once.';
    if (TP.busy) return 'Already running.';
    TP.busy = true; TP.stop = false;

    const o = readOpts();
    const cx = p.pos.x, cy = p.pos.y, cz = p.pos.z, cyaw = p.yaw;
    prepEffects(o);

    let pts = orderPoints(patternPoints(o.pattern, cx, cy, cz, o.radius, o.count), o.order);
    pts = preparePoints(pts, cx, cy, cz);
    if (!pts.length) { TP.busy = false; return 'Every point is inside a wall. Lower the radius or move.'; }

    const faceYaw = pt => {
      if (o.face === 'same') return cyaw;
      const dx = pt.x - cx, dz = pt.z - cz;
      if (Math.hypot(dx, dz) < 0.01) return cyaw;
      const out = Math.atan2(-dx, -dz);
      return o.face === 'inward' ? out + Math.PI : out;
    };

    const useGhosts = o.ghost || o.all;
    const gs = useGhosts ? pts.map(pt => spawnGhost(pt.x, pt.y + o.yOff, pt.z, faceYaw(pt))) : [];

    for (let b = 0; b < o.bursts && !TP.stop; b++) {
      for (const g of gs) if (g) g.life = g.maxLife;

      for (const pt of pts) {
        p.pos.set(pt.x, pt.y + o.yOff, pt.z);
        if (p.vel) p.vel.set(0, 0, 0);
        p.yaw = faceYaw(pt);
        if (o.keys) fireKeysNow();
        pointEffects(o, p, pt);
      }

      p.pos.set(cx, cy, cz);
      p.yaw = cyaw;
      if (p.vel) p.vel.set(0, 0, 0);

      if (b < o.bursts - 1) await wait(o.burstGap);
    }

    p.pos.set(cx, cy, cz);
    p.yaw = cyaw;
    if (o.god) setT('god', false);

    TP.busy = false; TP.stop = false;
    return 'Ghost formation fired: ' + pts.length + ' points x ' + o.bursts + ' burst(s).';
  }

  $('tpLook').onclick = () => say(teleportToLook());
  $('tpCircle').onclick = () => { magicCircle().then(say); };
  $('tpForm').onclick = () => { ghostFormation().then(say); };
  $('tpStop').onclick = () => { TP.stop = true; JH.stop = true; clearGhosts(); };
  $('tpClear').onclick = clearGhosts;
  $('tpKeysNow').onclick = () => { setT('cd', true); pressSkillKeys(); };

  // ----- hotkey UI -----
  function renderHotkeys() {
    const box = $('hkList');
    box.textContent = '';
    for (let i = 1; i <= 9; i++) {
      const label = document.createElement('span');
      label.textContent = 'Numpad ' + i;
      const sel = document.createElement('select');
      for (const [value, text] of Object.entries(HOTKEY_ACTIONS)) addOpt(sel, value, text);
      sel.value = HOTKEYS[i] || 'none';
      sel.onchange = () => { HOTKEYS[i] = sel.value; saveHotkeys(); };
      box.appendChild(label);
      box.appendChild(sel);
    }
  }
  $('hkDefault').onclick = () => { HOTKEYS = { ...DEFAULT_HOTKEYS }; saveHotkeys(); renderHotkeys(); };
  $('hkClear').onclick = () => { HOTKEYS = {}; saveHotkeys(); renderHotkeys(); };

  // ----- actions -----
  $('gold').onclick = () => say(goldAdd(num($('goldAmt').value, 100000)));
  $('allon').onclick = () => { for (const k in T) setT(k, true); B.on = true; st.filled = false; applyNow(true); };
  const field10=k=>panel.querySelector('[data-v="'+k+'"]');
  function sync10(){
    const pr=getPR(),p=getP();
    if(pr&&owner10!==pr){
      const prev=owner10;owner10=pr;
      if(prev){restoreLevel10(prev);camo10();return;}
    }
    const base=raw10(p?.stats);
    for(const k of fields10)field10(k).placeholder=Number.isFinite(base[k])?String(+base[k].toFixed(4)):'Live';
    $('lv').placeholder=pr?String(pr.lv):'Level';
  }
  function ask10(warnings,fn){
    $('cancel10').click();if(!warnings.length){fn();return;}
    const pr=getPR();
    pending10=()=>{if(!pr||pr!==getPR())return say('Character changed. Try again.');fn();};
    $('why10').textContent=warnings.join('\n');$('warn10').hidden=false;$('warn10').scrollIntoView({block:'nearest'});
  }
  $('cancel10').onclick=()=>{pending10=null;$('warn10').hidden=true;};
  $('yes10').onclick=()=>{const fn=pending10;$('cancel10').click();fn?.();};
  panel.addEventListener('input',()=>{if(pending10)$('cancel10').click();});
  $('camouflage').onclick=camo10;
  function level10(){
    const pr=getPR(),n=$('lv').value===''?pr?.lv:$('lv').valueAsNumber;
    if(!pr||!getP()){say('Walk to link your player first.');return;}
    if($('lv').validity.badInput||!Number.isSafeInteger(n)||n<1){say('Use a positive whole level.');return;}
    return n;
  }
  function check10(k,n,base){
    if(k==='crit'&&n>1)return 'Crit exceeds 100%.';
    if(Number.isFinite(base[k])&&n>base[k]+1e-7)return k+' '+n+' exceeds estimated '+(+base[k].toFixed(4))+'.';
    if(!Number.isFinite(base[k]))return k+' has no known limit.';
  }
  function commit10(levelOnly){
    const lv=level10();if(!lv)return;
    sync10();const pr=getPR(),p=getP(),warnings=[],next={};
    if(levelOnly&&!$('lv').value)return say('Enter a level.');
    const base=projection10(pr,lv)||raw10(p.stats);
    if(lv!==pr.lv){
      if(lv>180)warnings.push(lv>200?'Above the game maximum of 200.':'Above the standard 180 cap. Some worlds allow 200.');
      warnings.push('Level '+pr.lv+' → '+lv+'. XP resets to 0. The game may autosave.');
    }
    if(!levelOnly)for(const k of fields10){
      const el=field10(k);
      if(el.validity.badInput)return say('Invalid '+k);
      if(!el.value){next[k]=null;continue;}
      const n=el.valueAsNumber;
      if(!Number.isFinite(n)||n<0||(['maxHp','spd'].includes(k)&&!n))return say('Invalid '+k);
      next[k]=n;
      const w=check10(k,n,base);if(w)warnings.push(w);
    }
    const previous=pr.lv;
    ask10(warnings,()=>{
      if(pr.lv!==previous||getP()!==p)return say('Player changed. Apply again.');
      if(lv!==pr.lv){
        const snap=levels10.get(pr)||{lv:pr.lv,xp:pr.xp,ap:{...pr.ap}};
        if(levels10.has(pr)&&pr.lv===snap.set)snap.xp+=Math.max(0,pr.xp||0);
        snap.set=lv;levels10.set(pr,snap);
        pr.lv=lv;pr.xp=0;pr.ap={...snap.ap};
      }
      if(!levelOnly){
        Object.assign(V,next);setT('lock',true);setT('sprint',next.spd!==null);
        for(const k of fields10)delete custom[k];
      }
      unwrite10(p.stats);
      if(calc10)try{p.stats=Reflect.apply(calc10,undefined,[pr,true]);}catch{}
      applyNow(true);st.filled=true;sync10();say('Applied at Lv '+lv+'.');
    });
  }
  $('grow10').onclick=()=>{
    const n=level10();if(!n)return;
    const base=projection10(getPR(),n);
    if(!base)return say('Waiting for the game to calculate stats. Walk and try again.');
    for(const k of fields10)field10(k).value=Number.isFinite(base[k])?String(base[k]):'';
    say('Preview for Lv '+n+'. Press Apply to use it.');
  };
  $('setlv').onclick=()=>commit10(true);
  $('apply').onclick=()=>commit10(false);
  $('cset').onclick=()=>{
    const p=getP(),k=$('ck').value.trim(),n=$('cv').valueAsNumber;
    if(!p||!Object.hasOwn(p.stats,k)||!Number.isFinite(p.stats[k])||!Number.isFinite(n))return say('Use a numeric player stat and value.');
    if(fields10.includes(k)){field10(k).value=n;return commit10(false);}
    const w=check10(k,n,raw10(p.stats));
    ask10(w?[w]:[],()=>{custom[k]=n;setT('lock',true);applyNow(false);});
  };
  $('cclr').onclick=()=>{for(const k in custom)delete custom[k];applyNow(false);};
  $('reset').onclick=()=>{for(const k of fields10)field10(k).value='';$('lv').value='';$('cancel10').click();say('Draft cleared. Camouflage restores live stats.');};
  $('apply10').onclick=$('apply').onclick;
  $('full').onclick = () => applyNow(true);
  $('up').onclick = () => { const p = getP(); if (p) p.pos.y += 30; };
  $('saveb').onclick = saveGame;
  $('dump').onclick = () => {
    const p = getP();
    console.log('[cheats] stats', p && JSON.parse(JSON.stringify(p.stats)), 'PR', getPR(), 'SAVE', getSave(), 'captured', Object.keys(cap).filter(k => cap[k]));
  };
  let captureReport = {}, scanId = 0;
  function scanPlayer(input) {
    const id = ++scanId;
    const manual = input !== undefined;
    const matches = [];
    const report = captureReport = { source: manual ? 'console' : 'window', canvases: document.querySelectorAll('canvas').length, frames: window.frames.length, topFrame: window === window.top, scanned: 0, hp: 0, stats: 0, position: 0, candidates: 0, moving: 0 };
    try {
      let objects = input;
      if (!manual) {
        const seen = new Set();
        objects = [];
        function collect(root, nested) {
          for (const key of Object.getOwnPropertyNames(root)) {
            if (nested && !/^(player|hero|localPlayer|me|P|character|avatar|state)$/i.test(key)) continue;
            const v = Object.getOwnPropertyDescriptor(root,key)?.value;
            if (!v || typeof v !== 'object' || seen.has(v)) continue;
            seen.add(v);
            objects.push(v);
            if (!nested && /^(game|state|world|app|engine|gameState)$/i.test(key)) {
              try { collect(v,true); } catch (_) {}
            }
          }
        }
        collect(window,false);
      }
      if (!Array.isArray(objects)) throw Error('Expected the array stored from the Console result.');
      report.scanned = objects.length;
      for (let i = 0; i < objects.length; i++) {
        const o = objects[i];
        try {
          if (typeof Object.getOwnPropertyDescriptor(o,'hp')?.value !== 'number') continue;
          report.hp++;
          if (typeof o.stats?.maxHp !== 'number') continue;
          report.stats++;
          if (!Number.isFinite(o.pos?.x) || !Number.isFinite(o.pos.z)) continue;
          report.position++;
          if (!isP(o)) continue;
          matches.push({ o, x:o.pos.x, z:o.pos.z, moved:false });
        } catch (_) {}
      }
    } catch (e) { report.error = String(e); console.warn('[capture]', report); return; }
    report.candidates = matches.length;
    function link(m) {
      cap.P = m.o;
      st.filled = false;
      unhookCall();
      say('Player linked.');
      console.log('[capture]', report);
    }
    if (matches.length === 1 && 'skillCd' in matches[0].o) return link(matches[0]);
    if (matches.length) say('Walk around for 5 seconds to identify your player.');
    let ticks = 0;
    function sample() {
      if (id !== scanId || getP()) return;
      for (const m of matches) {
        if (isP(m.o) && (m.x !== m.o.pos.x || m.z !== m.o.pos.z)) m.moved = true;
      }
      if (matches.length && ++ticks < 25) return setTimeout(sample, 200);
      const moving = matches.filter(m => m.moved && isP(m.o));
      report.moving = moving.length;
      if (moving.length === 1) return link(moving[0]);
      console.warn('[capture]', JSON.stringify(report));
      if (!manual) console.info('Run queryObjects(Object) separately. Right-click the result array, Store as global variable, then run __CHEATS__.scanPlayer(temp1) using the name Chrome assigned.');
      say('No unique player. Check [capture] in Console.');
    }
    sample();
  }
  $('recap').onclick = () => {
    settle(performance.now(),true);observed.clear();chains.clear();
    cap.P = null; cap.PR = null; cap.M = null; cap.PROJ = null; cap.JOBS = null; cap.REC = null;
    unhookArr();
    hookCall(); hookArr(); refreshLists();
    say('Walk, open Character, then cast a skill.');
  };
  $('remove7').onclick=()=>window.__CHEATS__.destroy();
  $('min').onclick = () => { const b = $('bd'); b.style.display = b.style.display === 'none' ? '' : 'none'; };
  $('hide').onclick = togglePanel;

  // ----- dragging -----
  (function setupDrag() {
    const hd = panel.querySelector('.hd');
    hd.style.touchAction = 'none';
    const KEY = '__cheatPos';
    const clampPos = (x, y) => {
      const w = panel.offsetWidth, h = Math.min(panel.offsetHeight, 40);
      return { x: Math.max(0, Math.min(innerWidth - w, x)), y: Math.max(0, Math.min(innerHeight - h, y)) };
    };
    const place = (x, y) => { const c = clampPos(x, y); panel.style.left = c.x + 'px'; panel.style.top = c.y + 'px'; return c; };
    let savedPos = null;
    try { savedPos = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    const r0 = panel.getBoundingClientRect();
    panel.style.right = 'auto';
    place(savedPos ? savedPos.x : r0.left, savedPos ? savedPos.y : r0.top);
    let drag = null;
    hd.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.tagName === 'I') return;
      const r = panel.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      hd.setPointerCapture(e.pointerId); hd.style.cursor = 'grabbing'; e.preventDefault();
    });
    hd.addEventListener('pointermove', e => { if (drag) place(e.clientX - drag.dx, e.clientY - drag.dy); });
    const end = e => {
      if (!drag) return;
      drag = null; hd.style.cursor = 'move';
      try { hd.releasePointerCapture(e.pointerId); } catch (err) {}
      try { localStorage.setItem(KEY, JSON.stringify({ x: panel.offsetLeft, y: panel.offsetTop })); } catch (err) {}
    };
    hd.addEventListener('pointerup', end);
    hd.addEventListener('pointercancel', end);
    const onResize = () => {
      if (!panel.isConnected) { removeEventListener('resize', onResize); return; }
      place(panel.offsetLeft, panel.offsetTop);
    };
    addEventListener('resize', onResize);panel._stopResize=()=>removeEventListener('resize',onResize);
  })();

  window.__CHEATS__ = {
    cap: cap, changeJob: changeJob, finishTrials: finishTrials, ghostFormation: ghostFormation, magicCircle: magicCircle,
    combineJobs: combineJobs, castSkill: castSkill, clearClones: clearClones, setInfBag: setInfBag, setInfSkills: setInfSkills,
    scanPlayer, readGear, togglePanel,
    diag: function () {
      const c = {};
      for (const k in cap) { const v = cap[k]; c[k] = v ? (Array.isArray(v) ? 'array:' + v.length : typeof v) : null; }
      return {effects:live.effects||0,use:!!live.use,shots:live.shots,kills:live.kills,paid:live.paid,fx:!!live.fx,pages:pages.length,capture: captureReport, cap: c, pr: !!getPR(), save: !!getSave(), skills: allGameSkills().length, jobs: everyJob().length, bagKeys: bagKeys().length };
    },
    jumpHunt: jumpHunt, teleportToLook: teleportToLook, addItem: addItem, goldAdd: goldAdd,
    destroy: function () {
      clear11();camo10();stopBurst();TP.stop=JH.stop=true;st.combo=false;settle(performance.now(),true);observed.clear();chains.clear(); ++scanId; cancelAnimationFrame(raf); clearInterval(poll); setNoCd(false); unhookArr(); unhookThree(); clearGhosts(); clearClones(); setInfBag(false);setInfSkills(false);document.removeEventListener('click',tidy8,true);clearTimeout(live.bagSave);
      Function.prototype.apply = oApply; Function.prototype.call = oCall; JSON.stringify = oStr;
      removeEventListener('keydown',digit,true);removeEventListener('keydown', kd); removeEventListener('keyup', ku);
      try { badge.remove(); } catch (_) {}
      try { const bf = document.getElementById('cheatFatal'); if (bf) bf.remove(); } catch (_) {}
      panel._stopResize?.(); panel.remove(); style.remove(); delete window.__CHEATS__;
    }
  };

  cap.REC=[{"id":"plank","cat":"block","name":"木板 ×4","g":[["b5"]],"out":{"k":"b7","n":4},"big":false,"need":{"b5":1},"ic":"b7"},{"id":"stick","cat":"mat","name":"木棍 ×4","g":[["b7"],["b7"]],"out":{"k":"m:stick","n":4},"big":false,"need":{"b7":2},"ic":"m:stick"},{"id":"bench","cat":"block","name":"工作台","g":[["b7","b7"],["b7","b7"]],"out":{"k":"b40","n":1},"big":false,"need":{"b7":4},"ic":"b40"},{"id":"furnace","cat":"block","name":"熔爐","g":[["b14","b14","b14"],["b14",null,"b14"],["b14","b14","b14"]],"out":{"k":"b38","n":1},"big":true,"need":{"b14":8},"ic":"b38"},{"id":"brick","cat":"block","name":"石磚 ×4","g":[["b14","b14"],["b14","b14"]],"out":{"k":"b15","n":4},"big":false,"need":{"b14":4},"ic":"b15"},{"id":"w_wood","cat":"wep","name":"木製武器","g":[["b7"],["b7"],["m:stick"]],"gear":{"s":"w","t":"wood"},"big":true,"need":{"b7":2,"m:stick":1},"ic":null},{"id":"w_stone","cat":"wep","name":"石製武器","g":[["b14"],["b14"],["m:stick"]],"gear":{"s":"w","t":"stone"},"big":true,"need":{"b14":2,"m:stick":1},"ic":null},{"id":"w_iron","cat":"wep","name":"鐵製武器","g":[["m:iron"],["m:iron"],["m:stick"]],"gear":{"s":"w","t":"iron"},"big":true,"need":{"m:iron":2,"m:stick":1},"ic":null},{"id":"w_gold","cat":"wep","name":"黃金武器","g":[["m:gold"],["m:gold"],["m:bone"]],"gear":{"s":"w","t":"gold"},"big":true,"need":{"m:gold":2,"m:bone":1},"ic":null},{"id":"w_crystal","cat":"wep","name":"晶石武器","g":[["m:crystal"],["m:crystal"],["m:stick"]],"gear":{"s":"w","t":"crystal"},"big":true,"need":{"m:crystal":2,"m:stick":1},"ic":null},{"id":"w_frost","cat":"wep","name":"霜晶武器","g":[["m:ice"],["m:crystal"],["m:stick"]],"gear":{"s":"w","t":"frost"},"big":true,"need":{"m:ice":1,"m:crystal":1,"m:stick":1},"ic":null},{"id":"w_magma","cat":"wep","name":"熔岩武器","g":[["m:magma"],["m:crystal"],["m:stick"]],"gear":{"s":"w","t":"magma"},"big":true,"need":{"m:magma":1,"m:crystal":1,"m:stick":1},"ic":null},{"id":"w_star","cat":"wep","name":"星石武器","g":[["m:star"],["m:star"],["m:crystal"]],"gear":{"s":"w","t":"star"},"big":true,"need":{"m:star":2,"m:crystal":1},"ic":null},{"id":"h_leather","cat":"arm","name":"皮革頭盔","g":[["m:hide","m:hide","m:hide"],["m:hide",null,"m:hide"]],"gear":{"s":"h","t":"leather"},"big":true,"need":{"m:hide":5},"ic":null},{"id":"c_leather","cat":"arm","name":"皮革胸甲","g":[["m:hide",null,"m:hide"],["m:hide","m:hide","m:hide"],["m:hide","m:hide","m:hide"]],"gear":{"s":"c","t":"leather"},"big":true,"need":{"m:hide":8},"ic":null},{"id":"p_leather","cat":"arm","name":"皮革護腿","g":[["m:hide","m:hide","m:hide"],["m:hide",null,"m:hide"],["m:hide",null,"m:hide"]],"gear":{"s":"p","t":"leather"},"big":true,"need":{"m:hide":7},"ic":null},{"id":"h_iron","cat":"arm","name":"鐵製頭盔","g":[["m:iron","m:iron","m:iron"],["m:iron",null,"m:iron"]],"gear":{"s":"h","t":"iron"},"big":true,"need":{"m:iron":5},"ic":null},{"id":"c_iron","cat":"arm","name":"鐵製胸甲","g":[["m:iron",null,"m:iron"],["m:iron","m:iron","m:iron"],["m:iron","m:iron","m:iron"]],"gear":{"s":"c","t":"iron"},"big":true,"need":{"m:iron":8},"ic":null},{"id":"p_iron","cat":"arm","name":"鐵製護腿","g":[["m:iron","m:iron","m:iron"],["m:iron",null,"m:iron"],["m:iron",null,"m:iron"]],"gear":{"s":"p","t":"iron"},"big":true,"need":{"m:iron":7},"ic":null},{"id":"h_gold","cat":"arm","name":"黃金頭盔","g":[["m:gold","m:gold","m:gold"],["m:gold",null,"m:gold"]],"gear":{"s":"h","t":"gold"},"big":true,"need":{"m:gold":5},"ic":null},{"id":"c_gold","cat":"arm","name":"黃金胸甲","g":[["m:gold",null,"m:gold"],["m:gold","m:gold","m:gold"],["m:gold","m:gold","m:gold"]],"gear":{"s":"c","t":"gold"},"big":true,"need":{"m:gold":8},"ic":null},{"id":"p_gold","cat":"arm","name":"黃金護腿","g":[["m:gold","m:gold","m:gold"],["m:gold",null,"m:gold"],["m:gold",null,"m:gold"]],"gear":{"s":"p","t":"gold"},"big":true,"need":{"m:gold":7},"ic":null},{"id":"h_crystal","cat":"arm","name":"晶石頭盔","g":[["m:crystal","m:crystal","m:crystal"],["m:crystal",null,"m:crystal"]],"gear":{"s":"h","t":"crystal"},"big":true,"need":{"m:crystal":5},"ic":null},{"id":"c_crystal","cat":"arm","name":"晶石胸甲","g":[["m:crystal",null,"m:crystal"],["m:crystal","m:crystal","m:crystal"],["m:crystal","m:crystal","m:crystal"]],"gear":{"s":"c","t":"crystal"},"big":true,"need":{"m:crystal":8},"ic":null},{"id":"p_crystal","cat":"arm","name":"晶石護腿","g":[["m:crystal","m:crystal","m:crystal"],["m:crystal",null,"m:crystal"],["m:crystal",null,"m:crystal"]],"gear":{"s":"p","t":"crystal"},"big":true,"need":{"m:crystal":7},"ic":null},{"id":"h_frost","cat":"arm","name":"霜晶頭盔","g":[["m:ice","m:ice","m:ice"],["m:ice",null,"m:ice"]],"gear":{"s":"h","t":"frost"},"big":true,"need":{"m:ice":5},"ic":null},{"id":"c_frost","cat":"arm","name":"霜晶胸甲","g":[["m:ice",null,"m:ice"],["m:ice","m:ice","m:ice"],["m:ice","m:ice","m:ice"]],"gear":{"s":"c","t":"frost"},"big":true,"need":{"m:ice":8},"ic":null},{"id":"p_frost","cat":"arm","name":"霜晶護腿","g":[["m:ice","m:ice","m:ice"],["m:ice",null,"m:ice"],["m:ice",null,"m:ice"]],"gear":{"s":"p","t":"frost"},"big":true,"need":{"m:ice":7},"ic":null},{"id":"h_magma","cat":"arm","name":"熔岩頭盔","g":[["m:magma","m:magma","m:magma"],["m:magma",null,"m:magma"]],"gear":{"s":"h","t":"magma"},"big":true,"need":{"m:magma":5},"ic":null},{"id":"c_magma","cat":"arm","name":"熔岩胸甲","g":[["m:magma",null,"m:magma"],["m:magma","m:magma","m:magma"],["m:magma","m:magma","m:magma"]],"gear":{"s":"c","t":"magma"},"big":true,"need":{"m:magma":8},"ic":null},{"id":"p_magma","cat":"arm","name":"熔岩護腿","g":[["m:magma","m:magma","m:magma"],["m:magma",null,"m:magma"],["m:magma",null,"m:magma"]],"gear":{"s":"p","t":"magma"},"big":true,"need":{"m:magma":7},"ic":null},{"id":"h_star","cat":"arm","name":"星石頭盔","g":[["m:star","m:star","m:star"],["m:star",null,"m:star"]],"gear":{"s":"h","t":"star"},"big":true,"need":{"m:star":5},"ic":null},{"id":"c_star","cat":"arm","name":"星石胸甲","g":[["m:star",null,"m:star"],["m:star","m:star","m:star"],["m:star","m:star","m:star"]],"gear":{"s":"c","t":"star"},"big":true,"need":{"m:star":8},"ic":null},{"id":"p_star","cat":"arm","name":"星石護腿","g":[["m:star","m:star","m:star"],["m:star",null,"m:star"],["m:star",null,"m:star"]],"gear":{"s":"p","t":"star"},"big":true,"need":{"m:star":7},"ic":null},{"id":"o_iron","cat":"arm","name":"鐵製副手","g":[["b7","m:iron","b7"],["b7","b7","b7"],[null,"b7",null]],"gear":{"s":"o","t":"iron"},"big":true,"need":{"b7":6,"m:iron":1},"ic":null},{"id":"o_gold","cat":"arm","name":"黃金副手","g":[["b7","m:gold","b7"],["b7","b7","b7"],[null,"b7",null]],"gear":{"s":"o","t":"gold"},"big":true,"need":{"b7":6,"m:gold":1},"ic":null},{"id":"o_crystal","cat":"arm","name":"晶石副手","g":[["b7","m:crystal","b7"],["b7","b7","b7"],[null,"b7",null]],"gear":{"s":"o","t":"crystal"},"big":true,"need":{"b7":6,"m:crystal":1},"ic":null},{"id":"o_star","cat":"arm","name":"星石副手","g":[["b7","m:star","b7"],["b7","b7","b7"],[null,"b7",null]],"gear":{"s":"o","t":"star"},"big":true,"need":{"b7":6,"m:star":1},"ic":null}];
  link9();refreshLists();syncLists9();
  renderHotkeys();
  raf = requestAnimationFrame(frame);
  console.log('[cheats] panel ready');
  status(getP());
  } catch (e) { cheatFatal(e); }
});
