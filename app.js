'use strict';
const $ = id => document.getElementById(id);
function node(type, text, cls) {
  const e = document.createElement(type);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
const add = (parent,type,text,cls) => parent.appendChild(node(type,text,cls));
const matches = (row, id) => row ? row.ids.includes(id) : null;
const datestr = s => s.slice(5).replace('-','.');
const own = (a,k) => Object.prototype.hasOwnProperty.call(a,k);
const changes = ['전체','빠짐','새로 등장','양쪽 있음','확인 불가','양쪽 없음'];
const qFirst = ['우정사업본부','크레마 그랑데','교보문고'];
const weekIds = WEEKS.map((_,i)=>i);
const memos = new Map(), dirty = new Set();
let pick, data, catalog, current, model, filter, opened, series, custom = 0;
let timer;
function notice(text){
  clearTimeout(timer);
  $('notice').hidden = false;
  $('notice').textContent = text;
  timer = setTimeout(() => $('notice').hidden = true, 5000);
}
function https(value){
  try {
    const u = new URL(value);
    return typeof value === 'string' && value.length <= 1600 && !/[\s\\]/.test(value)
      && u.protocol === 'https:' && !u.username && !u.password && !u.port
      && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname)
      && ![...u.searchParams.keys()].some(k => /(^|[_-])(key|sig|auth|session|access|password|token|email|secret)([_-]|$)/i.test(k));
  } catch {return false}
}
function check(d){
  const text = v => typeof v === 'string' && v.length>0 && v.length<=230 && v.trim();
  const assert = v => { if(!v) throw Error('invalid pair'); };
  assert(d?.format === 'two-weeks-1' && text(d.question) && text(d.slug) && /^[a-z0-9-]+$/.test(d.slug));
  assert(Array.isArray(d.dates) && d.dates.length===2 && d.dates.every(s => typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s).toISOString().startsWith(s)));
  assert(new Date(d.dates[0]).getUTCDay()===0 && Date.parse(d.dates[1])-Date.parse(d.dates[0])===604800000);
  assert(Array.isArray(d.versions) && d.versions.length===2 && d.versions.every(v=>text(v)&&/^v?\d+(\.\d+)*$/.test(v)) && d.versions[0].split('.')[0]===d.versions[1].split('.')[0]);
  assert(d.names && !Array.isArray(d.names) && typeof d.names==='object' && Object.keys(d.names).length>0 && Object.keys(d.names).length<=500);
  for (const [id,name] of Object.entries(d.names)) assert(text(id)&&text(name));
  assert(Array.isArray(d.models) && d.models.length && d.models.length<=30 && new Set(d.models.map(r=>r.key)).size===d.models.length);
  for (const m of d.models){
    assert(text(m.name) && text(m.key) && Array.isArray(m.pair) && m.pair.length===2);
    for (const row of m.pair) {
      if (row===null) continue;
      assert(Array.isArray(row.ids) && row.ids.length<=500 && row.ids.every(id=>text(id)&&own(d.names,id)));
      assert(Array.isArray(row.links) && row.links.length<=100 && row.links.every(https));
      assert(Number.isInteger(row.omitted) && row.omitted>=0);
    }
  }
  assert(d.models.some(m=>m.pair.every(Boolean)));
}
function count(id){
  const rows = data.models.map((m,i)=>{
    const [a,b] = m.pair.map(r=>matches(r,id));
    const state = a===null||b===null ? 4 : a===b ? (a ? 3 : 5) : a ? 1 : 2;
    return {a,b,state,i};
  });
  const valid = rows.filter(r=>r.state!==4);
  const n = valid.filter(r=>r.a).length, m = valid.filter(r=>r.b).length;
  const same = valid.filter(r=>r.a&&r.b).length;
  return {id,name:data.names[id],rows,n,m,same,lost:n-same,added:m-same,total:valid.length};
}
function initial(k, requested){
  const d = k<0 ? series : WEEKS[k];
  check(d);
  data = d; pick = k;
  catalog = Object.keys(d.names).map(count).sort((a,b)=>b.lost+b.added-a.lost-a.added || b.n+b.m-a.n-a.m || a.name.localeCompare(b.name,'ko'));
  return catalog.find(x=>x.id===requested) || catalog.find(x=>x.name===qFirst[k]) || catalog[0];
}
const ident = () => (pick<0?'local'+custom:data.slug)+'#'+current.id;
const notes = () => { if(!memos.has(ident())) memos.set(ident(),new Map()); return memos.get(ident()); };
function address(){
  if(location.protocol==='file:') return;
  const u = new URL(location.href);
  u.hash = pick<0 ? '' : new URLSearchParams({q:data.slug,id:current.id,open:Number(opened),ai:model}).toString();
  history.replaceState(null,'',u);
}
function toTop(){window.scrollTo(0,0)}
function choose(o, show=false, focusIndex=-1) {
  current=o; opened=show; filter=0;
  model = o.rows.find(r=>r.i===focusIndex)?.i ?? o.rows.find(r=>r.state===1)?.i ?? o.rows.find(r=>r.state===2)?.i ?? 0;
  $('subject').textContent=o.name;
  $('source').textContent=pick<0?'공식 질문 확인 ↗':'출처: GenRank.com ↗';
  $('scope').textContent=pick<0?'내 자료 · 한국':'한국 · 전국';
  $('period').textContent=data.dates.map(x=>x.replaceAll('-','. ')).join('  —  ');
  $('question').textContent='“'+data.question+'”';
  $('source').href='https://www.genrank.com/ko-kr/q/'+data.slug;
  $('share').disabled=pick<0||location.protocol==='file:';
  $('basis').textContent=pick<0?'이 기기에서 연 파일을 비교합니다.':'두 주의 AI 답변에 어떤 이름이 등장했는지 비교합니다.';
  $('explain').textContent='한국 전국 기준 주 시작일 '+data.dates.join('과 ')+'의 응답입니다. 두 주의 집계 방식은 각각 v'+data.versions.join(', v')+'입니다. 질문이 같아도 자료 수집과 분류 방식에 차이가 있을 수 있습니다.';
  $('intro').hidden=show; $('review').hidden=!show;
  $('other').open=$('citations').open=false;
  $('hook').replaceChildren(o.n===o.m?'두 주 모두 '+o.n+'곳.':o.n+'곳에서 '+o.m+'곳으로.',node('br'),o.n===o.m&&o.n?'같은 '+o.n+'곳일까요?':'어디서 달라졌을까요?');
  $('sample').textContent='비교할 AI '+o.total+'곳을 같은 자리에 놓았습니다. 검은 점은 이 이름이 나온 곳입니다.'+(o.total!==data.models.length?' 확인이 어려운 '+(data.models.length-o.total)+'곳은 뺐습니다.':'');
  $('print').replaceChildren();
  [o.n,o.m].forEach((n,i)=>{
    const t=add($('print'),'div','','stamp'), head=add(t,'header'), holes=add(t,'div','','holes'), foot=add(t,'footer');
    add(head,'b',datestr(data.dates[i])); add(head,'span',i?'비교 주':'기준 주');
    for(const r of o.rows)if(r.state!==4)add(holes,'i','',(i?r.b:r.a)?'filled':'');
    add(foot,'span','이름이 나온 곳');add(foot,'b',n+' / '+o.total);
  });
  $('suggest').replaceChildren();
  const featured = [...new Set(['교보문고','우정사업본부','신한은행','코웨이'].map(n=>catalog.find(x=>x.name===n)).concat(catalog))].filter(x=>x&&x.id!==o.id).slice(0,3);
  for(const x of featured){
    const b=add($('suggest'),'button'), t=add(b,'div',x.name);
    add(t,'span',x.lost+'곳에서 빠짐 · '+x.added+'곳에 새로 등장');
    add(b,'b',x.n+' → '+x.m);
    b.onclick=()=>{choose(x,true);toTop()};
  }
  $('all').textContent='이름 '+catalog.length+'개 보기 →';
  if(show) draw();
  address();
}
function summary(){
  const {n,m,same,added,lost,total}=current;
  const first=n===m?'두 주 모두 '+n+'곳':n+'곳에서 '+m+'곳으로';
  const rest=same===0?'두 주 모두 언급한 곳은 없습니다.':'두 주 모두 언급한 곳은 '+same+'곳입니다.';
  const countLine = lost && added ? lost+'곳에서 빠지고 '+added+'곳에 새로 등장했습니다.' : lost ? lost+'곳에서 빠졌습니다.' : added ? added+'곳에 새로 등장했습니다.' : '이름을 언급한 AI가 그대로입니다.';
  return [first+' · '+rest, 'AI '+total+'곳을 비교했습니다. '+countLine];
}
function transition(r){
  return r.state===3 ? (r.a?'두 주 모두 언급':'두 주 모두 없음') : changes[r.state];
}
function draw(){
  const c=current;
  let [head,line]=summary();
  if (c.n===c.m&&c.same===0&&c.n>0) head='두 주 모두 '+c.n+'곳. 겹치는 곳은 없었습니다.';
  $('answer').textContent=head;
  $('result').textContent=line+(c.total!==data.models.length?' 응답 확인 불가 '+(data.models.length-c.total)+'곳은 제외했습니다.':'');
  $('filters').replaceChildren();$('matrix').replaceChildren();
  [$('one').textContent,$('two').textContent]=data.dates.map(datestr);
  changes.forEach((text,i)=>{
    const n = c.rows.filter(r=>!i||r.state===i).length;
    if(!n) return;
    const b=add($('filters'),'button',text+' '+n);
    b.setAttribute('aria-pressed',i===filter);
    b.onclick=()=>{filter=i;model=c.rows.find(r=>!i||r.state===i).i;draw();$('filters').querySelector('[aria-pressed=true]').focus({preventScroll:true})};
  });
  for(const r of c.rows){
    if(filter && r.state!==filter)continue;
    const b=add($('matrix'),'button','','tr');
    b.setAttribute('aria-pressed',model===r.i);
    add(b,'span',data.models[r.i].name);
    for(const v of [r.a,r.b]) add(b,'span',v===null?'–':v?'●':'○',v?'':'off');
    add(b,'span',changes[r.state],r.state===5?'inactive':'');
    b.setAttribute('aria-label',[data.models[r.i].name,transition(r)].join(' · '));
    b.onclick=()=>{model=r.i;showDetails();[...$('matrix').children].forEach(el=>el.setAttribute('aria-pressed',el===b));if(innerWidth<=760)$('detail').scrollIntoView({block:'nearest'})};
  }
  showDetails();
}
function groups(m){
  if (!m.pair.every(Boolean))return [];
  const [a,b] = m.pair.map(x=>new Set(x.links));
  return [['기준 주에만',[...a].filter(v=>!b.has(v))],['비교 주에만',[...b].filter(v=>!a.has(v))],['두 주 공통',[...a].filter(v=>b.has(v))]];
}
function statusNote(){
  const n=[...notes().values()].filter(v=>v.trim()).length;
  $('memoCount').textContent=n?'이 이름에 적은 메모 '+n+'개':'이름별로 한 파일에 저장합니다.';
}
function showDetails(){
  const m=data.models[model], r=current.rows[model];
  $('service').textContent=m.name;
  $('tag').textContent=changes[r.state];
  const days=data.dates.map(datestr);
  $('fact').textContent=['',days[0]+'에 나온 이름이 '+days[1]+'에는 없습니다.',days[0]+'에는 없던 이름이 '+days[1]+'에 나옵니다.',r.a?'두 주 모두 이 이름이 나옵니다.':'두 주 모두 이 이름이 없습니다.','두 주 중 확인하지 못한 응답이 있어 비교에서 뺐습니다.','두 주 모두 이 이름이 없습니다.'][r.state];
  $('names').replaceChildren();$('links').replaceChildren();
  m.pair.forEach((row,i)=>{
    add($('names'),'strong',days[i]);
    const list=add($('names'),'p');
    if(!row) list.textContent='확인 불가';
    else if(!row.ids.length) list.textContent='답으로 분류된 이름이 없습니다.';
    else [...row.ids].sort((a,b)=>data.names[a].localeCompare(data.names[b],'ko')).forEach((id,n)=>{
      if(n)list.append(' · ');
      if(id===current.id)add(list,'b',data.names[id]);else {const jump=add(list,'button',data.names[id],'inline');jump.onclick=()=>{choose(catalog.find(x=>x.id===id),true,model);$('answer').scrollIntoView({block:'nearest'})}}
    });
  });
  const bundles = groups(m);
  const num=bundles.reduce((sum,v)=>sum+v[1].length,0);
  $('citeTitle').textContent='인용 링크 비교'+(bundles.length?'  ·  '+num+'개':'');
  if(!num)add($('links'),'p',bundles.length?'표시할 링크가 없습니다.':'두 응답을 모두 확인할 때만 대조합니다.');
  for(const [title,links] of bundles) {
    if(!links.length)continue;
    add($('links'),'strong',title+' · '+links.length+'개');
    links.forEach((url,i)=>{
      const u=new URL(url), a=add($('links'),'a',(i+1)+'. '+u.hostname+' ↗');
      a.title=url;a.href=url;a.target='_blank';a.rel='noreferrer noopener';
    });
  }
  const omitted=m.pair.reduce((s,v)=>s+(v?.omitted||0),0);
  if(omitted)add($('links'),'p','주소 형식이나 보안 기준에 따라 링크 '+omitted+'개를 생략했습니다.','fine');
  $('note').value=notes().get(model)||'';
  statusNote();address();
}

function exportMemo(){
  const lines=[current.name,data.question,data.dates.join(' → '),...summary(),
    '이름을 언급한 AI의 수입니다. 품질이나 판매량의 지표로 쓸 수 없습니다.',
    pick<0?'불러온 파일 · 출처 표기는 원본에서 확인하세요.':'출처: GenRank.com', $('source').href,''];
  data.models.forEach((m,i)=>{
    const r=current.rows[i];
    lines.push(m.name+' · '+transition(r));
    if(notes().get(i)?.trim())lines.push('확인 메모  '+notes().get(i).trim());
    for(const [label,links] of groups(m))if(links.length)lines.push(label+' '+links.length+'개',...links);
    lines.push('');
  });
  const a=node('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',lines.join('\n')],{type:'text/plain;charset=utf-8'}));
  a.download='빠진이름_'+current.name.replace(/[^A-Za-z0-9가-힣_-]/g,'_').slice(0,44)+'_'+data.dates[1]+'.txt';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  dirty.delete(ident());notice('비교 결과와 이 이름의 메모를 한 파일로 만들었습니다.');
}
function picker(type){
  const subject=type==='name', dialog=$('picker');
  $('pickTitle').textContent=subject?'비교할 이름 찾기':'질문 선택';
  $('search').value='';$('search').hidden=!subject;
  const options=subject?catalog:weekIds.concat(series?[-1]:[]).map(i=>({i,name:(i<0?'내 자료 · ':'')+(i<0?series:WEEKS[i]).question}));
  function list(){
    const key=$('search').value.toLowerCase().replaceAll(/\s/g,'');
    $('items').replaceChildren();
    options.filter(o=>o.name.toLowerCase().replaceAll(/\s/g,'').includes(key)).forEach(o=>{
      const b=add($('items'),'button');
      add(b,'span',o.name);
      if(subject)add(b,'b',o.n+' → '+o.m);
      if(subject?o.id===current.id:o.i===pick)b.setAttribute('aria-current','true');
      b.onclick=()=>{dialog.close();choose(subject?o:initial(o.i),subject||opened);toTop()};
    });
    if(!$('items').childElementCount)add($('items'),'p','이 질문의 두 주 답 목록에 일치하는 이름이 없습니다.');
  }
  $('search').oninput=list;list();dialog.showModal();
  if(subject)$('search').focus();
}
$('chooseQ').onclick=()=>picker('question');
$('chooseB').onclick=$('all').onclick=()=>picker('name');
$('reveal').onclick=()=>{choose(current,true);$('filters').querySelector('button').focus({preventScroll:true});if(innerWidth<760)$('answer').scrollIntoView({block:'start'})};
$('again').onclick=()=>{choose(current);toTop()};
$('export').onclick=exportMemo;
$('note').oninput=e=>{notes().set(model,e.target.value);dirty.add(ident());statusNote()};
$('help').onclick=()=>$('guide').showModal();
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('share').onclick=async()=>{
  if(pick<0||location.protocol==='file:')return;
  try{await navigator.clipboard.writeText(location.href);notice('현재 질문과 이름의 링크를 복사했습니다. 메모는 나에게만 보입니다.')}
  catch{notice('브라우저의 주소창에서 링크를 복사해 주세요.')}
};
$('load').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>2000000)throw Error();
    const d=JSON.parse(await file.text());check(d);
    if([...dirty].some(key=>key.startsWith('local')))return notice('이전 파일에 적은 메모를 먼저 저장해 주세요.');
    series=d;custom++;choose(initial(-1),true);toTop();
    notice('이 기기에서만 읽었습니다. 링크 복사는 공개 자료에서만 지원합니다.');
  }catch{notice('파일 형식, 크기와 일요일 기준 두 주의 날짜를 확인해 주세요. 기존 자료는 그대로입니다.')}
  finally{e.target.value=''}
};
window.addEventListener('beforeunload',e=>{if(dirty.size){e.preventDefault();e.returnValue=true}});
const params=new URLSearchParams(location.hash.slice(1));
const entry=Math.max(0,WEEKS.findIndex(d=>d.slug===params.get('q')));
choose(initial(entry,params.get('id')),params.get('open')==='1',Number(params.get('ai')??-1));
