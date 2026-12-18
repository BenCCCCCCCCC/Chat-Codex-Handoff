// A new edition gets a new version and therefore a separate progress key.
export const pack = {
  id:'hci-prevention', version:'1.0', title:'人机交互 · 误操作',
  location:'自拟练习讲义 · 第 1 条',
  quote:'错误预防要求设计在目标事件发生前，降低其发生的可能性。',
  context:'核对重要内容或限制操作都有可能做到这一点。事后补救能减轻后果。',
  root:'file', transfer:['booking','photo'], delayed:['mail','signup'],
  questions:{
    file:{
      prompt:'按下删除后，弹窗让你核对文件名，确认后文件才会移入回收站。这能帮助预防本次误移吗？',
      event:'首次误移', yes:true,
      criterion:'文件还没移走，核对名字发现选错后可以取消。',
      pairs:[
        [/移走前|移走之前|移动前|误删前|移入回收站前|移走以前|删除前|删除之前|误移前|移入前|确认前|还没(?:有)?(?:动|移|删)|尚未(?:移|删)|没移走|没动|生效前|操作前|移到回收站前|事前/,/能取消|可取消|取消|cancel|核对|检查文件名|不确认|放弃删除|拦住误删|阻止误移|停止操作/],
        [/核对(?:文件)?名|核对文件|名字不对|发现选错|文件名不对|看清文件名|核对、?取消/,/取消|不确认|cancel|停止删除|不删|放弃操作/],
        [/解锁前|锁定|确认后才/,/移不走|不能移|无法移|不能删|才能移|核对/]
      ]
    },
    popup:{prompt:'换个顺序。弹窗说“文件已移入回收站，可撤销”。它能预防这一次误移吗？为什么？',event:'首次误移',yes:false,criterion:'撤销能移回文件，但首次误移已经发生。'},
    irrelevant:{prompt:'删除前只弹出“明天有雨”，不显示文件信息，也不改变删除流程。它怎样降低误移风险？',event:'首次误移',yes:false,criterion:'事前的天气提醒没有帮助识别或拦住选错的文件。'},
    booking:{prompt:'预约系统没有弹窗。已约满的时段无法选中和提交。能预防同一时段被重复预约吗？',event:'重复预约',yes:true,criterion:'系统阻止第二次提交，重复预约无法成立。',
      pairs:[[/预约时段|该时段|这个时段|已满|约满|已被约|占用|重复|第二次|冲突|同一时段|再次预约|已约|预约前/,/无法(?:选|提交|再约|预约|重复提交|再提交|再次提交)|不能(?:选|提交|再约|预约|重复提交|再提交|再次提交)|提交不了|选不了|不让提交|拦(?:下|截|住)|阻(?:止|断)|禁止提交|没法提交|不允许提交/]]},
    photo:{prompt:'照片公开后，弹窗提示“可改回私密”。能防止照片第一次被公开吗？',event:'首次公开',yes:false,criterion:'首次公开已经发生，改回私密只能缩短曝光时间。',
      pairs:[[/公开|曝光|被看见/,/已(?:经)?(?:首次|被公开|对外公开|发生|公开|曝光|过|完成|发出)|公开(?:之后|后|过|了)|曝光(?:后|了)|事后|先公开|发生了|公开已经发生/]]},
    mail:{prompt:'邮件已误送达，系统提供补发更正。能防止本次误送达吗？',event:'本次误送达',yes:false,criterion:'邮件已经送达，补发只影响后续沟通。',
      pairs:[[/送达|收到|收到了|送到/,/已经|已送达|已误送达|已经送达|已收到|送达后|事后|发生了|送到了|收到了/]]},
    signup:{prompt:'报名系统会在入库前拒收同一学号的第二份申请。能防止同一学号重复登记吗？',event:'重复登记',yes:true,criterion:'在写入前拦住第二份申请，避免生成重复记录。',
      pairs:[[/第二份|同一学号|相同学号|重复|二次|同学号|第二次/,/拦截|拦住|被拦|阻止|拒收|拒绝|无法入库|不能入库|写不进|无法写入|不让入库|挡住/]]}
  }
}

export const follow = {
  reason:'你是根据题目里的哪一步作出判断的？',
  order:'题中是先核对、确认，再移走文件。按这个顺序，你会怎么判断？',
  target:'你指的是第一次误移，还是文件永久丢失？请只考虑第一次误移。',
  conflict:'你同时提到已经移走和移走前取消。弹窗出现时，文件究竟在哪一步？',
  unclear:'我还不能确定你的意思。请用一句话说明你的判断和依据。',
  missing:'依据不足，暂不判断。请补充能看清操作顺序的上下文，或对照讲义自查。',
  popup:'如果只看有没有弹窗，操作发生后的提示也会被算作预防。',
  irrelevant:'提醒的时间还不够，还要看它如何降低这次操作出错的可能性。'
}

export function localRead(id, answer, bank=pack, prior='unknown') {
  const q=bank.questions[id], s=answer.toLowerCase().replace(/\s/g,'')
  const scoped=/^不能只(?:看|靠)|^不能光看|^不能仅/.test(s)
  const yes=/^(能|可以|会|是的|yes|可[，。])/.test(s)
  const no=!scoped && /^(不能|不可以|不会|不行|否|no|无法)/.test(s)
  let conclusion=yes?'yes':no?'no':prior
  const result=(route,reason='unknown')=>({route,reason,conclusion})
  if(/(?:已移走|已经移走).*(?:还没移走|还没动)|还没移走.*已经移走/.test(s))return result('conflict')
  if(/看不出|没写清|无法确定顺序|材料不足|证据不足|截图不清/.test(s))return result('missing')
  if(id===bank.root){
    if(/已(?:经)?(?:被)?(?:移走|移入|删掉|删除)/.test(s)&&!/还没|并非|不是已经/.test(s))
      return result(/移走前|之前|能取消/.test(s)?'conflict':'order')
    if(/永久|永远丢失/.test(s)&&!/首次误移|第一次误移/.test(s))return result('target')
    if(/不(?:是|能说|一定|代表|等于)|并非|未必|不算|错误/.test(s)&&/只要|凡是|都能|所有/.test(s))return result('unclear')
    if(!scoped&&!/不是|并非|不代表|不一定|不能说|不等于|未必|不算|不对|错误/.test(s)){
      if(/(?:只要|凡是|所有|任何).{0,6}(?:弹窗|弹出提示).{0,10}(?:都能|就行|就能|就可以|就算|都算|都可以)|有弹窗就(?:行|能预防|可以预防|算预防)|弹窗.*(?:总能|一定能|都能预防)/.test(s))return result('popup','wrong')
      if(/(?:只要|只需).{0,8}前.{0,5}提醒|提醒内容没关系|不管提醒什么/.test(s))return result('irrelevant','wrong')
    }
  }
  if(/^(?:能|不能|可以|不可以|yes|no)[。.!！,，]*$/.test(s))return result('reason')
  // Accept only an explicit relation. Unrecognized or negated relations stay pending.
  const body=s.replace(/^(不能只看弹窗|不能|能|不可以|可以|no|yes)[,，。]?/,'')
  if(/未送达|没收到|没.*送到|没有.*发生|未发生|尚未|还未|未曾|并没有|还没|不曾/.test(body)&&!q.yes)return result('unclear')
  if(/没法阻止|不是因为|并不能|没有阻止|并不|不能阻断|不拒收|不影响提交|已经取消不了|取消不了|无法阻止|不能阻止|无法拦|没法拦|不能拦|不会拦|没有拒|没被拦|入库后|提交后才|没有限制|无法防止|不能防止|仍然可以|依然可以|照样可以|可以重复|不能取消|不可取消|无法取消|没法取消|不让取消|不能核对|不可以取消|不能cancel|不能够取消|无法核对|并不能|不让核对|不让人取消|不可以核对|不需要|不用核对|没有核对|不必|并非|不代表|不是|未公开|没.*公开|还没.*送达|并未|不可能|不阻止|没拦|不拦|没有拦|不一定|也许|可能吧|不确定|？|\?|但又|仍能提交|仍可提交|都能预防|只要有弹窗|只要弹窗|弹窗就行|有弹窗就能预防|凡是弹窗/.test(body))return result('unclear')
  if(q.pairs?.some(pair=>pair.every(pattern=>pattern.test(body)))){
    if(id===bank.root && (scoped || /能(?:cancel|拦住|取消|阻止)|可以取消/.test(s))&&!no) conclusion='yes'
    if(conclusion===(q.yes?'yes':'no'))return result('ready','valid')
  }
  return result('unclear')
}
