/* 原點傳說 Origin Legend Mod Workbench V3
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
    try { localStorage.setItem(KEY, JSON.stringify(mods)); return true; }
    catch (e) { log('存不了模組：' + e.message, 1); }
  };

  const id = s => String(s).startsWith(P0) ? String(s) : P0 + s;
  const ticks = [], maps = [], hits = {}, uses = {}, pets = {}, models = Object.create(null), lines = [];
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

  const shapes={box:'方塊',ball:'球體',tube:'圓柱',cone:'圓錐'};
  const moves={still:'靜止',spin:'旋轉',swing:'擺動',slide:'往返',pulse:'脈動',kick:'射擊後座'};
  const modes={guard:'護衛 • 跟隨與攻擊',follow:'跟隨 • 不攻擊',place:'展示 • 固定位置'};
  const copy=o=>JSON.parse(JSON.stringify(o));
  function template(i){
    const names=['沙丘戰車 Tank','狙擊手 Sniper','螺旋槳飛機 Plane','戰鬥機 Fighter Jet','新模型'];
    const parts=[], dark='#233043',steel='#60748a',gold='#ffb642',ice='#5ae5ff',white='#ebf6ff',red='#ea5248',olive='#7e995c';
    function add(name,size,pos,color,shape='box',rot=[0,0,0],motion='still',axis='y',speed=1,amount=20){
      parts.push({name,size,pos,color,shape,rot,motion,axis,speed,amount});
    }
    if(i===0){
      add('裝甲',[1.65,.52,2.2],[0,.58,0],olive);
      add('砲塔',[1.18,.53,1.14],[0,1,.12],olive,'tube');
      add('艙蓋',[.55,.1,.55],[0,1.3,0],dark,'tube');
      add('主砲',[.16,.16,1.65],[0,1,-1],steel,'box',[0,0,0],'kick','z',1,.25);
      for(const s of [-1,1]){
        add('履帶',[.41,.64,2.36],[s*.86,.35,0],dark);
        add('頭燈',[.26,.13,.1],[s*.56,.65,-1.1],gold);
        for(let j=-2;j<=2;j++)add('輪軸',[.36,.12,.36],[s*1.05,.33,j*.45],steel,'tube',[0,0,90],'spin','x',.55);
      }
    }else if(i===1){
      for(const s of [-1,1]){
        add('軍靴',[.29,.56,.38],[s*.2,.28,0],dark);
        add('手臂',[.2,.22,.62],[s*.32,1.04,-.22],olive);
      }
      add('背心',[.63,.65,.45],[0,.83,0],olive);
      add('頭部',[.53,.5,.5],[0,1.4,0],dark);
      add('護目鏡',[.48,.12,.07],[0,1.44,-.25],ice);
      add('頭盔',[.68,.37,.65],[0,1.62,0],olive,'ball');
      add('槍托',[.2,.2,.87],[.24,1.12,-.54],steel);
      add('狙擊槍管',[.105,.105,1.17],[.24,1.14,-1.39],dark,'box',[0,0,0],'kick','z',1,.19);
      add('瞄準鏡',[.15,.48,.15],[.24,1.29,-.71],dark,'tube',[90,0,0]);
      add('鏡片',[.125,.04,.125],[.24,1.29,-.96],red,'tube',[90,0,0]);
    }else if(i===2||i===3){
      const jet=i===3;
      add('機身',[.63,.57,2.9],[0,.52,0],jet?steel:gold,'ball');
      add('駕駛艙',[.47,.44,1],[0,.74,-.42],ice,'ball');
      for(const s of [-1,1]){
        add('主翼',[1.94,.1,.7],[s*.94,.52,jet?.32:0],jet?white:red,'box',[0,-s*(jet?33:5),0]);
        add('尾翼',[.85,.08,.39],[s*.39,.55,1.13],steel,'box',[0,-s*21,0]);
        if(jet){
          add('垂尾',[.08,.57,.55],[s*.31,.84,1.02],red,'box',[24,0,-s*16]);
          add('引擎',[.36,1.55,.36],[s*.32,.45,.51],dark,'tube',[90,0,0]);
          add('尾焰',[.28,.74,.28],[s*.32,.45,1.58],ice,'cone',[90,0,0],'pulse','z',4,.29);
        }
      }
      if(!jet){
        add('方向舵',[.12,.65,.5],[0,.79,1.12],red);
        add('螺旋槳',[.11,1.58,.07],[0,.52,-1.45],dark,'box',[0,0,0],'spin','z',2.6);
        add('槳帽',[.2,.2,.22],[0,.52,-1.5],red,'ball');
      }
    }else add('核心',[1,1,1],[0,.5,0],ice);
    return {name:names[i],mode:i===4?'place':'guard',scale:1,lift:[0,0,1.9,2.4,0][i],range:[11,19,9,14,10][i],rate:[1.6,2,.6,.28,1][i],power:[2,3,.65,.4,1][i],parts};
  }
  function validate(d){
    function number(v,a,b,k){if(!Number.isFinite(v)||v<a||v>b)throw Error(k+' 需介於 '+a+' ~ '+b)}
    function choice(o,k){if(!Object.prototype.hasOwnProperty.call(o,k))throw Error('未知選項 '+k)}
    if(typeof d.name!=='string'||!d.name.trim())throw Error('請命名模型');
    choice(modes,d.mode);
    for(const [k,a,b] of [['scale',.05,10],['lift',0,20],['range',1,40],['rate',.1,30],['power',0,30]])number(d[k],a,b,k);
    if(!Array.isArray(d.parts)||!d.parts.length||d.parts.length>128)throw Error('需要 1 ~ 128 個零件');
    d.parts.forEach((p,i)=>{
      choice(shapes,p.shape);choice(moves,p.motion);
      if(typeof p.name!=='string'||!/^#[0-9a-f]{6}$/i.test(p.color)||!['x','y','z'].includes(p.axis))throw Error('檢查零件 '+(i+1)+' 名稱、色碼和軸');
      for(const [k,a,b] of [['size',.01,50],['pos',-50,50],['rot',-3600,3600]]){
        if(!Array.isArray(p[k])||p[k].length!==3)throw Error(k+' 需要 XYZ 三個數字');
        p[k].forEach(v=>number(v,a,b,(i+1)+' '+k));
      }
      number(p.speed,0,20,'speed');number(p.amount,-360,360,'amount');
    });
    return d;
  }
  function assemble(d){
    const g=new THREE.Group();
    g.scale.setScalar(d.scale);
    for(const p of d.parts){
      const geo=p.shape==='box'?new THREE.BoxGeometry():p.shape==='tube'?new THREE.CylinderGeometry(.5,.5,1,20):p.shape==='cone'?new THREE.ConeGeometry(.5,1,20):new THREE.SphereGeometry(.5,20,12);
      const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:p.color,roughness:.63}));
      g.add(mesh);
    }
    pose(g,d,0,0);
    return g;
  }
  function pose(g,d,t,kick){
    const rad=Math.PI/180;
    d.parts.forEach((p,i)=>{
      const m=g.children[i],a=p.axis,w=t*p.speed*2*Math.PI,v=p.amount*Math.sin(w);
      m.position.fromArray(p.pos);m.scale.fromArray(p.size);
      m.rotation.set(...p.rot.map(x=>x*rad),'XYZ');
      if(p.motion==='spin'||p.motion==='swing'){
        const axis=new THREE.Vector3();axis[a]=1;
        m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis,p.motion==='spin'?w:v*rad));
      }
      if(p.motion==='pulse')m.scale[a]*=Math.max(.01,1+v);
      if(p.motion==='slide')m.position[a]+=v;
      if(p.motion==='kick')m.position[a]+=kick*p.amount;
    });
  }
  function studio(data){
    const d=validate(copy(data)), key='studio:'+owner+':'+d.name;
    if(models[key]&&models[key].userData.step){
      const old=ticks.findIndex(x=>x.fn===models[key].userData.step);
      if(old!==-1)ticks.splice(old,1);
    }
    mod.removeModel(key);
    const g=assemble(d);
    models[key]=g;g.userData.owner=owner;scene.add(g);
    const slots=new Set(Object.values(models).map(m=>m.userData.escortSlot));
    let slot=0;
    while(slots.has(slot))slot++;
    if(d.mode!=='place')g.userData.escortSlot=slot;
    const offsetX=slot%2?-2:2,offsetZ=1+Math.floor(slot/2)*2.6;
    g.position.copy(P.pos);g.position.x+=offsetX;g.position.y+=d.lift;
    if(d.mode!=='place')g.position.z+=offsetZ;
    let t=0,cd=0,flash=0;
    const beam=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xffd562}));
    beam.visible=false;g.add(beam);
    const goal=new V3(),aim=new V3();
    const step=dt=>{
      if(models[key]!==g)return;
      t+=dt;cd-=dt;flash-=dt;
      if(!g.parent)scene.add(g);
      let target=null,best=d.range;
      if(d.mode!=='place'){
        goal.copy(P.pos);goal.x+=offsetX;goal.z+=offsetZ;
        goal.y+=d.lift+(d.lift ? .12*Math.sin(t*2):0);
        g.position.lerp(goal,g.position.distanceTo(goal)>12?1:1-Math.exp(-6*dt));
        if(d.mode==='guard'&&!P.dead)for(const m of mod.mobs()){
          const r=g.position.distanceTo(m.pos);
          if(r<best){best=r;target=m}
        }
        if(target){
          aim.copy(target.pos);aim.y+=(target.h||1)/2;
          g.rotation.y=Math.atan2(g.position.x-aim.x,g.position.z-aim.z);
          if(cd<=0){
            cd=d.rate;flash=.16;g.updateMatrixWorld(true);
            const end=g.worldToLocal(aim.clone()),from=new V3(0,.8,0);
            beam.position.copy(from).lerp(end,.5);
            beam.scale.set(.038,.038,end.distanceTo(from));
            beam.quaternion.setFromUnitVectors(new V3(0,0,1),end.sub(from).normalize());
            mod.hurt(target,P.stats.atk*d.power);
          }
        }else g.rotation.y=P.yaw||0;
      }
      beam.visible=flash>.07;
      pose(g,d,t,Math.max(0,flash/.16));
    };
    g.userData.step=step;mod.tick(step);
    return g;
  }

  const mod = {
    studio,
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
      g.userData.owner=owner;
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
      if(models[k].userData.owner===name)mod.removeModel(k);
  }

  function run(m) {
    stop(m.name);
    owner=m.name;
    let ok=true;
    try {
      eval('(function (mod) {\n'+m.code+'\n})')(mod);
      log('執行了「'+m.name+'」');
    } catch(e) {
      ok=false;stop(m.name);
      log('「'+m.name+'」出錯：'+e.message,1);
    }
    flushDirty();
    owner='';return ok;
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
#tab-mods [hidden]{display:none!important}
#tab-mods .studioArea{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(285px,100%),1fr))}
#tab-mods .studioArea>div{min-width:0}
#tab-mods input[type=color]{height:39px;padding:3px}
#tab-mods label{display:block}
#tab-mods [role=status]{color:var(--ink);overflow-wrap:anywhere}
#tab-mods summary{cursor:pointer;padding:10px 0}
#tab-mods select{margin:4px 0}
#tab-mods .btn{white-space:normal}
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

  const docs={
    log:['m','寫到下方紀錄，方便找錯',"'Hello!'"],
    at:['','取得玩家所在格的 x、y、z',''],
    map:['','取得目前地圖代號',''],
    toast:['m','顯示提示訊息',"'出發！'"],
    block:['name, options','註冊方塊，先命名再建造。可設 color、hard、glow',"'冰晶',{color:'#66eeff',glow:true}"],
    setBlock:['x,y,z,b','放置一格方塊','x+2,y,z,b'],
    fill:['x1,y1,z1,x2,y2,z2,b','用兩個對角填滿長方體','x+3,y,z,x+5,y+2,z+2,b'],
    hill:['cx,cz,radius,height,b','圓丘中心、半徑和高度','x+8,z,4,3,b'],
    line:['x1,y1,z1,x2,y2,z2,b','連接兩點','x+2,y,z,x+6,y+3,z,b'],
    platform:['x,z,y,w,d,b','平台的座標順序是 X、Z、Y，再填寬和深','x+2,z,y,5,5,b'],
    stairs:['x,y,z,count,width,b,axis','樓梯的級數、寬、方塊和方向',"x+2,y,z,5,2,b,'z'"],
    bridge:['x,y,z,length,width,b,axis','橋的長度、寬、方塊和方向',"x+2,y,z,8,3,b,'x'"],
    parkour:['x,y,z,count,b,gap','跳台數量與間距','x+3,y,z,8,b,2'],
    sphere:['cx,cy,cz,r,b','球心和半徑','x+6,y+3,z,3,b'],
    drawPixels:['grid,b','最多 64×64，0 代表空白，也可直接填色碼',"[[0,'#ffee44',0],['#ffee44','#ffee44','#ffee44']]"],
    onMap:['zone,fn','進入指定地圖時執行函式',"mod.map(),()=>mod.toast('歡迎回來')"],
    monster:['name, options','定義怪物的 hp、atk、def、xp、spd、parts',"'果凍',{hp:40,atk:2}"],
    spawn:['name,n','出發後生成已註冊的怪物，最多 30 隻',"'果凍',1","mod.monster('果凍',{hp:40,atk:2});"],
    weapon:['name, options','建立武器，可用 power、color、parts、onHit',"'星劍',{power:2,color:0xffbb44,parts:[[.1,1,.1,0,.5,0,0xffbb44]]}"],
    give:['name,n','出發後取得模組道具或裝備武器',"'莓果',2","mod.item('莓果',{hp:30});"],
    item:['name, options','道具可設定 icon、desc、hp、mp、onUse',"'莓果',{hp:30}"],
    pet:['name, options','跟隨寵物，設定 dmg 倍率、range 距離、rate 秒數、fly 高度',"'小星',{dmg:.5,range:7,rate:1,fly:1}"],
    removePet:['name','移除指定寵物',"'小星'"],
    model:['name,parts,position','方塊陣列，每個零件填寬、高、深、X、Y、Z、顏色',"'燈',[[.4,1,.4,0,.5,0,0xffcc33]],mod.at()"],
    removeModel:['name','移除指定的方塊模型',"'燈'"],
    tick:['fn','每幀執行，dt 是經過秒數。避免每幀新增物件',"(dt)=>{ elapsed+=dt; if(elapsed>=5){elapsed=0;mod.toast('5 秒')} }","let elapsed=0;"],
    heal:['','補滿生命與魔力',''], gold:['n','增加金幣','10'],
    mobs:['','取得還活著的怪物陣列',''],
    hurt:['monster,dmg','對怪物物件造成傷害','target,10','const target=mod.mobs()[0]; if(target) '],
    studio:['project','加入動畫模型。到 3D 工作室產生完整程式',JSON.stringify(template(4))]
  };
  const code=q('#modCode'),modName=q('#modName'),el=(tag,parent,txt)=>{
    const e=document.createElement(tag);parent.appendChild(e);if(txt!=null)e.textContent=txt;return e;
  };
  function button(parent,txt,fn,title=''){
    const b=el('button',parent,txt);b.type='button';b.className='btn small';b.title=title;
    b.onclick=()=>{try{fn()}catch(e){note.textContent=e.message;log(e.message,1)}};
    return b;
  }
  const bar=el('div',sec),note=el('div',sec),edit=el('div',sec),lab=el('div',sec);
  bar.className='mr';note.setAttribute('role','status');
  sec.prepend(bar,note,edit,lab);
  for(const e of [...sec.children])if(![bar,note,edit,lab,q('#modList'),q('#modLog')].includes(e)&&e.tagName!=='STYLE')edit.append(e);
  function tab(useLab){
    lab.hidden=!useLab;edit.hidden=useLab;note.textContent='';
    bEdit.classList.toggle('primary',!useLab);bLab.classList.toggle('primary',useLab);
    if(useLab)preview();
    main.scrollTop=0;
  }
  const bEdit=button(bar,'程式 • Code',()=>tab(false)),bLab=button(bar,'3D 工作室 • Studio',()=>tab(true));
  lab.hidden=true;bEdit.classList.add('primary');
  const guide=el('div',edit,'① 選範例或搜尋功能 → ② 檢查語法 → ③ 出發後儲存並執行。只執行你信任的程式。');
  edit.prepend(guide);
  const help=el('div',edit);code.before(help);
  const query=el('input',help),items=el('select',help),desc=el('div',help),actions=el('div',help);
  query.placeholder='搜尋功能 • 輸入中文或 mod.xxx';actions.className='mr';
  function hint(){
    const k=items.value;desc.textContent=k?docs[k][1]:'沒有相符的函式';
  }
  function search(){
    items.replaceChildren();
    for(const [k,v] of Object.entries(docs))if(('mod.'+k+' '+v[1]).toLowerCase().includes(query.value.toLowerCase().trim())){
      el('option',items,'mod.'+k+'('+v[0]+')').value=k;
    }
    hint();
  }
  query.oninput=search;items.onchange=hint;search();
  function suggest(){
    const m=code.value.slice(0,code.selectionStart).match(/mod\.(\w*)(?:\([^;\n]*)?$/);
    if(!m)return;
    const key=Object.keys(docs).find(k=>k.toLowerCase().startsWith(m[1].toLowerCase()));
    if(key){query.value='';search();items.value=key;hint()}
  }
  code.oninput=code.onclick=code.onkeyup=suggest;
  const live=el('small',edit);code.before(live);
  code.addEventListener('input',()=>{
    const prefix=code.value.slice(0,code.selectionStart).match(/mod\.(\w*)(?:\([^;\n]*)?$/);
    const k=items.value;
    live.textContent=prefix&&k&&k.toLowerCase().startsWith(prefix[1].toLowerCase())?'mod.'+k+'('+docs[k][0]+') • '+docs[k][1]:'';
  });
  button(actions,'插入範例',()=>{
    const k=items.value;if(!k)return;
    let [,,args,pre='']=docs[k];
    if(/\bb\b/.test(args)&&!pre)pre="const {x,y,z}=mod.at(); const b=mod.block('冰晶',{color:'#66eeff'});";
    let line='mod.'+k+'('+args+')';
    if(['at','map','mobs'].includes(k))line='mod.log(JSON.stringify('+line+(k==='mobs'?'.length':'')+'))';
    if(pre)line='{ '+pre+' '+line+'; }';else line+=';';
    const i=code.selectionStart,j=code.selectionEnd;
    const partial=code.value.slice(0,i).match(/mod\.\w*$/);
    code.setRangeText((partial?'':'\n')+line+'\n',i-(partial?.[0].length||0),j,'end');code.focus();
  });
  function syntax(s){new Function('mod',"'use strict';\n"+s)}
  button(actions,'檢查語法',()=>{syntax(code.value);note.textContent='語法通過。尚未執行。'});
  button(actions,'新草稿',()=>{if(!code.value||confirm('清空目前編輯區？已儲存的模組會保留。')){modName.value=code.value=''}});
  function saveMod(name,s){
    syntax(s);
    let m=mods.find(x=>x.name===name);
    if(m&&m.code!==s&&!confirm('覆寫「'+name+'」？'))return;
    if(m)m.code=s;else mods.push(m={name,code:s,on:true});
    const saved=persist();list();
    note.textContent=run(m)?(saved?'已儲存並執行 • ':'僅本次執行，儲存失敗 • ')+name:lines.at(-1);
  }
  const row=p=>{const e=el('div',p);e.className='mr';return e};
  el('div',lab,'① 選範本 → ② 點選零件調整 → ③ 放進遊戲。切換範本後可復原。');
  const picks=row(lab);
  let d=template(0),idx=0,undo=[],redo=[],playing=true,time=0,angle=.72,elev=.39,zoom=1;
  const area=el('div',lab);area.className='studioArea';
  const view=el('div',area),side=el('div',area),canvas=el('canvas',view);
  canvas.style.cssText='display:block;width:100%;height:260px;touch-action:none;border-radius:10px;background:#111b2e;cursor:grab';
  el('small',view,'拖曳旋轉 • 滾輪縮放 • 點一下選取。正面朝 −Z');
  const transport=row(view),play=button(transport,'暫停',()=>{playing=!playing;play.textContent=playing?'暫停':'播放'});
  button(transport,'−',()=>zoom=Math.min(8,zoom*1.25));
  button(transport,'＋',()=>zoom=Math.max(.15,zoom*.8));
  button(transport,'重設視角',()=>{zoom=1;angle=.72;elev=.39;fit()});
  const scrub=el('input',view);scrub.type='range';scrub.min=0;scrub.max=10;scrub.step=.01;scrub.value=0;scrub.title='動畫時間 0–10 秒';
  scrub.oninput=()=>{time=Number(scrub.value);playing=false;play.textContent='播放';paint()};
  const tools=row(view);
  const snapshot=()=>({d:copy(d),idx});
  function commit(data,n=idx,reset=false){
    validate(data);undo.push(snapshot());if(undo.length>60)undo.shift();redo=[];
    d=data;idx=n;refresh(reset);
  }
  function back(a,b){if(a.length){b.push(snapshot());({d,idx}=a.pop());refresh(true)}}
  const un=button(tools,'復原',()=>back(undo,redo)),re=button(tools,'重做',()=>back(redo,undo));
  function change(fn,n=idx){
    const data=copy(d);fn(data);commit(data,n);
  }
  button(tools,'複製零件',()=>change(o=>{const p=copy(o.parts[idx]);p.pos[0]+=.3;o.parts.push(p)},d.parts.length));
  button(tools,'刪除零件',()=>change(o=>o.parts.splice(idx,1),Math.max(0,idx-1)));
  const primitives=row(view);el('span',primitives,'新增');
  for(const [k,v] of Object.entries(shapes))button(primitives,v,()=>change(o=>{
    const p=template(4).parts[0];p.shape=k;p.name=v;p.pos[1]=1.6;p.size=[.5,.5,.5];o.parts.push(p);
  },d.parts.length));
  const props=el('div',view),selector=el('select',side),fields=el('div',side);
  selector.onchange=()=>{idx=+selector.value;inspector();highlight()};
  function field(parent,label,val,apply,options){
    const l=el('label',parent,label);l.style.cssText='flex:1;min-width:66px;font-size:13px';
    const input=el(options?'select':'input',l);
    if(options)for(const [k,v] of Object.entries(options))el('option',input,v).value=k;
    else if(typeof val==='number'){input.type='number';input.step='any'}
    else if(label==='顏色')input.type='color';
    input.value=val;
    input.onchange=()=>{
      try{change(o=>apply(o,typeof val==='number'?input.valueAsNumber:input.value))}
      catch(e){input.value=val;note.textContent=e.message}
    };
  }
  function inspector(){
    fields.replaceChildren();props.replaceChildren();selector.replaceChildren();
    d.parts.forEach((p,i)=>el('option',selector,(i+1)+' • '+p.name).value=i);
    selector.value=idx;
    const p=d.parts[idx],part=(r,k,label,opts)=>field(r,label,p[k],(o,v)=>o.parts[idx][k]=v,opts);
    const title=row(fields);part(title,'name','零件名稱');part(title,'color','顏色');part(title,'shape','形狀',shapes);
    for(const [k,label] of [['pos','位置'],['size','尺寸'],['rot','角度 °']]){
      const r=row(fields);
      p[k].forEach((v,i)=>field(r,label+' '+'XYZ'[i],v,(o,x)=>o.parts[idx][k][i]=x));
    }
    const anim=row(fields);part(anim,'motion','動畫',moves);part(anim,'axis','軸',{x:'X',y:'Y',z:'Z'});
    const params=row(fields);
    if(!['still','kick'].includes(p.motion))part(params,'speed','每秒週期');
    if(!['still','spin'].includes(p.motion))part(params,'amount',p.motion==='swing'?'擺角 °':p.motion==='pulse'?'縮放幅度 • 0.2 = 20%':'位移');
    el('small',fields,'動畫繞零件中心運作。後座在預覽中定期觸發，遊戲中隨護衛射擊觸發。');
    const setting=(r,k,label,opts)=>field(r,label,d[k],(o,v)=>o[k]=v,opts);
    setting(props,'name','模型名稱 • 改名可另存');
    setting(props,'mode','遊戲行為',modes);
    const a=row(props);setting(a,'scale','整體大小');setting(a,'lift','浮空高度');
    if(d.mode==='guard'){
      const b=row(props);setting(b,'range','射程');setting(b,'rate','間隔秒');setting(b,'power','攻擊倍率');
    }
  }
  const launch=row(lab),source=()=> 'mod.studio('+JSON.stringify(d,null,2)+');';
  button(launch,'儲存並放進遊戲',()=>saveMod('3D • '+d.name,source())).classList.add('primary');
  button(launch,'產生 JavaScript',()=>{
    if(code.value&&code.value!==source()&&!confirm('取代程式編輯區的內容？'))return;
    code.value=source();modName.value='3D • '+d.name;tab(false);code.focus();
  });
  const details=el('details',lab);el('summary',details,'進階 • 編輯或貼入模型 JSON');
  el('small',details,'按讀取可取得目前模型。按套用才會更新預覽。可以複製 JSON 到其他裝置。');
  const raw=el('textarea',details);raw.spellcheck=false;
  const read=()=>raw.value=JSON.stringify(d,null,2);
  details.ontoggle=()=>{if(details.open&&!raw.value)read()};
  button(details,'讀取目前模型',read);
  button(details,'套用 JSON',()=>commit(JSON.parse(raw.value),0,true));
  function reopen(m){
    const match=m.code.match(/^\s*mod\.studio\(([\s\S]+)\);?\s*$/);
    if(match){commit(JSON.parse(match[1]),0,true);tab(true)}
  }
  for(let i=0;i<5;i++)button(picks,template(i).name,()=>commit(template(i),0,true));
  let renderer,stage,cam,obj,drag,raf=0,last=0,radius=3;
  const center=new THREE.Vector3();
  function fit(){
    if(!obj)return;
    const b=new THREE.Box3().setFromObject(obj);
    b.getCenter(center);radius=Math.max(.12,b.getSize(new THREE.Vector3()).length()*.5);
  }
  function highlight(){
    obj?.children.forEach((m,i)=>m.material.emissive.setHex(i===idx?0x304035:0));
  }
  function refresh(reset){
    note.textContent='';un.disabled=!undo.length;re.disabled=!redo.length;inspector();
    if(!stage)return;
    if(obj){stage.remove(obj);disposeGroup(obj)}
    obj=assemble(d);stage.add(obj);highlight();
    if(reset){zoom=1;time=0;fit()}
    paint();
  }
  function paint(){
    if(!renderer||!canvas.clientWidth)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!h)return;
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.updateProjectionMatrix();
    const r=radius*zoom*2.85/Math.min(1,cam.aspect);
    cam.position.set(Math.sin(angle)*Math.cos(elev),Math.sin(elev),-Math.cos(angle)*Math.cos(elev)).multiplyScalar(r).add(center);
    cam.lookAt(center);pose(obj,d,time,Math.max(0,1-time%d.rate/.16));renderer.render(stage,cam);
  }
  function loop(now){
    raf=0;
    if(lab.hidden||sec.hidden||!canvas.getClientRects().length)return;
    if(playing){time+=Math.min(.06,(now-last)/1000);scrub.value=time%10}
    last=now;paint();raf=requestAnimationFrame(loop);
  }
  function preview(){
    if(!renderer){
      renderer=new THREE.WebGLRenderer({canvas,antialias:true});renderer.setClearColor(0x101c31);
      stage=new THREE.Scene();cam=new THREE.PerspectiveCamera(45,1,.005,50000);
      stage.add(new THREE.HemisphereLight(0xf2fbff,0x939bc5,1.1));
      const sun=new THREE.DirectionalLight(0xfff2da,1.15);sun.position.set(5,8,-4);stage.add(sun);
      stage.add(new THREE.GridHelper(12,24,0x54718e,0x243754));refresh(true);
    }
    if(!raf){last=performance.now();raf=requestAnimationFrame(loop)}
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,angle,elev};
  };
  canvas.onpointermove=e=>{
    if(!drag)return;
    angle=drag.angle+(e.clientX-drag.x)*.012;
    elev=Math.max(-1.5,Math.min(1.5,drag.elev+(e.clientY-drag.y)*.012));
  };
  canvas.onpointercancel=()=>drag=null;
  canvas.onpointerup=e=>{
    const a=drag;drag=null;if(!a||Math.hypot(e.clientX-a.x,e.clientY-a.y)>5)return;
    const b=canvas.getBoundingClientRect(),ray=new THREE.Raycaster();
    ray.setFromCamera({x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top)/b.height},cam);
    const hit=ray.intersectObjects(obj.children)[0];
    if(hit){idx=obj.children.indexOf(hit.object);inspector();highlight()}
  };
  canvas.onwheel=e=>{e.preventDefault();e.stopPropagation();zoom=Math.max(.15,Math.min(8,zoom*Math.exp(e.deltaY*.001)))};
  refresh(true);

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

      if(/^\s*mod\.studio\(/.test(m.code))add('3D 編輯',()=>{try{reopen(m)}catch(e){note.textContent=e.message}});
      add('編輯',()=>{
        tab(false);
        q('#modName').value=m.name;
        q('#modCode').value=m.code;
      });

      add('執行',()=>run(m));
      add('停止',()=>{stop(m.name);note.textContent='本次停止動畫、模型、寵物及更新。地形和已取得物品保留。'});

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
    if(k&&(!code.value||confirm('以範例取代目前編輯區？'))) {
      q('#modName').value=k;
      q('#modCode').value=SAMPLES[k];
    }
    e.target.value='';
  };

  q('#modRun').onclick=()=>{
    const name=q('#modName').value.trim()||'我的模組';
    const code=q('#modCode').value;
    try{saveMod(name,code)}catch(e){note.textContent=e.message;log(e.message,1)}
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
    if(!lab.hidden)preview();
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
