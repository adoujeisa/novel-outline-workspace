import type {PresenceMode} from '../narrative'
export function NewCharacterPresence({value,onChange}:{value:PresenceMode;onChange:(mode:PresenceMode)=>void}){
 return <label className="new-character-presence"><span>新增人物参与方式</span><select aria-label="新增人物参与方式" value={value} onChange={event=>onChange(event.target.value as PresenceMode)}><option value="physical">现实在场</option><option value="offstage">暗线关联</option><option value="memory">回忆中出现</option><option value="mentioned">仅被提及</option><option value="remote">远程参与</option><option value="uncertain">待定</option></select><small>同步加入节点人物名单；已有参与方式保持原样。</small></label>
}
