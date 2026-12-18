// Offline practice deliberately handles one explicit rule at a time.
// "No" means the given evidence does not establish the requested inference.
export const slots=['root','boundary','one','two','laterA','laterB']
export const materialFollow={
  reason:'先保留你的判断。你用到了哪条条件？请补一句理由。',
  conflict:'判断和理由指向不同结果，请重新讲清两者的关系。',
  unclear:'还不能核对这个理由。请用“能”或“不能”开头，接着说明决定判断的条件。',
  missing:'暂不判断。对照引文，检查题目有没有遗漏条件。',
  boundary:'对照两种情形，找出哪条条件改变了结论。'
}
export function need(ok){if(!ok)throw Error('INVALID_MATERIAL_PRACTICE')}
export function validSource(source){
  need(typeof source==='string'&&source.length<=5000&&source.trim().length>=6&&!source.includes('\0'))
  return source
}
export async function fingerprint(text){
  const data=new TextEncoder().encode(text)
  const bytes=await crypto.subtle.digest('SHA-256',data)
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')
}
export function bindMaterial(source,version,plan,kind){
  const i=source.indexOf(plan.quote)
  need(i>=0&&source.lastIndexOf(plan.quote)===i)
  const line=source.slice(0,i).split('\n').length
  const context=source.slice(Math.max(0,i-90),i+plan.quote.length+90)
  return {...plan,kind,id:'material-'+kind,version,location:'选段第 '+line+' 行 · 第 '+(i+1)+' 字起',
    context,root:'root',transfer:['one','two'],delayed:['laterA','laterB'],
    questions:Object.fromEntries(plan.items.map(item=>[item.id,item]))}
}
function parseNumber(quote){
  const m=quote.replace(/[ \t]/g,"").match(/^(?:当|若|如果|只要)?([\p{L}]{1,14}?)(不低于|不少于|至少为?|达到|满|大于等于|超过|高于|多于|大于|不高于|不超过|至多为?|小于等于|低于|少于|小于)([1-9]\d{0,5})(元|件|人|分|次|天|分钟|秒|小时|千克|米|本|张|个|%|℃|积分|学分)(?:时)?[，,]?(?:即可|可以|则|就会|就|将|系统会|系统将|会|可|能|自动)([\p{L}]{2,26})[。！!]?$/u)
  if(!m)return
  const [,feature,op,value,unit,target]=m, limit=Number(value)
  if(limit<3||/并且|同时|或者|必须|除外|仅当|只有|不满|未满|且|若|需要|不$|未$|没$|非$/.test(feature+target)||/^(只有|仅当|必须|除非|未|并非|不|禁止|无法)/.test(quote))return
  if(/不能|不得|无法|不再|不允许|未达到|不满足/.test(target))return
  if(unit==='%'&&limit>97)return
  const high=/^(不低|不少|至少|达到|满|大于|超过|高于|多于)/.test(op)
  const inclusive=/^(不|至少|至多|达到|满)|等于$/.test(op)
  const direction=high?1:-1
  const meets=v=>direction*(v-limit)>0||inclusive&&v===limit
  const values=[limit,limit+(inclusive?-1:1)*direction,limit+2*direction,limit-2*direction,limit-3*direction,limit+3*direction]
  const labels=['临界值','改变条件','核对更正','筛选记录','重新核算','核对时点']
  const items=values.map((v,i)=>{
    const fact=feature+'为 '+v+unit
    const changeUnit=unit==='%'?'个百分点':unit
    const correction=(diff)=>feature+'原为 '+(v-diff)+unit+'，复核后'+(diff>0?'增加 ':'减少 ')+Math.abs(diff)+changeUnit+'。以更新值为准。'
    const prompt=[fact+'。','把条件改为'+fact+'。',correction(direction),
      '甲、乙两条记录的'+feature+'分别是 '+(limit+direction)+unit+' 和 '+v+unit+'。只判断乙。',
      correction(-direction),'按最终记录判断。'+feature+'初次为 '+(limit-direction)+unit+'，最终为 '+v+unit+'。'][i]
    if(i===1){
      // A single outside value also fits the misconception. Include the disputed boundary.
      const pair='甲的'+feature+'为 '+limit+unit+'，乙为 '+v+unit+'。'
      return {id:'boundary',event:'对照临界点',yes:!inclusive,value:v,relation:'contrast',
        prompt:pair+(inclusive?'有同学说两者都未达到条件。这个说法能成立吗？':'有人说两者都达到条件了。你能举出这两条记录中的反例吗？'),
        criterion:'“'+op+'”'+(inclusive?'包含':'不包含')+'等号。甲恰好等于门槛，'+(inclusive?'符合':'不符合')+'这条规则，乙'+(inclusive?'不符合':'符合')+'。'}
    }
    const rel=v===limit?'等于':v>limit?'大于':'小于'
    return {id:slots[i],event:labels[i],yes:meets(v),value:v,
      prompt:prompt+'只看这条规则，能确定“'+target+'”吗？请比较实际值与门槛。',
      criterion:v+unit+rel+limit+unit+'。原文的“'+op+'”'+(inclusive?'包含':'不包含')+'等号，'+(meets(v)?'这个条件已满足。':'仅凭这条规则无法推出结果。')}
  })
  return {items,quote,op,title:feature+' · 判断条件',rule:op+value+unit+'才是本题要核对的条件。',limit,unit,high,inclusive,
    hint:'把实际值和门槛放在一起比较。刚好相等时，原文怎么规定？',type:'number'}
}
function parseCondition(quote){
  const m=quote.match(/^(只有|只要|如果|若)([\p{L}]{2,26}?)(?:[，,]|(?=才|就|则|那么))(才|那么|则|就)([\p{L}]{2,26})[。！!]?$/u)
  if(!m||((m[1]==='只有')!==(m[3]==='才'))||/可能|不一定|除非|有时|或者|且|否则|通常|也许|大概|任何|一般|概率|往往|未必/.test(quote))return
  const [a,b]=m[1]==='只有'?[m[4],m[2]]:[m[2],m[4]]
  if(a.includes(b)||b.includes(a)||/并且|同时|还需|必要且充分/.test(quote))return
  const data=[
    ['审核记录','已知“'+b+'”成立，能推出“'+a+'”吗？',false,'reverse'],
    ['对照情形','假设“'+b+'”成立，但“'+a+'”不成立。这种情形能与原规则同时成立吗？',true,'contrast'],
    ['排查','已查明“'+b+'”不成立，能排除“'+a+'”吗？',true,'contra'],
    ['例外','一条记录缺少“'+a+'”这一条件，能断定“'+b+'”也不成立吗？',false,'inverse'],
    ['复核','复核者发现“'+b+'”成立，能排除“'+a+'”不成立的可能吗？',false,'reverse'],
    ['审查','有人同时主张“'+a+'”成立且“'+b+'”不成立。能根据原文否定这组说法吗？',true,'contra']
  ]
  const rule='从“'+a+'”可以推出“'+b+'”。反过来还需要其他依据。'
  const notes={reverse:'从结果倒推前提，依据不足。',contrast:'即使前提不成立，结果也可能成立，这种情况不违反原文。',contra:'如果前提成立，结果必须成立。结果不成立可排除前提。',inverse:'原文没有排除其他使结果成立的条件。'}
  return {quote,title:'条件与结论 · 单向推理',type:'condition',a,b,rule,
    hint:'先确定原文允许从什么推出什么，再看题目是否反过来推了。',
    items:data.map(([event,prompt,yes,relation],i)=>({id:slots[i],event,yes,relation,prompt:prompt+' 仅依据材料说明理由。',criterion:rule+notes[relation]}))}
}
export function offlinePlan(source){
  validSource(source)
  const quote=source.trim()
  if(quote.length>100||/[\n；;]|[。！!].+|但是|除非|仅限|另有|例外|一般|可能|通常|有时|并非|不一定/.test(quote))return null
  return parseNumber(quote)||parseCondition(quote)||null
}
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\s。，,！!.；;、:：]/g,'')
const choice=/^(不能确定|不能推出|不可以|不能|无法确定|无法|否|不行|不满足|no|能确定|可以|能够|能|是的|满足|yes)/
const verdict=(route,conclusion,reason='unknown')=>({route,conclusion,reason})
function numberRelation(body,pack,q){
  const {unit,limit,inclusive}=pack,v=q.value
  const u=unit.normalize('NFKC').toLowerCase()
  const s=body.replaceAll(u,'').replace(/^(因为|实际值是|实际值为|实际|由于)/,'')
  if(v===limit){
    const boundary=s.replace(/^(刚好|恰好|正好)/,'')
    if([pack.op+limit+'包含'+limit,pack.op+'包含等号',pack.op+'包括等号',v+'正好满足'+pack.op+limit,v+'刚好满足'+pack.op+limit].includes(boundary))return inclusive
    if([pack.op+limit+'不包含'+limit,pack.op+'不包含等号',pack.op+'不包括等号'].includes(boundary))return !inclusive
    if(pack.high&&[v+'刚好满'+limit,'满'+limit,'刚满'+limit,'达到'+limit+'就行'].includes(boundary))return inclusive
    const include=v+'等于'+limit+'包含等号',exclude=v+'等于'+limit+'不包含等号'
    if(boundary===include||boundary===exclude)return inclusive===(boundary===include)
    if(pack.high&&[v+'没有超过'+limit,v+'没超过'+limit,v+'不超过'+limit].includes(boundary))return !inclusive
    if(!pack.high&&[v+'没有低于'+limit,v+'没低于'+limit,v+'不低于'+limit].includes(boundary))return !inclusive
  }
  const match=s.match(/^(\d+)(小于|少于|低于|不到|未达到|没达到|不足|<|等于|刚好是|正好是|刚好达到|刚好|正好|=|大于|多于|高于|超过|>|达到|满足|>=|<=|不低于|不高于|不超过)(?:门槛|要求的|最低|最高|规定的|要求|阈值)?(\d+)(?:的?门槛|的条件|的要求|的限制|的标准)?$/)
  if(!match||+match[1]!==v||+match[3]!==limit)return
  const op=match[2]
  if(v===limit){
    if(/^(等于|刚好是|正好是|刚好|正好|=)$/.test(op))return undefined
    if(/^(达到|满足|刚好达到)$/.test(op))return inclusive&&pack.high
    if(/^(不低于|>=)$/.test(op))return inclusive&&pack.high
    if(/^(不高于|不超过|<=)$/.test(op))return inclusive&&!pack.high
    return false
  }
  if(/^(达到|满足|未达到|没达到)$/.test(op))return pack.high&&((v>limit)===/^(达到|满足)$/.test(op))
  return (v>limit?/^(大于|多于|高于|超过|>|>=|不低于)$/:/^(小于|少于|低于|不到|不足|<|<=|不高于|不超过)$/).test(op)
}
function conditionRelation(body,pack,q){
  const a=normalize(pack.a),b=normalize(pack.b)
  const s=body.replace(/^因为/,'').replace(/[“”「」"'‘’]/g,'')
  const checks={
    reverse:[b+'不能推出'+a,b+'不代表'+a,b+'并不能推出'+a,'不能由'+b+'推出'+a,b+'只是必要条件'],
    direct:[a+'能推出'+b,a+'可以推出'+b,a+'是'+b+'的充分条件'],
    inverse:['没有'+a+'也可能'+b,a+'不成立不能推出'+b+'不成立','没有'+a+'不代表没有'+b],
    contra:[b+'不成立所以'+a+'不成立',b+'不成立能排除'+a,'如果'+a+'那么'+b+'必须成立',a+'成立则'+b+'必须成立']
  }
  return checks[q.relation].some(t=>s===t||s===t.replace(a,a.replace(/^(能|可以)/,'')))||undefined
}
export function readMaterial(id,text,pack,prior='unknown'){
  const q=pack.questions[id],t=text.trim().normalize('NFKC').toLowerCase()
  const prefix=t.match(choice)?.[1]
  const conclusion=prefix?(/^(不能|不|无法|否|no)/.test(prefix)?'no':'yes'):prior
  const rest=t.slice(prefix?.length||0)
  const body=normalize(rest)
  if(/无法判断|没写|不清楚|材料不足|证据不足|不确定|看不出|题意不明/.test(t))return verdict('missing','unknown')
  if(conclusion==='unknown'||/[?？]|也许|可能吧|但又|并非|不是因为|\d[.,]\d/.test(t))return verdict('unclear',conclusion)
  if(!body)return verdict('reason',conclusion)
  if(/^(不能只|不能光|不能仅|不能说|不能因为|能不能)|未必|并不|不代表一定|不一定|[、/]/.test(t))return verdict('unclear','unknown')
  if(pack.kind==='generated')return verdict('unclear',conclusion)
  if(q.relation==='contrast')return verdict('unclear',conclusion)
  const match=pack.type==='number'?numberRelation(body,pack,q):conditionRelation(body,pack,q)
  if(match===false){
    if(id===pack.root&&pack.type==='number'&&conclusion!==(q.yes?'yes':'no')&&/包含|包括|刚好满|达到|不超过/.test(body))return verdict('boundary',conclusion,'wrong')
    return verdict('conflict',conclusion)
  }
  if(match&&conclusion===(q.yes?'yes':'no'))return verdict('ready',conclusion,'valid')
  const explicitError=pack.type==='number'
    ?body.includes(String(pack.limit))&&/必须超过|必须高于|必须低于|必须少于|严格大于|严格小于|刚好也算|算达标|就行|等号|不包括|包括|就够了/.test(body)
    :body.includes(normalize(pack.b))&&/只要|一定|就能|就可以|充分条件|反过来/.test(body)
  if(id===pack.root&&conclusion!==(q.yes?'yes':'no')&&(match||explicitError))
    return verdict('boundary',conclusion,'wrong')
  return verdict('unclear',conclusion)
}
