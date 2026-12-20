// Mount after authentication. principal(req) must return the server-verified identity.
export function accessHttp(service, principal) {
  function fail(res, error, action) {
    const status=error.status ?? 500;
    if(status===428) return res.status(428).json({code:'SUPERVISOR_REQUIRED',action});
    return res.status(status).json({message:status>=500?'Station service unavailable':error.message});
  }
  async function directory(req,res) {
    try {
      res.set('Cache-Control','no-store');
      const p=await principal(req);
      const result=await service.handle(p,req.method,req.path,req.body);
      res.json(result);
    } catch(error) {fail(res,error);}
  }
  function protect(action,resolveResource,operation) {
    return async (req,res)=>{
      try {
        const p=await principal(req);
        const resource=await resolveResource(req,p);
        if(!resource || !resource.station || resource.company!==p.company)
          return res.status(403).json({message:'Access denied'});
        const approval=req.headers['x-supervisor-pin'] ? {
          username:decodeURIComponent(req.headers['x-supervisor']??''),pin:req.headers['x-supervisor-pin']
        }:undefined;
        const result=await service.execute(p,action,resource.station,resource.id,approval,()=>operation(req,p,resource));
        res.json(result);
      } catch(error) {fail(res,error,action);}
    };
  }
  return {directory,protect};
}

// Server-side route bindings. Supply a resource resolver and scoped operation for each installed handler.
export const endpoints=[
  ['get','/dashboard/summary','dashboard.view'],
  ['get','/pts/tanks','tanks.levels'],['get','/pts/tanks/alerts','tanks.alarms'],
  ['get','/pts/reports/tank-measurements','tanks.trends'],['get','/pts/reports/tank-deliveries','tanks.deliveries'],
  ['get','/pts/pumps','pumps.view'],['post','/pts/emergency-stop-all','pumps.stop'],
  ...['stop','suspend','emergency-stop','lock','unlock','resume'].map(key=>['post','/pts/pump/:pump/'+key,
    ['unlock','resume'].includes(key)?'pumps.authorize':'pumps.stop']),
  ...['shifts','rfid-shifts'].flatMap(key=>[
    ['get','/'+key,'shifts.view'],['get','/'+key+'/:id','shifts.view'],
    ['post','/'+key,'shifts.open'],['post','/'+key+'/:id/close','shifts.close'],
    ['post','/'+key+'/:id/cashup','shifts.reconcile'],
  ]),
  ['post','/shifts/:id/attendants','attendants.assign'],
  ['post','/shifts/:id/enhanced-cashup','shifts.reconcile'],
  ['post','/attendant-shifts/open','shifts.open'],['post','/attendant-shifts/:id/end','shifts.close'],
  ['post','/attendant-shifts/:id/verify','shifts.approve'],
  ['post','/attendants','attendants.register'],['put','/attendants/:id','attendants.manage'],
  ['delete','/attendants/:id','attendants.manage'],
  ['get','/debtors','accounts.view'],['post','/debtors','accounts.post'],
  ['post','/debtor-transactions','accounts.post'],['post','/debtors/:id/balance','accounts.post'],
  ['post','/orders','deliveries.receive'],['post','/orders/:id/approve','deliveries.approve'],
  ['post','/orders/:id/complete','deliveries.reconcile'],
  ['get','/reports/summary','reports.view'],['put','/settings/station','settings.stations'],
];
export function installRoutes(router,http,handlers) {
  router.use('/access',http.directory);
  for(const [method,path,action] of endpoints) {
    const handler=handlers[method+' '+path];
    if(handler) router[method](path,http.protect(action,handler.resolve,handler.run));
  }
  router.use((_req,res)=>res.status(403).json({message:'Access denied'}));
}
