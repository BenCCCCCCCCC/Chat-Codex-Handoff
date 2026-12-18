// Standalone UI regression. Only a disposable browser context and a loopback test server.
// Requires a locally available Playwright installation. No API calls leave the test server.
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {sample,source as syntheticSource} from './material-fixture.mjs'
import {createServer} from './server.mjs'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
const {chromium}=createRequire(import.meta.url)('playwright')
const executablePath=[process.env.STUDY_BROWSER,'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(p=>p&&existsSync(p))
const errors=[],requests=[],calls=[]
let synthetic=false
const server=createServer({
  keyConfigured:()=>synthetic,semanticCall:async(_,input)=>{
    if(!synthetic)throw Error('NO_MODEL')
    calls.push(input.id||'plan')
    if(input.source)return {value:sample()}
    const wrong=input.id==='root'&&input.student.startsWith('能')
    return {value:{id:input.id,quote:input.quote,excerpt:input.student.split('，')[1],
      conclusion:input.yes||wrong?'yes':'no',reason:wrong?'wrong':'valid',route:wrong?'boundary':'ready'}}
  },
  asrCall:async()=>{throw Error('NO_AUDIO')},book:{summary:()=>({})},
  capabilityCall:async()=>({text:true,office:false,pdf:false})
})
server.on('request',req=>{if(req.method==='POST')requests.push(req.url)})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
let browser
try{
  const origin='http://127.0.0.1:'+server.address().port
  browser=await chromium.launch({headless:true,executablePath})
  for(const width of [1280,390]){
    const page=await browser.newPage({viewport:{width,height:844}})
    page.setDefaultTimeout(4500)
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
    await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort())
    await page.clock.install({time:new Date('2026-12-18T09:00:00Z')})
    const get=id=>page.locator('#'+id)
    const click=id=>get(id).click()
    const act=label=>get('materialPicker').getByRole('button',{name:label,exact:true}).click()
    const text=()=>get('scenario').innerText()
    const answer=async t=>{await get('case-answer').fill(t);await click('case-send')}
    const shot=async name=>{if(process.env.STUDY_SHOTS)await page.screenshot({path:resolve(process.env.STUDY_SHOTS,name+width+'.png')})}
    await page.goto(origin+'/')
    const source='订单金额满100元即可免运费。'
    if(width===1280){
      await get('sourceFile').setInputFiles({name:'测试课件.txt',mimeType:'text/plain',buffer:Buffer.from(source)})
      await page.waitForFunction(()=>document.querySelector('#source').value.includes('免运费'))
    }else await get('source').fill(source)
    await shot('home')
    await click('materialStart')
    await act('开始离线练习')
    assert.match(await text(),/订单金额/)
    assert(!(await get('case-ai').count()))
    await answer('不能，必须超过100元才行')
    assert.match(await text(),/试试反例/)
    assert.match(await text(),/甲的订单金额为 100元，乙为 99元/)
    await answer('不能，甲已达门槛，乙没有达到。')
    assert.match(await text(),/只改一句/)
    await shot('repair')
    await answer('能，因为100元刚好达到100元门槛')
    assert.match(await text(),/当场已修正/)
    await click('case-start')
    for(let j=0;j<2;j++){
      if(j){
        await page.clock.fastForward(48*3600000+900)
        await page.reload()
        await click('materialResume')
        await act('打开练习')
        assert.match(await text(),/48 小时复测/)
      }
      for(let i=0;i<2;i++){
        const t=await text()
        assert(!t.includes('试试反例')&&!t.includes('判断已撤回')&&!t.includes('结论成立')&&!t.includes('选段第'))
        if(i===0&&j===0&&width===390){
          await click('case-help');await click('case-more');await click('case-help')
          await get('case-answer').fill('保存中的回答')
          await page.reload();await click('materialResume');await act('打开练习')
          assert.equal(await get('case-answer').inputValue(),'保存中的回答')
          assert.match(await text(),/有提示练习/)
        }
        const v=j?(t.includes('最终')?103:97):(t.includes('复核后')?102:98)
        await answer(v>100?'能，'+v+'元大于100元':'不能，'+v+'元小于100元')
      }
      assert.match(await text(),width===390&&!j?/尚未独立通过/:/本组独立通过/)
      if(!j)await click('case-close')
    }
    await get('scenario').locator('summary').filter({hasText:'有异议'}).click()
    await get('case-note').fill('原文范围有误');await click('case-withdraw')
    assert.match(await text(),/已撤回/);assert.doesNotMatch(await text(),/本组独立通过/)
    await click('case-close')
    await click('caseStart');assert.match(await text(),/回收站/);await click('case-close')
    assert.equal((await get('source').inputValue()).trim(),source)
    await get('source').fill('这是一段没有单一条件的材料。')
    await click('materialStart');await act('本机自查')
    await page.getByLabel('我的讲解').fill('我试着说一句');await act('对照选段')
    assert.match(await get('materialPicker').innerText(),/不记作独立通过/)
    await act('关闭')
    await click('historyButton');await click('materialHistory')
    await act('删除');await act('确认删除这组练习')
    assert.match(await get('materialPicker').innerText(),/还没有材料练习/)
    await act('关闭');await click('closeHistory')
    console.log('PASS',width,'import, counterexample, repair, transfer, simulated delay, withdrawal, isolation, self-check, delete')
    await page.close()
  }
  assert.deepEqual(requests,['/api/extract'])
  assert.deepEqual(calls,[])
  synthetic=true
  const page=await browser.newPage({viewport:{width:1100,height:830}})
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort())
  const get=id=>page.locator('#'+id)
  const picker=get('materialPicker'),box=get('scenario')
  const submit=async(text,enable=true)=>{
    await get('case-answer').fill(text)
    if(enable)await get('case-ai').check()
    await get('case-send').click()
  }
  await page.goto(origin+'/')
  await get('source').fill(syntheticSource)
  await get('materialStart').click()
  assert.deepEqual(calls,[])
  await picker.getByRole('button',{name:/发送选段/}).click()
  await get('case-answer').waitFor()
  assert.deepEqual(calls,['plan'])
  assert.equal(await get('case-ai').isChecked(),false)
  await submit('能，登记就一定有资格')
  await box.getByText(/一个新社团/).waitFor()
  await submit('能，未登记不能申请',false)
  assert.equal(await get('case-ai').isChecked(),false)
  await submit('不能，登记只是必要条件')
  await get('case-start').click()
  for(let i=0;i<2;i++){
    const prompt=await box.locator('h2').innerText()
    assert(!prompt.includes('摄影社')&&!prompt.includes('棋社'))
    await submit(prompt.includes('音乐社')?'能，获申请资格意味着已经完成登记':'不能，其他限制也会影响资格')
    if(!i)assert.deepEqual(calls,['plan','root','root'])
  }
  await box.getByText(/本组独立通过/).waitFor()
  assert.deepEqual([...calls.slice(-2)].sort(),['one','two'])
  assert.equal(calls.length,5)
  await get('case-close').click()
  await page.reload()
  await get('materialResume').click()
  await picker.getByRole('button',{name:'打开练习'}).click()
  await box.getByText(/本组独立通过/).waitFor()
  assert.equal(calls.length,5)
  await get('case-close').click()
  await get('historyButton').click();await get('deleteAll').click()
  await get('deleteConfirm').click()
  assert.match(await get('materialHistory').innerText(),/0/)
  console.log('PASS synthetic model: opt-in, counterexample, correction, withheld grading, resume, clear')
  await page.close()
  assert.deepEqual(errors,[])
  console.log('Browser',browser.version(),'posts',requests)
}finally{
  await browser?.close()
  server.close()
}
