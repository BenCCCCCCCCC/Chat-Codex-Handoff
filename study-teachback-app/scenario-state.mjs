import {pack as example,localRead as exampleRead} from './scenario-bank.mjs'
import {checked,modelInput} from './scenario-model.mjs'

// Bind question lookup and evidence to one immutable material snapshot per session.
export function practiceFor(pack,localRead=exampleRead,makeInput=modelInput,check=checked){
  const key='study.scenario.'+pack.id+'.'+pack.version
  const delay=48*3600000
  const grouped=s=>['transfer','delayed'].includes(s.phase)
  const current=s=>grouped(s)?s.order[s.index]:s.phase==='challenge'?s.challenge:pack.root
  const fresh=()=>({version:pack.version,phase:'root',attempts:[],helps:[],draft:'',round:0,revision:0})
  const forRound=s=>s.attempts.filter(a=>a.round===s.round)
  const helpCount=s=>s.helps.filter(h=>h.round===s.round&&h.id===current(s)&&h.type==='hint').length
  function assist(s,type='hint',now=Date.now()){
    if(s.pending||s.dispute||!['root','repair','challenge','transfer','delayed'].includes(s.phase))return
    if(type==='hint'&&helpCount(s)>=2)return
    s.helps.push({round:s.round,id:current(s),type,at:now,phase:s.phase})
  }

  function startGroup(s,now=Date.now()){
    const delayed=s.phase==='summary'&&s.due&&now>=s.due
    if(s.dispute||(!delayed&&s.phase!=='ready'))return
    s.phase=delayed?'delayed':'transfer'
    s.order=[...pack[s.phase]]
    if(Math.random()<.5)s.order.reverse()
    s.index=0
    s.draft=''
  }
  function restart(s){
    if(!['finished','withdrawn'].includes(s.phase))return
    const {attempts,helps,round,revision,disputes=[]}=s
    for(const k of Object.keys(s))delete s[k]
    Object.assign(s,fresh(),{attempts,helps,revision,round:round+1,disputes})
  }
  function withdraw(s,note,now=Date.now()){
    if(s.dispute)return
    s.dispute={id:current(s),note,at:now,round:s.round,phase:s.phase,draft:s.draft}
    s.disputes??=[]
    s.disputes.push(s.dispute)
    for(const a of forRound(s))a.revoked=true
    s.phase='withdrawn'
    delete s.due
    delete s.pending
    delete s.corrected
    delete s.follow
    delete s.challenge
  }
  // Commit the answer before starting any request. Only the last submission opens grading.
  function submit(s,now=Date.now()){
    const text=s.draft.trim()
    if(!text||text.length>600||s.pending||s.dispute||!['root','challenge','repair','transfer','delayed'].includes(s.phase))return
    const id=current(s)
    const a={round:s.round,id,phase:s.phase,at:now,text,version:pack.version,
      location:pack.location,quote:pack.quote,mode:s.ai?'model':'local',
      helped:s.helps.some(h=>h.round===s.round&&(h.id===id||(pack.kind&&grouped(s)&&h.phase===s.phase))),
      repeated:s.attempts.some(t=>t.id===id)||!!s.disputes?.some(d=>d.id===id)}
    s.attempts.push(a)
    s.draft=''
    if(grouped(s)&&s.index+1<s.order.length){s.index++;return}
    if(s.phase==='challenge'){
      a.read=localRead(id,text,pack)
      a.mode='local'
      s.phase='repair'
      assist(s,'source',now)
      return
    }
    s.pending=true
  }
  async function grade(s,call,now=Date.now()){
    if(!s.pending)return
    const batch=grouped(s)?forRound(s).filter(a=>a.phase===s.phase):s.attempts.slice(-1)
    for(const a of batch){
      if(!s.pending)return
      const previous=forRound(s).at(-2)
      const prior=a.phase==='root'&&previous?.read?.route==='reason'?previous.read.conclusion:'unknown'
      const local=localRead(a.id,a.text,pack,prior)
      if(prior!=='unknown')a.prior=prior
      try{
        if(a.mode==='model'){
          const request={id:a.id,version:a.version,student:a.text,prior}
          const input=makeInput(request,pack)
          const result=check(await call(pack.kind?input:request),input)
          // A disagreement about a known relation is not grounds to pass or correct.
          a.read=(local.route!=='unclear'&&local.route!==result.route||pack.kind&&local.conclusion!=='unknown'&&result.conclusion!==local.conclusion)?
            {conclusion:local.conclusion,reason:'unknown',route:'missing'}:result
        }else a.read=local
      }catch{a.read={route:'missing',reason:'unknown',conclusion:'unknown',failed:true}}
    }
    if(!s.pending)return
    delete s.pending
    const a=batch.at(-1)
    if(grouped(s)){
      if(s.phase==='transfer'){s.due=now+delay;s.phase='summary'}
      else s.phase='finished'
      return
    }
    const route=a.read.route
    if(route==='ready'){
      s.corrected=s.phase==='repair'
      s.phase='ready'
    }else if(route==='missing'){
      s.phase='check'
      assistSource(s,now)
      s.draft=a.text
    }else if(s.phase==='repair'||(forRound(s).filter(t=>t.phase==='root').length>=3&&a.read.reason!=='wrong')){
      s.phase='brief'
      assistSource(s,now)
    }else if(a.read.reason==='wrong'){
      s.challenge=route
      assist(s,'counter',now)
      s.phase='challenge'
    }else{
      s.follow=route
      if(route!=='reason')assist(s,'clarify',now)
    }
  }
  function assistSource(s,at){
    s.helps.push({round:s.round,id:pack.root,type:'source',phase:s.phase,at})
  }
  function passed(a){
    return !!a&&['transfer','delayed'].includes(a.phase)&&pack[a.phase].includes(a.id)&&a.version===pack.version&&a.quote===pack.quote&&a.location===pack.location&&
      !a.revoked&&!a.repeated&&!a.helped&&a.read?.route==='ready'&&a.read.reason==='valid'&&
      a.read.conclusion===(pack.questions[a.id].yes?'yes':'no')
  }
  function report(s,phase){
    if(s.dispute||!['transfer','delayed'].includes(phase))return null
    const rows=pack[phase].map(id=>forRound(s).find(a=>a.phase===phase&&a.id===id))
    if(!rows.every(a=>a?.read))return null
    const gaps=rows.filter(a=>!passed(a))
    return {rows,ok:!gaps.length,next:gaps.length?'下次换未见题再检验'+gaps.map(a=>'「'+pack.questions[a.id].event+'」').join('、')+'。':'这组可先放下。'}
  }

  return {key,delay,grouped,current,fresh,forRound,helpCount,assist,startGroup,restart,withdraw,submit,grade,passed,report}
}
export const {key,delay,grouped,current,fresh,forRound,helpCount,assist,startGroup,restart,withdraw,submit,grade,passed,report}=practiceFor(example)
