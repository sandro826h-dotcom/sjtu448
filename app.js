/* 上交448百科复习站 · 前端逻辑
   数据由 data/*.js 通过 KB.add({...}) 和 KB.meta 注入；本文件只负责渲染、链接、自测与进度。 */
(function(){
'use strict';
var $=function(s){return document.querySelector(s)};
var app=$('#app');
var E={},ORDER=[],BY_B={},CL={},BACK={};
var BOARDS=KB.boards.slice().sort(function(a,b){return a.board<b.board?-1:1});
var META=KB.meta||{};
var LINKS=META.entryLinks||{};
var STOP=new Set((META.stop||[]).concat(LINKS.stop||[]));

/* ---------- 数据索引 ---------- */
BOARDS.forEach(function(b){
  BY_B[b.board]=b; b.entries=b.entries||[]; b.clusters=b.clusters||[];
  var pos={}; b.clusters.forEach(function(c,i){pos[c.cid]=i;CL[c.cid]=c;c.board=b.board;c.items=[]});
  b.entries.sort(function(x,y){
    var a=(pos[x.cid]===undefined?99:pos[x.cid])-(pos[y.cid]===undefined?99:pos[y.cid]);
    return a||((x.p||3)-(y.p||3))||0;
  });
  b.entries.forEach(function(e){
    e.b=b.board; E[e.id]=e; ORDER.push(e.id);
    if(CL[e.cid])CL[e.cid].items.push(e.id);
  });
});
function nameKey(s){return String(s||'').replace(/[《》“”]/g,'').trim()}
function reg(index,name,id,rank){
  if(!name)return;
  var group=index.get(name);
  if(!group||rank>group.rank){index.set(name,{rank:rank,ids:new Set([id])});return}
  if(rank===group.rank)group.ids.add(id);
}
function unique(index,name){
  var group=index.get(name);
  return group&&group.ids.size===1?group.ids.values().next().value:null;
}
var DECLARED=new Map(),PLAIN=new Map(),BOOK=new Map(),SCOPED=new Map();
var BOOK_SPAN=/《[^《》\n]*(?:《[^《》\n]*》[^《》\n]*)*》/g;
function singleBook(s){return /^《[^《》]+》$/.test(s)}
ORDER.forEach(function(id){
  var e=E[id];
  reg(DECLARED,e.t.trim(),id,4);
  reg(DECLARED,nameKey(e.t),id,3);
  reg(PLAIN,nameKey(e.t),id,singleBook(e.t)?3:4);
  var books=e.t.match(BOOK_SPAN)||[];
  books.forEach(function(book){
    var tail=e.t.slice(e.t.indexOf(book)+book.length);
    // A work named in a longer entry can be linked, with dedicated pages taking precedence.
    var rank=book===e.t?4:books.length===1&&/^(?:[（(][^）)]+[）)])?$/.test(tail)?3:1;
    reg(BOOK,book,id,rank);
  });
  (e.alias||[]).forEach(function(a){
    reg(DECLARED,a.trim(),id,2);
    reg(DECLARED,nameKey(a),id,1);
    if(singleBook(a))reg(BOOK,a,id,2);
    reg(PLAIN,nameKey(a),id,1);
  });
});
(LINKS.names||[]).forEach(function(row){
  var label=row[0],id=row[1];
  reg(singleBook(label)?BOOK:PLAIN,label,id,5);
});
var AMBIGUOUS=new Set(LINKS.ambiguousBooks||[]),QUALIFIED=new Map(),BOOK_NOTES=new Map();
var CHAPTERS=new Set(LINKS.chapterBooks||[]);
(LINKS.qualifiedBooks||[]).forEach(function(row){
  if(!QUALIFIED.has(row[0]))QUALIFIED.set(row[0],[]);
  QUALIFIED.get(row[0]).push([row[1],row[2]]);
});
(LINKS.bookNotes||[]).forEach(function(row){
  if(!BOOK_NOTES.has(row[0]))BOOK_NOTES.set(row[0],new Map());
  BOOK_NOTES.get(row[0]).set(row[1],row[2]);
});
(LINKS.contexts||[]).forEach(function(row){
  var id=row[0],label=row[1],to=row[2],group=SCOPED.get(id);
  if(!group){group=new Map();SCOPED.set(id,group)}
  group.set(label,to);
});
/* 候选词按首字索引；渲染时找出所有位置的全部候选，再按“长词优先、靠前优先”挑不重叠的，
   避免短词抢先吃掉长词的开头（如“入世”吃掉“世界文化遗产”的“世”）。 */
function matcher(names){
  var m=new Map();
  Array.from(new Set(names)).forEach(function(n){
    if(n.length<2)return;var c=n.charAt(0),g=m.get(c);
    if(!g){g={lens:[],set:new Set()};m.set(c,g)}
    g.set.add(n);if(g.lens.indexOf(n.length)<0)g.lens.push(n.length);
  });
  m.forEach(function(g){g.lens.sort(function(a,b){return b-a})});
  return m.size?m:null;
}
/* 多义（无法唯一定位）的普通名称不参与匹配，免得它挡住里面能唯一定位的短名；按词条另设的语境规则仍会加回 */
var plainNames=Array.from(PLAIN.keys()).filter(function(n){return PLAIN.get(n).ids.size===1}).concat(Array.from(STOP));
var LINK_RE=matcher(plainNames);
var SCOPED_RE=new Map();
SCOPED.forEach(function(group,id){
  var extra=Array.from(group.keys()).filter(function(n){return !singleBook(n)&&!STOP.has(n)&&!(PLAIN.has(n)&&PLAIN.get(n).ids.size===1)});
  if(extra.length)SCOPED_RE.set(id,matcher(plainNames.concat(extra)));
});
function pickMatches(text,m){
  var c=[];
  for(var i=0;i<text.length;i++){
    var g=m.get(text.charAt(i));if(!g)continue;
    for(var k=0;k<g.lens.length;k++){var L=g.lens[k];if(i+L<=text.length&&g.set.has(text.substr(i,L)))c.push([i,i+L])}
  }
  c.sort(function(x,y){return (y[1]-y[0])-(x[1]-x[0])||x[0]-y[0]});
  var used=new Uint8Array(text.length),out=[];
  c.forEach(function(x){for(var j=x[0];j<x[1];j++)if(used[j])return;for(j=x[0];j<x[1];j++)used[j]=1;out.push(x)});
  return out.sort(function(x,y){return x[0]-y[0]});
}
function findId(t){return unique(DECLARED,String(t||'').trim())||unique(DECLARED,nameKey(t))}
ORDER.forEach(function(id){
  (E[id].rel||[]).forEach(function(r){
    var to=findId(r.t); if(to&&to!==id){(BACK[to]=BACK[to]||[]).push({id:id,n:r.n})}
  });
});

/* ---------- 文本处理 ---------- */
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function fmt(s,self,context,annotate){
  var raw=String(s==null?'':s),em=[],plain=raw.replace(/\*\*(.+?)\*\*/g,function(m,t,offset){
    var start=offset-4*em.length;
    em.push([start,start+t.length]);
    return t;
  });
  var source=context||self,seen=new Set(),group=SCOPED.get(source),linkRe=SCOPED_RE.get(source)||LINK_RE;
  function styled(start,end){
    var h='',pos=start;
    for(var i=0;i<em.length&&pos<end;i++){
      var a=em[i][0],b=em[i][1];
      if(b<=pos||a>=end)continue;
      if(a>pos)h+=esc(plain.slice(pos,a));
      h+='<strong>'+esc(plain.slice(Math.max(pos,a),Math.min(b,end)))+'</strong>';
      pos=b;
    }
    return (h+esc(plain.slice(pos,end))).replace(/\n/g,'<br>');
  }
  function link(start,end,id){
    var h=styled(start,end);
    /* 同一字段里同一文字只链一次；不同文字指向同一词条（如“左丘明”和“《左传》”）各链各的 */
    var key=id+'|'+plain.slice(start,end);
    if(!id||id===self||seen.has(key))return h;
    seen.add(key);return '<a class="lk" href="#e-'+id+'">'+h+'</a>';
  }
  function target(label,isBook,start,end){
    if(isBook){
      var notes=BOOK_NOTES.get(label),note=notes&&plain.slice(end).match(/^\s*[（(]([^）)]+)[）)]/);
      if(note&&notes.has(note[1].trim()))return notes.get(note[1].trim());
      var qualified=(QUALIFIED.get(label)||[]).find(function(row){
        return plain.slice(0,start).trimEnd().endsWith(row[0]);
      });
      if(qualified)return qualified[1];
    }
    if(group&&group.has(label))return group.get(label);
    if(!isBook)return STOP.has(label)?null:unique(PLAIN,label);
    if(AMBIGUOUS.has(label))return null;
    if(BOOK.has(label))return unique(BOOK,label);
    var chapter=label.indexOf('·');
    var volume=chapter>0?label.slice(0,chapter)+'》':null;
    return CHAPTERS.has(volume)?unique(BOOK,volume):null;
  }
  function prose(start,end){
    var h='',pos=start,chunk=plain.slice(start,end);
    var tokens=/〔(\d\d)〕/g;
    for(var board of chunk.matchAll(tokens)){
      var a=start+board.index,b=a+board[0].length;
      h+=words(pos,a);
      h+=BY_B[board[1]]?'<a class="lk" href="#b'+board[1]+'">'+styled(a,b)+'</a>':styled(a,b);
      pos=b;
    }
    return h+words(pos,end);
  }
  function words(start,end){
    if(!linkRe||end<=start)return styled(start,end);
    var h='',pos=start,latin=/[\p{Script=Latin}\p{N}_]/u;
    var seg=plain.slice(start,end);
    pickMatches(seg,linkRe).forEach(function(mt){
      var a=start+mt[0],b=start+mt[1],label=seg.slice(mt[0],mt[1]);
      var embedded=(latin.test(label.charAt(0))&&latin.test(plain.charAt(a-1)))||
        (latin.test(label.slice(-1))&&latin.test(plain.charAt(b)));
      h+=styled(pos,a)+link(a,b,embedded?null:target(label,false));
      pos=b;
    });
    return h+styled(pos,end);
  }
  var exact=plain.trim();
  var pinyinId=annotate===false?null:self;
  if(exact.length===1&&group&&group.has(exact))return withPy(link(0,plain.length,group.get(exact)),pinyinId);
  var h='',pos=0;
  for(var book of plain.matchAll(BOOK_SPAN)){
    var start=book.index,end=start+book[0].length;
    h+=prose(pos,start)+link(start,end,target(book[0],true,start,end));
    pos=end;
  }
  return withPy(h+prose(pos,plain.length),pinyinId);
}
function withPy(h,self){return self?addPy(h,self):h}
/* ---------- 生僻字注音 ----------
   词条的 py 字段由 tools/make_pinyin.py 生成（常用 4000 字以外的字，按上下文定读音）；
   PYW 是常用字特殊读音的人名、地名、官名。每处出现都注音。 */
var PYW={'单于':'chán yú','冒顿':'mò dú','吐蕃':'tǔ bō','吐谷浑':'tǔ yù hún','龟兹':'qiū cí','月氏':'ròu zhī','阏氏':'yān zhī','可汗':'kè hán','大宛':'dà yuān','番禺':'pān yú','万俟':'mò qí','尉迟':'yù chí','澹台':'tán tái','皋陶':'gāo yáo','郦食其':'lì yì jī','金日磾':'jīn mì dī','身毒':'yuān dú','句践':'gōu jiàn','契丹':'qì dān','仆射':'pú yè','阿房宫':'ē páng gōng','会稽':'kuài jī','朝歌':'zhāo gē','叶公':'shè gōng','秦桧':'qín huì','伍员':'wǔ yún','令狐':'líng hú','解缙':'xiè jìn','曾参':'zēng shēn','纶巾':'guān jīn','洗马':'xiǎn mǎ','乐毅':'yuè yì','女娲':'nǚ wā','甪里':'lù lǐ','莘莘':'shēn shēn','鄱阳':'pó yáng','亳州':'bó zhōu','六安':'lù ān','蚌埠':'bèng bù','涪陵':'fú líng','暹罗':'xiān luó','大月氏':'dà ròu zhī'};
var PYRE=new RegExp(Object.keys(PYW).sort(function(a,b){return b.length-a.length}).join('|')+'|[\u4e00-\u9fff]','g'),PYSEEN={};
function rb(c,p){return '<ruby>'+c+'<rt>'+p+'</rt></ruby>'}
function addPy(h,id){
  if(S.cfg.py===false)return h;
  var m=(E[id]&&E[id].py)||{};
  return h.split(/(<[^>]+>)/).map(function(seg){
    if(seg.charAt(0)==='<')return seg;
    return seg.replace(PYRE,function(w){
      if(w.length>1){var ps=PYW[w].split(' ');return w.split('').map(function(c,i){return rb(c,ps[i])}).join('')}
      if(!m[w])return w;return rb(w,m[w]);
    });
  }).join('');
}

/* ---------- 进度 ---------- */
var LS='sjtu448.v1',S={e:{},cfg:{exam:META.exam||'2026-12-19',hide:true},u:0};
try{var raw=localStorage.getItem(LS);if(raw){var o=JSON.parse(raw);if(o&&o.e)S=o;S.cfg=S.cfg||{};if(!S.cfg.exam)S.cfg.exam=META.exam||'2026-12-19';if(S.cfg.hide===undefined)S.cfg.hide=true}}catch(e){}
function today(){var d=new Date();return Math.floor((d.getTime()-d.getTimezoneOffset()*60000)/86400000)}
/* 复习规则（v1.0）
   b = 不同日子里连续“会了”的次数。
   不会：b 归零，明天再测，本轮结束前再出现一次。模糊：b 归零，明天再测。
   会了：b+1（同一天重复点不加），间隔按 b 取 2、4、7、14 天。
   所有间隔都不超过“距考试天数 − 2”，保证考前两天内每条至少再见一次。
   标记：红＝上次不会；黄＝上次模糊，或只会过一次；绿（掌握）＝隔天再测仍然会（b≥2）。 */
var IV=[0,2,4,7,14];
function st(id){return S.e[id]}
(function(){Object.keys(S.e).forEach(function(id){var x=S.e[id];if(x&&!x.v){x.b=x.r===2?Math.max(1,(x.b||1)-1):0;x.v=2}})})();
function mark(id){var s=st(id);if(!s)return '';if(s.r===0)return 'r';return s.b>=2?'g':'y'}
function rate(id,r){
  var s=S.e[id]||{b:0},t=today(),dl=daysLeft(),iv;
  if(r===2){if(s.ld!==t){s.b=(s.b||0)+1;s.ld=t}iv=IV[Math.min(s.b,4)]||2}else{s.b=0;iv=1}
  if(dl!==null&&dl>2)iv=Math.min(iv,Math.max(1,dl-2));
  s.d=t+iv; s.r=r; s.v=2; s.u=Date.now(); S.e[id]=s; save();
}
var saveT=null;
function save(){S.u=Date.now();try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){} clearTimeout(saveT);saveT=setTimeout(function(){saveT=null;push();ghSync()},3000)}
function due(){var t=today();return ORDER.filter(function(id){var s=st(id);return s&&s.d<=t}).sort(function(a,b){return (S.e[a].d-S.e[b].d)||(E[a].p-E[b].p)})}
function daysLeft(){var p=(S.cfg.exam||'').split('-');if(p.length<3)return null;var d=Date.UTC(+p[0],p[1]-1,+p[2])/86400000;return Math.round(d-today())}
function counts(ids){var c={n:ids.length,g:0,y:0,r:0};ids.forEach(function(id){var m=mark(id);if(m)c[m]++});return c}
function bar(c){if(!c.n)return '';function w(x){return (100*x/c.n).toFixed(1)+'%'}return '<div class="bar"><i class="g" style="width:'+w(c.g)+'"></i><i class="y" style="width:'+w(c.y)+'"></i><i class="r" style="width:'+w(c.r)+'"></i></div>'}

/* ---------- 云端同步（同一账号的手机和电脑共用进度；不可用时只存本机） ---------- */
var REF=null,SYNC='本机';
function merge(o){
  if(!o||!o.e)return false;var ch=false;S.star=S.star||{};
  Object.keys(o.star||{}).forEach(function(id){var a=S.star[id],b=o.star[id];if(b&&(!a||(b.u||0)>(a.u||0))){S.star[id]=b;ch=true}});
  Object.keys(o.e).forEach(function(id){var a=S.e[id],b=o.e[id];if(b&&(!a||(b.u||0)>(a.u||0))){S.e[id]=b;ch=true}});
  if(o.cfg&&(o.u||0)>(S.u||0)){S.cfg=o.cfg;ch=true}
  return ch;
}
var pushing=false;
function push(){
  if(!REF||pushing)return;pushing=true;
  REF.set({s:JSON.stringify(S),u:Date.now()}).then(function(){SYNC='已同步';pushing=false},function(){SYNC='同步失败，进度仍保存在本机';pushing=false});
}
/* ---------- GitHub Gist 同步：独立网址和离线版也能跨设备同步 ----------
   进度存在用户自己 GitHub 账号的一个私密 Gist（文件 448progress.json）。
   令牌只存本机浏览器（键 sjtu448.gh），不写进进度数据，也不出现在导出文字里。
   每次同步：先读 Gist，按词条的更新时间合并，再把合并结果写回，两台设备交替使用也不会互相覆盖。 */
var GHK='sjtu448.gh',GH=null,GFILE='448progress.json',GAPI='https://api.github.com/gists',GDESC='448百科复习站进度（自动同步，勿删）';
try{GH=JSON.parse(localStorage.getItem(GHK)||'null')}catch(e){}
function saveGH(){try{if(GH)localStorage.setItem(GHK,JSON.stringify(GH));else localStorage.removeItem(GHK)}catch(e){}}
function ghReq(path,opt){
  opt=opt||{};opt.cache='no-store';
  opt.headers={'Authorization':'token '+GH.token,'Accept':'application/vnd.github+json'};
  if(opt.body)opt.headers['Content-Type']='application/json';
  return fetch(GAPI+path,opt).then(function(r){if(!r.ok){var er=new Error(r.status===401?'令牌无效或已过期，请到设置里重新连接':(r.status===404?'找不到进度 Gist，请重新连接':'GitHub 返回 '+r.status));er.code=r.status;throw er}return r.json()});
}
function ghPayload(){return JSON.stringify({e:S.e,cfg:S.cfg,star:S.star||{},u:S.u})}
function ghRead(){
  return ghReq('/'+GH.gist).then(function(g){
    var f=g.files&&g.files[GFILE];if(!f)return null;
    if(f.truncated)return fetch(f.raw_url,{cache:'no-store'}).then(function(r){return r.json()});
    return JSON.parse(f.content||'null');
  });
}
var ghBusy=false,ghAgain=false;
function ghSync(){
  if(!GH||!GH.token||!GH.gist)return Promise.resolve();
  if(ghBusy){ghAgain=true;return Promise.resolve()}
  ghBusy=true;
  return ghRead().then(function(o){
    var ch=o?merge(o):false;
    if(ch){try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){} rerender()}
    var mine=JSON.stringify({e:S.e,cfg:S.cfg,star:S.star||{}});
    if(!o||mine!==JSON.stringify({e:o.e,cfg:o.cfg,star:o.star||{}})){var files={};files[GFILE]={content:ghPayload()};return ghReq('/'+GH.gist,{method:'PATCH',body:JSON.stringify({files:files})})}
  }).then(function(){
    GH.last=Date.now();GH.err='';saveGH();
  },function(e){GH.err=e.message;saveGH()}).then(function(){
    ghBusy=false;var m=document.getElementById('ghstat');if(m)m.textContent=ghStatus();
    if(ghAgain){ghAgain=false;ghSync()}
  });
}
function ghStatus(){
  if(!GH||!GH.gist)return '未连接';
  if(GH.err)return '同步失败：'+GH.err+'。进度仍保存在本机';
  if(!GH.last)return '已连接，尚未同步';
  var d=new Date(GH.last);return '已连接，上次同步 '+(d.getMonth()+1)+'月'+d.getDate()+'日 '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
}
function ghConnect(token){
  GH={token:token.trim()};
  return ghReq('?per_page=100').then(function(list){
    var g=(list||[]).filter(function(x){return x.files&&x.files[GFILE]})[0];
    if(g){GH.gist=g.id;return}
    var files={};files[GFILE]={content:ghPayload()};
    return ghReq('',{method:'POST',body:JSON.stringify({description:GDESC,public:false,files:files})}).then(function(n){GH.gist=n.id});
  }).then(function(){saveGH();return ghSync()}).then(function(){return GH.err?Promise.reject(new Error(GH.err)):true});
}
function rerender(){var h=(location.hash||'#home').slice(1);if(/^(home|me|star|combo|threads|rules|test)$/.test(h)||/^b\d\d$/.test(h))route()}
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState==='visible'){if(GH&&GH.gist&&(!GH.last||Date.now()-GH.last>15000))ghSync()}
  else if(saveT){clearTimeout(saveT);saveT=null;push();ghSync()}
});

function initSync(){
  if(!window.claude||!claude.use)return;
  Promise.all([claude.use('db'),claude.use('user')]).then(function(r){
    var db=r[0],user=r[1];if(!db||!user)return;
    return user.id().then(function(uid){
      if(!uid)return;
      REF=db.doc('data/users/'+uid+'/progress');
      return REF.get().then(function(snap){
        var ch=false;
        if(snap.exists){try{ch=merge(JSON.parse(snap.data().s))}catch(e){}}
        SYNC='已同步';
        if(ch){try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){} route()}
        push();
      });
    });
  }).catch(function(){SYNC='本机'});
}

/* ---------- 组件 ---------- */
function ptag(p){return '<span class="tag pp'+p+'">'+['','必背','熟悉','了解'][p||3]+'</span>'}
function tags(e){
  var h=ptag(e.p||3)+(e.kind?'<span class="tag">'+esc(e.kind)+'</span>':'');
  (e.exam||[]).forEach(function(x){h+='<span class="tag ex">'+esc(x)+'</span>'});
  return h;
}
function starred(id){return !!(S.star&&S.star[id]&&S.star[id].on)}
function toggleStar(id){S.star=S.star||{};var on=!starred(id);S.star[id]={on:on,u:Date.now()};save();return on}
function starList(){return ORDER.filter(starred).sort(function(a,b){return S.star[b].u-S.star[a].u})}
function item(e){
  var m=mark(e.id);
  return '<a class="it" href="#e-'+e.id+'"><span class="dot p'+(e.p||3)+'"></span><span class="it-m"><span class="it-t">'+(starred(e.id)?'<span class="star-on">★</span> ':'')+esc(e.t)+'</span>'+
    (e.exam&&e.exam.length?'<span class="tag ex">考过</span>':'')+(S.cfg.hideOne?'':'<span class="it-o">'+esc(e.one||'')+'</span>')+'</span><span class="ms '+m+'">'+(m?'●':'')+'</span></a>';
}
function toast(t){var d=document.createElement('div');d.className='toast';d.textContent=t;document.body.appendChild(d);setTimeout(function(){d.remove()},1600)}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t}return a}

/* ---------- 视图：首页 ---------- */
function vHome(){
  var all=counts(ORDER),p1=ORDER.filter(function(id){return E[id].p===1}),c1=counts(p1),dl=daysLeft(),du=due().length;
  var learned=all.g+all.y+all.r,unl12=ORDER.filter(function(id){return !st(id)&&E[id].p<=2}).length;
  var perDay=dl&&dl>7?Math.ceil(unl12/(dl-7)):unl12;
  var h='<h1>上交 448 百科复习站</h1><p class="sub">'+(dl!==null?'距初试约 '+dl+' 天。':'')+'共 '+ORDER.length+' 个知识点，分 '+BOARDS.length+' 个板块。内容版本 '+esc(META.version||'')+'。</p>';
  h+='<div class="card stats"><div class="stat"><b>'+learned+'</b><span>已学过</span></div><div class="stat"><b>'+c1.g+' / '+p1.length+'</b><span>必背已掌握</span></div><div class="stat"><b>'+du+'</b><span>今天到期复习</span></div><div class="stat"><b>'+perDay+'</b><span>建议每天新学</span></div></div>';
  h+='<h2>今天做什么</h2><div class="row"><a class="btn pri" href="#learn">按体系学新条目</a><a class="btn" href="#review">复习到期（'+du+'）</a><a class="btn" href="#recent">最近学过</a><a class="btn" href="#quiz">选择题 10 道</a><a class="btn" href="#recall">名解抽背 6 个</a></div>';
  h+='<p class="note">顺序：先学每个板块的必背，再学熟悉，最后扫了解。每条先回忆再看答案，然后点“不会、模糊、会了”，系统按间隔安排复习。建议每天新学数按“考前留 7 天总复习”计算。</p>';
  h+='<h2>板块</h2><div class="grid">';
  BOARDS.forEach(function(b){
    var ids=b.entries.map(function(e){return e.id}),c=counts(ids),n1=b.entries.filter(function(e){return e.p===1}).length;
    h+='<a class="card bd" href="#b'+b.board+'"><b>'+b.board+' '+esc(b.title)+'</b><span class="sub">'+ids.length+' 条，必背 '+n1+'</span>'+bar(c)+'</a>';
  });
  h+='</div><h2>专题</h2><div class="row"><a class="btn" href="#rules">出题规律</a><a class="btn" href="#combo">数字合称</a><a class="btn" href="#threads">串联线索</a><a class="btn" href="#me">设置与同步</a></div>';
  app.innerHTML=h;
}

/* ---------- 视图：板块 ---------- */
var FIL={p:0,ex:false,un:false};
function passes(e){
  if(FIL.p&&e.p!==FIL.p)return false;
  if(FIL.ex&&!(e.exam&&e.exam.length))return false;
  if(FIL.un&&mark(e.id)==='g')return false;
  return true;
}
function chips(){
  function c(k,v,l){var on=(k==='p'?FIL.p===v:FIL[k]);return '<button class="chip'+(on?' on':'')+'" data-f="'+k+'" data-v="'+v+'">'+l+'</button>'}
  return '<div class="chips">'+c('p',0,'全部')+c('p',1,'必背')+c('p',2,'熟悉')+c('p',3,'了解')+c('ex',1,'交大考过')+c('un',1,'未掌握')+'</div>';
}
function vBoard(bid){
  var b=BY_B[bid];if(!b)return vHome();
  var h='<p class="crumb"><a href="#home">首页</a> › 板块 '+b.board+'</p><h1>'+esc(b.title)+'</h1>';
  if(b.note)h+='<p class="sub">'+fmt(b.note)+'</p>';
  h+=chips();
  var used={};
  b.clusters.forEach(function(c){
    var es=c.items.map(function(id){used[id]=1;return E[id]}).filter(passes);
    if(!es.length)return;
    h+='<section class="cl" id="c-'+c.cid+'"><div class="cl-h"><h2>'+esc(c.name)+'</h2><span class="sub">'+es.length+' 条</span></div>';
    if(c.line)h+='<p class="cl-line">'+fmt(c.line,null,'cluster:'+c.cid)+'</p>';
    h+='<div class="list">'+es.map(item).join('')+'</div></section>';
  });
  var rest=b.entries.filter(function(e){return !used[e.id]}).filter(passes);
  if(rest.length)h+='<section class="cl"><h2>其他</h2><div class="list">'+rest.map(item).join('')+'</div></section>';
  (b.tables||[]).forEach(function(t){h+=tbl(t)});
  app.innerHTML=h;
}
function tbl(t){
  var h='<details><summary>对照表：'+esc(t.name)+'</summary><div class="tw"><table>';
  (t.rows||[]).forEach(function(r,i){h+='<tr>'+r.map(function(x){return i?'<td>'+fmt(x)+'</td>':'<th>'+esc(x)+'</th>'}).join('')+'</tr>'});
  h+='</table></div>'+(t.note?'<p class="note">'+fmt(t.note)+'</p>':'')+'</details>';
  return h;
}

/* ---------- 视图：条目 ---------- */
var FLOW=S.flow||null,SHOWN={};
function setFlow(f){FLOW=f;S.flow=f;save()}
function flowBar(){var old=document.getElementById('flowbar');if(old)old.remove();if(!FLOW)return;var cur=FLOW.q[FLOW.i];if(location.hash==='#e-'+cur)return;var d=document.createElement('div');d.id='flowbar';d.className='card';d.style.cssText='margin-bottom:12px;border-color:var(--accent)';d.innerHTML='正在进行“'+esc(FLOW.name)+'”，第 '+(FLOW.i+1)+' / '+FLOW.q.length+' 条。<a href="#e-'+cur+'"><b>回到当前条：'+esc(E[cur]?E[cur].t:'')+'</b></a> · <a href="#home" data-act="exit">结束本轮</a>';app.prepend(d)}
function vEntry(id){
  var e=E[id];if(!e)return vHome();
  var b=BY_B[e.b],c=CL[e.cid],h='';
  if(FLOW&&FLOW.q[FLOW.i]===id)h+='<p class="note">“'+esc(FLOW.name)+'”第 '+(FLOW.i+1)+' / '+FLOW.q.length+' 条。点关联词条去看也没关系，顶部会有“回到当前条”。<a href="#home" data-act="exit">结束本轮</a></p>';
  h+='<p class="crumb"><a href="#home">首页</a> › <a href="#b'+e.b+'">'+esc(b.title)+'</a>'+(c?' › '+esc(c.name):'')+'</p>';
  PYSEEN={};h+='<div class="tline"><h1>'+addPy(esc(e.t),id)+'</h1><button class="starbtn'+(starred(id)?' on':'')+'" data-act="star" title="收藏（快捷键 S）" aria-pressed="'+starred(id)+'">'+(starred(id)?'★ 已收藏':'☆ 收藏')+'</button></div>'+(e.en?'<div class="en-t" lang="en">'+esc(e.en)+'</div>':'')+'<div>'+tags(e)+'</div>';PYSEEN={};
  var hide=S.cfg.hide&&!SHOWN[id];
  if(hide){
    h+='<button class="veil" data-act="show">只看标题，先独立回忆：'+(e.kind==='合称'?'全部成员是谁，各有什么代表作？':'是什么（时代、身份或性质）、有什么（代表作、内容、成员）、为什么重要？')+'<br>最好在纸上或心里说完整，再点这里看答案</button>';
  }else{
    if(e.one)h+='<p>'+fmt(e.one,id)+'</p>';
    if(c&&c.line)h+='<p class="cl-line">所在线索：'+fmt(c.line,id,'cluster:'+c.cid)+'</p>';
    if(e.exq&&e.exq.length){
      h+='<div class="sec exq"><h3>交大真题怎么考</h3>'+e.exq.map(function(x){
        var r='<div class="exq-i"><div><span class="tag ex">'+esc(x.y||'')+esc(x.type||'')+'</span> '+fmt(x.q||'',id)+'</div>';
        if(x.o&&x.o.length)r+='<div class="note">'+x.o.map(function(option){return x.a?fmt(option,id):esc(option)}).join('　')+'</div>';
        if(x.a)r+='<div>答案：<b>'+fmt(x.a,id)+'</b></div>';
        if(x.pt)r+='<div>考点：'+fmt(x.pt,id)+'</div>';
        if(x.ctx)r+='<div class="note">语境：'+fmt(x.ctx,id)+'</div>';
        return r+'</div>';
      }).join('')+'</div>';
    }
    if(e.members&&e.members.length){
      h+='<div class="sec"><h3>成员</h3><div class="tw"><table>'+e.members.map(function(m){return '<tr><td><b>'+fmt(m[0],id)+'</b></td><td>'+fmt(m[1]||'',id)+'</td></tr>'}).join('')+'</table></div></div>';
    }
    if(e.ans)h+='<div class="sec"><h3>名词解释参考答案</h3><div class="ans">'+fmt(e.ans,id)+'</div></div>';
    if(e.pts&&e.pts.length)h+='<div class="sec"><h3>得分点</h3><ol class="pts">'+e.pts.map(function(p){return '<li>'+fmt(p,id)+'</li>'}).join('')+'</ol></div>';
    if(e.mem)h+='<div class="sec"><h3>怎么记</h3><div class="mem">'+fmt(e.mem,id)+'</div></div>';
    if(e.mix)h+='<div class="sec"><h3>易混与干扰项</h3><div>'+fmt(e.mix,id)+'</div></div>';
    if(e.more)h+='<div class="sec"><h3>延伸</h3><div>'+fmt(e.more,id)+'</div></div>';
    if(e.mcq&&e.mcq.length)h+='<div class="sec" id="mcqsec">'+mcqBlock(e)+'</div>';
    function related(label,to,n,source){
      var link=to?'<a href="#e-'+to+'">'+esc(label)+'</a>':'<b>'+esc(label)+'</b>';
      var attribution=source?' title="说明来自词条 '+esc(E[source].t)+'"':'';
      return '<li>'+link+(n?'：<span'+attribution+'>'+fmt(n,id,source)+'</span>':'')+'</li>';
    }
    var rel=[],seen={};(e.rel||[]).forEach(function(r){
      var to=findId(r.t);
      if(to===id)return;
      if(to)seen[to]=1;
      rel.push(related(r.t,to,r.n));
    });
    (BACK[id]||[]).forEach(function(x){
      if(seen[x.id])return;
      seen[x.id]=1;
      rel.push(related(E[x.id].t,x.id,x.n,x.id));
    });
    if(rel.length)h+='<div class="sec rel"><h3>关联与串联</h3><ul>'+rel.join('')+'</ul></div>';
  }
  var cur=mark(id),s=st(id);
  var inFlow=FLOW&&FLOW.q[FLOW.i]===id;
  if(inFlow&&FLOW.i>0)h+='<div class="row" style="margin-top:14px"><button class="btn" data-act="prev">‹ 上一条（'+esc(E[FLOW.q[FLOW.i-1]]?E[FLOW.q[FLOW.i-1]].t:'')+'）</button></div>';
  h+='<div class="rate"><button class="r'+(s&&s.r===0?' on':'')+'" data-rate="0">不会</button><button class="y'+(s&&s.r===1?' on':'')+'" data-rate="1">模糊</button><button class="g'+(s&&s.r===2?' on':'')+'" data-rate="2">会了</button></div><p class="note">不会：想不起来，或关键事实说错。模糊：只想起一部分，成员缺漏，或想了很久才出来。会了：不看答案就能说出定义和三个得分点（合称要说全成员），没有错。拿不准时选低一档。'+(inFlow?'点一次选中，再点一次确认并进入下一条；选错了直接点另一个。电脑键盘：空格看答案，1/2/3 选，回车确认，← 上一条，S 收藏。':'电脑键盘：空格看答案，1/2/3 直接记录，S 收藏。')+'</p>';
  if(c){
    var k=c.items.indexOf(id),pv=c.items[k-1],nx=c.items[k+1];
    if(!nx){var bi=b.clusters.indexOf(c),nc=b.clusters[bi+1];if(nc&&nc.items.length)nx=nc.items[0]}
    h+='<div class="pn">'+(pv?'<a class="btn" href="#e-'+pv+'">‹ '+esc(E[pv].t)+'</a>':'<span></span>')+(nx?'<a class="btn" href="#e-'+nx+'">'+esc(E[nx].t)+' ›</a>':'<span></span>')+'</div>';
  }
  app.innerHTML=h;
}
function mcqBlock(e){
  var pick=shuffle(e.mcq.map(function(q,i){return i})).slice(0,2);
  return '<h3>选择题练手（本条共 '+e.mcq.length+' 道，随机出 '+pick.length+' 道）</h3>'+pick.map(function(i){return qHtml(e.mcq[i],e.id+'-'+i,e.id,true)}).join('')+(e.mcq.length>2?'<button class="btn" data-act="moreq">换两道</button>':'');
}
function qHtml(q,key,eid,onEntry){
  var idx=shuffle([0,1,2,3].slice(0,q.o.length));
  var explanation=onEntry?fmt(q.w,eid,null,false):esc(q.w||'');
  return '<div class="q" data-q="'+key+'" data-e="'+(eid||'')+'"><div>'+esc(q.q)+'</div>'+idx.map(function(i){return '<button class="opt" data-ok="'+(i===q.a?1:0)+'">'+esc(q.o[i])+'</button>'}).join('')+'<div class="why" hidden>'+(q.k?'<span class="tag">设问点：'+esc(q.k)+'</span> ':'')+explanation+(eid&&!onEntry?' <a href="#e-'+eid+'">看词条</a>':'')+'</div></div>';
}

/* ---------- 视图：合称 ---------- */
var CN='零一二三四五六七八九十',CB='';
function numOf(t){var m=t.match(/[二两三四五六七八九十百]+|\d+/);if(!m)return 99;var x=m[0];if(/\d/.test(x))return +x;if(x==='两')return 2;if(x==='十')return 10;if(x.length===2&&x.charAt(0)==='十')return 10+CN.indexOf(x.charAt(1));if(x.length===2&&x.charAt(1)==='十')return CN.indexOf(x.charAt(0))*10;if(x==='百')return 100;var n=CN.indexOf(x.charAt(0));return n<0?99:n}
function vCombo(){
  var es=ORDER.map(function(id){return E[id]}).filter(function(e){return e.kind==='合称'||(e.members&&e.members.length)});
  if(CB)es=es.filter(function(e){return e.b===CB});
  var g={};es.forEach(function(e){var n=numOf(e.t);(g[n]=g[n]||[]).push(e)});
  var h='<h1>数字合称</h1><p class="sub">交大 2020 届以后约四分之一的题考数字合称，常见问法是“哪个不属于”。先看名字回忆成员，再点开核对。共 '+es.length+' 组。</p>';
  h+='<div class="chips"><button class="chip'+(CB?'':' on')+'" data-cb="">全部板块</button>'+BOARDS.map(function(b){return '<button class="chip'+(CB===b.board?' on':'')+'" data-cb="'+b.board+'">'+b.board+'</button>'}).join('')+'</div>';
  Object.keys(g).map(Number).sort(function(a,b){return a-b}).forEach(function(n){
    h+='<h2>'+(n===99?'其他并称':'“'+n+'”字头')+'</h2><div class="list">';
    g[n].forEach(function(e){
      var mem=(e.members||[]).map(function(m){return m[0]}).join('、')||e.one||'';
      h+='<div class="it"><span class="dot p'+(e.p||3)+'"></span><span class="it-m"><a class="it-t" href="#e-'+e.id+'">'+esc(e.t)+'</a><span class="it-o"><button class="chip" data-act="peek">看成员</button><span hidden> '+esc(mem)+'</span></span></span><span class="ms '+mark(e.id)+'">'+(mark(e.id)?'●':'')+'</span></div>';
    });
    h+='</div>';
  });
  app.innerHTML=h;
}

/* ---------- 视图：串联、规律 ---------- */
function vThreads(){
  var h='<h1>串联线索</h1><p class="sub">把分属不同板块的知识点连起来记：同年的人和事、中西对照、整数周年、之父与之最。点蓝色词可跳到词条。</p>';
  (META.threads||[]).forEach(function(t){
    h+='<h2 id="t-'+esc(t.id)+'">'+esc(t.name)+'</h2>'+(t.intro?'<p class="sub">'+fmt(t.intro)+'</p>':'')+'<div class="list">';
    (t.items||[]).forEach(function(x){h+='<div class="it"><span class="it-m"><span class="it-t">'+esc(x.h)+'</span><span class="it-o" style="font-size:15px;color:var(--ink)">'+fmt(x.text)+'</span></span></div>'});
    h+='</div>';
  });
  if(!(META.threads||[]).length)h+='<p class="sub">串联内容整理中。</p>';
  app.innerHTML=h;
}
function vRules(){
  var h='<h1>出题规律</h1>';
  (META.rules||[]).forEach(function(r){
    if(r.type==='p')h+='<p>'+fmt(r.text)+'</p>';
    else{h+='<h2>'+esc(r.name)+'</h2><div class="tw"><table>'+r.rows.map(function(row,i){return '<tr>'+row.map(function(x){return i?'<td>'+fmt(x)+'</td>':'<th>'+esc(x)+'</th>'}).join('')+'</tr>'}).join('')+'</table></div>'}
  });
  app.innerHTML='<div class="chips"><button class="chip" data-rj="1">跳到：历年真题考点</button></div>'+h+'<div id="rules-pts">'+examPts()+'</div>';
}
/* 历年真题考点：数据来自词条的 exq 字段 */
var RV='cat',RT='',RB='';
function examPts(){
  var all=[];ORDER.forEach(function(id){(E[id].exq||[]).forEach(function(x){all.push({id:id,y:x.y||'',type:x.type||'',pt:x.pt||'',q:x.q||'',ctx:x.ctx||''})})});
  var ys={};all.forEach(function(x){if(x.y)ys[x.y]=1});ys=Object.keys(ys).sort();
  var it=all.filter(function(x){return !RT||x.type===RT});
  var h='<h2>历年真题考点（'+(ys[0]||'')+'–'+(ys[ys.length-1]||'')+'）</h2><p class="sub">据回忆版逐题挂到词条，共 '+all.length+' 条记录（名解 '+all.filter(function(x){return x.type==='名解'}).length+'，选择 '+all.filter(function(x){return x.type==='选择'}).length+'）。回忆版有缺漏，个别届次题目不全。点词条名可跳过去，词条页“交大真题怎么考”有题干和语境。</p>';
  h+='<div class="chips">'+[['cat','按分类'],['year','按届别']].map(function(v){return '<button class="chip'+(RV===v[0]?' on':'')+'" data-rv="'+v[0]+'">'+v[1]+'</button>'}).join('')+'<span style="width:10px"></span>'+[['','全部题型'],['名解','名解'],['选择','选择']].map(function(v){return '<button class="chip'+(RT===v[0]?' on':'')+'" data-rt="'+v[0]+'">'+v[1]+'</button>'}).join('')+'</div>';
  /* 板块 × 届别 分布表 */
  var cnt={},tot={},mx=1,seenq={};it.forEach(function(x){var b=E[x.id].b,sk=b+'|'+x.y+'|'+x.type+'|'+(x.q||x.id);if(seenq[sk])return;seenq[sk]=1;cnt[b]=cnt[b]||{};cnt[b][x.y]=(cnt[b][x.y]||0)+1;tot[b]=(tot[b]||0)+1;if(cnt[b][x.y]>mx)mx=cnt[b][x.y]});
  var bs=BOARDS.map(function(b){return b.board}).filter(function(b){return tot[b]});
  h+='<h3>各板块逐届题数</h3><p class="sub">颜色越深题越多；点板块名只看该板块。</p><div class="tw"><table class="hm"><tr><th class="hm-b">板块</th>'+ys.map(function(y){return '<th>'+esc(y.replace(/届$/,'').slice(2))+'</th>'}).join('')+'<th>合计</th></tr>';
  bs.forEach(function(b){
    h+='<tr><th class="hm-b"><a href="javascript:void 0" data-rb="'+b+'">'+b+' '+esc(BY_B[b].title)+'</a></th>'+ys.map(function(y){var n=(cnt[b]||{})[y]||0;return '<td style="text-align:center;'+(n?'background:rgba(37,99,235,'+(0.12+0.6*n/mx).toFixed(2)+')':'')+'">'+(n||'')+'</td>'}).join('')+'<td style="text-align:center"><b>'+tot[b]+'</b></td></tr>';
  });
  h+='</table></div><p class="sub">表头为届别后两位，如 26 指 2026 届。</p>';
  if(RB)h+='<div class="chips"><button class="chip on" data-rb="">只看：'+RB+' '+esc(BY_B[RB].title)+'　×</button></div>';
  var show=it.filter(function(x){return !RB||E[x.id].b===RB});
  function tags(xs){return xs.map(function(x){return '<span class="tag">'+esc(x.y.replace(/届$/,''))+' '+esc(x.type)+'</span>'}).join('')}
  function line(id,xs,withBoard){
    var e=E[id],pts={};xs.forEach(function(x){if(x.pt)pts[x.pt]=1});
    return '<div class="it"><span class="it-m"><span class="it-t"><a href="#e-'+id+'">'+esc(e.t)+'</a>'+(withBoard?'<span class="tag">'+e.b+' '+esc(BY_B[e.b].title)+'</span>':'')+tags(xs)+'</span>'+(Object.keys(pts).length?'<span class="it-o">考点：'+esc(Object.keys(pts).join('；'))+'</span>':'')+'</span></div>';
  }
  if(RV==='cat'){
    h+='<h3>按分类（板块 › 小类，按考过次数排序）</h3>';
    bs.filter(function(b){return !RB||b===RB}).forEach(function(b){
      var xs=show.filter(function(x){return E[x.id].b===b});if(!xs.length)return;
      var byc={};xs.forEach(function(x){var c=E[x.id].cid;(byc[c]=byc[c]||{});(byc[c][x.id]=byc[c][x.id]||[]).push(x)});
      h+='<details'+(RB?' open':'')+'><summary>'+b+' '+esc(BY_B[b].title)+'　'+xs.length+' 题 · '+Object.keys(byc).reduce(function(n,c){return n+Object.keys(byc[c]).length},0)+' 个词条</summary>';
      BY_B[b].clusters.forEach(function(c){
        var m=byc[c.cid];if(!m)return;
        var ids=Object.keys(m).sort(function(a,z){return m[z].length-m[a].length||(m[z][0].y>m[a][0].y?1:-1)});
        h+='<h4 style="margin:10px 0 4px">'+esc(c.name)+'　<span class="sub">'+ids.reduce(function(n,i){return n+m[i].length},0)+' 题</span></h4><div class="list">'+ids.map(function(i){return line(i,m[i].sort(function(a,z){return a.y<z.y?1:-1}))}).join('')+'</div>';
      });
      h+='</details>';
    });
  }else{
    h+='<h3>按届别</h3>';
    ys.slice().reverse().forEach(function(y,k){
      var xs=show.filter(function(x){return x.y===y});if(!xs.length)return;
      /* 同一道题挂两个词条时合并成一行 */
      var g={},ks=[];xs.forEach(function(x){var k=x.type+'|'+(x.q||x.id);if(!g[k]){g[k]={x:x,ids:[]};ks.push(k)}if(g[k].ids.indexOf(x.id)<0)g[k].ids.push(x.id)});
      ks.sort(function(a,z){var p=g[a].x,q=g[z].x;return (p.type===q.type?0:(p.type==='名解'?-1:1))||(E[p.id].b<E[q.id].b?-1:1)});
      h+='<details'+(k===0?' open':'')+'><summary>'+esc(y)+'　'+ks.length+' 题</summary><div class="list">'+ks.map(function(k){var o=g[k],e=E[o.ids[0]];return '<div class="it"><span class="it-m"><span class="it-t"><span class="tag" style="margin:0 6px 0 0">'+esc(o.x.type)+'</span>'+o.ids.map(function(i){return '<a href="#e-'+i+'">'+esc(E[i].t)+'</a>'}).join('、')+'<span class="tag">'+e.b+' '+esc(BY_B[e.b].title)+'</span></span>'+(o.x.pt?'<span class="it-o">考点：'+esc(o.x.pt)+'</span>':'')+'</span></div>'}).join('')+'</div></details>';
    });
  }
  return h;
}

/* ---------- 视图：学习流、自测 ---------- */
/* 复习打散：先随机，再贪心挑选，让相邻几条尽量不在同一线索（小类）、相邻两条不在同一板块 */
function spread(ids){
  var rest=shuffle(ids.slice()),out=[];
  while(rest.length){
    var lastB=out.length?E[out[out.length-1]].b:null,recentC=out.slice(-4).map(function(id){return E[id].cid});
    var k=-1,i;
    for(i=0;i<rest.length&&k<0;i++){var e=E[rest[i]];if(e.b!==lastB&&recentC.indexOf(e.cid)<0)k=i}
    for(i=0;i<rest.length&&k<0;i++){if(recentC.indexOf(E[rest[i]].cid)<0)k=i}
    for(i=0;i<rest.length&&k<0;i++){if(E[rest[i]].b!==lastB)k=i}
    if(k<0)k=0;
    out.push(rest.splice(k,1)[0]);
  }
  return out;
}
/* 最近学过：按最后一次评分时间倒序，按天分组 */
var RD=3;
function recentIds(days){
  var t=today();
  return ORDER.filter(function(id){var s=st(id);return s&&s.u&&(days===0||dayOf(s.u)>t-days)}).sort(function(a,b){return S.e[b].u-S.e[a].u});
}
function dayOf(ms){var d=new Date(ms);return Math.floor((ms-d.getTimezoneOffset()*60000)/86400000)}
function vRecent(){
  var ids=recentIds(RD),t=today();
  var h='<h1>最近学过</h1><p class="sub">按最后一次评分（不会／模糊／会了）的时间排列，最新的在前。</p>';
  h+='<div class="chips">'+[[1,'今天'],[3,'近 3 天'],[7,'近 7 天'],[14,'近 14 天'],[0,'全部']].map(function(x){return '<button class="chip'+(RD===x[0]?' on':'')+'" data-rd="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>';
  if(!ids.length){app.innerHTML=h+'<p class="sub">这段时间还没有评过分的词条。</p>';return}
  var c=counts(ids);
  h+='<div class="row" style="margin:8px 0"><a class="btn pri" href="#recent-review">打散复习这 '+ids.length+' 条</a><span class="sub">掌握 '+c.g+'，模糊 '+c.y+'，不会 '+c.r+'</span></div>';
  var g={},ord=[];ids.forEach(function(id){var d=dayOf(S.e[id].u);if(!g[d]){g[d]=[];ord.push(d)}g[d].push(id)});
  ord.forEach(function(d){
    var lab=d===t?'今天':d===t-1?'昨天':d===t-2?'前天':(function(){var x=new Date(d*86400000);return (x.getUTCMonth()+1)+'月'+x.getUTCDate()+'日'})();
    h+='<h3>'+lab+'　<span class="sub">'+g[d].length+' 条</span></h3><div class="list">'+g[d].map(function(id){return item(E[id])}).join('')+'</div>';
  });
  app.innerHTML=h;
}
function startFlow(name,q){if(!q.length){toast('没有符合条件的条目');location.hash='#home';return}setFlow({name:name,q:q,i:0,again:[]});SHOWN={};location.hash='#e-'+q[0]}
function learnQueue(){
  var out=[];[1,2,3].forEach(function(p){if(out.length>=20)return;ORDER.forEach(function(id){if(out.length<20&&E[id].p===p&&!st(id))out.push(id)})});
  return out;
}
var SB='',SP=0;
function vStar(){
  var L=starList().map(function(id){return E[id]});
  var h='<h1>收藏库</h1><p class="sub">共 '+L.length+' 条。在词条页点标题旁的“☆ 收藏”加入，再点一次取消；电脑上按 S 键也可以。收藏会随进度一起同步。</p>';
  if(!L.length){app.innerHTML=h+'<p class="sub">还没有收藏的词条。</p>';return}
  var bs={};L.forEach(function(e){bs[e.b]=1});
  h+='<div class="chips"><button class="chip'+(SB?'':' on')+'" data-sb="">全部板块</button>'+Object.keys(bs).sort().map(function(b){return '<button class="chip'+(SB===b?' on':'')+'" data-sb="'+b+'">'+b+' '+esc(BY_B[b].title)+'</button>'}).join('')+'</div>';
  h+='<div class="chips">'+[[0,'全部'],[1,'必背'],[2,'熟悉'],[3,'了解']].map(function(x){return '<button class="chip'+(SP===x[0]?' on':'')+'" data-sp="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>';
  var F=L.filter(function(e){return (!SB||e.b===SB)&&(!SP||e.p===SP)});
  var c=counts(F.map(function(e){return e.id}));
  h+='<div class="row" style="margin:8px 0"><a class="btn pri" href="#star-review">复习这 '+F.length+' 条</a><span class="sub">掌握 '+c.g+'，模糊 '+c.y+'，不会 '+c.r+'，未学 '+(c.n-c.g-c.y-c.r)+'</span></div>';
  h+='<div class="list">'+F.map(item).join('')+'</div>';
  app.innerHTML=h;
}
function starQueue(){return starList().filter(function(id){var e=E[id];return (!SB||e.b===SB)&&(!SP||e.p===SP)})}
function vTest(){
  var h='<h1>自测</h1><div class="grid"><a class="card bd" href="#star"><b>收藏库</b><span class="sub">已收藏 '+starList().length+' 条，可整组复习</span></a><a class="card bd" href="#review"><b>复习到期</b><span class="sub">今天到期 '+due().length+' 条，打散板块和线索出现</span></a><a class="card bd" href="#recent"><b>最近学过</b><span class="sub">今天 '+recentIds(1).length+' 条，近 3 天 '+recentIds(3).length+' 条，可整组打散复习</span></a><a class="card bd" href="#quiz"><b>选择题 10 道</b><span class="sub">从已学和必背条目里抽题</span></a><a class="card bd" href="#recall"><b>名解抽背 6 个</b><span class="sub">随机抽必背词条，仿真卷面数量</span></a><a class="card bd" href="#learn"><b>按体系学新条目</b><span class="sub">每轮 20 条，按板块线索顺序</span></a></div>';
  app.innerHTML=h;
}
function vQuiz(){
  /* 随机练习只抽不重复的题（dup 是别的词条里已有的同一道题），并避开最近练过的 300 道 */
  var RK='sjtu448.recentq',recent=[];try{recent=JSON.parse(localStorage.getItem(RK)||'[]')}catch(e){}
  function qs(id){var a=(E[id].mcq||[]).filter(function(q){return !q.dup});var b=a.filter(function(q){return recent.indexOf(id+'|'+q.q)<0});return b.length?b:a}
  var pool=ORDER.filter(function(id){return qs(id).length&&(st(id)||E[id].p===1)});
  if(pool.length<10)pool=ORDER.filter(function(id){return qs(id).length});
  var byb={};shuffle(pool).forEach(function(id){(byb[E[id].b]=byb[E[id].b]||[]).push(id)});
  var pick=shuffle(Object.keys(byb)).slice(0,10).map(function(b){return byb[b][0]});
  if(pick.length<10)pick=pick.concat(shuffle(pool.filter(function(id){return pick.indexOf(id)<0})).slice(0,10-pick.length));
  var h='<h1>选择题 10 道</h1><p class="sub">每道来自不同板块。答错的词条会自动记为“不会”，进入明天的复习。</p>';
  pick.forEach(function(id,i){var cand=qs(id),q=cand[Math.floor(Math.random()*cand.length)];recent.push(id+'|'+q.q);h+='<div class="card q-wrap" style="margin:10px 0"><b>'+(i+1)+'.</b> <span class="note">'+esc(BY_B[E[id].b].title)+'</span>'+qHtml(q,'quiz-'+i,id)+'</div>'});
  try{localStorage.setItem(RK,JSON.stringify(recent.slice(-300)))}catch(e){}
  h+='<div class="row"><a class="btn pri" href="#quiz" data-act="again">再来 10 道</a><span id="score" class="sub"></span></div>';
  app.innerHTML=h;
}

/* ---------- 视图：搜索、设置 ---------- */
function vSearch(q){
  q=q.trim();var h='<h1>搜索：'+esc(q)+'</h1>';
  if(q){
    var a=[],b=[];ORDER.forEach(function(id){var e=E[id];var ql=q.toLowerCase();if(e.t.indexOf(q)>=0||(e.alias||[]).join('|').indexOf(q)>=0||(e.en&&e.en.toLowerCase().indexOf(ql)>=0))a.push(e);else if(((e.one||'')+(e.ans||'')+(e.mem||'')+JSON.stringify(e.members||'')).indexOf(q)>=0)b.push(e)});
    var r=a.concat(b).slice(0,80);
    h+=r.length?'<div class="list">'+r.map(item).join('')+'</div>':'<p class="sub">没有找到。换一个更短的词试试。</p>';
  }
  app.innerHTML=h;
}
function vMe(){
  var h='<h1>设置与同步</h1>';
  h+='<div class="card"><p><label for="exam">初试日期 </label><input id="exam" type="date" value="'+esc(S.cfg.exam)+'"></p><p><label><input id="hide" type="checkbox"'+(S.cfg.hide?' checked':'')+'> 打开词条时先遮住答案和简介（先回忆再看）</label></p><p><label><input id="hideOne" type="checkbox"'+(S.cfg.hideOne?' checked':'')+'> 板块和搜索列表里也不显示一句话简介</label></p><p><label><input id="pyon" type="checkbox"'+(S.cfg.py!==false?' checked':'')+'> 生僻字和特殊读音标注拼音</label></p></div>';
  h+='<h2>手机与电脑自动同步</h2><div class="card">';
  if(GH&&GH.gist){
    h+='<p>状态：<b id="ghstat">'+esc(ghStatus())+'</b></p><p class="note">每次评分后约 3 秒、每次打开或切回本页时自动同步。两台设备都连接同一个 GitHub 账号即可。</p><div class="row"><button class="btn pri" data-act="ghnow">立即同步</button><button class="btn" data-act="ghoff">断开本机</button></div>';
  }else{
    h+='<p class="note">进度存进你自己 GitHub 账号里的一个私密 Gist，手机和电脑各连接一次，之后自动同步。</p><ol class="note" style="padding-left:1.3em"><li>在任一设备打开 <a href="https://github.com/settings/tokens/new?scopes=gist&amp;description=448%E7%99%BE%E7%A7%91%E8%BF%9B%E5%BA%A6%E5%90%8C%E6%AD%A5" target="_blank" rel="noopener">GitHub 新建令牌页面</a>（已自动勾好 gist 权限），Expiration 选 90 days，点页面底部 Generate token，复制生成的 ghp_ 开头的令牌。</li><li>粘贴到下面，点“连接”。</li><li>在另一台设备的本页做同样的第 2 步（用同一个令牌即可，令牌只需生成一次）。</li></ol><p><input id="ghtok" type="password" placeholder="粘贴 ghp_ 开头的令牌" autocomplete="off" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit"></p><div class="row"><button class="btn pri" data-act="ghcon">连接</button><span id="ghmsg" class="note"></span></div><p class="note">这个令牌只能读写 Gist，碰不到你的仓库；它只保存在这台设备的浏览器里，不会出现在进度文件中。</p>';
  }
  h+='</div><p class="note">在 Claude 里打开本页时，还会额外通过 Claude 账号同步。</p>';
  h+='<h2>手动转移进度</h2><p class="note">离线版或同步不可用时：在一台设备上复制下面的文字，到另一台设备粘贴后点“导入”。</p><textarea id="io">'+esc(JSON.stringify(S))+'</textarea><div class="row" style="margin-top:8px"><button class="btn" data-act="copy">复制</button><button class="btn" data-act="import">导入</button><button class="btn" data-act="dl">下载进度文件</button><label class="btn" for="upf">从文件导入</label><input id="upf" type="file" accept=".json,application/json,text/plain" hidden><button class="btn" data-act="reset">清空全部进度</button></div>';
  h+='<h2>图例</h2><p><span class="tag pp1">必背</span> 能写完整名解。<span class="tag pp2">熟悉</span> 能写三个要点，选择题能选对。<span class="tag pp3">了解</span> 认得出，能写一两句。<span class="tag ex">2024名解</span> 交大考过的届别与题型（X 届指 X−1 年 12 月的考试）。</p><h2>复习怎么排</h2><p>不会、模糊：明天再出现；本轮点了“不会”的，本轮最后还会再考一次。会了：连续会的次数越多，间隔越长，依次 2、4、7、14 天；同一天重复点“会了”只算一次。所有间隔都会压到考试前两天以内，所以考前每条都会再见一次。颜色：红＝上次不会；黄＝上次模糊，或只会过一次；绿＝掌握，即隔天再测仍然会。“复习到期”每轮最多 60 条，先排逾期最久的，同样逾期的先排必背。</p>';
  app.innerHTML=h;
}

/* ---------- 路由与事件 ---------- */
var NAV=[['home','首页'],['star','收藏'],['combo','合称'],['threads','串联'],['test','自测'],['rules','规律'],['me','设置']];
function nav(cur){
  var k=cur;if(/^(b\d|e-|search)/.test(cur)||cur==='learn')k='home';if(/^(quiz|recall|review|recent|recent-review)$/.test(cur))k='test';if(cur==='star-review')k='star';
  $('#nav').innerHTML=NAV.map(function(n){return '<a href="#'+n[0]+'"'+(k===n[0]?' class="on"':'')+'>'+n[1]+'</a>'}).join('');
  $('#tabbar').innerHTML=NAV.filter(function(n){return n[0]!=='rules'}).map(function(n){return '<a href="#'+n[0]+'"'+(k===n[0]?' class="on"':'')+'>'+n[1]+'</a>'}).join('');
}
var SQ='';
/* 站内回退：记录看过的页面（复习流程的入口跳转不计），每页顶部显示“返回”。 */
var HIST=[],GOBACK=false;try{HIST=JSON.parse(sessionStorage.getItem('h448')||'[]')}catch(e){}
function pageName(h){if(/^e-/.test(h))return E[h.slice(2)]?E[h.slice(2)].t:'词条';if(/^b\d\d$/.test(h))return BY_B[h.slice(1)]?BY_B[h.slice(1)].title:'板块';return {home:'首页',star:'收藏库',combo:'合称',threads:'串联',test:'自测',rules:'规律',me:'设置',quiz:'选择题',search:'搜索结果',recent:'最近学过'}[h]||'上一页'}
window.addEventListener('hashchange',function(ev){
  var old=(ev.oldURL.split('#')[1]||'home'),cur=(location.hash||'#home').slice(1);
  if(GOBACK){GOBACK=false}else if(old!==cur&&!/^(learn|review|recall|star-review|recent-review)$/.test(old)){HIST.push(old);if(HIST.length>50)HIST.shift()}
  try{sessionStorage.setItem('h448',JSON.stringify(HIST))}catch(e){}
});
function backBar(){
  var o=document.getElementById('backbar');if(o)o.remove();
  var cur=(location.hash||'#home').slice(1);if(!HIST.length||cur==='home')return;
  var p=HIST[HIST.length-1],d=document.createElement('div');d.id='backbar';
  d.innerHTML='<button class="btn" data-act="back" style="padding:5px 12px;font-size:14px;margin-bottom:8px">‹ 返回：'+esc(pageName(p))+'</button>';app.prepend(d);
}
var RL=['不会','模糊','会了'];
function pickRate(b){
  document.querySelectorAll('.rate button').forEach(function(x){x.classList.remove('pend');x.textContent=RL[+x.dataset.rate]});
  if(!b)return;b.classList.add('pend');b.textContent='确认：'+RL[+b.dataset.rate]+(FLOW&&location.hash==='#e-'+FLOW.q[FLOW.i]?' ›':'');
}
document.addEventListener('keydown',function(ev){
  if(!/^#e-/.test(location.hash)||ev.ctrlKey||ev.metaKey||ev.altKey)return;
  var tg=ev.target.tagName;if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT')return;
  var k=ev.key;
  if(k===' '){var v=document.querySelector('.veil');if(v){ev.preventDefault();v.click()}return}
  if(k==='1'||k==='2'||k==='3'){var b=document.querySelector('.rate button[data-rate="'+(+k-1)+'"]');if(b){ev.preventDefault();if(FLOW&&location.hash==='#e-'+FLOW.q[FLOW.i])pickRate(b);else b.click()}return}
  if(k==='Enter'){var p=document.querySelector('.rate button.pend');if(p){ev.preventDefault();p.click()}return}
  if(k==='ArrowLeft'){var pr=document.querySelector('[data-act="prev"]');if(pr){ev.preventDefault();pr.click()}return}
  if(k==='Escape'){pickRate(null)}
  if(k==='s'||k==='S'){var sbt=document.querySelector('[data-act="star"]');if(sbt){ev.preventDefault();sbt.click()}}
});
function route(){
  var hsh=(location.hash||'#home').slice(1)||'home';
  nav(hsh);
  if(hsh==='learn')return startFlow('学新条目',learnQueue());
  if(hsh==='star-review')return startFlow('收藏复习',spread(starQueue()));
  if(hsh==='recent-review')return startFlow('最近学过复习',spread(recentIds(RD)));
  if(hsh==='review')return startFlow('复习',spread(due().slice(0,60)));
  if(hsh==='recall')return startFlow('名解抽背',shuffle(ORDER.filter(function(id){return E[id].p===1})).slice(0,6));
  if(hsh.indexOf('e-')===0)vEntry(hsh.slice(2));
  else if(/^b\d\d$/.test(hsh))vBoard(hsh.slice(1));
  else if(hsh==='combo')vCombo();
  else if(hsh==='threads')vThreads();
  else if(hsh==='rules')vRules();
  else if(hsh==='star')vStar();
  else if(hsh==='recent')vRecent();
  else if(hsh==='test')vTest();
  else if(hsh==='quiz')vQuiz();
  else if(hsh==='me')vMe();
  else if(hsh==='search')vSearch(SQ);
  else vHome();
  flowBar();backBar();
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);
$('#q').addEventListener('input',function(){SQ=this.value;if(location.hash!=='#search')location.hash='#search';else vSearch(SQ)});
document.addEventListener('click',function(ev){
  var rj=ev.target.closest('[data-rj]');if(rj){var bx=document.getElementById('rules-pts');if(bx)bx.scrollIntoView();return}
  var rq=ev.target.closest('[data-rv],[data-rt],[data-rb]');if(rq){if(rq.dataset.rv!==undefined)RV=rq.dataset.rv;else if(rq.dataset.rt!==undefined)RT=rq.dataset.rt;else RB=rq.dataset.rb;var box=document.getElementById('rules-pts');if(box)box.innerHTML=examPts();ev.preventDefault();return}
  var rdb=ev.target.closest('[data-rd]');if(rdb){RD=+rdb.dataset.rd;vRecent();return}
  var sb=ev.target.closest('[data-sb],[data-sp]');if(sb){if(sb.dataset.sb!==undefined)SB=sb.dataset.sb;else SP=+sb.dataset.sp;vStar();return}
  var t=ev.target.closest('[data-rate],[data-act],[data-f],[data-cb],.opt');if(!t){if(!ev.target.closest('.rate'))pickRate(null);return}
  var hsh=location.hash.slice(1);
  if(t.dataset.rate!==undefined){
    var inF=FLOW&&FLOW.q[FLOW.i]===hsh.slice(2);
    if(inF&&!t.classList.contains('pend')){pickRate(t);return}
    var id=hsh.slice(2),rv=+t.dataset.rate;rate(id,rv);
    if(FLOW&&FLOW.q[FLOW.i]===id){
      FLOW.again=FLOW.again||[];
      var later=FLOW.q.indexOf(id,FLOW.i+1),ai=FLOW.again.indexOf(id);
      if(rv===0&&ai<0&&later<0){FLOW.again.push(id);FLOW.q.push(id)}
      else if(rv!==0&&later>=0&&ai>=0){FLOW.q.splice(later,1);FLOW.again.splice(ai,1)}
      FLOW.i++;
      if(FLOW.i<FLOW.q.length){setFlow(FLOW);location.hash='#e-'+FLOW.q[FLOW.i]}else{var nm=FLOW.name;setFlow(null);toast(nm+'完成');location.hash='#home'}
    }else{toast('已记录（不影响正在进行的那一轮）');vEntry(id);flowBar();backBar()}
    return;
  }
  if(t.dataset.f){var k=t.dataset.f;if(k==='p')FIL.p=+t.dataset.v;else FIL[k]=!FIL[k];vBoard(hsh.slice(1));return}
  if(t.dataset.cb!==undefined){CB=t.dataset.cb;vCombo();return}
  if(t.classList.contains('opt')){
    var q=t.closest('.q');if(q.dataset.done)return;q.dataset.done=1;
    var ok=t.dataset.ok==='1';t.classList.add(ok?'ok':'no');
    q.querySelectorAll('.opt').forEach(function(o){if(o.dataset.ok==='1')o.classList.add('ok')});
    q.querySelector('.why').hidden=false;
    if(!ok&&q.dataset.e&&hsh==='quiz')rate(q.dataset.e,0);
    if(hsh==='quiz'){var all=document.querySelectorAll('.q'),dn=document.querySelectorAll('.q[data-done]'),rt=document.querySelectorAll('.q[data-done] .opt.ok:not(.no)');
      var right=0;dn.forEach(function(x){if(!x.querySelector('.opt.no'))right++});$('#score').textContent='已答 '+dn.length+' / '+all.length+'，答对 '+right}
    return;
  }
  var a=t.dataset.act;
  if(a==='show'){SHOWN[hsh.slice(2)]=1;vEntry(hsh.slice(2));window.scrollTo(0,0)}
  else if(a==='exit'){setFlow(null)}
  else if(a==='back'){var p=HIST.pop();try{sessionStorage.setItem('h448',JSON.stringify(HIST))}catch(e){}GOBACK=true;location.hash='#'+p}
  else if(a==='moreq'){var sec=document.getElementById('mcqsec');if(sec){sec.innerHTML=mcqBlock(E[hsh.slice(2)])}}
  else if(a==='star'){var on=toggleStar(hsh.slice(2));t.classList.toggle('on',on);t.textContent=on?'★ 已收藏':'☆ 收藏';t.setAttribute('aria-pressed',on);toast(on?'已加入收藏库':'已取消收藏')}
  else if(a==='prev'){if(FLOW&&FLOW.i>0){FLOW.i--;setFlow(FLOW);location.hash='#e-'+FLOW.q[FLOW.i]}}
  else if(a==='peek'){t.nextElementSibling.hidden=!t.nextElementSibling.hidden}
  else if(a==='again'){ev.preventDefault();vQuiz();window.scrollTo(0,0)}
  else if(a==='copy'){var io=$('#io');io.select();try{navigator.clipboard.writeText(io.value).then(function(){toast('已复制')},function(){toast('请手动长按复制')})}catch(e){toast('请手动长按复制')}}
  else if(a==='import'){try{var o=JSON.parse($('#io').value);if(merge(o)){save();toast('已导入并合并')}else toast('没有更新的记录')}catch(e){toast('文字格式不对，请完整粘贴')}}
  else if(a==='dl'){try{var bl=new Blob([JSON.stringify(S)],{type:'application/json'}),u=URL.createObjectURL(bl),k=document.createElement('a');k.href=u;k.download='448进度_'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(k);k.click();k.remove();setTimeout(function(){URL.revokeObjectURL(u)},2000)}catch(e){toast('当前环境不能下载，请用“复制”')}}
  else if(a==='ghcon'){var tk=($('#ghtok').value||'').trim();if(!/^(ghp_|github_pat_)/.test(tk)){$('#ghmsg').textContent='令牌应以 ghp_ 或 github_pat_ 开头';return}$('#ghmsg').textContent='连接中…';ghConnect(tk).then(function(){toast('已连接，进度已合并');vMe()},function(e){GH=null;saveGH();$('#ghmsg').textContent='连接失败：'+e.message})}
  else if(a==='ghnow'){ghSync().then(function(){toast(GH&&GH.err?'同步失败':'已同步')})}
  else if(a==='ghoff'){if(t.dataset.sure){GH=null;saveGH();toast('已断开，本机进度仍保留');vMe()}else{t.dataset.sure=1;t.textContent='再点一次确认断开'}}
  else if(a==='reset'){if(t.dataset.sure){S.e={};save();toast('已清空');vMe()}else{t.dataset.sure=1;t.textContent='再点一次确认清空'}}
});
document.addEventListener('change',function(ev){
  if(ev.target.id==='exam'){S.cfg.exam=ev.target.value;save()}
  if(ev.target.id==='hide'){S.cfg.hide=ev.target.checked;save()}
  if(ev.target.id==='hideOne'){S.cfg.hideOne=ev.target.checked;save()}
  if(ev.target.id==='pyon'){S.cfg.py=ev.target.checked;save()}
  if(ev.target.id==='upf'&&ev.target.files&&ev.target.files[0]){var fr=new FileReader();fr.onload=function(){try{var o=JSON.parse(fr.result);if(merge(o)){save();toast('已导入并合并')}else toast('没有更新的记录')}catch(e){toast('文件格式不对')}};fr.readAsText(ev.target.files[0])}
});
route();
initSync();
ghSync();
/* 独立网站上注册离线缓存（Claude 内和本地文件打开时自动跳过） */
try{if('serviceWorker' in navigator&&location.protocol==='https:'&&!/claude\.(ai|site)|claudeusercontent/.test(location.hostname)){navigator.serviceWorker.register('sw.js').catch(function(){})}}catch(e){}
})();
