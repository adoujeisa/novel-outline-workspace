import type {ProjectData} from './types.ts'

export type PendingQuestionCommand =
 | {type:'add';eventId:string;text:string}
 | {type:'update';eventId:string;index:number;resolved:boolean;text:string}
 | {type:'resolve'|'reopen'|'remove';eventId:string;index:number;resolved?:boolean}

/** Existing question text stays in place; completing a question keeps its history. */
export function applyPendingQuestionCommand(project:ProjectData,command:PendingQuestionCommand){
 const event=project.events.find(item=>item.id===command.eventId)
 if(!event)throw Error('事件已不存在，请重新打开。')
 if(command.type==='add'){
  if(command.text.trim())event.unresolvedQuestions.push(command.text.trim())
  return
 }
 const resolved=command.type==='reopen'||command.resolved===true
 const source=resolved?event.resolvedQuestions??[]:event.unresolvedQuestions
 if(!Number.isInteger(command.index)||command.index<0||command.index>=source.length)throw Error('问题列表已变化，请重新选择。')
 if(command.type==='update'){if(command.text.trim())source[command.index]=command.text;return}
 const [text]=source.splice(command.index,1)
 if(command.type==='resolve')event.resolvedQuestions=[...(event.resolvedQuestions??[]),text]
 if(command.type==='reopen')event.unresolvedQuestions.push(text)
}
