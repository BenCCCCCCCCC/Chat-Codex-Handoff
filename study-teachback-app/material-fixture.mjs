// Synthetic examples for automated tests only. Not served by the application.
import {slots} from './material-scenarios.mjs'
export const source='课堂摘录。\n只有完成登记的社团，才有资格申请场地。'
export const sample=()=>({
  title:'申请条件',quote:source.split('\n')[1],hint:'辨认原文限制的是哪一步。',rule:'有申请资格意味着已登记，仅登记不能保证申请获准。',
  items:[
    ['登记','社区读书会已登记，能断定它一定能申请场地吗？',false,'登记只是必要条件。'],
    ['未登记','一个新社团尚未登记，能断定目前不具备申请资格吗？',true,'未完成登记，因此不能申请。'],
    ['名单','音乐社已获申请资格。能推断它已完成登记吗？',true,'资格成立可以推出必要条件。'],
    ['复核','运动社没获资格。能从这一点推断它没登记吗？',false,'别的限制也可能影响资格。'],
    ['档案','摄影社有登记记录，就一定可以提出申请吗？',false,'其他条件是否满足并不确定。'],
    ['审计','档案称棋社从未登记却有申请资格。能认定记录有矛盾吗？',true,'资格与没有登记不能同时成立。']
  ].map(([event,prompt,yes,criterion],i)=>({event,prompt,yes,criterion,id:slots[i]}))
})
