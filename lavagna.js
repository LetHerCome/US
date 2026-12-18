// Lavagna V1 — the couple's one board (founder, 03/11/2026; boards Main and
// LavagnaAperta): a tile at the top of the Noi bacheca, the board full screen
// over Noi, drawn with a finger by both. Each stroke is simplified here and
// saved when the finger lifts; the partner sees it in a second or two through
// the one Realtime channel (no moving finger live). Four colours, two widths,
// the eraser, undo of your own last stroke, «Pulisci» for both after a
// confirmation. «X ha disegnato sulla lavagna» at most every 2 hours
// (send-web-push decides). The widget «Lavagna» gets the drawing as two
// pictures, Pastello and Midnight. Server: 20261103205050_lavagna_v1.sql.
// Lavagna con le penne (founder, 03/12/2026, tavola «US · Lavagna nuova»):
// the board on top, cestino / annulla / ripeti and three widths under it,
// the portapenne at the bottom (matita, pennarello, stilografica, pennello,
// gesso, gomma) and the ruota dei colori: the couple's four colours or any
// colour as #rrggbb. Server: 20261203033331_lavagna_penne.sql.
(function(global,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  global.UsLavagna=api;api.install(global);
})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
// Board units: the server keeps x 0..1000 and y 0..1600 (the full screen's shape).
const BOARD=Object.freeze({w:1000,h:1600});
const COLORS=Object.freeze({rosa:'#ff7c96',lilla:'#a98bff',ambra:'#f3b76e',latte:'#f7efe9'});
// The widget on a light Home (Pastello): the same four, deep enough for cream paper.
const PASTEL=Object.freeze({rosa:'#e0567a',lilla:'#7a5ad9',ambra:'#d98a2e',latte:'#1a1020'});
const COLOR_NAMES=Object.freeze({rosa:'Rosa',lilla:'Lilla',ambra:'Ambra',latte:'Latte'});
// Noi, Fase B.2 (D12): the pens are you, your person, Noi and white. The
// keys the server keeps stay the same (no migration): rosa is the colour of
// «francesco», lilla of «beatrice» (person-colors.js TOKEN), ambra is now
// the colour of Noi, latte the white. The board is black in both themes, so
// the night colours; the widget on a light Home gets them deeper.
function deepen(hex,k=.3){
  const m=/^#?([0-9a-f]{6})$/i.exec(String(hex||'').trim());
  if(!m)return hex;
  const n=parseInt(m[1],16),ink=[26,16,32];
  return '#'+[(n>>16)&255,(n>>8)&255,n&255].map((c,i)=>Math.round(c*(1-k)+ink[i]*k).toString(16).padStart(2,'0')).join('');
}
function couplePalette(tokens={}){
  const pick=(v,d)=>/^#[0-9a-f]{6}$/i.test(String(v||'').trim())?String(v).trim():d;
  return Object.freeze({rosa:pick(tokens.rosa,COLORS.rosa),lilla:pick(tokens.lilla,COLORS.lilla),ambra:pick(tokens.noi,'#e17dd5'),latte:COLORS.latte});
}
function pastelOf(palette){return Object.freeze({rosa:deepen(palette.rosa),lilla:deepen(palette.lilla),ambra:deepen(palette.ambra),latte:PASTEL.latte});}
// The four pens in their order: yours, your person's, Noi, white.
const pensFor=role=>role==='beatrice'?['lilla','rosa','ambra','latte']:['rosa','lilla','ambra','latte'];
// Lavagna con le penne: 'pen' is the pennarello of V1 (its widths 1 and 2
// unchanged), the four new pens, the eraser; three widths each.
const SIZES=Object.freeze({
  matita:Object.freeze({1:3,2:5,3:8}),
  pen:Object.freeze({1:7,2:16,3:26}),
  stilografica:Object.freeze({1:5,2:9,3:14}),
  pennello:Object.freeze({1:16,2:28,3:44}),
  gesso:Object.freeze({1:9,2:15,3:24}),
  eraser:Object.freeze({1:40,2:90,3:140}),
});
const PENS=Object.freeze(['matita','pen','stilografica','pennello','gesso']);
const TOOL_NAMES=Object.freeze({matita:'Matita',pen:'Pennarello',stilografica:'Stilografica',pennello:'Pennello',gesso:'Gesso',eraser:'Gomma'});
const TOOL_HINTS=Object.freeze({matita:'sottile e granulosa',pen:'pieno, punta tonda',stilografica:'pennino inclinato',pennello:'largo e morbido',gesso:'ruvido come sulla lavagna',eraser:'cancella dove passi'});
const sizeOf=(tool,width)=>{const t=SIZES[tool]||SIZES.pen;return t[width]||t[1];};
const HEX=/^#[0-9a-f]{6}$/;
// The wheel's colours on their way to the server: hue 0..359, light 28..88.
function hslHex(h,sat,l){
  sat/=100;l/=100;
  const k=n=>(n+h/30)%12,a=sat*Math.min(l,1-l);
  const f=n=>l-a*Math.max(-1,Math.min(k(n)-3,Math.min(9-k(n),1)));
  return '#'+[f(0),f(8),f(4)].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('');
}
// The ink of a stroke: a key follows the couple's colours, a wheel colour is
// itself; on the light widget (deep) a wheel colour gets darker like the keys.
function inkOf(color,view){
  if(view.palette[color])return view.palette[color];
  const hex=String(color||'');
  if(!HEX.test(hex))return view.palette.latte;
  if(!view.deep)return hex;
  const n=parseInt(hex.slice(1),16),lum=(0.2126*((n>>16)&255)+0.7152*((n>>8)&255)+0.0722*(n&255))/255;
  return deepen(hex,lum>.78?.62:.3);
}
const LIMITS=Object.freeze({points:600,strokes:1500});
const PUSH_GAP_MS=2*60*60*1000,PUSH_IDLE_MS=8000;
const COLS='id,couple_id,author_id,tool,color,width,points,created_at';
const PAGE=500;

// ---------------------------------------------------------------- pure
// Ramer–Douglas–Peucker: the points a stroke needs to keep its shape.
function simplify(pts,eps){
  if(pts.length<3)return pts.slice();
  const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;
  const stack=[[0,pts.length-1]];
  while(stack.length){
    const [a,b]=stack.pop(),[ax,ay]=pts[a],[bx,by]=pts[b];
    const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
    let max=0,at=-1;
    for(let i=a+1;i<b;i++){
      const [px,py]=pts[i];
      const d=len?Math.abs(dy*px-dx*py+bx*ay-by*ax)/len:Math.hypot(px-ax,py-ay);
      if(d>max){max=d;at=i;}
    }
    if(at>0&&max>eps){keep[at]=1;stack.push([a,at],[at,b]);}
  }
  return pts.filter((_,i)=>keep[i]);
}
// Raw finger points (board units) → what the server keeps: whole units inside
// the board, simplified, 600 points at most. null when nothing was drawn.
function pack(raw){
  const pts=[];
  for(const p of raw||[]){
    if(!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1]))continue;
    const x=Math.round(Math.min(BOARD.w,Math.max(0,p[0]))),y=Math.round(Math.min(BOARD.h,Math.max(0,p[1])));
    const last=pts[pts.length-1];
    if(last&&last[0]===x&&last[1]===y)continue;
    pts.push([x,y]);
  }
  if(!pts.length)return null;
  let eps=1.2,out=simplify(pts,eps);
  while(out.length>LIMITS.points){eps*=1.6;out=simplify(pts,eps);}
  return out.flat();
}
function unpack(flat){const out=[];for(let i=0;i+1<(flat||[]).length;i+=2)out.push([flat[i],flat[i+1]]);return out;}
// What the pen drew (the eraser never widens it), with half a stroke around.
function contentBox(strokes){
  let box=null;
  for(const s of strokes||[]){
    if(s.tool==='eraser'||!Array.isArray(s.points))continue;
    const r=sizeOf(s.tool,s.width)/2;
    for(let i=0;i+1<s.points.length;i+=2){
      const x=s.points[i],y=s.points[i+1];
      if(!box)box={x0:x-r,y0:y-r,x1:x+r,y1:y+r};
      else{box.x0=Math.min(box.x0,x-r);box.y0=Math.min(box.y0,y-r);box.x1=Math.max(box.x1,x+r);box.y1=Math.max(box.y1,y+r);}
    }
  }
  return box;
}
// The part of the board the tile and the widget show, at their shape
// (aspect = width / height): the drawing with some air, never closer than
// half the board, so a dot stays a dot. Empty: the top of the board.
function frame(strokes,aspect){
  const box=contentBox(strokes);
  if(!box)return {x:0,y:0,w:BOARD.w,h:BOARD.w/aspect};
  const PAD=48,MIN=500;
  let w=Math.max(box.x1-box.x0+PAD*2,MIN),h=Math.max(box.y1-box.y0+PAD*2,MIN);
  if(w/h>aspect)h=w/aspect;else w=h*aspect;
  const cx=(box.x0+box.x1)/2,cy=(box.y0+box.y1)/2;
  return {x:cx-w/2,y:cy-h/2,w,h};
}
// The words of the rest of US (i18n-en has them): "proprio ora", "5 min fa".
function ago(at,now=Date.now()){
  const t=Date.parse(at||'');
  if(!Number.isFinite(t))return '';
  const min=Math.floor(Math.max(0,now-t)/60000);
  if(min<1)return 'proprio ora';
  if(min<60)return `${min} min fa`;
  const h=Math.floor(min/60);
  if(h<24)return h===1?'1 ora fa':`${h} ore fa`;
  const d=Math.floor(h/24);
  return d===1?'1 giorno fa':`${d} giorni fa`;
}
const newest=strokes=>{let last=null;for(const s of strokes||[])if(s.created_at&&(!last||s.created_at>=last.created_at))last=s;return last;};
// The board row (written by the server on every deletion): the partner's
// undo names the stroke, «Pulisci» says when; nothing readable → reload.
function applyBoard(strokes,row,state){
  const revision=Number(row?.revision)||0;
  if(revision<=(Number(state?.revision)||0))return {strokes,reload:false,revision:Number(state?.revision)||0,clearedAt:state?.clearedAt||''};
  const removed=Array.isArray(row.removed)?new Set(row.removed):null;
  const cleared=row.cleared_at&&row.cleared_at!==state?.clearedAt?String(row.cleared_at):'';
  const clearedMs=cleared?Date.parse(cleared):NaN;
  const next=strokes.filter(s=>!(removed&&removed.has(s.id))&&!(cleared&&!s.pending&&Date.parse(s.created_at)<=clearedMs));
  return {strokes:next,reload:!removed&&!cleared,revision,clearedAt:cleared||state?.clearedAt||''};
}
const pushDue=(lastAt,now=Date.now())=>!lastAt||now-lastAt>=PUSH_GAP_MS;
// A failed insert: the board is full, the row is already there (a resend
// after a lost answer: the id is ours), the server said no for good, or the
// network (and anything else) failed and the stroke waits to be sent again.
function saveOutcome(error){
  if(!error)return 'ok';
  const code=String(error.code||''),text=String(error.message||'');
  if(/lavagna_full/.test(text))return 'full';
  if(code==='23505'||/duplicate key/i.test(text))return 'duplicate';
  if(/^(22|23|42|P0)/.test(code))return 'drop';
  return 'retry';
}

// A stroke on a 2D canvas: curves through the midpoints, a dot for a tap.
function trace(ctx,pts,view){
  const n=Math.floor(pts.length/2),X=i=>(pts[i*2]-view.x)*view.scale,Y=i=>(pts[i*2+1]-view.y)*view.scale;
  if(!n)return;
  ctx.beginPath();
  if(n===1){ctx.arc(X(0),Y(0),ctx.lineWidth/2,0,Math.PI*2);ctx.fill();return;}
  ctx.moveTo(X(0),Y(0));
  for(let i=1;i<n-1;i++)ctx.quadraticCurveTo(X(i),Y(i),(X(i)+X(i+1))/2,(Y(i)+Y(i+1))/2);
  ctx.lineTo(X(n-1),Y(n-1));
  ctx.stroke();
}
// The same curve trace() draws, as a polyline (the stilografica's nib).
function smooth(pts,view){
  const n=Math.floor(pts.length/2),P=i=>[(pts[i*2]-view.x)*view.scale,(pts[i*2+1]-view.y)*view.scale];
  if(n<3)return Array.from({length:n},(_,i)=>P(i));
  const out=[P(0)];let from=P(0);
  for(let i=1;i<n-1;i++){
    const c=P(i),next=P(i+1),to=[(c[0]+next[0])/2,(c[1]+next[1])/2];
    for(let t=1;t<=4;t++){const u=t/4,a=(1-u)*(1-u),b=2*(1-u)*u,e=u*u;out.push([a*from[0]+b*c[0]+e*to[0],a*from[1]+b*c[1]+e*to[1]]);}
    from=to;
  }
  out.push(P(n-1));
  return out;
}
// Stilografica: a flat nib at 45°, swept along the line (thin going up to
// the right, full coming down), every piece turned the same way so the
// overlaps add up; a hairline keeps the thin side visible.
function nib(ctx,pts,view,w){
  const line=smooth(pts,view),nx=Math.SQRT1_2*w/2,ny=-Math.SQRT1_2*w/2;
  if(!line.length)return;
  ctx.beginPath();
  if(line.length===1){const [x,y]=line[0];ctx.moveTo(x-nx,y-ny);ctx.lineTo(x+nx,y+ny);ctx.lineWidth=Math.max(1,w*.3);ctx.stroke();return;}
  for(let i=0;i+1<line.length;i++){
    const [ax,ay]=line[i],[bx,by]=line[i+1];
    const q=[[ax+nx,ay+ny],[bx+nx,by+ny],[bx-nx,by-ny],[ax-nx,ay-ny]];
    if((bx-ax)*ny-(by-ay)*nx<0)q.reverse();
    ctx.moveTo(q[0][0],q[0][1]);for(let j=1;j<4;j++)ctx.lineTo(q[j][0],q[j][1]);ctx.closePath();
  }
  ctx.fill();
  ctx.lineWidth=Math.max(1,w*.18);
  ctx.beginPath();ctx.moveTo(line[0][0],line[0][1]);for(let i=1;i<line.length;i++)ctx.lineTo(line[i][0],line[i][1]);ctx.stroke();
}
// Matita and gesso: the ink with the grain of the paper (or of the chalk),
// one small tile per colour, the same everywhere (a fixed seed).
const grains=new Map();
function grain(ctx,color,kind,cell){
  const key=kind+'|'+color+'|'+cell;
  if(grains.has(key))return grains.get(key);
  const doc=typeof document!=='undefined'?document:null;
  const c=doc?.createElement?.('canvas'),size=40;
  const g=c?.getContext?.('2d');
  if(!g||typeof ctx.createPattern!=='function')return color;
  c.width=c.height=size*cell;
  let seed=kind==='gesso'?4:9;
  const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  const holes=kind==='gesso'?.26:.2,soft=kind==='gesso'?.62:.55;
  g.fillStyle=color;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const r=rnd();if(r<holes)continue;g.globalAlpha=r<holes+.25?soft:1;g.fillRect(x*cell,y*cell,cell,cell);}
  const pattern=ctx.createPattern(c,'repeat')||color;
  if(grains.size>48)grains.clear();
  grains.set(key,pattern);
  return pattern;
}
// Strokes in their order on a transparent layer: the eraser cuts through the
// ink only, the board's colour stays under it. view.k: thicker for the widget.
function paint(ctx,strokes,view){
  ctx.lineCap='round';ctx.lineJoin='round';
  const cell=Math.max(1,Math.round(view.scale*2.2));
  for(const s of strokes){
    ctx.globalCompositeOperation=s.tool==='eraser'?'destination-out':'source-over';
    // A stroke waiting for the network: lighter until it is saved.
    const fade=s.waiting&&s.tool!=='eraser'?.45:1;
    ctx.globalAlpha=fade;
    const color=s.tool==='eraser'?'#000':inkOf(s.color,view);
    const w=sizeOf(s.tool,s.width)*view.scale*(view.k||1);
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=w;
    if(s.tool==='stilografica'){nib(ctx,s.points,view,w);continue;}
    if(s.tool==='pennello'){
      // Pennello: wide and soft at the edges, a little transparent, a fuller core.
      ctx.save();ctx.globalAlpha=fade*.6;ctx.shadowColor=color;ctx.shadowBlur=w*.45;trace(ctx,s.points,view);ctx.restore();
      ctx.globalAlpha=fade*.4;ctx.lineWidth=w*.42;trace(ctx,s.points,view);
      continue;
    }
    if(s.tool==='matita'||s.tool==='gesso'){
      const ink=grain(ctx,color,s.tool,cell);
      ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.globalAlpha=fade*(s.tool==='matita'?.9:1);
    }
    trace(ctx,s.points,view);
  }
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.shadowBlur=0;
}

function install(w){
  const d=w.document;
  if(!d?.body)return;
  const api=w.UsLavagna,$=id=>d.getElementById(id);
  const db=()=>typeof sb!=='undefined'?sb:null;
  // The couple's colours as person-colors.js puts them on <html> (inline,
  // so the day theme's dustier ones never reach the black board).
  function palette(){
    const st=d.documentElement?.style;
    return couplePalette({rosa:st?.getPropertyValue?.('--us-rosa'),lilla:st?.getPropertyValue?.('--us-lilla'),noi:st?.getPropertyValue?.('--us-noi')});
  }
  const me=()=>w.usProfile?.id||'';
  const key=()=>w.usProfile?`${w.usProfile.id}:${w.usProfile.couple_id}`:'';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // gone: ids taken back here (undo, «Pulisci»), so their late Realtime echo never brings them back.
  let strokes=[],loaded=false,loading=null,owner='',board={revision:0,clearedAt:''},gone=new Set();
  // lastPen: the pen the gomma goes back to; redo: my undone strokes, newest last.
  let tool='pen',color='rosa',width=2,active=null,current=null,frameAsked=false,penPicked=false,lastPen='pen',redo=[];
  let hue=350,light=74;
  let saveChain=Promise.resolve(),outbox=[],pushTimer=0,pushStroke='',pushedAt=0;
  let widgetTimer=0,widgetSignature='',dpr=1,scale=1;
  const PUSH_KEY=()=>`us:lavagna:v1:push:${me()}`;
  // This person's last push, read when needed (the profile arrives after this script).
  const lastPushAt=()=>{let stored=0;try{stored=Number(w.localStorage?.getItem(PUSH_KEY()))||0;}catch(_){}return Math.max(stored,pushedAt);};

  const nameOf=id=>{
    if(!id)return '';
    if(id===me())return 'Tu';
    try{
      const p=w.UsCoupleContext?.snapshot?.()?.profiles?.find(x=>x.id===id);
      return p?(w.usIdentity?.()?.nameForRole?.(p.role)||'La tua persona'):'La tua persona';
    }catch(_){return 'La tua persona';}
  };
  const lastLine=()=>{const s=newest(strokes);return s?{who:nameOf(s.author_id),when:ago(s.created_at)}:null;};

  // ---------------------------------------------------------------- data
  async function load({force=false}={}){
    const client=db(),k=key();
    if(!client||!k)return false;
    if(owner&&owner!==k)reset();
    if(loaded&&!force)return true;
    if(loading)return loading;
    loading=(async()=>{
      const cid=w.usProfile.couple_id,rows=[];
      for(let from=0;from<LIMITS.strokes;from+=PAGE){
        const {data,error}=await client.from('lavagna_strokes').select(COLS).eq('couple_id',cid).order('created_at',{ascending:true}).order('id',{ascending:true}).range(from,from+PAGE-1);
        if(error){console.warn('[US Lavagna]',error);return false;}
        rows.push(...(data||[]));
        if((data||[]).length<PAGE)break;
      }
      const {data:row}=await client.from('lavagna_boards').select('revision,cleared_at').eq('couple_id',cid).maybeSingle();
      if(key()!==k)return false;
      const pending=strokes.filter(s=>s.pending&&!rows.some(r=>r.id===s.id));
      strokes=[...rows,...pending];
      board={revision:Number(row?.revision)||0,clearedAt:row?.cleared_at||''};
      loaded=true;owner=k;
      changed({widget:true});
      return true;
    })();
    try{return await loading;}finally{loading=null;}
  }
  // The partner's stroke (and the echo of mine, already here by its id).
  function onStroke(payload){
    const row=payload?.new;
    if(!row?.id||!loaded||row.couple_id!==w.usProfile?.couple_id||gone.has(row.id))return;
    const at=strokes.findIndex(s=>s.id===row.id);
    if(at>=0){if(!strokes[at].pending)strokes[at]=row;return;}
    const last=newest(strokes);
    strokes.push(row);
    if(last&&row.created_at<last.created_at)strokes.sort((a,b)=>((a.pending?1:0)-(b.pending?1:0))||String(a.created_at).localeCompare(String(b.created_at)));
    changed({widget:true,added:row});
  }
  function onBoard(payload){
    const row=payload?.new;
    if(!row||!loaded||row.couple_id!==w.usProfile?.couple_id)return;
    const out=applyBoard(strokes,row,board);
    board={revision:out.revision,clearedAt:out.clearedAt};
    if(out.reload){load({force:true});return;}
    if(out.strokes.length!==strokes.length){strokes=out.strokes;changed({widget:true});}
  }
  function reset(){
    strokes=[];loaded=false;owner='';board={revision:0,clearedAt:''};gone=new Set();current=null;active=null;outbox=[];redo=[];
    clearTimeout(pushTimer);pushStroke='';pushedAt=0;clearTimeout(widgetTimer);widgetSignature='';placed=null;
    if(opened()){root.classList.remove('open');root.setAttribute('aria-hidden','true');}
    paintTile();
  }

  // Saved one after another, in the order they were drawn. Without network a
  // stroke stays on the board, lighter, and waits in the outbox with the ones
  // after it; they leave in order when the network is back, at the next
  // stroke or when US comes back to the front. The id is made here, so a
  // resend never makes a copy.
  function commit(points){
    const flat=pack(points);
    if(!flat)return;
    // A new stroke: what was undone can no longer come back.
    if(place({tool,color:tool==='eraser'?null:color,width,points:flat})){redo=[];remember(color);}
  }
  function place(base){
    if(strokes.length>=LIMITS.strokes){say('La lavagna è piena: puliscila per continuare');return false;}
    const s={id:w.crypto?.randomUUID?.()||fallbackId(),tool:base.tool,color:base.color,width:base.width,points:base.points,author_id:me(),created_at:null,pending:true};
    strokes.push(s);outbox.push(s);
    changed({added:s});
    flush();
    return true;
  }
  // Ripeti: my last undone stroke comes back, as a new stroke.
  function redoLast(){
    const s=redo.pop();
    if(!s)return;
    if(!place(s))redo.push(s);
  }
  function flush(){
    saveChain=saveChain.then(async()=>{
      while(outbox.length){
        const s=outbox[0];
        // Undone before it left: it never reaches the server.
        if(!strokes.includes(s)){outbox.shift();continue;}
        if(await save(s)==='retry')return;
        outbox.shift();
      }
    }).catch((error)=>console.warn('[US Lavagna] save',error)); // giro 02/12: one error must not stop every later stroke
    return saveChain;
  }
  async function save(s){
    const client=db();
    if(!client)return 'retry';
    const {data,error}=await client.from('lavagna_strokes').insert({id:s.id,couple_id:w.usProfile.couple_id,tool:s.tool,color:s.color,width:s.width,points:s.points}).select(COLS).single();
    let row=data,outcome=error||!data?saveOutcome(error||{}):'ok';
    if(outcome==='duplicate'){
      // Already saved (the answer was lost): take the server's row.
      const again=await client.from('lavagna_strokes').select(COLS).eq('id',s.id).maybeSingle();
      row=again?.data||null;
    }
    if(outcome==='retry'){
      console.warn('[US Lavagna] save, waiting',error);
      if(!s.waiting){s.waiting=true;if(strokes.includes(s))changed({});}
      say('Senza rete: il tratto resta qui e parte appena torna la connessione.');
      return 'retry';
    }
    if(outcome==='full'||outcome==='drop'){
      console.warn('[US Lavagna] save',error);
      const was=strokes.includes(s);
      strokes=strokes.filter(x=>x!==s);
      say(outcome==='full'?'La lavagna è piena: puliscila per continuare':'Tratto non salvato. Riprova tra poco.');
      if(was)changed({});
      return outcome;
    }
    s.saved=true;
    const wasWaiting=s.waiting;delete s.waiting;
    const at=strokes.indexOf(s);
    if(at<0)return 'ok';
    // A duplicate whose row could not be read: it stays, the next load brings it.
    if(!row){if(wasWaiting)changed({});return 'ok';}
    strokes[at]=row;
    changed(wasWaiting?{widget:true}:{widget:true,quiet:true});
    pushLater(row.id);
    return 'ok';
  }
  function fallbackId(){
    const b=new Uint8Array(16);(w.crypto||globalThis.crypto).getRandomValues(b);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
    const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
    return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
  }
  // Undo: my last stroke goes at once; the server takes back the same one.
  function undo(){
    const mine=[...strokes].reverse().find(s=>s.author_id===me());
    if(!mine)return;
    strokes=strokes.filter(s=>s!==mine);gone.add(mine.id);
    redo.push({tool:mine.tool,color:mine.color,width:mine.width,points:mine.points});
    if(redo.length>50)redo.shift();
    changed({widget:true});
    // After the saves in flight: a stroke still waiting is simply never sent.
    saveChain=saveChain.then(async()=>{
      const client=db();
      if(!client||(mine.pending&&!mine.saved))return;
      const {data,error}=await client.rpc('lavagna_undo');
      if(error)console.warn('[US Lavagna] undo',error);
      if(error||data!==mine.id)load({force:true});
    }).catch((error)=>console.warn('[US Lavagna] undo',error));
  }
  async function clearAll(){
    const ok=await (w.UsUiFoundation?.confirm?.({kicker:'Lavagna',title:'Pulire la lavagna?',body:'Il disegno sparisce per tutti e due.',confirmLabel:'Pulisci',tone:'danger'})??Promise.resolve(w.confirm?.('Pulire la lavagna?')));
    if(!ok)return;
    await saveChain;
    const client=db();
    if(!client)return;
    const before=strokes;
    const queued=outbox;
    // What waits for the network was drawn before the cleaning: it goes too.
    strokes=strokes.filter(s=>s.pending&&!s.waiting);before.forEach(s=>{if(!s.pending)gone.add(s.id);});redo=[];
    outbox=outbox.filter(s=>strokes.includes(s));
    changed({widget:true});
    const {error}=await client.rpc('lavagna_clear');
    if(error){outbox=queued;console.warn('[US Lavagna] clear',error);strokes=before;before.forEach(s=>gone.delete(s.id));changed({widget:true});say('Non riesco a pulire la lavagna adesso.');}
  }

  // «X ha disegnato sulla lavagna»: once the drawing pauses (or US closes),
  // never twice in 2 hours from this phone. The server keeps the real limit.
  function pushLater(id){
    pushStroke=id;clearTimeout(pushTimer);
    if(!pushDue(lastPushAt()))return;
    pushTimer=setTimeout(sendPush,PUSH_IDLE_MS);
  }
  function sendPush(){
    clearTimeout(pushTimer);
    const id=pushStroke;pushStroke='';
    if(!id||!pushDue(lastPushAt())||typeof w.sendWebPushEvent!=='function')return;
    pushedAt=Date.now();
    try{w.localStorage?.setItem(PUSH_KEY(),String(pushedAt));}catch(_){}
    w.sendWebPushEvent?.('lavagna',id);
  }

  // ---------------------------------------------------------------- full screen
  const root=d.createElement('div');
  root.id='usLavagna';root.className='us-lav-overlay';
  root.setAttribute('aria-hidden','true');root.setAttribute('data-us-modal','');root.setAttribute('data-us-motion-surface','');
  const swatch=(c,i)=>`<button type="button" class="us-lav-swatch" data-lav-color="${c}" data-lav-pen="${i}" aria-label="${COLOR_NAMES[c]}" aria-pressed="false"><span style="--c:${COLORS[c]}"></span><b translate="no"></b></button>`;
  // The portapenne (tavola «US · Lavagna nuova»): each pen drawn standing, its tip in the ink (.ink).
  const PEN_ART={
    matita:'<path d="M21 4 L28 30 H14 Z" fill="#e8c69d"/><path class="ink" d="M21 4 L24 15 H18 Z"/><rect x="14" y="30" width="14" height="110" fill="#2a1a26"/><rect x="14" y="30" width="4.6" height="110" fill="#3a2735"/><rect class="ink" x="14" y="30" width="14" height="5"/>',
    pen:'<path class="ink" d="M16 8 Q21 2 26 8 V20 H16 Z"/><path d="M13 20 H29 L31 34 H11 Z" fill="#cfc4bd"/><rect x="10" y="34" width="22" height="106" rx="4" fill="#f7efe9"/><rect class="ink" x="10" y="52" width="22" height="16"/><rect x="26" y="34" width="6" height="106" fill="#000" opacity=".08"/>',
    stilografica:'<path d="M21 2 C26 12 27 20 26 28 H16 C15 20 16 12 21 2 Z" fill="#d9b26a"/><path d="M21 9 V24" stroke="#5a3d16" stroke-width="1.2"/><circle cx="21" cy="24" r="1.8" fill="#5a3d16"/><path class="ink" d="M15 28 H27 L28 40 H14 Z"/><rect x="14" y="40" width="14" height="100" rx="6" fill="#1a1020" stroke="rgba(247,239,233,.16)"/><rect x="20" y="58" width="2" height="38" rx="1" fill="#d9b26a"/>',
    pennello:'<path class="ink" d="M21 2 C29 12 29 26 27 34 H15 C13 26 13 12 21 2 Z"/><path d="M17 30 C17 22 19 14 21 8" stroke="#000" stroke-opacity=".18" stroke-width="1.2" fill="none"/><rect x="14" y="34" width="14" height="20" rx="2" fill="#bfb6b0"/><rect x="14" y="40" width="14" height="2" fill="#8d8580"/><path d="M15 54 H27 L25 140 H17 Z" fill="#c9895a"/><path d="M15 54 H19 L18.5 140 H17 Z" fill="#dca476"/>',
    gesso:'<path class="ink" d="M11 40 L14 36 L17 39 L21 34 L25 38 L28 35 L31 40 V140 H11 Z"/><rect x="11" y="40" width="20" height="100" fill="#fff" opacity=".12"/><circle cx="16" cy="58" r="1.2" fill="#000" opacity=".15"/><circle cx="25" cy="72" r="1" fill="#000" opacity=".15"/><circle cx="19" cy="90" r="1.4" fill="#000" opacity=".12"/>',
    eraser:'<rect x="8" y="44" width="26" height="40" rx="7" fill="#f2a7b6"/><rect x="8" y="70" width="26" height="70" fill="#4b7ccf"/><rect x="8" y="70" width="26" height="4" fill="#f7efe9" opacity=".6"/>',
  };
  const penButton=t=>`<button type="button" class="us-lav-pen" role="radio" data-lav-tool="${t}"${t==='eraser'?' data-lav-eraser':''} aria-label="${TOOL_NAMES[t]}" aria-checked="false"><svg viewBox="0 0 42 140" width="42" height="140" aria-hidden="true">${PEN_ART[t]}</svg></button>`;
  const icon=(name,d)=>`<svg class="us-lav-ico" data-lav-ico="${name}" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  root.innerHTML=`<section class="us-lav-sheet" role="dialog" aria-modal="true" aria-labelledby="usLavagnaTitle" data-us-modal-panel>
    <header class="us-lav-head">
      <button type="button" class="us-lav-back" data-lav-close aria-label="Torna a Noi"><span class="us-icon" data-us-icon="caret-left" aria-hidden="true"></span></button>
      <div class="us-lav-titles"><h2 id="usLavagnaTitle">La lavagna</h2><small class="us-lav-last" id="usLavagnaLast" aria-live="polite"></small></div>
    </header>
    <div class="us-lav-stage" id="usLavagnaStage">
      <div class="us-lav-board" id="usLavagnaBoard">
        <canvas class="us-lav-canvas" id="usLavagnaCanvas" role="img" aria-label="La vostra lavagna"></canvas>
        <p class="us-lav-hint" id="usLavagnaHint" hidden><b>La lavagna è vuota</b><span>Disegnate qualcosa: lo vedete tutti e due</span></p>
        <span class="us-lav-who" id="usLavagnaWho" aria-hidden="true"></span>
        <ul class="us-postits is-board is-big" id="usLavagnaNotes" aria-label="Post-it"></ul>
        <button type="button" class="us-lav-postit" data-lav-postit><span class="us-icon" data-us-icon="plus" aria-hidden="true"></span><span>Post-it</span></button>
      </div>
    </div>
    <div class="us-lav-actions">
      <div class="us-lav-group" role="toolbar" aria-label="Azioni della lavagna">
        <button type="button" class="us-lav-act us-lav-clear" data-lav-clear aria-label="Pulisci la lavagna">${icon('trash','<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5"/>')}</button>
        <button type="button" class="us-lav-act" data-lav-undo aria-label="Annulla l’ultimo tratto">${icon('undo','<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>')}</button>
        <button type="button" class="us-lav-act" data-lav-redo aria-label="Ripeti il tratto annullato">${icon('redo','<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>')}</button>
      </div>
      <div class="us-lav-group" role="radiogroup" aria-label="Spessore">
        <button type="button" class="us-lav-size" role="radio" data-lav-width="1" aria-label="Sottile" aria-checked="false"><span></span></button>
        <button type="button" class="us-lav-size is-mid" role="radio" data-lav-width="2" aria-label="Medio" aria-checked="false"><span></span></button>
        <button type="button" class="us-lav-size is-thick" role="radio" data-lav-width="3" aria-label="Spesso" aria-checked="false"><span></span></button>
      </div>
    </div>
    <div class="us-lav-tray">
      <p class="us-lav-toolname" id="usLavagnaTool" aria-live="polite"></p>
      <div class="us-lav-pens" role="radiogroup" aria-label="Penne">${[...PENS,'eraser'].map(penButton).join('')}</div>
      <span class="us-lav-shelf" aria-hidden="true"></span>
      <button type="button" class="us-lav-wheelbtn" data-lav-wheel aria-label="Scegli il colore" aria-expanded="false" aria-controls="usLavagnaColors"><span></span></button>
    </div>
    <div class="us-lav-colors" id="usLavagnaColors" hidden>
      <span class="us-lav-scrim" data-lav-wheel-close aria-hidden="true"></span>
      <section class="us-lav-colorsheet" role="dialog" aria-labelledby="usLavagnaColorsTitle">
        <div class="us-lav-colorhead"><h3 id="usLavagnaColorsTitle">Colore</h3><button type="button" class="us-lav-done" data-lav-wheel-close>Fatto</button></div>
        <div class="us-lav-wheelrow">
          <div class="us-lav-ring" id="usLavagnaRing" role="slider" tabindex="0" aria-label="Tinta" aria-valuemin="0" aria-valuemax="359" aria-valuenow="0"><span class="us-lav-ringhole"></span><span class="us-lav-ringink"></span><span class="us-lav-knob"></span></div>
          <div class="us-lav-lightcol">
            <label for="usLavagnaLight">Luce</label>
            <input id="usLavagnaLight" type="range" min="28" max="88" step="1" value="74">
            <span class="us-lav-hex" id="usLavagnaHex" translate="no"></span>
          </div>
        </div>
        <h4>I vostri colori</h4>
        <div class="us-lav-ours">${pensFor('').map(swatch).join('')}</div>
        <h4>Usati di recente</h4>
        <div class="us-lav-recent" id="usLavagnaRecent"></div>
      </section>
    </div>
    <p class="us-lav-status" id="usLavagnaStatus" role="status" aria-live="polite"></p>
  </section>`;
  d.body.appendChild(root);
  const canvas=$('usLavagnaCanvas'),stage=$('usLavagnaStage'),boardEl=$('usLavagnaBoard');
  const ctx=canvas.getContext?.('2d');
  const layer=d.createElement('canvas'),layerCtx=layer.getContext?.('2d');
  const opened=()=>root.classList.contains('open');

  function say(text){const el=$('usLavagnaStatus');if(el)el.textContent=text||'';if(text)setTimeout(()=>{if(el?.textContent===text)el.textContent='';},4000);}
  // The pens: yours first, then your person's, Noi, white (D12).
  function paintPens(){
    const pens=pensFor(w.usProfile?.role),pal=palette();
    let partner='La tua persona';try{partner=w.usIdentity?.()?.partnerName||partner;}catch(_){}
    const names={[pens[0]]:'Il tuo colore',[pens[1]]:`Il colore di ${partner}`,ambra:'Il colore di Noi',latte:'Bianco'};
    const short={[pens[0]]:'Tu',[pens[1]]:partner,ambra:'Noi',latte:'Bianco'};
    root.querySelectorAll('[data-lav-pen]').forEach(b=>{
      const c=pens[Number(b.dataset.lavPen)]||'latte';
      b.dataset.lavColor=c;b.setAttribute('aria-label',names[c]);
      b.querySelector('span')?.style.setProperty('--c',pal[c]);
      const label=b.querySelector('b');if(label)label.textContent=short[c];
    });
  }
  // The wheel's last colours, per person, newest first (five).
  const RECENT_KEY=()=>`us:lavagna:v1:colors:${me()}`;
  const RECENT_START=['#f3b76e','#7ad0c4','#6fa8ff','#ffd36e','#9be27a'];
  function recentColors(){
    let list=[];try{list=JSON.parse(w.localStorage?.getItem(RECENT_KEY())||'[]');}catch(_){}
    list=(Array.isArray(list)?list:[]).filter(c=>HEX.test(String(c)));
    for(const c of RECENT_START)if(list.length<5&&!list.includes(c))list.push(c);
    return list.slice(0,5);
  }
  function remember(c){
    if(!HEX.test(String(c||'')))return;
    const list=[c,...recentColors().filter(x=>x!==c)].slice(0,5);
    try{w.localStorage?.setItem(RECENT_KEY(),JSON.stringify(list));}catch(_){}
  }
  const inkNow=()=>inkOf(color,{palette:palette()});
  function paintTools(){
    paintPens();
    const ink=inkNow();
    root.style.setProperty('--lav-ink',ink);
    root.querySelectorAll('[data-lav-tool]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.lavTool===tool)));
    root.querySelectorAll('[data-lav-width]').forEach(b=>b.setAttribute('aria-checked',String(Number(b.dataset.lavWidth)===width)));
    const name=$('usLavagnaTool');
    if(name)name.innerHTML=`${esc(TOOL_NAMES[tool])} <span>· ${esc(TOOL_HINTS[tool])}</span>`;
    root.querySelector('[data-lav-undo]').disabled=!strokes.some(s=>s.author_id===me());
    root.querySelector('[data-lav-redo]').disabled=!redo.length;
    paintColors();
  }
  function paintColors(){
    const panel=$('usLavagnaColors');
    if(!panel)return;
    const recent=$('usLavagnaRecent');
    if(recent)recent.innerHTML=recentColors().map(c=>`<button type="button" class="us-lav-swatch is-recent" data-lav-color="${c}" aria-label="${c}" aria-pressed="false"><span style="--c:${c}"></span></button>`).join('');
    panel.querySelectorAll('[data-lav-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lavColor===color)));
    const ring=$('usLavagnaRing');
    if(ring){
      const a=(hue-90)*Math.PI/180;
      ring.setAttribute('aria-valuenow',String(Math.round(hue)));
      ring.style.setProperty('--knob-x',`${50+Math.cos(a)*42.5}%`);ring.style.setProperty('--knob-y',`${50+Math.sin(a)*42.5}%`);
      ring.style.setProperty('--knob-c',hslHex(hue,90,64));
    }
    const range=$('usLavagnaLight');if(range&&Number(range.value)!==light)range.value=String(light);
    const hex=$('usLavagnaHex');if(hex)hex.textContent=inkNow().toUpperCase();
    root.querySelector('[data-lav-wheel]')?.setAttribute('aria-expanded',String(!panel.hidden));
  }
  const colorsOpen=()=>!$('usLavagnaColors')?.hidden;
  function showColors(on){
    const panel=$('usLavagnaColors');
    if(!panel)return;
    panel.hidden=!on;
    paintColors();
    if(on)$('usLavagnaRing')?.focus?.();
    else root.querySelector('[data-lav-wheel]')?.focus?.();
  }
  function pickColor(c){
    color=c;penPicked=true;
    if(tool==='eraser')tool=lastPen;
    paintTools();
  }
  function wheelColor(){pickColor(hslHex(hue,90,light));}
  function paintHead(){
    const last=lastLine(),el=$('usLavagnaLast');
    if(el)el.innerHTML=last?`<span>Ultimo tratto</span> <span translate="no">${esc(last.who)}</span><span>${esc(last.when)}</span>`:'';
    const hint=$('usLavagnaHint');if(hint)hint.hidden=!loaded||strokes.length>0;
    const ids=[...new Set(strokes.map(s=>s.author_id).filter(Boolean))];
    const who=$('usLavagnaWho');
    if(who)who.innerHTML=ids.map(id=>`<span data-who="${id===me()?'tu':'partner'}"><i></i><b translate="no">${esc(nameOf(id))}</b></span>`).join('');
    root.querySelector('[data-lav-clear]').disabled=!strokes.length;
  }
  // The board takes the largest 1000×1600 rectangle the screen allows.
  function layout(){
    if(!opened()||!ctx)return;
    const r=stage.getBoundingClientRect();
    scale=Math.max(0.05,Math.min(r.width/BOARD.w,r.height/BOARD.h));
    const cw=Math.floor(BOARD.w*scale),ch=Math.floor(BOARD.h*scale);
    boardEl.style.width=`${cw}px`;boardEl.style.height=`${ch}px`;
    dpr=Math.min(3,w.devicePixelRatio||1);
    for(const c of [canvas,layer]){c.width=Math.round(cw*dpr);c.height=Math.round(ch*dpr);}
    repaintLayer();
  }
  function repaintLayer(){
    if(!layerCtx)return;
    layerCtx.setTransform(1,0,0,1,0,0);layerCtx.clearRect(0,0,layer.width,layer.height);
    paint(layerCtx,strokes,{x:0,y:0,scale:scale*dpr,palette:palette()});
    draw();
  }
  function draw(){
    frameAsked=false;
    if(!ctx)return;
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(layer,0,0);
    if(current&&current.raw.length)paint(ctx,[{tool:current.tool,color:current.color,width:current.width,points:current.raw}],{x:0,y:0,scale:scale*dpr,palette:palette()});
  }
  const askFrame=()=>{if(!frameAsked){frameAsked=true;(w.requestAnimationFrame||setTimeout)(draw);}};
  function changed({widget=false,added=null,quiet=false}={}){
    if(opened()){
      // A new stroke on top is painted on the layer; anything else repaints it.
      if(added&&added===strokes[strokes.length-1]&&layerCtx){paint(layerCtx,[added],{x:0,y:0,scale:scale*dpr,palette:palette()});draw();}
      else if(!quiet)repaintLayer();
      paintHead();paintTools();
    }
    paintTile();
    if(widget)syncWidgetLater();
  }

  // ---------------------------------------------------------------- finger
  const toBoard=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)/r.width*BOARD.w,(e.clientY-r.top)/r.height*BOARD.h];};
  canvas.addEventListener('pointerdown',e=>{
    if(active!==null)return;
    if(e.pointerType==='mouse'&&e.button!==0)return;
    e.preventDefault();
    active=e.pointerId;
    try{canvas.setPointerCapture(e.pointerId);}catch(_){}
    const [x,y]=toBoard(e);
    current={tool,color,width,raw:[x,y]};
    askFrame();
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerId!==active||!current)return;
    // The points between two frames; an empty list (some browsers) is the event itself.
    const coalesced=e.getCoalescedEvents?.();
    for(const p of coalesced&&coalesced.length?coalesced:[e]){
      const [x,y]=toBoard(p),n=current.raw.length;
      if(Math.hypot(x-current.raw[n-2],y-current.raw[n-1])>=1)current.raw.push(x,y);
    }
    askFrame();
  });
  const lift=e=>{
    if(e.pointerId!==active)return;
    active=null;
    const done=current;current=null;
    if(done)commit(unpack(done.raw));
    draw();
  };
  canvas.addEventListener('pointerup',lift);
  canvas.addEventListener('pointercancel',lift);

  root.addEventListener('click',e=>{
    const t=e.target;
    if(t.closest('[data-lav-close]'))return close();
    // Noi, Fase B: the post-its are on the board (couple-notes.js).
    if(t.closest('[data-lav-postit]'))return w.UsCoupleNotes?.write?.();
    if(t.closest('[data-lav-clear]'))return clearAll();
    if(t.closest('[data-lav-undo]'))return undo();
    if(t.closest('[data-lav-redo]'))return redoLast();
    if(t.closest('[data-lav-wheel-close]'))return showColors(false);
    if(t.closest('[data-lav-wheel]'))return showColors(!colorsOpen());
    const c=t.closest('[data-lav-color]');
    if(c)return pickColor(c.dataset.lavColor);
    const s=t.closest('[data-lav-width]');
    if(s){const n=Number(s.dataset.lavWidth);width=n===1||n===3?n:2;paintTools();return;}
    const p=t.closest('[data-lav-tool]');
    if(p){
      const next=p.dataset.lavTool;
      // The gomma again: back to the pen it replaced.
      tool=next==='eraser'&&tool==='eraser'?lastPen:next;
      if(tool!=='eraser')lastPen=tool;
      paintTools();
    }
  });
  // The wheel: a tint from where the finger is on the ring, the light from the slider.
  const ring=$('usLavagnaRing');
  let ringFinger=null;
  const hueAt=e=>{const r=ring.getBoundingClientRect();return (Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))*180/Math.PI+90+360)%360;};
  ring?.addEventListener('pointerdown',e=>{ringFinger=e.pointerId;try{ring.setPointerCapture(e.pointerId);}catch(_){}hue=hueAt(e);wheelColor();e.preventDefault();});
  ring?.addEventListener('pointermove',e=>{if(e.pointerId!==ringFinger)return;hue=hueAt(e);wheelColor();});
  const ringUp=e=>{if(e.pointerId===ringFinger)ringFinger=null;};
  ring?.addEventListener('pointerup',ringUp);ring?.addEventListener('pointercancel',ringUp);
  ring?.addEventListener('keydown',e=>{
    const step={ArrowRight:10,ArrowUp:10,ArrowLeft:-10,ArrowDown:-10}[e.key];
    if(!step)return;
    e.preventDefault();hue=(hue+step+360)%360;wheelColor();
  });
  $('usLavagnaLight')?.addEventListener('input',e=>{light=Math.min(88,Math.max(28,Number(e.target.value)||74));wheelColor();});
  if(typeof w.ResizeObserver==='function')new w.ResizeObserver(()=>layout()).observe(stage);
  else w.addEventListener('resize',layout);
  root.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented||!opened())return;
    e.preventDefault();
    // The colours first, then the board.
    if(colorsOpen())showColors(false);else close();
  });

  function open(){
    if(!key())return;
    if(owner&&owner!==key())reset();
    w.UsUiFoundation?.cancelSurfaceExit?.(root);
    root.classList.add('open');root.setAttribute('aria-hidden','false');
    // Your pen first, the first time.
    if(!penPicked)color=pensFor(w.usProfile?.role)[0];
    layout();paintHead();paintTools();
    w.UsCoupleNotes?.showBoard?.();
    load().then(()=>{if(opened())repaintLayer();});
  }
  function close(){
    if(!opened())return;
    if(pushStroke)sendPush();
    const panel=$('usLavagnaColors');if(panel)panel.hidden=true;
    const finish=()=>{root.classList.remove('open');root.setAttribute('aria-hidden','true');};
    root.classList.remove('open');
    if(!w.UsUiFoundation?.exitSurface?.(root,finish))finish();
  }

  // ---------------------------------------------------------------- tile in Noi
  let tileCanvas=null,tileSeen=false;
  function mountTile(){
    const slot=$('usNoiLavagnaSlot');
    if(!slot||slot.dataset.lavMounted)return;
    slot.dataset.lavMounted='1';
    slot.innerHTML=`<button type="button" class="us-lav-tile" data-lav-open aria-label="Apri la lavagna">
      <canvas class="us-lav-tile-canvas" aria-hidden="true"></canvas>
      <span class="us-lav-tile-empty" hidden><span class="us-lav-tile-duo" aria-hidden="true"></span><span>Disegnate qualcosa o lasciate un post-it</span></span>
    </button>`;
    tileCanvas=slot.querySelector('canvas');
    slot.addEventListener('click',e=>{if(e.target.closest('[data-lav-open]'))open();});
    // Loaded when Noi shows it, not at launch.
    if(typeof w.IntersectionObserver==='function'){
      new w.IntersectionObserver(entries=>{if(entries.some(x=>x.isIntersecting)){tileSeen=true;load().then(paintTile);}}).observe(slot);
    }else{tileSeen=true;load();}
    if(typeof w.ResizeObserver==='function')new w.ResizeObserver(()=>paintTile()).observe(slot);
  }
  function paintTile(){
    const slot=$('usNoiLavagnaSlot');
    if(!slot)return;
    if(!slot.dataset.lavMounted)mountTile();
    if(!tileCanvas)return;
    const last=lastLine(),by=slot.querySelector('.us-lav-tile-by');
    if(by)by.innerHTML=last?`<span translate="no">${esc(last.who)}</span><span>${esc(last.when)}</span>`:'';
    const empty=slot.querySelector('.us-lav-tile-empty');
    empty.hidden=!loaded||strokes.length>0;
    // D5: empty, the two characters invite you to draw.
    const duo=empty.querySelector('.us-lav-tile-duo');
    if(!empty.hidden&&duo&&!duo.firstChild&&w.UsPersonaggi?.character){try{duo.innerHTML=['francesco','beatrice'].map(role=>w.UsPersonaggi.character(role,{size:w.UsPersonaggi.AV_SIZE?.card||64})).join('');}catch(_){}}
    const r=tileCanvas.getBoundingClientRect();
    if(!r.width||!r.height||!tileSeen)return;
    const ratio=Math.min(3,w.devicePixelRatio||1);
    tileCanvas.width=Math.round(r.width*ratio);tileCanvas.height=Math.round(r.height*ratio);
    const c=tileCanvas.getContext?.('2d');
    if(!c)return;
    renderInto(c,tileCanvas.width,tileCanvas.height,strokes,palette(),1);
  }
  // The drawing framed for a small surface (the tile, the widget).
  function renderInto(c,cw,ch,list,palette,k,deep=false){
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cw,ch);
    const view=frame(list,cw/ch);
    paint(c,list,{x:view.x,y:view.y,scale:cw/view.w,palette,k,deep});
  }

  // ---------------------------------------------------------------- widget
  // Pastello (light Home) and Midnight (dark): the same frame, its own ink,
  // on a transparent picture; the widget's paper comes from its resources.
  // The drawing area of the 2x2 (above the line "Bea · 5 min fa"): 5 wide for 4 high.
  const WIDGET_W=480,WIDGET_H=384;
  function syncWidgetLater(){clearTimeout(widgetTimer);widgetTimer=setTimeout(()=>syncWidget(),1500);}
  // Drawn only for a widget on the Home (asked again after a pin or a return to US).
  let placed=null;
  async function hasWidget(){
    if(placed===null){try{placed=(Number((await w.UsWidgets?.installed?.())?.installed?.lavagna)||0)>0;}catch(_){placed=false;}}
    return placed;
  }
  w.addEventListener('us:widget-pinned',()=>{placed=null;});
  // Widget in tempo reale (founder, 03/12/2026: «soprattutto la lavagna»):
  // the same two pictures also go to the partner's widgets when the newest
  // stroke is mine or the board was cleaned (UsWidgets.publishBoard), even
  // from a phone without the widget, so their Home follows with US closed.
  // partnerCount: the strokes of my last publish; fewer now (an undo, «Pulisci») publishes too.
  let partnerSignature='',partnerCount=0;
  async function syncWidget({force=false}={}){
    const widgets=w.UsWidgets;
    const own=typeof widgets?.syncLavagna==='function'&&widgets.isAvailable?.()&&(force||await hasWidget());
    const partnerSide=typeof widgets?.publishBoard==='function';
    if(!own&&!partnerSide)return false;
    if(!loaded&&!await load())return false;
    const saved=strokes.filter(s=>!s.pending);
    const last=newest(saved);
    const signature=JSON.stringify([saved.length,saved.map(s=>s.id).join(','),board.clearedAt]);
    const ownDue=own&&(force||signature!==widgetSignature);
    const partnerDue=partnerSide&&(last?last.author_id===me()||saved.length<partnerCount:partnerCount>0)&&signature!==partnerSignature;
    if(!ownDue&&!partnerDue)return false;
    const state=saved.length?'ready':'empty';
    let paper='',night='';
    if(saved.length){
      try{const pal=palette();[paper,night]=await Promise.all([picture(saved,pastelOf(pal),true),picture(saved,pal)]);}
      catch(error){console.warn('[US Lavagna] widget',error);return false;}
    }
    if(partnerDue){
      partnerSignature=signature;partnerCount=saved.length;
      const byPartner=!last?.author_id?'':last.author_id===me()?'me':'partner';
      widgets.publishBoard('lavagna',{state,by:byPartner,at:last?.created_at||''},{light:paper,dark:night}).then(ok=>{if(!ok)partnerSignature='';}).catch(()=>{partnerSignature='';});
    }
    if(!ownDue)return false;
    const ok=await widgets.syncLavagna({state,by:!last?.author_id?'':last.author_id===me()?'me':'partner',at:last?.created_at||'',light:paper,dark:night});
    if(ok!==false)widgetSignature=signature;
    return ok;
  }
  async function picture(list,palette,deep=false){
    const c=d.createElement('canvas');c.width=WIDGET_W;c.height=WIDGET_H;
    const g=c.getContext('2d');
    if(!g)throw new Error('lavagna_canvas');
    renderInto(g,WIDGET_W,WIDGET_H,list,palette,1.6,deep);
    let blob=await new Promise(resolve=>c.toBlob(resolve,'image/webp',0.92));
    if(!blob||blob.type!=='image/webp')blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
    if(!blob)throw new Error('lavagna_encode');
    const url=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||''));r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});
    return url.slice(url.indexOf(',')+1);
  }

  // Impostazioni › Widget: the drawing as the dark widget shows it, '' when there is none.
  function preview(){
    const saved=strokes.filter(s=>!s.pending);
    if(!saved.length)return '';
    try{
      const c=d.createElement('canvas');c.width=240;c.height=192;
      const g=c.getContext('2d');
      if(!g)return '';
      renderInto(g,c.width,c.height,saved,palette(),1.6);
      return c.toDataURL('image/png');
    }catch(_){return '';}
  }

  // Leaving the app: the push that was waiting goes now.
  d.addEventListener('visibilitychange',()=>{
    if(d.hidden){if(pushStroke)sendPush();return;}
    placed=null;
    if(outbox.length)flush();
    if(loaded&&key()===owner&&!w.UsForeground?.shortAway?.())load({force:true});
  });
  // The network is back: the strokes that waited leave, in order.
  w.addEventListener('online',()=>{if(outbox.length)flush();});
  // A widget placed on the Home: bring it the drawing, once the app is ready.
  w.addEventListener('us-auth-resolved',e=>{
    if(!e?.detail?.paired)return;
    setTimeout(()=>{placed=null;syncWidget();},2500);
  });
  if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',mountTile);else mountTile();
  paintTools();

  // mount: for a Noi that draws #usNoiLavagnaSlot after this script ran.
  api.open=open;api.close=close;api.reset=reset;api.onStroke=onStroke;api.onBoard=onBoard;api.syncWidget=syncWidget;api.load=load;api.mount=paintTile;api.preview=preview;
}
return {BOARD,COLORS,PASTEL,LIMITS,SIZES,PENS,TOOL_NAMES,deepen,couplePalette,pastelOf,pensFor,sizeOf,hslHex,inkOf,pack,unpack,simplify,contentBox,frame,ago,newest,applyBoard,pushDue,saveOutcome,paint,install};
});
