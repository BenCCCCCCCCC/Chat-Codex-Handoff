import {offlinePlan,bindMaterial,fingerprint} from './material-scenarios.mjs'
import {checkPlan} from './material-model.mjs'

const $=id=>document.getElementById(id)
const modal=$('materialPicker'),prefix='study.scenario.material-'
const el=(kind,text='',cls='')=>{
  const node=document.createElement(kind)
  node.textContent=text
  if(cls)node.className=cls
  return node
}
const button=(label,click,cls='quiet')=>{
  const b=el('button',label,cls)
  b.onclick=click
  return b
}
const date=ts=>new Date(ts).toLocaleString('zh-CN')
export async function materialRequest(payload,signal=AbortSignal.timeout(40000)){
  const result=await fetch('/api/material-practice',{method:'POST',
    headers:{'Content-Type':'application/json','X-Study-Request':'1'},
    body:JSON.stringify({...payload,confirmed:true}),signal})
  if(!result.ok)throw Error('MATERIAL_REQUEST_FAILED')
  return (await result.json()).value
}
export function installMaterials({open,available,locked}){
  let generation=0,controller
  const status=el('p')
  status.setAttribute('role','status')
  const show=title=>{
    const header=el('header')
    header.append(el('strong',title),button('关闭',()=>modal.close()))
    status.textContent=''
    modal.replaceChildren(header,status)
    if(!modal.open)modal.showModal()
  }
  const stop=()=>{generation++;controller?.abort();controller=null}
  modal.onclose=stop
  window.addEventListener('study-scenarios-cleared',()=>{stop();if(modal.open)modal.close();refresh()})
  window.addEventListener('storage',refresh)
  function records(){
    return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(key=>{
      try {
        const s=JSON.parse(localStorage.getItem(key))
        return {key,s,at:s.updated||0}
      }catch{return {key,at:0}}
    }).sort((a,b)=>b.at-a.at)
  }
  function refresh(){
    try{
      const list=records()
      const due=list.filter(({s})=>s?.phase==='delayed'||(s?.phase==='summary'&&s.due<=Date.now())).length
      $('materialHistory').textContent='我的材料练习 · '+list.length+(due?'（'+due+' 组待复测）':'')
      $('materialResume').hidden=!list.length
      $('materialResume').textContent=due?'有 '+due+' 组待复测 →':'继续材料练习 →'
    }catch{$('materialHistory').textContent='我的材料练习 · 存储不可用'}
  }
  function history(){
    if(locked())return
    show('我的材料练习')
    try{
      const list=records()
      if(!list.length)status.textContent='还没有材料练习。回到首页，粘贴课件或导入文件即可开始。'
      for(const {s,key} of list){
        const row=el('section')
        const title=s?.material?.source?.slice?.(0,55)||'记录不可用'
        const label=s?.phase==='summary'?(s.due<=Date.now()?'复测已到期':'复测时间 '+date(s.due)):
          s?.phase==='delayed'?'继续复测':s?.phase==='withdrawn'?'已撤回':s?.phase==='finished'?'复测已完成':'继续练习'
        row.append(el('strong',title),el('small',(s?.material?.kind==='generated'?'AI 出题':'离线规则')+' · '+label))
        if(s?.material)row.append(button('打开练习',()=>launch(s.material.source,s.material.kind,key)))
        const del=button('删除',()=>{
          del.textContent='确认删除这组练习'
          del.onclick=()=>{localStorage.removeItem(key);refresh();history()}
        })
        row.append(del)
        modal.append(row)
      }
    }catch{status.textContent='浏览器存储不可用，无法读取记录。'}
  }
  async function launch(source,kind,expected){
    if(locked()||controller)return
    const turn=++generation
    const current=()=>modal.open&&generation===turn
    const controls=Array.from(modal.querySelectorAll('section button,textarea'))
    controls.forEach(b=>b.disabled=true)
    try{
      const version=await fingerprint(JSON.stringify([kind,source]))
      if(!current())return
      const key=prefix+kind+'.'+version
      const raw=localStorage.getItem(key)
      if(expected&&(key!==expected||!raw))throw Error()
      const saved=raw?JSON.parse(raw).material:null
      if(raw&&(!saved||saved.source!==source||saved.kind!==kind))throw Error()
      let plan
      if(kind==='offline')plan=offlinePlan(source)
      else if(kind==='generated'){
        if(saved)plan=checkPlan(source,saved.plan)
        else{
          if(expected||!available())throw Error()
          status.textContent='正在生成题目并核对引文。关闭可停止等待，已发出的请求可能计费。'
          controller=new AbortController()
          plan=checkPlan(source,await materialRequest({operation:'plan',source},AbortSignal.any([controller.signal,AbortSignal.timeout(40000)])))
        }
      }
      if(!current())return
      if(!plan||localStorage.getItem(key)!==raw)throw Error()
      const pack=bindMaterial(source,version,plan,kind)
      const material={source,kind,...(kind==='generated'?{plan}:{})}
      modal.close()
      open(pack,material)
      refresh()
    }catch{
      if(current())status.textContent='无法核实题目、原文或本机记录。未生成学习判断。请检查选段，或使用本机自查。'
    }finally{
      if(turn===generation)controller=null
      controls.forEach(b=>b.disabled=false)
    }
  }
  function choose(source){
    if(locked())return
    show('用自己的材料出题')
    const label=el('label','核对选段')
    const area=el('textarea')
    area.id='materialExcerpt'
    area.value=source
    area.rows=4
    area.maxLength=5000
    label.append(area)
    const line=el('p'),actions=el('section')
    const local=button('开始离线练习',()=>launch(area.value,'offline'),'primary')
    const reduce=button('只用选中的文字',()=>{
      if(area.selectionStart===area.selectionEnd){status.textContent='先在上面选中一条完整规则。';return}
      area.value=area.value.slice(area.selectionStart,area.selectionEnd)
      update()
    })
    const reset=button('还原选段',()=>{area.value=source;update()})
    const inspect=button('本机自查',()=>selfCheck(area.value))
    const ai=button('发送选段给 AI 出题（1 次，可能计费）',()=>launch(area.value,'generated'))
    ai.hidden=!available()
    const update=()=>{
      status.textContent=''
      const valid=area.value.trim().length>=6&&area.value.length<=5000&&!area.value.includes('\0')
      const plan=valid&&offlinePlan(area.value)
      local.hidden=!plan
      ai.disabled=inspect.disabled=!valid
      line.textContent=!valid?'请放入 6 至 5,000 字的完整材料。':plan?'可以离线练习 · '+plan.title+'。每题给出判断和理由。':
        '离线出题需要一条完整的数值门槛或单向条件句。可从课件中选一句，也可直接自查。'
    }
    area.oninput=update
    actions.append(local,inspect,ai)
    modal.append(label,reduce,reset,line,actions,
      el('small','离线示例：订单金额满100元即可免运费。或：只有完成签到，才能领取资料。'),
      el('small','选段、题目与回答保存在此浏览器，独立于主题备份。更改选段会另建练习。'+(available()?'AI 出题后，每次核对回答需另行开启。':'未配置 AI，可在本机练习和自查。')))
    update()
    if(!source)area.focus()
  }
  function selfCheck(source){
    show('本机自查 · 不评分')
    const draft=el('textarea'),revision=el('textarea')
    draft.rows=4;revision.rows=3
    draft.setAttribute('aria-label','我的讲解')
    revision.setAttribute('aria-label','修正一句')
    const compare=button('对照选段',()=>{
      if(!draft.value.trim()){status.textContent='先试着讲一句。';draft.focus();return}
      status.textContent=''
      draft.readOnly=true
      compare.hidden=true
      modal.append(el('article',source),el('p','找出最容易漏掉的一条限制。把那一句重新讲一遍，再想一个条件不同的例子。'),revision,
        el('small','本次自查只供你自己核对。关闭后不保存，也不记作独立通过。'),button('回到选段',()=>choose(source)))
    },'primary')
    modal.append(el('h2','合上材料，讲给没学过的人听。'),el('p','说说它在什么条件下成立，以及为什么。'),draft,compare,
      el('small','这次自查不保存。不会调用 AI，也不会给出通过判断。'))
    draft.focus()
  }
  $('materialStart').onclick=()=>choose($('source').value)
  $('materialHistory').onclick=$('materialResume').onclick=history
  window.addEventListener('study-material-practice',e=>choose(e.detail))
  $('scenario').addEventListener('close',refresh)
  refresh()
  setInterval(refresh,60000)
}
