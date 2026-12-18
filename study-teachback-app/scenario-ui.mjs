import {pack as example,follow as exampleFollow} from './scenario-bank.mjs'
import {practiceFor} from './scenario-state.mjs'
import {materialFollow,readMaterial} from './material-scenarios.mjs'
import {assessmentInput,checkAssessment} from './material-model.mjs'
import {installMaterials,materialRequest} from './material-ui.mjs'

let pack,follow,flow,key,material
function selectPack(bank=example,snapshot=null){
  pack=bank
  material=snapshot
  follow=material?materialFollow:exampleFollow
  flow=material?practiceFor(pack,readMaterial,assessmentInput,checkAssessment):practiceFor(pack)
  key=flow.key
}
selectPack()
const $=id=>document.getElementById(id), box=$('scenario')
const esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const date=t=>new Date(t).toLocaleString('zh-CN')
const button=(id,t,primary=false)=>`<button id="case-${id}" class="${primary?'':'quiet'}">${t}</button>`
const source=()=>`<article><small>${esc(pack.location)} · ${material?"选段 "+pack.version.slice(0,8):"v"+pack.version}</small>${esc(pack.quote)}<details><summary>展开上下文</summary>${esc(pack.context)}</details></article>`
const names={root:'情境短答',challenge:'试试反例',repair:'只改一句',ready:'准备换题',transfer:'换题检验',summary:'本次记录',delayed:'48 小时复测',finished:'复测记录',withdrawn:'已撤回',brief:'短解',check:'材料自查'}
const types={hint:'提示',source:'原文',counter:'反例',clarify:'澄清'}
let s,raw,busy=false,showHelp=false,ai=false,blocked=false
function load(){
  try{
    raw=localStorage.getItem(key)
    s=raw===null?flow.fresh():JSON.parse(raw)
    if(!s||!Array.isArray(s.attempts)||!Array.isArray(s.helps)
      ||[...s.attempts,...s.helps].some(a=>!a||!Object.hasOwn(pack.questions,a.id))
      ||(flow.grouped(s)&&(!Array.isArray(s.order)||s.order.length!==2||new Set(s.order).size!==2
        ||!s.order.every(id=>pack[s.phase].includes(id))||![0,1].includes(s.index)))
      ||(['challenge','repair'].includes(s.phase)&&!Object.hasOwn(pack.questions,s.challenge)))throw Error()
    if(s.version!==pack.version||!Object.hasOwn(names,s.phase))throw Error()
    blocked=false
  }catch{blocked=true;s=flow.fresh()}
}
function save(){
  try{
    if(blocked||localStorage.getItem(key)!==raw)throw Error()
    if(material){s.material=material;s.updated=Date.now()}
    s.revision++
    const next=JSON.stringify(s)
    localStorage.setItem(key,next)
    raw=next
    return true
  }catch{
    blocked=true
    const error=box.querySelector('[role=alert]')
    if(error)error.textContent='无法保存或其他页面已更新。请复制草稿，检查浏览器存储并重新打开。'
    return false
  }
}
const due=()=>s.phase==='summary'&&Date.now()>=s.due
function home(){
  if(material)return
  const label=blocked?'存储不可用':due()?'开始复测':s.phase==='root'?(s.draft||flow.forRound(s).length?'继续短答':'开始短答'):names[s.phase]
  $('caseStart').textContent=label+' →'
  $('caseWorkspace').textContent=due()?'示例复测':'示例题'
  $('caseHistory').textContent='情境短答记录 · '+label
  $('caseNote').textContent=due()?'48 小时已到 · 先做两道复测题':s.phase==='summary'?'复测时间 '+date(s.due):pack.title+' · 一句判断，一条理由'
}
function diagnosis(a){
  if(a.revoked)return '判断已撤回'
  const r=a.read
  if(!r)return '已记录'
  if(material&&r.route==='reason')return '已记录判断，等你补充理由'
  if(material&&a.phase==='challenge')return '已记录，请和原文对照'
  const matched=(r.conclusion==='yes')===pack.questions[a.id].yes
  if(material&&r.reason==='unknown'&&r.route!=='reason')return r.failed?'核对失败，已保留原答':'理由待核对，暂不判断'
  return '结论'+(r.conclusion==='unknown'||['order','conflict','target','missing'].includes(r.route)?'待核对':matched?'成立':'需核对')+' · 理由'+({valid:'成立',wrong:'有冲突',unknown:'待核对'}[r.reason])+(r.failed?' · 诊断异常，保留原答供自查':'')
}
function record(a){
  return `<blockquote><small>${names[a.phase]} · ${esc(pack.questions[a.id].event)} · ${date(a.at)} · ${a.mode==='model'?'AI':'离线'}${a.helped?' · 有提示':''}${a.repeated?' · 再答':''}</small>${esc(a.text)}<br>${diagnosis(a)}</blockquote>`
}
function history(){
  return '<details><summary>查看首答、修改和帮助记录</summary>'+s.attempts.map(a=>'<small>第 '+(a.round+1)+' 轮 · '+esc(pack.questions[a.id].prompt)+'</small>'+record(a)).join('')+
    s.helps.map(h=>`<small>${date(h.at)} · ${esc(pack.questions[h.id].event)} · ${types[h.type]}</small>`).join('')+
    (s.disputes||[]).map(d=>`<p>撤回 · ${date(d.at)} · ${esc(d.note)} ${d.draft?'· 未交草稿 '+esc(d.draft):''}</p>`).join('')+'</details>'
}
function results(phase){
  const g=flow.report(s,phase)
  if(!g)return ''
  return `<h2>${names[phase]} · ${g.ok?'本组独立通过':'尚未独立通过'}</h2><article>${esc(g.next)}</article>`+
    g.rows.map(a=>record(a)+`<p>${flow.passed(a)?'独立通过':a.helped?'有提示练习':a.repeated?'见过此题':'尚未验证'} · ${esc(pack.questions[a.id].criterion)}</p>`).join('')
}
function exercise(){
  const id=flow.current(s),q=pack.questions[id], group=flow.grouped(s), rows=flow.forRound(s), last=rows.at(-1),n=flow.helpCount(s)
  const guided=s.helps.some(h=>h.round===s.round&&(h.id===id||(material&&group&&h.phase===s.phase)))
  let lead=''
  if(s.phase==='repair'){
    lead=record(rows.at(-2))+record(last)+source()+`<p>${follow[s.challenge]} ${esc(pack.questions[s.challenge].criterion)}</p>`
  }else if(s.phase==='root'&&s.follow)lead=record(last)+`<article>${follow[s.follow]}</article>`
  if(group&&(s.attempts.some(a=>a.id===id)||s.disputes?.some(d=>d.id===id)))lead='<small>你见过这道题，本次只作练习。</small>'
  const prompt=s.phase==='repair'?(material?'回到首题，改写关键一句。'+q.prompt:'回到删除题，改写决定判断的那一句。'):q.prompt
  const hint=material?pack.hint:'你想避免的是哪一次事件？这一步怎样影响它？'
  const short=material?pack.rule:'先确定目标，再看措施是否来得及改变这个结果。'
  const offline=material&&s.phase==='challenge'?'对照后自己核对':pack.kind==='generated'?'未开启 AI，按自查记录，不自动判对':pack.type==='number'?'离线比较，可写“能，因为 8 大于 5”':pack.type==='condition'?'离线核对，请说清谁能推出谁':'离线判据，无法识别时暂不判断'
  return `${group?'<small>第 '+(s.index+1)+' / '+s.order.length+' 题 · 提交即锁定，整组交卷后反馈</small>':''}
    <h2>${esc(prompt)}</h2>${lead}
    <label>你的判断和理由<textarea id="case-answer" maxlength="600" placeholder="用自己的话说一句就好…" rows="3"></textarea></label>
    <small>${guided?'有提示练习':'查看帮助会留下记录'} · ${s.ai&&s.phase!=='challenge'?'AI 诊断':offline} · 草稿保存在本浏览器</small>
    ${showHelp?(n===1?'<article>'+esc(hint)+'</article>':source()+'<p>短解 · '+esc(short)+' 可以继续作答或稍后练。</p>'):''}
    <nav>${button('send',group?(s.index===0?'锁定并继续':'整组交卷'):s.phase==='challenge'?'核对原文':s.phase==='repair'?'保存修改':'提交短答',true)}
    ${button('help',showHelp?'收起帮助':n>=2?'再看短解':n?'查看短解':'我还说不清')}${showHelp&&n===1?button('more','查看短解'):''}</nav>
    ${ai&&s.phase!=='challenge'?'<label><input type="checkbox" id="case-ai">本次使用 AI 核对（发送引文、题目与回答，单题 1 次，换题交卷共 2 次，可能计费）</label>':''}`
}
function body(){
  const last=flow.forRound(s).at(-1)
  switch(s.phase){
    case 'withdrawn':return '<h2>本轮判断和复习建议已撤回</h2><p>保留了原答和异议。重新练习会另开一轮，已做过的题不计独立通过。</p>'+button('restart','重新练习',true)+history()
    case 'summary':case 'finished':
      return results('delayed')+results('transfer')+
        (s.corrected?'<h3>当场修正</h3>'+record(flow.forRound(s)[0])+record(flow.forRound(s).find(a=>a.phase==='repair')):'')+(s.phase==='summary'?'<p>48 小时复测尚未验证 · '+date(s.due)+' 后回来做新题。</p>':button('restart','再次练习'))+source()+history()
    case 'check':return '<h2>暂不判断</h2>'+record(last)+follow.missing+source()+'<label>补充或更正原答<textarea id="case-answer" maxlength="600"></textarea></label>'+button('retry','用离线判据重新核对',true)+(material?button('skip','保留原答，转为自查'):'')+history()
    case 'brief':case 'ready':
      return '<h2>'+(s.phase==='brief'?'先看短解，修正尚未验证':s.corrected?'当场已修正':'理由成立，可以换题')+'</h2>'+record(last)+
        (s.phase==='brief'?source()+esc(pack.questions[pack.root].criterion):material?'<details><summary>核对依据</summary>'+source()+esc(pack.questions[pack.root].criterion)+'</details>':'')+'<p>尚未换题 · 接下来两题独立作答，交卷后再看反馈。</p>'+button('start','开始换题',true)+history()
    default:return exercise()
  }
}
function render(){
  home()
  box.innerHTML=`<header>${esc(pack.title)} / ${names[s.phase]}${button('close','稍后练')}</header><div role="alert"></div>`+
    (blocked?'记录不可用，已暂停写入。请先检查本机存储。':busy?'<p role="status">正在核对，原答已保存…</p>':body()+
    (s.dispute?'':'<details><summary>有异议？撤回判断</summary><p>我想表达的是……或指出题意、引用来源问题。撤回后取消本轮判断和复习建议，原答保留。</p><textarea id="case-note" aria-label="异议说明" maxlength="500"></textarea>'+button('withdraw','撤回本轮判断')+'</details>'))
  const input=$('case-answer')
  if(input){
    input.value=s.draft
    input.oninput=()=>{s.draft=input.value;save()}
  }
  if($('case-ai'))$('case-ai').checked=!!s.ai
  box.scrollTop=0
}
async function remote(data){
  if(material)return materialRequest({operation:'assess',input:data})
  const r=await fetch('/api/scenario',{method:'POST',headers:{'Content-Type':'application/json','X-Study-Request':'1'},body:JSON.stringify(data),signal:AbortSignal.timeout(35000)})
  if(!r.ok)throw Error()
  return (await r.json()).value
}
function open(bank=example,snapshot=null){
  if(document.body.dataset.recording==='true')return
  if(!busy){
    selectPack(bank,snapshot)
    load()
    if(material&&raw===null)save()
    s.ai=false
    if(flow.grouped(s)&&!s.pending)for(const a of flow.forRound(s))if(a.phase===s.phase&&!a.read)a.mode='local'
    if(s.pending){
      const pending=s
      flow.grade(pending,()=>{throw Error()}).then(()=>{if(pending===s&&save())render()})
    }
    else if(due()){flow.startGroup(s);save()}
  }
  showHelp=false
  render()
  if(!box.open)box.showModal()
  $('case-answer')?.focus({preventScroll:true})
}
box.onclick=async e=>{
  const action=e.target.id?.replace(/^case-/,'')
  if(action==='close'){box.close();return}
  if(blocked||busy)return
  const state=s
  switch(action){
    case 'ai':
      s.ai=e.target.checked
      if(flow.grouped(s))for(const a of flow.forRound(s))if(a.phase===s.phase&&!a.read)a.mode=s.ai?'model':'local'
      save();render();return
    case 'help':case 'more':
      showHelp=action==='more'||!showHelp
      if(showHelp)flow.assist(s)
      break
    case 'withdraw':flow.withdraw(s,$('case-note').value.trim()||'请求复核');break
    case 'restart':flow.restart(s);break
    case 'skip':if(s.phase!=='check')return;s.phase='brief';break
    case 'start':flow.startGroup(s);if(material)s.ai=false;break
    case 'retry':case 'send':
      if(!s.draft.trim()){$('case-answer').focus();box.querySelector('[role=alert]').textContent='请先写下判断，或查看帮助。';return}
      if(action==='retry'){s.ai=false;s.phase='root'}
      flow.submit(s)
      if(material&&(!flow.grouped(s)||s.pending))s.ai=false
      if(!save())return
      if(s.pending){
        busy=true
        render()
        await flow.grade(s,remote)
        busy=false
        if(s!==state)return
        if(!box.open){save();selectPack();load();home();return}
      }
      break
    default:return
  }
  if(action!=='help'&&action!=='more')showHelp=false
  if(save()){
    render()
    if(!showHelp)$('case-answer')?.focus({preventScroll:true})
  }
}
$('caseStart').onclick=$('caseWorkspace').onclick=$('caseHistory').onclick=()=>{if(!busy)open()}
box.onclose=()=>{if(!busy){selectPack();load();home()}}
installMaterials({open,available:()=>ai,locked:()=>busy||document.body.dataset.recording==='true'})
window.addEventListener('study-clear-scenarios',()=>{
  for(const k of Object.keys(localStorage))if(k.startsWith('study.scenario.'))localStorage.removeItem(k)
  selectPack();load();home()
  window.dispatchEvent(new Event('study-scenarios-cleared'))
})
window.addEventListener('storage',e=>{if(e.key===key&&!box.open&&!busy){load();home()}})
load();home()
if(due()||s.phase==='delayed')open()
setInterval(()=>{if(due()&&!box.open)home()},30000)
fetch('/api/capabilities').then(r=>r.json()).then(x=>{ai=x.ai}).catch(()=>{})
