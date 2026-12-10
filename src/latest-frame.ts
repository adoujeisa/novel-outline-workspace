/** A gesture has one pending frame. Cancellation also invalidates already queued callbacks. */
export function latestFrame<T>(publish:(value:T)=>void,request:(callback:()=>void)=>number,cancel:(id:number)=>void){
 let frame:number|null=null,pending:T|null=null,generation=0
 return {
  push(value:T){
   pending=value
   if(frame!==null)return
   const token=generation
   frame=request(()=>{
    if(token!==generation)return
    frame=null
    const value=pending;pending=null
    if(value!==null)publish(value)
   })
  },
  cancel(){
   generation++
   if(frame!==null)cancel(frame)
   frame=null;pending=null
  },
 }
}
