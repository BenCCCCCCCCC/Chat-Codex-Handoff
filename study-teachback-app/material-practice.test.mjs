import test from 'node:test'
import assert from 'node:assert/strict'
import {offlinePlan,bindMaterial,fingerprint,readMaterial} from './material-scenarios.mjs'
import {checkPlan,checkAssessment,assessmentInput,handleMaterial} from './material-model.mjs'
import {practiceFor,delay} from './scenario-state.mjs'
import {createServer} from './server.mjs'

const example='订单金额满100元即可免运费。'
const packFor=(text=example)=>bindMaterial(text,'test-'+text,offlinePlan(text),'offline')
const pack=packFor()
const flow=practiceFor(pack,readMaterial,assessmentInput,checkAssessment)
const send=async(s,text,now=2)=>{
  s.draft=text
  flow.submit(s,now)
  await flow.grade(s,async()=>{throw Error('unexpected remote request')},now)
}
const good='能，因为100元刚好达到100元门槛'
const answer=s=>{const v=pack.questions[flow.current(s)].value;return v>100?'能，因为'+v+'元大于100元':'不能，'+v+'元小于100元'}
import {source,sample} from './material-fixture.mjs'
const modelPack=()=>bindMaterial(source,'model-v1',checkPlan(source,sample()),'generated')
const mockAnswer=(input,route='ready')=>({id:input.id,quote:input.quote,excerpt:input.student.slice(3),conclusion:input.yes?'yes':'no',reason:route==='ready'?'valid':'wrong',route})
test('材料变化会隔离记录，同一选段在刷新后继续',async()=>{
  assert.equal(await fingerprint(example),await fingerprint(example))
  assert.notEqual(await fingerprint(example),await fingerprint(example.replace('100','101')))
  assert.notEqual(practiceFor(pack).key,practiceFor(packFor('库存低于20件就自动补货。')).key)
})
test('六题无重复，边界值区分等号，成组检验包含正反两题',()=>{
  for(const [s,included] of [[example,true],['当库存低于 20 件时，系统会自动补货。',false],['出席率不低于80%即可参加评选。',true],['气温超过30℃时，就启动风扇。',false],['若借书量不超过8本，则允许续借。',true]]){
    const p=packFor(s)
    assert.equal(p.questions.root.yes,included,s)
    assert.equal(p.questions.boundary.yes,!included)
    assert.equal(new Set(p.items.map(q=>q.value)).size,6)
    for(const group of [p.transfer,p.delayed])assert.notEqual(...group.map(id=>p.questions[id].yes))
  }
})
test('材料缺少明确条件、多个限制或冲突不自动评分',()=>{
  for(const text of ['介绍一下世界历史。','订单金额满100元即可免运费。但是偏远地区除外。','仅当订单金额满100元才可以免运费。','课程分数超过60分可能就合格。','必须签到且通过测试，才能领取奖励。','出席率超过100%即可参加评选。'])assert.equal(offlinePlan(text),null,text)
  assert.throws(()=>offlinePlan('太短'))
})
test('数字、否定、临界值与答非所问均须核对',()=>{
  for(const text of ['能，刚好100','不能只看100元刚好达到100元','能，100元等于100元','能，100元大于100元','能，120高于100','能，100等于100不包含等号','能，100.1刚好达到100','能，100达到100，但是不免运费','不能，100元低于100元'])assert.notEqual(readMaterial('root',text,pack).route,'ready',text)
  assert.equal(readMaterial('root',good,pack).route,'ready')
  assert.equal(readMaterial('root','不能，30℃没有超过30℃',packFor('气温超过30℃时，就启动风扇。')).route,'ready')
})
test('只有与只要的推理方向不同，不能靠命中词语判对',()=>{
  for(const [s,x,y] of [['只有完成签到，才能领取资料。','能领取资料','完成签到'],['只要提交申请就能进入复审。','提交申请','能进入复审']]){
    const p=packFor(s)
    assert.equal(p.a,x);assert.equal(p.b,y)
    assert.equal(readMaterial('root','不能，'+y+'不能推出'+x,p).route,'ready')
    assert.notEqual(readMaterial('root','能，'+y+'不能推出'+x,p).route,'ready')
    assert.equal(readMaterial('one','能，'+y+'不成立所以'+x+'不成立',p).route,'ready')
    assert.equal(readMaterial('two','不能，'+x+'不成立不能推出'+y+'不成立',p).route,'ready')
  }
})
test('只给结论时先追问，再按原结论核对理由',async()=>{
  const s=flow.fresh();await send(s,'能')
  assert.equal(s.follow,'reason')
  await send(s,'100元刚好达到100元门槛')
  assert.equal(s.phase,'ready')
})
test('错误边界触发反例，核对后只改一句，保留原话和原文位置',async()=>{
  const s=flow.fresh()
  await send(s,'不能，必须超过100元才行')
  assert.equal(s.phase,'challenge')
  assert.equal(flow.current(s),'boundary')
  await send(s,'不能，99小于100')
  assert.equal(s.phase,'repair')
  await send(s,good)
  assert.equal(s.corrected,true);assert.equal(s.attempts[0].text,'不能，必须超过100元才行')
  assert.equal(s.attempts[0].quote,example);assert.match(s.attempts[0].location,/第 1 行/)
})
test('独立题锁答不泄露，复测使用未见题，时间以提交整组为准',async()=>{
  const s=flow.fresh();await send(s,good);flow.startGroup(s)
  const initial=[...s.order]
  await send(s,answer(s));assert(!s.attempts.at(-1).read);assert(!flow.report(s,'transfer'))
  await send(s,answer(s),1000);assert(flow.report(s,'transfer').ok)
  flow.startGroup(s,delay+999);assert.equal(s.phase,'summary')
  flow.startGroup(s,delay+1000);assert(s.order.every(q=>!initial.includes(q)))
  await send(s,answer(s));await send(s,answer(s));assert(flow.report(s,'delayed').ok)
  flow.restart(s);await send(s,good);flow.startGroup(s)
  await send(s,answer(s));await send(s,answer(s));assert(!flow.report(s,'transfer').ok)
})
test('同组看过帮助不算独立，异议撤回本轮记录与到期建议',async()=>{
  const s=flow.fresh();await send(s,good);flow.startGroup(s)
  flow.assist(s);flow.assist(s);flow.assist(s);assert.equal(flow.helpCount(s),2)
  await send(s,answer(s));await send(s,answer(s))
  assert(flow.report(s,'transfer').rows.every(a=>a.helped&&!flow.passed(a)))
  flow.withdraw(s,'引用不在这一段');assert(!s.due&&!flow.report(s,'transfer'))
})
test('引用须完整、唯一，拒绝改写、掐头去尾及错位',()=>{
  assert.match(modelPack().location,/第 2 行/)
  const p=sample()
  for(const quote of ['只有完成登记才可以。',p.quote.slice(2),p.quote.slice(0,-3)])assert.throws(()=>checkPlan(source,{...p,quote}))
  assert.throws(()=>checkPlan(source+p.quote,p))
})
test('缺题、只改数字、泄露答案及正反失衡时不接受整组',()=>{
  for(const mutate of [p=>p.items.pop(),p=>p.items[3].yes=true,p=>p.items[2].prompt=p.items[0].prompt+'2',p=>p.items[4].prompt='正确选项：不能，因为条件不够。',p=>p.items[1].id='two',p=>p.items[1].prompt=p.quote]){
    const p=sample();mutate(p);assert.throws(()=>checkPlan(source,p))
  }
})
test('诊断只见单题，必须引用学生原话；错题、错引、编造理由或判断相反均拒收',()=>{
  const input=assessmentInput({id:'root',student:'不能，登记只是必要条件'},modelPack())
  assert(!JSON.stringify(input).includes('运动社'));assert(!JSON.stringify(input).includes('课堂摘录'))
  const ok=mockAnswer(input)
  assert.equal(checkAssessment(ok,input).route,'ready')
  for(const edit of [{excerpt:'没说过的话'},{excerpt:'不能'},{conclusion:'yes'},{id:'two'},{quote:'其他材料'},{route:'boundary'},{extra:1}]){
    assert.throws(()=>checkAssessment({...ok,...edit},input))
  }
})
test('生成题的错因和反例可走完，失效的模型响应保留原话但不通过',async()=>{
  const bank=modelPack(),f=practiceFor(bank,readMaterial,assessmentInput,checkAssessment)
  const s=f.fresh()
  s.ai=true;s.draft='能，完成登记一定有资格';f.submit(s)
  await f.grade(s,async i=>({...mockAnswer(i,'boundary'),conclusion:'yes'}))
  assert.equal(s.phase,'challenge')
  s.draft='能，没登记不具备资格';f.submit(s);assert.equal(s.phase,'repair')
  s.draft='不能，登记只是必要条件';f.submit(s)
  await f.grade(s,async i=>({...mockAnswer(i),excerpt:'编造证据'}))
  assert.equal(s.phase,'check');assert.equal(s.draft,'不能，登记只是必要条件')
  assert(s.attempts.at(-1).read.failed)
})
test('没有主动确认不发起请求，缺少证据不执行第二次调用',async()=>{
  let calls=0
  const call=async()=>{calls++;return {value:{...sample(),quote:'伪造的规则和原文。'}}}
  await assert.rejects(handleMaterial({operation:'plan',source},call))
  assert.equal(calls,0)
  await assert.rejects(handleMaterial({confirmed:true,operation:'plan',source},call))
  assert.equal(calls,1)
})
test('本机端点遵守同源、预算与主动选择，模型由测试替身提供',async()=>{
  let calls=0,blocked=true
  const server=createServer({keyConfigured:()=>true,book:{summary(){if(blocked)throw Error()}},semanticCall:async(_,i)=>{calls++;return {value:i.source?sample():mockAnswer(i)}}})
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  try{
    const origin='http://127.0.0.1:'+server.address().port
    const post=(body,from=origin)=>fetch(origin+'/api/material-practice',{method:'POST',headers:{origin:from,'content-type':'application/json','x-study-request':'1'},body:JSON.stringify(body)})
    const plan={confirmed:true,operation:'plan',source}
    assert.equal((await post(plan,'http://localhost')).status,403)
    assert.equal((await post(plan)).status,503);blocked=false
    assert.equal((await post({...plan,confirmed:false})).status,422);assert.equal(calls,0)
    assert.equal((await post(plan)).status,200)
    const input=assessmentInput({id:'root',student:'不能，登记只是必要条件'},modelPack())
    assert.equal((await post({confirmed:true,operation:'assess',input})).status,200)
    assert.equal(calls,2)
  }finally{server.close()}
})

test('临界值与反例放在一起，直接检验把满误读为超过的错误',()=>{
  assert.match(pack.questions.boundary.prompt,/甲的订单金额为 100元，乙为 99元/)
  assert.match(pack.questions.boundary.criterion,/甲恰好等于门槛，符合/)
  assert.equal(readMaterial('root','能，满100元包含100元',pack).route,'ready')
  assert.equal(readMaterial('root','不能，因为满100不包含100',pack).route,'boundary')
})
test('选择不同的材料不能复用旧题的独立通过结果',async()=>{
  const s=flow.fresh();await send(s,good);flow.startGroup(s)
  await send(s,answer(s));await send(s,answer(s))
  const foreign=practiceFor(packFor('库存低于20件就自动补货。'))
  for(const row of flow.report(s,'transfer').rows)assert.equal(foreign.passed(row),false)
})
