// Optional JSON transport for a Central or management integration gateway.
// Configure credentials on the server only. Never forward the station user's session.
export function deliveryTo(url,token){
  const endpoint=new URL(url);
  if(endpoint.protocol!=='https:'||!token)throw new Error('Configure an HTTPS endpoint and a service token');
  return async (payload,id)=>{
    const response=await fetch(endpoint,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{'Authorization':'Bearer '+token,'Content-Type':'application/json','Idempotency-Key':encodeURIComponent(id)},
      body:JSON.stringify({id,payload}),
    });
    if(!response.ok)return false;
    const ack=await response.json();
    return ack.accepted===true&&ack.id===id;
  };
}
