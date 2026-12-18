import test from 'node:test'
import assert from 'node:assert/strict'
import {pack,localRead} from './scenario-bank.mjs'
import {checked,modelInput} from './scenario-model.mjs'
import {fresh,assist,helpCount,current,submit,grade,startGroup,delay,report,withdraw,restart,passed} from './scenario-state.mjs'
import {createServer} from './server.mjs'
const cases=[
  ['能，名字不对我能取消，文件还没动。','ready'],
  ['能，只要有弹窗就行。','popup'],
  ['能。','reason'],
  ['不能只看弹窗，移走前能取消才有用。','ready'],
  ['移走之前能 cancel，能拦住误删。','ready'],
  ['不能，我以为已经移走了。','order'],
  ['能，它能避免永久丢失。','target'],
  ['已经移走了，但还能在移走前取消。','conflict'],
  ['只要操作前提醒就行，提醒内容没关系。','irrelevant'],
  ['截图看不出何时移走文件。','missing']
]
const answers={file:'能，移走前能核对、取消',booking:'能，已约满的时段无法提交第二次预约',photo:'不能，首次公开已经发生',mail:'不能，邮件已送达',signup:'能，第二份申请在入库前被拦'}
async function send(s,t=answers[current(s)],now=1){
  s.draft=t;submit(s,now);await grade(s,null,now)
}
for(const [i,[t,r]] of cases.entries())test((i+1)+' '+t,async()=>{
  const s=fresh()
  await send(s,t)
  assert.equal(s.attempts[0].read.route,r)
  assert.equal(s.phase,r==='ready'?'ready':['popup','irrelevant'].includes(r)?'challenge':r==='missing'?'check':'root')
})
async function transfer(){
  const s=fresh()
  await send(s);startGroup(s)
  await send(s);assert(!s.attempts.at(-1).read)
  return s
}
test('11 引文失效，撤回本轮结果和建议',async()=>{
  const s=await transfer();await send(s)
  assert(report(s,'transfer').ok)
  withdraw(s,'引文来自另一题')
  assert(!s.due&&!report(s,'transfer')&&s.attempts.every(a=>a.revoked&&!passed(a)))
  assert.equal(s.attempts[0].text,answers.file)
})
test('12 帮助后复述，关闭再刷新',async()=>{
  let s=await transfer()
  for(let i=0;i<4;i++)assist(s)
  s=JSON.parse(JSON.stringify(s))
  assert.equal(helpCount(s),2)
  await send(s)
  assert(!report(s,'transfer').ok)
  assert.equal(report(s,'transfer').rows.filter(passed).length,1)
})
test('反例后仅修正一句，帮助不跨题，延迟复测，熟题不重算',async()=>{
  const s=fresh()
  await send(s,'能，凡是弹窗都能预防')
  assert.equal(s.phase,'challenge')
  await send(s,'能，因为有提示')
  assert.equal(s.phase,'repair')
  await send(s);assert(s.corrected&&s.attempts.at(-1).helped)
  startGroup(s);await send(s);await send(s)
  assert(report(s,'transfer').ok)
  startGroup(s,delay);assert.equal(s.phase,'summary')
  startGroup(s,delay+1);assert.equal(s.phase,'delayed')
  await send(s,undefined,delay+2);await send(s,undefined,delay+3)
  assert(report(s,'delayed').ok)
  restart(s);await send(s);startGroup(s);await send(s);await send(s)
  assert(!report(s,'transfer').ok)
})
test('只追问两轮，未识别不判错',async()=>{
  const s=fresh()
  for(let i=0;i<5;i++)await send(s,'能')
  assert.equal(s.phase,'brief');assert.equal(s.attempts.length,3)
  for(const t of ['能，移走前不能取消','能，我不确定能取消','不能，移走前能核对、取消'])assert.notEqual(localRead('file',t).route,'ready')
  assert.notEqual(localRead('booking','能，按钮是灰的').route,'ready')
  assert.notEqual(localRead('photo','不能，弹窗不好用').route,'ready')
})
const input=modelInput({id:'file',version:pack.version,student:answers.file})
const {prompt,criterion,context,prior,...base}=input
const value={...base,route:'ready',reason:'valid',conclusion:'yes'}
test('版本、原话、位置、题号、事件、引文及结构不符时拒判',async()=>{
  for(const k of ['version','student','location','id','event','quote','route','reason','conclusion'])assert.throws(()=>checked({...value,[k]:'bad'},input))
  const s=fresh();s.ai=true;await send(s)
  assert.equal(s.phase,'check');assert.equal(s.draft,answers.file)
})
test('模拟接口验证，无外部请求',async()=>{
  const server=createServer({keyConfigured:()=>true,book:{summary:()=>({})},semanticCall:async()=>({value})})
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  try{
    const origin='http://127.0.0.1:'+server.address().port
    for(const [student,status] of [[answers.file,200],['其他原话',422]]){
      const r=await fetch(origin+'/api/scenario',{method:'POST',headers:{origin,'x-study-request':'1','content-type':'application/json'},body:JSON.stringify({...base,student})})
      assert.equal(r.status,status)
    }
  }finally{server.close()}
})
test('中性澄清沿用结论，换题不沿用',async()=>{
  const s=fresh()
  await send(s,'能');await send(s,'移走前核对名字，发现选错就取消')
  assert.equal(s.phase,'ready')
  startGroup(s);await send(s,'第二次预约无法提交');await send(s,'首次公开已经发生')
  assert(!report(s,'transfer').rows.some(passed))
})
test('变体与否定范围',()=>{
  for(const [id,text] of [['booking','能，无法阻止第二次提交'],['signup','能，第二份入库后被拦'],['mail','不能，邮件尚未送达，补发已经完成'],['photo','不能，首次公开尚未发生，事后再改'],['file','能，移走前不可以取消'],['file','能，并非只要有弹窗就行']]){
    assert.equal(localRead(id,text).reason,'unknown',text)
  }
  assert.equal(localRead('file','能，有弹窗就能核对名字，移走前能取消').route,'ready')
})
test('见题后未交就撤回，下一轮仍是熟题',async()=>{
  const s=fresh()
  await send(s);startGroup(s)
  const seen=current(s)
  withdraw(s,'题意有争议');restart(s)
  await send(s);startGroup(s);await send(s);await send(s)
  assert(!report(s,'transfer').ok)
  assert(report(s,'transfer').rows.find(a=>a.id===seen).repeated)
})
test('不以提示外观代替作用，区分无关提醒',async()=>{
  const s=fresh()
  await send(s,'能。只要系统弹出提示让人留意，就算预防。')
  assert.equal(current(s),'popup')
  const t=fresh();await send(t,cases[8][0]);assert.equal(current(t),'irrelevant')
  await send(t,'天气不能提醒我检查文件名')
  assert.equal(t.phase,'repair')
})
