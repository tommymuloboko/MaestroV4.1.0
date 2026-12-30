'use strict';

// Mount after the station's authentication middleware. Leave pump commands
// and all unrelated requests with the existing station routes.
module.exports=function checkout(db,{bcrypt,jwt,secret}){
  if(!secret)throw Error('Configure JWT_SECRET on the station before enabling checkout');
  const service=require('./postgres.cjs')({db,bcrypt,jwt,secret,policy:require('./policy.cjs')});
  function handle(req,res,next){
    if(!/^\/handover\/(pos|stock|region|customers)(\/|$)/i.test(req.path)||req.method==='OPTIONS')return next();
    try{
      const claims=service.verify(req);
      if(!req.user?.stationId||req.user.isService||req.user.userId!==claims.userId||
        req.user.companyId!==claims.companyId||req.user.stationId!==claims.stationId)
        return res.status(403).json({message:'Sign in at the assigned station to use checkout.'});
      return service.guard(req,res,next);
    }catch(error){return service.error(res,error);}
  }
  return {handle,migrate:service.migrate};
};
