/* 原點傳說 Origin Legend Mod Workbench V2
   在登入畫面（按開始遊戲之前）貼到 DevTools Console
*/
(() => {
const mj = document.getElementById('mainjs');
if (!mj) return alert('遊戲已經啟動了。請重新整理，在登入畫面再貼一次。');
if (mj.dataset.mod) return console.log('[模組] 已經安裝過了');

function modKit() {
  const KEY = 'yd-mods', P0 = 'mod_';
  let mods = [];
  try { mods = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}

  const persist = () => {
    try { localStorage.setItem(KEY, JSON.stringify(mods)); }
    catch (e) { log('存不了模組：' + e.message, 1); }
  };

  const id = s => String(s).startsWith(P0) ? String(s) : P0 + s;
  const ticks = [], maps = [], hits = {}, uses = {}, pets = {}, models = {}, lines = [];
  let owner = '', started = false, lastMap = null;

  function log(msg, bad) {
    lines.push((bad ? '✗ ' : '✓ ') + msg);
    if (lines.length > 40) lines.shift();
    const o = document.getElementById('modLog');
    if (o) { o.textContent = lines.join('\n'); o.scrollTop = 1e6; }
    (bad ? console.warn : console.log)('[模組]', msg);
  }

  const safe = (fn, ...a) => {
    try { return fn(...a); }
    catch (e) { log(e.message, 1); return false; }
  };

  const isMod = v => typeof v === 'string' && v.startsWith(P0);

  const clean = v => {
    if (Array.isArray(v))
      return v.filter(x => !isMod(x) && !(x && isMod(x.b))).map(clean);
    if (!v || typeof v !== 'object') return v;
    const o = {};
    for (const k of Object.keys(v))
      if (!isMod(k) && !isMod(v[k])) o[k] = clean(v[k]);
    return o;
  };

  const guard = () => {
    if (!Object.prototype.hasOwnProperty.call(SAVE, 'toJSON'))
      Object.defineProperty(SAVE, 'toJSON', {
        configurable: true,
        value() { return clean(Object.assign({}, this)); }
      });
  };

  guard();

  /* parts：[寬, 高, 深, x, y, z, 顏色] */
  const build = (g, parts) => {
    for (const [w,h,d,x,y,z,c] of parts)
      boxPart(g,w,h,d,x,y,z,c);
    return g;
  };

  const mark = (x,z) => {
    for (const [dx,dz] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
      const a = Math.floor((x+dx)/CS);
      const b = Math.floor((z+dz)/CS);
      if (a>=0 && b>=0 && a<W/CS && b<D/CS)
        dirty.add(a+','+b);
    }
  };

  const blockId = v => {
    if (typeof v === 'number') return v;
    const i = BK.findIndex(b => b && (b.mod===v || b.n===v));
    if (i<0) throw new Error('沒有這種方塊：'+v);
    return i;
  };

  const put = (x,y,z,b) => {
    x=Math.floor(x); y=Math.floor(y); z=Math.floor(z);
    if (x<0 || z<0 || y<1 || x>=W || z>=D || y>=H) return;
    setB(x,y,z,b);
    mark(x,z);
  };

  const eqWep = pr => {
    const it = pr && pr.gear && grEq(pr,'w');
    return it && isMod(it.b) ? WEP[it.b] : null;
  };

  const mod = {
    log: m => log(m),
    at: () => ({
      x:Math.floor(P.pos.x),
      y:Math.floor(P.pos.y),
      z:Math.floor(P.pos.z)
    }),
    map: () => G.map,
    toast: m => toast(m,'good'),

    /* 自訂方塊 */
    block(name,o={}) {
      let i=BK.findIndex(b=>b && b.mod===name);
      if (i<0) {
        if (BK.length>254) throw new Error('方塊種類滿了');
        i=BK.length;
      }

      const c=o.color||'#ff66cc';
      const d={
        mod:name,
        n:o.name||name,
        tt:0,ts:0,tb:0,
        ct:o.top||c,
        cs:o.side||c,
        cb:o.bottom||c,
        hard:o.hard??1,
        drop:i,
        xp:o.xp||0
      };

      d.cT=new THREE.Color(d.ct);
      d.cS=new THREE.Color(d.cs);
      d.cB=new THREE.Color(d.cb);
      BK[i]=d;
      if(o.glow) GLOWB[i]=1;
      return i;
    },

    setBlock(x,y,z,b) {
      put(x,y,z,blockId(b));
      flushDirty();
    },

    /* 大範圍填充 */
    fill(x1,y1,z1,x2,y2,z2,b) {
      const n=blockId(b);
      const r=(a,c,max)=>[
        Math.max(0,Math.floor(Math.min(a,c))),
        Math.min(max-1,Math.floor(Math.max(a,c)))
      ];

      const X=r(x1,x2,W), Y=r(y1,y2,H), Z=r(z1,z2,D);
      const volume=(X[1]-X[0]+1)*(Y[1]-Y[0]+1)*(Z[1]-Z[0]+1);

      if(volume>120000)
        throw new Error('填充量超過單次上限 120,000 格');

      for(let x=X[0];x<=X[1];x++)
        for(let y=Y[0];y<=Y[1];y++)
          for(let z=Z[0];z<=Z[1];z++)
            put(x,y,z,n);

      flushDirty();
    },

    hill(cx,cz,radius,height,b) {
      const n=blockId(b);
      for(let dx=-radius;dx<=radius;dx++)
        for(let dz=-radius;dz<=radius;dz++) {
          const h=Math.round(height*(1-Math.hypot(dx,dz)/radius));
          const x=Math.floor(cx)+dx;
          const z=Math.floor(cz)+dz;
          const base=groundY(x,z)+1;
          for(let y=0;y<h;y++) put(x,base+y,z,n);
        }
      flushDirty();
    },

    /* 直線 */
    line(x1,y1,z1,x2,y2,z2,b) {
      const n=blockId(b);
      const dx=x2-x1,dy=y2-y1,dz=z2-z1;
      const steps=Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz),1);
      if(steps>4096) throw new Error('線段太長（上限 4096 格）');

      for(let i=0;i<=steps;i++) {
        const q=i/steps;
        put(x1+dx*q,y1+dy*q,z1+dz*q,n);
      }
      flushDirty();
    },

    /* 平台 */
    platform(x,z,y,w,d,b) {
      w=Math.max(1,Math.floor(w));
      d=Math.max(1,Math.floor(d));
      if(w*d>120000) throw new Error('平台超過 120,000 格');
      mod.fill(x,y,z,x+w-1,y,z+d-1,b);
    },

    /* 樓梯 */
    stairs(x,y,z,count,width,b,axis='z') {
      count=Math.max(1,Math.floor(count));
      width=Math.max(1,Math.floor(width));
      if(count*width*count>120000)
        throw new Error('樓梯超過 120,000 格');

      const n=blockId(b);
      for(let i=0;i<count;i++)
        for(let w=0;w<width;w++)
          for(let h=0;h<=i;h++)
            axis==='x'
              ? put(x+i,y+h,z+w,n)
              : put(x+w,y+h,z+i,n);

      flushDirty();
    },

    /* 橋 */
    bridge(x,y,z,length,width,b,axis='z') {
      length=Math.max(1,Math.floor(length));
      width=Math.max(1,Math.floor(width));
      if(length*width>120000)
        throw new Error('橋超過 120,000 格');

      axis==='x'
        ? mod.fill(x,y,z,x+length-1,y,z+width-1,b)
        : mod.fill(x,y,z,x+width-1,y,z+length-1,b);
    },

    /* 自動跑酷 */
    parkour(x,y,z,count=8,b='mod_parkour',gap=2) {
      count=Math.max(1,Math.floor(count));
      gap=Math.max(1,Math.floor(gap));
      if(count>500) throw new Error('跑酷平台數量上限 500');

      if(typeof b==='string' &&
         BK.findIndex(v=>v&&(v.mod===b||v.n===b))<0)
        mod.block(b,{color:'#55ddaa'});

      const n=blockId(b);

      for(let i=0;i<count;i++) {
        const px=x+i*gap;
        const py=y+Math.floor(i/3);
        const pz=z+(i%2)*2;

        for(let a=0;a<3;a++)
          for(let c=0;c<3;c++)
            put(px+a,py,pz+c,n);
      }

      flushDirty();
    },

    /* 球體 */
    sphere(cx,cy,cz,r,b) {
      r=Math.floor(r);
      if(r<1||r>60) throw new Error('球體半徑需為 1–60');

      const n=blockId(b);
      for(let x=-r;x<=r;x++)
        for(let y=-r;y<=r;y++)
          for(let z=-r;z<=r;z++)
            if(x*x+y*y+z*z<=r*r)
              put(cx+x,cy+y,cz+z,n);

      flushDirty();
    },

    /* 像素圖 */
    drawPixels(grid,b) {
      if(!Array.isArray(grid)||!grid.length||grid.length>64)
        throw new Error('像素畫需為 1–64 行');

      const p=mod.at();
      const w=Math.max(...grid.map(r=>r.length));

      if(w>64||grid.length*w>4096)
        throw new Error('像素畫最多 64×64');

      const ox=p.x-Math.floor(w/2);
      const oz=p.z-Math.floor(grid.length/2);
      let count=0;
      const ids=new Map();

      grid.forEach((row,rz)=>Array.from(row).forEach((v,rx)=>{
        if(!v) return;
        let n;

        if(typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)) {
          if(!ids.has(v)) {
            const name='pixel_'+v.slice(1).toLowerCase();
            mod.block(name,{color:v});
            ids.set(v,blockId(name));
          }
          n=ids.get(v);
        } else n=blockId(b);

        put(
          ox+rx,
          groundY(ox+rx,oz+rz)+1,
          oz+rz,
          n
        );
        count++;
      }));

      flushDirty();
      log('已放置 '+count+' 個像素方塊');
      return count;
    },

    onMap(zone,fn) {
      maps.push({owner,zone,fn});
      if(started&&G.map===zone) safe(fn);
    },

    /* 怪物 */
    monster(name,o={}) {
      const k=id(name);
      MOBS[k]=Object.assign({
        name,
        hp:100,
        atk:10,
        def:3,
        spd:3,
        xp:30,
        hw:.5,
        h:1.4,
        range:1.4,
        cd:1.3,
        ai:'melee',
        shot:0xff66cc,
        parts:[
          [.9,.9,.9,0,.55,0,0xaa55ff],
          [.16,.16,.05,-.2,.7,.46,0xffffff],
          [.16,.16,.05,.2,.7,.46,0xffffff]
        ]
      },o);
      return k;
    },

    spawn(name,n=1) {
      const k=MOBS[name]?name:id(name);
      if(!MOBS[k]) throw new Error('沒有這種怪物：'+name);
      if(!G.running) throw new Error('出發之後才能生怪');

      let ok=0;
      for(let i=0;i<Math.min(n,30);i++)
        if(mxSpawnNear(k,P.pos,6)) ok++;

      log(`生出 ${ok} 隻 ${MOBS[k].name}`,!ok);
      return ok;
    },

    /* 武器 */
    weapon(name,o={}) {
      const k=id(name);
      const w={
        id:k,
        arch:null,
        name,
        lv:1,
        mult:o.power||2,
        price:0,
        tint:o.color??0xff66cc,
        special:1,
        parts:o.parts
      };

      const i=WEAPONS.findIndex(x=>x.id===k);
      if(i<0) WEAPONS.push(w);
      else WEAPONS[i]=w;

      WEP[k]=w;
      hits[k]=o.onHit;
      return k;
    },

    give(name,n=1) {
      const k=id(name);
      if(!G.running) throw new Error('出發之後才能拿道具');

      if(WEP[k]) {
        let it=grData(PR).bag.find(x=>x.b===k);
        if(!it)
          it=grGive(grNew({s:'w',b:k,lv:PR.lv,r:'l'}),null,true);
        grEquip(it,true);
      } else if(ITEMS[k]) {
        SAVE.items[k]=(SAVE.items[k]||0)+n;
        updatePots();
      } else throw new Error('沒有這個東西：'+name);

      calcStats();
      refreshAvatar();
      log('拿到 '+name);
    },

    item(name,o={}) {
      const k=id(name);
      ITEMS[k]={
        name,
        ic:o.icon||'🎁',
        desc:o.desc||'模組道具',
        price:0,
        use:{hp:o.hp,mp:o.mp}
      };
      uses[k]=o.onUse;
      return k;
    },

    /* 寵物 */
    pet(name,o={}) {
      mod.removePet(name);

      const g=build(
        new THREE.Group(),
        o.parts||[
          [.45,.4,.5,0,.25,0,o.color??0xffcc55],
          [.3,.3,.3,0,.6,.15,o.color??0xffcc55],
          [.07,.07,.03,-.07,.65,.31,0x222222],
          [.07,.07,.03,.07,.65,.31,0x222222]
        ]
      );

      g.position.copy(P.pos);
      scene.add(g);
      pets[name]={
        owner,
        g,
        cd:0,
        dmg:o.dmg??.4,
        rate:o.rate||1,
        range:o.range||7,
        fly:o.fly||0
      };
    },

    removePet(name) {
      const p=pets[name];
      if(p) {
        scene.remove(p.g);
        disposeGroup(p.g);
        delete pets[name];
      }
    },

    /* 自訂 3D 模型：以方塊零件組成 */
    model(name,parts,position=mod.at()) {
      if(!Array.isArray(parts)||parts.length>500)
        throw new Error('模型 parts 需為最多 500 個零件的陣列');

      mod.removeModel(name);
      const g=build(new THREE.Group(),parts);
      g.position.set(position.x,position.y,position.z);
      scene.add(g);
      models[name]=g;
      return g;
    },

    removeModel(name) {
      const g=models[name];
      if(g) {
        scene.remove(g);
        disposeGroup(g);
        delete models[name];
      }
    },

    tick(fn) { ticks.push({owner,fn}); },
    heal:()=>{P.hp=P.stats.maxHp;P.mp=P.stats.maxMp;},
    gold:n=>addGold(n),
    mobs:()=>mobs.filter(m=>!m.dead),
    hurt:(m,dmg)=>dmgMob(m,dmg,false,'ally')
  };

  window.__YD_MOD__=mod;

  /* 接入遊戲原本函式 */
  const _mesh=makeMobMesh;
  makeMobMesh=function(type) {
    const d=MOBS[type];
    if(!d||!d.parts) return _mesh.apply(this,arguments);
    const g=new THREE.Group();
    const inner=build(new THREE.Group(),d.parts);
    g.add(inner);
    g.traverse(o=>{
      if(o.isMesh) o.material.userData.base=o.material.color.getHex();
    });
    return {g,p:{legs:[],arms:[],bobber:inner}};
  };

  const _stats=computeStats;
  computeStats=function(pr) {
    const s=_stats.apply(this,arguments);
    const w=eqWep(pr);
    if(w) s.atk*=w.mult;
    return s;
  };

  const _dmg=dmgMob;
  dmgMob=function(m,raw,crit,src) {
    const r=_dmg.apply(this,arguments);
    const w=eqWep(PR);
    if(w&&hits[w.id]&&src!=='dot'&&src!=='ally')
      safe(hits[w.id],m,mod);
    return r;
  };

  const _avatar=refreshAvatar;
  refreshAvatar=function() {
    _avatar.apply(this,arguments);
    const w=eqWep(PR),g=w&&w.parts&&wepProp();
    if(g) {
      g.clear();
      build(g,w.parts);
      g.traverse(o=>{
        if(o.isMesh) {
          o.material.depthTest=false;
          o.renderOrder=999;
        }
      });
    }
  };

  const _use=useItem;
  useItem=function(k) {
    const ok=_use.apply(this,arguments);
    if(ok&&uses[k]) safe(uses[k],mod);
    return ok;
  };

  const _world=updateWorld;
  updateWorld=function(dt) {
    _world.apply(this,arguments);

    if(!started) {
      started=true;
      guard();
      mods.filter(m=>m.on).forEach(run);
    }

    if(lastMap!==G.map) {
      lastMap=G.map;
      guard();
      maps.filter(m=>m.zone===G.map).forEach(m=>safe(m.fn));
    }

    for(let i=ticks.length-1;i>=0;i--) {
      try { ticks[i].fn(dt,mod); }
      catch(e) {
        log('每幀程式出錯，已停止：'+e.message,1);
        ticks.splice(i,1);
      }
    }

    for(const p of Object.values(pets)) {
      const q=p.g.position;
      const goal=new V3(P.pos.x+1.1,P.pos.y+p.fly,P.pos.z+1.1);
      if(q.distanceTo(goal)>15) q.copy(goal);
      else q.lerp(goal,Math.min(1,dt*4));

      p.cd-=dt;
      const t=mobs.find(m=>!m.dead&&m.pos.distanceTo(q)<p.range);
      const look=t?t.pos:P.pos;
      p.g.rotation.y=Math.atan2(look.x-q.x,look.z-q.z);

      if(t&&p.cd<=0) {
        p.cd=p.rate;
        particles(
          new V3(t.pos.x,t.pos.y+t.h/2,t.pos.z),
          0xffcc55,8,3
        );
        dmgMob(t,P.stats.atk*p.dmg,false,'ally');
      }
    }
  };

  /* 模組執行 */
  function stop(name) {
    for(const list of [ticks,maps])
      for(let i=list.length-1;i>=0;i--)
        if(list[i].owner===name) list.splice(i,1);

    for(const k in pets)
      if(pets[k].owner===name) mod.removePet(k);

    for(const k in models)
      mod.removeModel(k);
  }

  function run(m) {
    stop(m.name);
    owner=m.name;
    try {
      eval('(function (mod) {\n'+m.code+'\n})')(mod);
      log('執行了「'+m.name+'」');
    } catch(e) {
      log('「'+m.name+'」出錯：'+e.message,1);
    }
    flushDirty();
    owner='';
  }

  /* 範例 */
  const SAMPLES={
    '新怪物':`mod.monster('紫色大怪',{hp:200,atk:15,xp:100});
mod.spawn('紫色大怪',3);`,

    '新武器':`mod.weapon('彩虹劍',{
  power:3,
  color:0xff44aa,
  parts:[
    [.08,.25,.08,0,-.1,0,0x6b4a2b],
    [.3,.06,.1,0,.05,0,0xffd040],
    [.1,.8,.05,0,.48,0,0xff44aa]
  ],
  onHit:m=>{if(Math.random()<.2)mod.hurt(m,100);}
});
mod.give('彩虹劍');`,

    '寵物':`mod.pet('小黃',{color:0xffcc33,dmg:.5,fly:.8});`,

    '地形':`mod.block('水晶',{color:'#55eeff',glow:true});
const p=mod.at();
mod.hill(p.x+10,p.z,6,8,'水晶');`,

    '跑酷地圖':`const p=mod.at();
mod.block('跑酷石',{color:'#55ddaa'});
mod.parkour(p.x+5,p.y,p.z+5,25,'跑酷石',3);`,

    '新道具':`mod.item('彩虹糖',{
  icon:'🍬',
  desc:'回滿血魔',
  onUse:()=>mod.heal()
});
mod.give('彩虹糖',10);`,

    '大型平台':`const p=mod.at();
mod.block('草地平台',{color:'#55aa66'});
mod.platform(p.x+5,p.z+5,p.y,40,40,'草地平台');`,

    '3D模型':`const p=mod.at();
mod.model('我的模型',[
  [2,2,2,0,1,0,0xff0000],
  [1,1,1,0,3,0,0xffff00],
  [0.5,2,0.5,0,4,0,0x00ffff]
],p);`
  };

  /* UI */
  const nav=$('#tabs'),main=$('#mwMain');
  const btn=document.createElement('button');
  btn.type='button';
  btn.dataset.tab='mods';
  btn.title='模組';
  btn.innerHTML=
    '<span class="mie">🧩</span>'+
    '<span class="ml">模組</span>'+
    '<span class="ms" aria-hidden="true">模組</span>'+
    '<span class="bdg" hidden></span>';

  const bag=nav.querySelector('[data-tab="bag"]');
  if(bag) bag.after(btn);
  else nav.appendChild(btn);

  MN.name.mods='模組';

  const sec=document.createElement('section');
  sec.id='tab-mods';
  sec.className='panel';
  sec.hidden=true;

  sec.innerHTML=`<style>
#tab-mods input,#tab-mods textarea,#tab-mods select{
box-sizing:border-box;width:100%;background:var(--shade);
color:var(--ink);border:2px solid var(--line);
padding:8px;font:16px monospace;
user-select:text;-webkit-user-select:text
}
#tab-mods textarea{
min-height:220px;resize:vertical;margin:8px 0;white-space:pre
}
#tab-mods .mr{
display:flex;gap:8px;align-items:center;
flex-wrap:wrap;margin:6px 0
}
#tab-mods .mr b{flex:1}
#modLog{
max-height:130px;overflow:auto;
white-space:pre-wrap;user-select:text
}
</style>

<select id="modSample">
<option value="">插入範例…</option>
${Object.keys(SAMPLES).map(k=>`<option>${k}</option>`).join('')}
</select>

<div class="mr">
<input id="modName" placeholder="模組名稱">
</div>

<textarea id="modCode" spellcheck="false"
placeholder="在這裡寫 JavaScript，用 mod.xxx() 加東西"></textarea>

<div class="mr">
<button type="button" class="btn primary" id="modRun">
儲存並執行
</button>
</div>

<div class="mr">
<b>新手像素建造器</b>
<span>12×12 方格 → 遊戲地形</span>
</div>

<div class="mr">
<label>方塊顏色
<input id="pixelColor" type="color" value="#55ccff"
style="width:70px">
</label>
<button type="button" class="btn small" id="pixelClear">清空畫布</button>
<button type="button" class="btn primary" id="pixelPlace">放進遊戲</button>
</div>

<div id="pixelGrid"
style="display:grid;grid-template-columns:repeat(12,22px);
gap:2px;max-width:max-content;touch-action:manipulation">
</div>

<div class="mr">
<small>點格子上色；放進遊戲會把圖案放在角色附近的地面。</small>
</div>

<div id="modList"></div>
<pre id="modLog"></pre>`;

  main.appendChild(sec);
  const q=s=>sec.querySelector(s);

  for(const ev of ['keydown','keyup','keypress'])
    sec.addEventListener(ev,e=>{
      if(e.key!=='Escape') e.stopPropagation();
    });

  function list() {
    const box=q('#modList');
    box.textContent='';

    mods.forEach((m,i)=>{
      const row=document.createElement('div');
      row.className='mr';

      const b=document.createElement('b');
      b.textContent=m.name;
      row.appendChild(b);

      const add=(text,fn)=>{
        const x=document.createElement('button');
        x.type='button';
        x.className='btn small';
        x.textContent=text;
        x.onclick=()=>{fn();list();};
        row.appendChild(x);
      };

      add(m.on?'自動載入：開':'自動載入：關',()=>{
        m.on=!m.on;
        persist();
      });

      add('編輯',()=>{
        q('#modName').value=m.name;
        q('#modCode').value=m.code;
      });

      add('執行',()=>run(m));

      add('刪除',()=>{
        stop(m.name);
        mods.splice(i,1);
        persist();
        log('已刪除。已建造的地形需重新整理才會消失');
      });

      box.appendChild(row);
    });
  }

  q('#modSample').onchange=e=>{
    const k=e.target.value;
    if(k) {
      q('#modName').value=k;
      q('#modCode').value=SAMPLES[k];
    }
    e.target.value='';
  };

  q('#modRun').onclick=()=>{
    const name=q('#modName').value.trim()||'我的模組';
    const code=q('#modCode').value;
    let m=mods.find(x=>x.name===name);

    if(m) m.code=code;
    else mods.push(m={name,code,on:true});

    persist();
    list();
    run(m);
  };

  /* 新手像素編輯器 */
  const pixelState=Array.from({length:12},()=>Array(12).fill(false));
  const pg=q('#pixelGrid');

  function drawPixelGrid() {
    pg.textContent='';

    pixelState.forEach((row,y)=>row.forEach((on,x)=>{
      const cell=document.createElement('button');
      cell.type='button';

      cell.style.cssText=
        'width:22px;height:22px;padding:0;border:1px solid #777;'+
        'border-radius:3px;background:'+
        (on?(typeof on==='string'?on:q('#pixelColor').value):'#252a34');

      cell.title=(x+1)+','+(y+1);
      cell.setAttribute('aria-label','像素 '+(x+1)+','+(y+1));

      cell.onclick=()=>{
        pixelState[y][x]=
          pixelState[y][x]===q('#pixelColor').value
            ?false:q('#pixelColor').value;
        drawPixelGrid();
      };

      pg.appendChild(cell);
    }));
  }

  drawPixelGrid();

  q('#pixelClear').onclick=()=>{
    pixelState.forEach(r=>r.fill(false));
    drawPixelGrid();
  };

  q('#pixelColor').oninput=drawPixelGrid;

  q('#pixelPlace').onclick=()=>{
    try {
      const color=q('#pixelColor').value;
      const name='像素畫方塊';
      mod.block(name,{color,hard:1});
      mod.drawPixels(pixelState,name);
      log('像素圖已放到角色附近地面');
    } catch(e) {
      log(e.message,1);
    }
  };

  const _show=showTab;
  showTab=function(t) {
    if(t!=='mods') {
      sec.hidden=true;
      return _show.apply(this,arguments);
    }

    main.querySelectorAll(':scope > section[id^="tab-"]')
      .forEach(s=>s.hidden=s!==sec);

    nav.querySelectorAll('button[data-tab]')
      .forEach(x=>x.classList.toggle('on',x===btn));

    const h=$('#mwH');
    if(h) h.textContent='模組';

    list();
    log('模組工作台已開啟');
  };
}

const src=mj.textContent;
const i=src.lastIndexOf('})();');

if(i<0) return alert('找不到主程式結尾，沒有安裝。');

mj.textContent=
  src.slice(0,i)+
  ';try{('+modKit+')()}catch(e){console.error("[模組] 安裝失敗",e)}\n'+
  src.slice(i);

mj.dataset.mod='1';
console.log('[模組] 安裝好了，現在按開始遊戲');
})();
