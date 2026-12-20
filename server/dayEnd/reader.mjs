// Adapter for backends exposing the normalized SQLite views documented in README.md.
// Every view is station and business-day scoped. The control row must include
// coverage and a revision for all registers participating in the close.
const feeds=['shifts','fuel','shop','tenders','tanks','meters','deliveries','accounts','expenses'];
export function readStation(db,station,day,opening){
  const control=db.prepare('SELECT * FROM closing_control WHERE station_id=? AND business_date=?').all(station,day);
  if(control.length!==1)throw new Error('Station closing controls missing or ambiguous');
  const {revision,refunds,discounts,allowance,coverage}=control[0];
  if(revision==null)throw new Error('Missing ledger revision');
  const ready=JSON.parse(coverage);
  const result={station,day,revision,refunds,discounts,allowance,complete:true,missing:[]};
  for(const feed of feeds){
    if(ready[feed]!==true)result.missing.push(feed);
    const rows=db.prepare('SELECT payload FROM closing_'+feed+' WHERE station_id=? AND business_date=? ORDER BY payload').all(station,day);
    result[feed]=rows.map(row=>{
      const item=JSON.parse(row.payload);
      if(item===null||typeof item!=='object'||Array.isArray(item))throw new Error('Invalid '+feed+' entry');
      if((feed==='tanks'||feed==='meters')&&item.opening==null)item.opening=opening?.[feed]?.[item.id]??null;
      return item;
    });
  }
  return result;
}
