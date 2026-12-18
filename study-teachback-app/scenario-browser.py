from playwright.sync_api import sync_playwright
import datetime
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 print('Chromium',b.version)
 errors=[]
 for mobile in [False,True]:
  page=b.new_page(viewport={'width':390 if mobile else 1280,'height':844})
  page.set_default_timeout(3000)
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.clock.install(time=datetime.datetime.now(datetime.timezone.utc))
  page.goto('http://127.0.0.1:4317/')
  def click(x):page.locator('#case-'+x).click()
  def text():return page.locator('#scenario').inner_text()
  def answer(t):
   page.fill('#case-answer',t);click('send')
  page.fill('#source','我的自主讲解材料')
  page.click('#caseStart')
  assert '错误预防要求' not in text()
  if mobile:
   answer('能')
   assert '根据题目' in text()
  else:
   answer('能，凡是弹窗都能预防')
   assert '可撤销' in text() and '错误预防要求' not in text()
   answer('算吧')
   assert '原文' in text() or '错误预防要求' in text()
  answer('能，移走前能核对、取消')
  click('start')
  def group(delayed=False):
   for i in range(2):
    t=text()
    assert '核对文件名' not in t and '讲义' not in t and '结论成立' not in t,t
    if mobile and i==0 and not delayed:
     click('help');click('more');click('help')
     page.fill('#case-answer','草稿')
     page.reload()
     if not page.locator('#scenario').is_visible():page.click('#caseStart')
     assert page.input_value('#case-answer')=='草稿' and '有提示' in text()
    q=next(k for k in ['报名','邮件','预约','照片'] if k in t)
    assert (q in ['报名','邮件'])==delayed
    answer({'报名':'能，入库前拦截第二份申请','邮件':'不能，邮件已经送达','预约':'能，第二次预约无法提交','照片':'不能，首次公开已经发生'}[q])
   assert ('尚未独立通过' if mobile and not delayed else '本组独立通过') in text(),text()
  group()
  click('close')
  assert page.input_value('#source')=='我的自主讲解材料'
  page.clock.fast_forward(48*3600000+2000)
  page.reload()
  assert page.locator('#scenario').is_visible()
  group(True)
  page.locator('#scenario summary').filter(has_text='有异议').click()
  page.fill('#case-note','这句引文来自另一题')
  click('withdraw')
  assert '已撤回' in text() and '先放下' not in text()
  click('close')
  page.click('#historyButton');page.click('#caseHistory')
  assert '已撤回' in text()
  print('PASS',mobile,text()[:80])
  page.close()
 assert not errors,errors
