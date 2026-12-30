import type { Pump, PumpStatus } from '@/types/pumps';

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function number(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value ? value : fallback;
}

export function normalizePumpStatus(value: unknown): PumpStatus | undefined {
  if (typeof value !== 'string') return undefined;
  const status = value.toLowerCase();
  if (/offline|disconnected/.test(status)) return 'offline';
  if (/error|fault|alarm/.test(status)) return 'error';
  if (/finished|closed|ready|endoftransaction|nozzle[ _-]?(down|returned|docked)/.test(status)) return 'idle';
  if (/filling|fuelling|fueling|dispensing|transactionstarted/.test(status)) return 'fueling';
  if (/calling|nozzle|lifted/.test(status)) return 'calling';
  if (/authorized/.test(status)) return 'authorized';
  if (/idle/.test(status)) return 'idle';
  return undefined;
}

export function normalizePump(payload: unknown): Pump {
  const root = record(payload);
  const pump = record(root?.data) ?? record(root?.pump) ?? root;
  if (!pump) throw new Error('Invalid controller pump response');
  const data = record(pump.Data) ?? pump;
  const pumpNumber = number(data.Pump ?? pump.pump ?? pump.number ?? pump.pumpNumber ?? pump.pumpId ?? pump.Id ?? pump.id);
  if (pumpNumber === undefined || !Number.isInteger(pumpNumber) || pumpNumber <= 0) {
    throw new Error('Controller pump response is missing a valid pump number');
  }

  const now = new Date().toISOString();
  // PumpOfflineStatus packets carry State "Finished" from the last sale; the packet type wins.
  const rawStatus=pump._resolvedStatus ?? data._resolvedStatus ?? data.State ?? data.Status ?? pump.status ?? pump.state;
  const reported = pump.Type === 'PumpOfflineStatus' ? 'offline'
    : pump.Type === 'PumpFaultStatus' ? 'error'
    : normalizePumpStatus(rawStatus)
    ?? normalizePumpStatus(pump.Type);
  // PTS keeps reporting PumpIdleStatus while a lifted nozzle waits for authorisation.
  const up=data.NozzleUp??data.nozzleUp??pump.nozzleLifted;
  const down=data.NozzleDown??data.nozzleDown??data.NozzleReturned??data.nozzleReturned;
  const lifted=typeof up==='boolean'?up:number(up)!==undefined?Number(up)>0:
    up==='false'||down===true||number(down)===1?false:up==='true'?true:undefined;
  const finished=pump.Type==='PumpEndOfTransactionStatus'||pump.deliveryFinished===true||/endoftransaction/i.test(String(rawStatus));
  const status=reported==='idle'&&lifted&&!finished?'calling':reported;
  const nozzle=number(data.Nozzle??data.nozzle??pump.nozzleNumber)||
    (status==='idle'&&!lifted?number(data.LastNozzle):undefined);
  const auth=data.Authorized??data.IsAuthorized??data.authorized;
  const opening=record(data.currentTransaction)??data;
  const atStart=data.TransactionStarted===true||pump.Type==='PumpTransactionStarted';
  const nozzles: Pump['nozzles'] = [];
  if (Array.isArray(data.nozzles)) {
    for (const entry of data.nozzles) {
      const nozzle = record(entry);
      const nozzleNumber = number(nozzle?.number);
      if (!nozzle || nozzleNumber === undefined) throw new Error('Invalid controller nozzle response');
      nozzles.push({
        id: String(nozzle.id ?? `P${pumpNumber}-N${nozzleNumber}`),
        number: nozzleNumber,
        fuelType: text(nozzle.fuelType, 'Unknown'),
        fuelTypeId: String(nozzle.fuelTypeId ?? nozzleNumber),
        totalizer: number(nozzle.totalizer) ?? 0,
      });
    }
  } else if (Array.isArray(data.NozzlePrices)) {
    data.NozzlePrices.forEach((price, index) => {
      if ((number(price) ?? 0) <= 0) return;
      const nozzleNumber = index + 1;
      const last = nozzleNumber === number(data.LastNozzle);
      nozzles.push({
        id: `P${pumpNumber}-N${nozzleNumber}`,
        number: nozzleNumber,
        fuelType: last ? text(data.LastFuelGradeName, 'Fuel') : `Grade ${nozzleNumber}`,
        fuelTypeId: String(last ? data.LastFuelGradeId ?? nozzleNumber : nozzleNumber),
        totalizer: last ? number(data.LastTotalVolume) ?? 0 : 0,
      });
    });
  }
  if (nozzles.length === 0 && typeof data.FuelGradeName === 'string') {
    const nozzleNumber = number(data.Nozzle) ?? 1;
    nozzles.push({
      id: `P${pumpNumber}-N${nozzleNumber}`,
      number: nozzleNumber,
      fuelType: data.FuelGradeName,
      fuelTypeId: String(data.FuelGradeId ?? nozzleNumber),
      totalizer: 0,
    });
  }

  const result: Pump = {
    id: String(pumpNumber),
    number: pumpNumber,
    name: text(pump.name, `Pump ${pumpNumber}`),
    status: status ?? 'offline',
    statusUnknown: !status,
    nozzleLifted:lifted??(/closed|nozzle[ _-]?(down|returned|docked)/i.test(String(rawStatus??pump.Type))?false:undefined),
    nozzleNumber:nozzle&&nozzle>0?nozzle:lifted?number(up):undefined,
    deliveryFinished:finished,
    authorized:typeof auth==='boolean'?auth:number(auth)===1?true:number(auth)===0?false:undefined,
    initialVolume:number(opening.InitialVolume??opening.StartVolume??pump.initialVolume??(atStart?opening.Volume??opening.volume:undefined)),
    initialAmount:number(opening.InitialAmount??opening.StartAmount??pump.initialAmount??(atStart?opening.Amount??opening.amount:undefined)),
    meterIncomplete:pump.meterIncomplete===true||(status==='fueling'&&
      (number(opening.Volume??opening.volume)===undefined||number(opening.Amount??opening.amount)===undefined)),
    offlineSince: status==='offline'?text(data.OfflineSince??pump.offlineSince,''):undefined,
    nozzles,
    lastUpdated: text(pump.lastUpdate ?? pump.lastUpdated ?? data.LastDateTime, now),
    sampledAt: Date.now(),
  };
  const transaction = record(data.currentTransaction??pump.currentTransaction);
  if (transaction) {
    const volume = number(transaction.volume);
    const amount = number(transaction.amount);
    if (volume === undefined || amount === undefined) throw new Error('Invalid controller pump transaction');
    result.currentTransaction = {
      volume,
      amount,
      fuelType: text(transaction.fuelType, 'Unknown'),
      startTime: text(transaction.startTime, ''),
    };
  } else if ((status === 'fueling'||finished||(/closed|nozzle[ _-]?(down|returned|docked)/i.test(String(rawStatus??pump.Type))&&
      number(data.LastVolume)===undefined)) && number(data.Volume??data.volume) !== undefined) {
    result.currentTransaction = {
      volume: number(data.Volume??data.volume) ?? 0,
      amount: number(data.Amount??data.amount) ?? 0,
      fuelType: text(data.FuelGradeName??data.fuelType, 'Unknown'),
      startTime: text(data.DateTimeStart??data.startTime, ''),
    };
  } else if (status!=='fueling' && (number(data.LastVolume) ?? 0) > 0) {
    result.currentTransaction = {
      volume: number(data.LastVolume) ?? 0,
      amount: number(data.LastAmount) ?? 0,
      fuelType: text(data.LastFuelGradeName, 'Unknown'),
      startTime: text(data.LastDateTimeStart??data.LastDateTime, ''),
    };
  }
  if(status==='fueling' && result.currentTransaction){
    const live=transaction??data;
    result.currentTransaction.flowRate=number(live.flowRate??live.FlowRate??data.FlowRate);
    const suspended=live.suspended??live.IsSuspended??data.IsSuspended;
    result.currentTransaction.suspended=suspended===true||suspended==='true'||number(suspended)===1;
    result.currentTransaction.nozzle=number(live.nozzle??live.Nozzle??data.Nozzle);
    result.currentTransaction.price=number(live.price??live.Price??data.Price);
    result.currentTransaction.targetVolume=number(live.targetVolume??live.PresetVolume??live.TargetVolume??data.PresetVolume??data.TargetVolume);
    const fields=[live,data,pump];
    function read(...keys:string[]){
      for(const source of fields)for(const key of keys){
        const value=source[key];
        if(typeof value==='string' && value.trim())return value.trim();
        if(typeof value==='number'&&value>0)return String(value);
      }
    }
    const person=record(live.attendant??live.Attendant);
    result.currentTransaction.attendant=read('AttendantName','attendantName','attendant_name','attendant')??text(person?.full_name??person?.name,'');
    result.currentTransaction.attendantId=read('AttendantId','attendantId','attendant_id')??text(person?.id,'');
    result.currentTransaction.tag=read('Tag','tag','TagNumber','tag_number','rfidTag','tagNumber');
    result.currentTransaction.transactionNumber=read('Transaction','transactionNumber','transaction_no','pts_transaction_number');
    result.currentTransaction.vehicle=text(live.vehicle??live.VehicleNumber,'');
  }
  return result;
}

// Totals and roster entries can be interleaved with status packets. They carry
// no new pump state. Keep the original sample time so silence still times out.
export function reconcilePumpReadings(previous:Pump[]|undefined,updates:Pump[],source:'stream'|'snapshot'='stream'):Pump[]{
  if(!previous?.length)return updates;
  const prior=new Map(previous.map(p=>[p.number,p]));
  return updates.map(update=>{
    const last=prior.get(update.number);
    const next=source==='stream'?{...update,fromStatusStream:true}:update;
    if(!last)return next;
    if(next.statusUnknown&&next.nozzleLifted===undefined&&(!last.statusUnknown||last.nozzleLifted===false)){
      return {...last,configurationConfirmed:next.configurationConfirmed,
        configurationInferred:next.configurationInferred??last.configurationInferred};
    }
    const docked=next.status==='idle'||(next.statusUnknown&&next.nozzleLifted===false);
    const currentTransaction=next.currentTransaction??(docked?last.currentTransaction:undefined);
    // The legacy HTTP endpoint stamps its cache with the request time. A replay
    // must not clear a stream outage until there is new controller evidence.
    if(source==='snapshot'&&last.fromStatusStream&&last.status===next.status&&
      last.statusUnknown===next.statusUnknown&&last.nozzleLifted===next.nozzleLifted&&
      last.nozzleNumber===next.nozzleNumber&&last.deliveryFinished===next.deliveryFinished&&
      last.authorized===next.authorized&&last.currentTransaction?.volume===currentTransaction?.volume&&
      last.currentTransaction?.amount===currentTransaction?.amount&&
      last.currentTransaction?.transactionNumber===currentTransaction?.transactionNumber&&
      last.currentTransaction?.startTime===currentTransaction?.startTime){
      return {...next,currentTransaction,fromStatusStream:true,sampledAt:last.sampledAt};
    }
    return {...next,currentTransaction,fromStatusStream:next.fromStatusStream??last.fromStatusStream};
  });
}

// Compact WebSocket events omit unchanged hardware fields. Never carry the
// previous sale's counters into the next delivery or a lift flag into idle.
export function mergePumpStatus(previous:Pump,event:Record<string,unknown>):Pump{
  const next=normalizePump({...event,number:previous.number});
  if(next.statusUnknown&&next.nozzleLifted===undefined)return previous;
  const start=next.status==='fueling'&&previous.status!=='fueling';
  return {...previous,...next,
    fromStatusStream:true,
    name:text(event.name,previous.name),
    nozzles:next.nozzles.length?next.nozzles:previous.nozzles,
    currentTransaction:next.currentTransaction??(start?undefined:previous.currentTransaction),
  };
}

function pumpRoster(payload:unknown):unknown[]|undefined {
  const root=record(payload);
  const data=record(root?.data);
  for(const source of [root,data]){
    if(!source) continue;
    const nested=record(source.configuration??source.config??source.Configuration);
    const packets=[source,source.PumpsConfiguration,nested,...[source.Packets,nested?.Packets,source.data].flatMap(value=>Array.isArray(value)?value:[])];
    const packet=packets.map(record).find(p=>p?.Type==='PumpsConfiguration');
    const config=record(source.configuration ?? source.config ?? source.Configuration);
    const roster=[source.configuredPumpIds,source.configured_pump_ids,source.configuredPumpNumbers,source.configuredPumps,source.configured_pumps,source.ConfiguredPumps,
      config?.Pumps,config?.pumps,record(config?.Data)?.Pumps,source.PumpsConfiguration,record(source.PumpsConfiguration)?.Pumps,record(source.pumpsConfiguration)?.Pumps,
      record(packet?.Data)?.Pumps].find(Array.isArray);
    if(roster) return roster;
  }
}

function markedConfigured(item:Record<string,unknown>|null){
  return [item?.configured,item?.isConfigured,item?.is_configured,item?.Configured,item?.IsConfigured]
    .some(flag=>flag===true||flag===1||flag==='1'||flag==='true');
}

// Status-only PTS-2 servers report every slot. Unconfigured slots are offline
// with no prices, totals or transactions; configured pumps keep them when offline.
function controllerEvidence(item:Record<string,unknown>|null){
  const type=item?.Type,data=record(item?.Data);
  if(typeof type!=='string'||!type.startsWith('Pump')||!data)return false;
  if(type!=='PumpOfflineStatus')return true;
  const prices=Array.isArray(data.NozzlePrices)?data.NozzlePrices:[];
  return prices.some(v=>Number(v)>0)||[data.LastPrice,data.LastTransaction,data.Transaction,data.LastTotalVolume].some(v=>Number(v)>0);
}

// A controller roster may include offline devices with no status packet.
// Use device numbers as identities. Never infer a range from the highest ID.
export function equipmentList<T extends {number:number}>(
  payload:unknown,kind:'pumps'|'tanks',normalize:(value:unknown)=>T|null,
):T[]{
  const root=record(payload);
  if(root?.success===false)throw new Error('Controller equipment request failed');
  const data=record(root?.data);
  const config=record(root?.configuration??data?.configuration??root?.config??data?.config);
  const keys=kind==='pumps'?['pumps','Pumps']:['tanks','Tanks','probes','Probes'];
  const configured=kind==='pumps'?'configuredPumps':'configuredTanks';
  const roster=kind==='pumps'?pumpRoster(payload):[root?.[configured],data?.[configured],root?.['configured_'+kind],data?.['configured_'+kind],...keys.map(k=>config?.[k])].find(Array.isArray);
  const rows=Array.isArray(payload)?payload:[root?.data,...keys.flatMap(k=>[root?.[k],data?.[k]]),root?.items,root?.results,data?.items,data?.results].find(Array.isArray);
  if(!rows&&!roster)throw new Error('Invalid controller '+kind+' response: expected an array');
  const marked=kind==='pumps' && !roster && rows?.some(entry=>markedConfigured(record(entry)));
  const devices=new Map<number,T>();
  function add(value:unknown,configuration:boolean){
    const item=record(value);
    if ([item?.enabled, item?.Enabled, item?.is_enabled, item?.Configured, item?.IsConfigured, item?.configured, item?.isConfigured, item?.is_configured].some(flag => flag === false || flag === 0 || flag === '0' || flag === 'false')) return;
    if(marked && !markedConfigured(item)) return;
    const numberField=kind==='pumps'?'Pump':'Tank';
    const id=item?(item[numberField]??item[kind==='pumps'?'pump':'tank']??item.Probe??item.number??item.Id??item.id):value;
    if(id===0||id==='0')return;
    const device=normalize(item??{[numberField]:id});
    if(!device)throw new Error('Invalid controller '+kind+' entry');
    if(kind==='pumps') Object.assign(device,{configurationConfirmed:!!roster||markedConfigured(item)},
      !roster&&!marked&&controllerEvidence(item)?{configurationInferred:true}:{});
    if(configuration||!roster||devices.has(device.number))devices.set(device.number,device);
  }
  for(const entry of roster??[])add(entry,true);
  for(const entry of rows??[]){
    if(kind==='pumps' && record(entry)?.Type==='PumpsConfiguration')continue;
    add(entry,false);
  }
  return [...devices.values()].sort((a,b)=>a.number-b.number);
}

export function normalizePumpsResponse(payload: unknown): Pump[] {
  return equipmentList(payload,'pumps',normalizePump);
}

export function mergeEquipment<T extends {number:number}>(devices:T[]|undefined,updates:T[]){
  if(!devices)return devices;
  const byNumber=new Map(updates.map(item=>[item.number,item]));
  return devices.map(item=>{
    const update=byNumber.get(item.number);
    if(!update) return item;
    if(!('configurationConfirmed' in item)) return update;
    // Live updates carry no roster evidence; keep how the pump was identified as configured.
    const kept=item as T&{configurationConfirmed?:boolean;configurationInferred?:boolean};
    return {...update,configurationConfirmed:kept.configurationConfirmed,
      ...(kept.configurationInferred?{configurationInferred:true}:{})};
  });
}

export function pumpAlertData(pumps:Pump[]|undefined){
  if(!pumps || pumps.some(p=>!p.configurationConfirmed)) return undefined;
  const reported=pumps.filter(p=>!p.statusUnknown);
  const unknown=pumps.length-reported.length;
  return {total:pumps.length,reported,unknown};
}

export function readPumpConfiguration(payload:unknown){
  const roster=pumpRoster(payload) ?? record(payload)?.Pumps;
  if(!Array.isArray(roster)) throw new Error('Missing PTS-2 PumpsConfiguration');
  return normalizePumpsResponse({configuredPumps:roster}).map(p=>p.number);
}

export function applyPumpConfiguration(pumps:Pump[],ids:number[]|null){
  if(!pumps.length || pumps.some(p=>p.configurationConfirmed))return pumps.filter(p=>p.configurationConfirmed);
  if(ids)return mergeEquipment(normalizePumpsResponse({configuredPumps:ids}),pumps)!;
  if(pumps.some(p=>p.configurationInferred))return pumps.filter(p=>p.configurationInferred).map(p=>({...p,configurationConfirmed:true}));
  // Nothing identifies the configured pumps: show every reported slot, as V3.6.1 did.
  // Unconfirmed, so offline alerts stay paused.
  return pumps;
}

export interface ControllerPumpTransaction {
  DateTime: string;
  Pump: number;
  FuelGradeName: string;
  Transaction: string;
  Volume: number;
  Amount: number;
  Price: number;
  TotalVolume?: number;
}

export function normalizePumpTransactions(payload: unknown): ControllerPumpTransaction[] {
  const root = record(payload);
  const rows = Array.isArray(payload) ? payload : root?.data ?? root?.transactions;
  if (!Array.isArray(rows)) throw new Error('Invalid controller pump transactions response');
  return rows.map((entry) => {
    const row = record(entry);
    if (!row) throw new Error('Invalid controller pump transaction');
    const volume = number(row.Volume ?? row.volume);
    const amount = number(row.Amount ?? row.amount);
    const price = number(row.Price ?? row.unitPrice);
    const pump = number(row.Pump ?? row.pumpId);
    const dateTime = row.DateTime ?? row.timestamp;
    const transaction = row.Transaction ?? row.pts2TransactionId ?? row.transactionNumber ?? row.id;
    if (volume === undefined || amount === undefined || price === undefined || pump === undefined
      || typeof dateTime !== 'string' || !Number.isFinite(Date.parse(dateTime))
      || (typeof transaction !== 'string' && typeof transaction !== 'number')) {
      throw new Error('Controller pump transaction is missing required fields');
    }
    return {
      DateTime: dateTime,
      Pump: pump,
      FuelGradeName: text(row.FuelGradeName ?? row.fuelType, 'Unknown'),
      Transaction: String(transaction),
      Volume: volume,
      Amount: amount,
      Price: price,
      TotalVolume: number(row.TotalVolume),
    };
  });
}
