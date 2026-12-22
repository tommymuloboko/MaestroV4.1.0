import { useAccess } from '@/features/access/useAccess';
import { useState, useMemo, type ComponentType, type ReactNode } from 'react';
import { Text } from '@mantine/core';
import {
  IconGasStation, IconShoppingCart,
  IconCalculator, IconShieldCheck,
  IconClock, IconUser, IconSearch, IconCircleX, IconTrash,
  IconLock, IconLogout, IconDiscount2,
  IconRefresh, IconAlertTriangle, IconCircleCheck,
  IconSettings, IconBolt, IconArrowLeft,
} from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';
import { paths } from '@/routes/paths';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';
import { TankCard } from '@/features/tanks/components/TankCard';
import { PumpSalesPopup } from '../components/PumpSalesPopup';
import { paymentKey,savePayment,type Method } from '../../reports/paymentData';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { CartPaymentPanel } from '../components/CartPaymentPanel';
import { QuickClearAttendantPopup } from '../components/QuickClearAttendantPopup';
import { useLivePumps } from '@/hooks/useLivePumps';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/keys';
import { getTanks } from '@/features/tanks/api/tanks.api';
import type { Pump } from '@/types/pumps';
import type { CartTransaction, PaymentMethod } from '../types/pumpsales';

// -- Pump data -----------------------------------------------------------------
function pumpDisplay(p:Pump){
  const sale=p.currentTransaction;
  const grades=[...new Set(p.nozzles.map(n=>n.fuelType).filter(Boolean))];
  return {id:p.number,grade:sale?.fuelType||grades.join(' / ')||'-',
    status:p.status.charAt(0).toUpperCase()+p.status.slice(1),
    amount:sale?.amount,litres:sale?.volume,nozzles:p.nozzles.length};
}

const STATUS: Record<string, { fg: string; bg: string; bar: string }> = {
  Fueling:    { fg: '#007a5e', bg: '#e0f5ef', bar: '#00b87a' },
  Idle:       { fg: '#42526e', bg: '#f4f5f7', bar: '#97a0af' },
  Authorized: { fg: '#0052cc', bg: '#deebff', bar: '#2684ff' },
  Calling:   { fg: '#5243aa', bg: '#eae6ff', bar: '#8777d9' },
  Error:    { fg: '#974f0c', bg: '#fffae6', bar: '#f6c142' },
  Offline:    { fg: '#bf2600', bg: '#ffebe6', bar: '#ff5630' },
};

// -- Design tokens -------------------------------------------------------------
const T = {
  bg:     '#f4f5f7',
  card:   '#ffffff',
  border: '#dfe1e6',
  hdr:    '#172b4d',
  txt:    '#253858',
  sub:    '#5e6c84',
  muted:  '#8993a4',
  accent: '#0052cc',
  green:  '#00875a',
  r:      6,
} as const;

// -- Helpers -------------------------------------------------------------------
function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
      <Text size="xs" fw={700} style={{ color: T.sub, textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
        {children}
      </Text>
      <div style={{ flex: 1, height: 1, background: T.border }} />
    </div>
  );
}

interface ActionBtnProps {
  icon: ComponentType<{ size?: number; color?: string }>;
  label: string;
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'accent';
  size?: 'sm' | 'lg';
  onClick?: () => void;
}

const VARIANT_MAP: Record<string, { bg: string; fg: string; border: string; hover: string }> = {
  default: { bg: T.card,    fg: T.txt,     border: T.border,   hover: '#f4f5f7' },
  primary: { bg: T.accent,  fg: '#fff',    border: T.accent,   hover: '#0747a6' },
  success: { bg: '#e3fcef', fg: '#006644', border: '#abf5d1',  hover: '#c3f0d8' },
  warning: { bg: '#fffae6', fg: '#974f0c', border: '#ffe380',  hover: '#fff0b3' },
  danger:  { bg: '#ffebe6', fg: '#bf2600', border: '#ffbdad',  hover: '#ffd5cc' },
  accent:  { bg: '#6554c0', fg: '#fff',    border: '#5243aa',  hover: '#5243aa' },
};

function ActionBtn({ icon: Icon, label, variant = 'default', size = 'sm', onClick }: ActionBtnProps) {
  const v = VARIANT_MAP[variant];
  const isLg = size === 'lg';
  return (
    <button
      onClick={onClick}
      style={{
        background: v.bg, border: `1px solid ${v.border}`, borderRadius: T.r,
        color: v.fg, cursor: 'pointer', width: '100%', height: isLg ? 76 : 58,
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', gap: isLg ? 6 : 4,
        fontSize: isLg ? 12 : 10.5, fontWeight: 700,
        transition: 'background 0.1s, box-shadow 0.1s', padding: '0 4px',
        boxShadow: isLg ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
      }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLElement).style.background = v.hover;
        if (isLg) (e.currentTarget as HTMLElement).style.boxShadow = '0 3px 8px rgba(0,0,0,0.14)';
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLElement).style.background = v.bg;
        if (isLg) (e.currentTarget as HTMLElement).style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
      }}
    >
      <Icon size={isLg ? 22 : 16} color={v.fg} />
      <span style={{ lineHeight: 1.2, textAlign: 'center' }}>{label}</span>
    </button>
  );
}

function PumpCard({ pump, selected, onClick }: { pump: ReturnType<typeof pumpDisplay>; selected: boolean; onClick: () => void }) {
  const s = STATUS[pump.status] ?? STATUS['Idle'];
  const selBg    = '#deebff';
  const normalBg = T.card;
  return (
    <button
      onClick={onClick}
      style={{
        display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer',
        background: selected ? selBg : normalBg,
        border: `1px solid ${selected ? '#4c9aff' : T.border}`,
        borderLeft: `3px solid ${s.bar}`,
        borderRadius: T.r, padding: '10px 12px',
        transition: 'background 0.1s, border-color 0.1s',
      }}
      onMouseEnter={e => { if (!selected) (e.currentTarget as HTMLElement).style.background = T.bg; }}
      onMouseLeave={e => { if (!selected) (e.currentTarget as HTMLElement).style.background = normalBg; }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <IconGasStation size={14} color={s.fg} />
          <span style={{ fontWeight: 700, fontSize: 13, color: T.txt }}>Pump {pump.id}</span>
          <span style={{ fontSize: 11, color: T.sub }}>{pump.grade}</span>
        </div>
        <span style={{
          fontSize: 10, fontWeight: 700, color: s.fg, background: s.bg,
          border: `1px solid ${s.bar}`, padding: '1px 7px', borderRadius: 99,
        }}>
          {pump.status}
        </span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', fontSize: 11, gap: 0 }}>
        <div>
          <div style={{ color: T.muted, marginBottom: 1, fontSize: 10 }}>Amount</div>
          <div style={{ fontWeight: 700, color: T.txt }}>{pump.amount==null?'-':'K '+pump.amount.toFixed(2)}</div>
        </div>
        <div>
          <div style={{ color: T.muted, marginBottom: 1, fontSize: 10 }}>Volume</div>
          <div style={{ fontWeight: 700, color: T.txt }}>{pump.litres==null?'-':pump.litres.toFixed(2)+' L'}</div>
        </div>
        <div>
          <div style={{ color: T.muted, marginBottom: 1, fontSize: 10 }}>Nozzles</div>
          <div style={{ fontWeight: 700, color: T.txt }}>{pump.nozzles}</div>
        </div>
      </div>
    </button>
  );
}

// -- Screen --------------------------------------------------------------------
export function PosTerminalScreen() {
  const {can}=useAccess();
  const { user }                    = useAuth();
  const { stationName: _station }   = useStationConfig();
  const navigate = useNavigate();
  // Return to wherever the POS was opened from; fall back to the dashboard
  // when the POS was the first page loaded.
  const goBack = () => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate(paths.dashboard);
  };

  const pumpQuery=useLivePumps();
  const tankQuery=useQuery({queryKey:queryKeys.tanks.list(),queryFn:getTanks,enabled:can('tanks.levels'),refetchInterval:15000});
  const pumps=(pumpQuery.data??[]).map(pumpDisplay);
  const [selection,setSelectedPump]=useState<number>();
  const selectedPump=pumps.find(p=>p.id===selection)?.id??pumps[0]?.id;
  const [pumpSalesOpen,         setPumpSalesOpen]          = useState(false);
  const [quickClearOpen,        setQuickClearOpen]         = useState(false);
  const [cartItems,             setCartItems]              = useState<CartTransaction[]>([]);
  const [isProcessing,          setIsProcessing]           = useState(false);

  const tankObjs=tankQuery.data??[];
  const cashierName = user?.name ?? 'Cashier';
  const stationName = _station || 'Lusaka Station';
  const timeStr     = new Date().toLocaleTimeString('en-ZM', { hour: '2-digit', minute: '2-digit' });

  const cartSubtotal = useMemo(() => cartItems.reduce((s, i) => s + i.amount, 0), [cartItems]);
  const cartVat      = cartSubtotal * 0.16;
  const cartTotal    = cartSubtotal + cartVat;

  const addTransactions = (transactionIds: string[], description: string, amount: number) => {
    if(selectedPump==null)return;
    setCartItems(prev => [...prev, {
      id:             `cart-${Date.now()}`,
      transactionIds,
      description,
      quantity:       transactionIds.length,
      amount,
      pumpNo:         selectedPump,
      status:         'Added to Cart',
      addedAt:        new Date().toISOString(),
    }]);
  };

  const removeCartItem = (id: string) => setCartItems(prev => prev.filter(i => i.id !== id));

  const handlePaymentComplete = async (method: PaymentMethod, reference?: string, parts: {method:PaymentMethod;amount:number}[]=[],provider?:string) => {
    setIsProcessing(true);
    try {
      await new Promise(r => setTimeout(r, 1200));
      const station=user?.stationId||getStoredStationId();
      if(station && cartTotal>0){
        const names:Record<PaymentMethod,Method|null>={cash:'Cash',card:'Card',account_customer:'Account',mobile_money:'Mobile Money',split_payment:null};
        const allocations=method==='split_payment'?parts:[{method,amount:cartTotal}];
        try{
          savePayment(paymentKey(station,true),{
            ref:'SIM-'+Date.now(),operator:cashierName,date:getLocalDayKey(new Date()),status:'Completed',
            parts:allocations.flatMap(part=>{
              const label=names[part.method];
              return label?[{method:label,amount:Math.round(part.amount*100)/100,
                provider:method==='account_customer'?reference:method==='mobile_money'?provider:undefined}]:[];
            }),
          });
        }catch{alert('Simulated sale completed, but the device report could not be updated.');}
      }
      setCartItems([]);
    } catch {
      alert('Payment failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCancelCart = () => {
    if (confirm('Cancel cart? All transactions will return to Pending.')) setCartItems([]);
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: T.bg, fontFamily: '"Inter", system-ui, sans-serif', overflow: 'hidden' }}>

      {/* HEADER */}
      <div style={{ flexShrink: 0, height: 50, background: T.hdr, borderBottom: `3px solid ${T.accent}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            onClick={goBack}
            title="Back to Maestro Station"
            style={{
              display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer',
              background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.25)',
              borderRadius: 6, padding: '5px 12px 5px 8px', marginRight: 6,
              fontSize: 12, fontWeight: 600, color: '#fff',
            }}
          >
            <IconArrowLeft size={16} />
            Back
          </button>
          <IconGasStation size={20} color="#fff" />
          <span style={{ fontWeight: 700, fontSize: 14, color: '#fff' }}>Maestro Fuel POS</span>
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginLeft: 4 }}>{stationName}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)' }}>Shift A &nbsp;·&nbsp; {timeStr}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, border: '1px solid rgba(87,217,163,0.35)', background: 'rgba(87,217,163,0.08)', borderRadius: 4, padding: '3px 9px' }}>
            <IconCircleCheck size={12} color="#57d9a3" />
            <span style={{ fontSize: 11, fontWeight: 600, color: '#57d9a3' }}>Online</span>
          </div>
          <div style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.15)' }} />
          <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.85)' }}>{cashierName}</span>
        </div>
      </div>

      {/* MAIN GRID */}
      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '1fr 400px', gap: 14, padding: 14 }}>

        {/* LEFT */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto', minWidth: 0 }}>

          {/* Pump Island */}
          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: T.r, padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <Text fw={700} size="sm" style={{ color: T.txt }}>Pump Island · PTS-2 {pumpQuery.data && "("+pumps.length+")"}</Text>
                <Text size="xs" style={{ color: T.sub }}>{pumpQuery.isLoading?'Loading pumps…':pumpQuery.isError?'Could not refresh pumps':pumps.length?'Click a pump to open attendant sales':'No pumps configured'}</Text>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {/* QUICK CLEAR ATTENDANT BUTTON */}
                <button
                  disabled={selectedPump==null}
                  onClick={() => setQuickClearOpen(true)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer',
                    background: '#6554c0', border: '1px solid #5243aa', borderRadius: T.r,
                    padding: '6px 14px', fontSize: 12, fontWeight: 700, color: '#fff',
                    boxShadow: '0 2px 6px rgba(101,84,192,0.35)',
                    transition: 'background 0.15s, box-shadow 0.15s',
                  }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = '#5243aa'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = '#6554c0'; }}
                >
                  <IconBolt size={14} color="#fff" />
                  Quick Clear Attendant
                </button>
                <button
                  onClick={()=>{void pumpQuery.refetch();if(can('tanks.levels'))void tankQuery.refetch();}}
                  style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', background: T.card, border: `1px solid ${T.border}`, borderRadius: T.r, padding: '5px 12px', fontSize: 12, fontWeight: 600, color: T.sub }}
                >
                  <IconRefresh size={13} />
                  Refresh
                </button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
              {pumps.map(p => (
                <PumpCard
                  key={p.id}
                  pump={p}
                  selected={p.id === selectedPump}
                  onClick={() => { setSelectedPump(p.id); setPumpSalesOpen(true); }}
                />
              ))}
            </div>
          </div>

          {/* Tanks + Manager Functions */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 12, alignItems: 'start' }}>
            {can('tanks.levels')&&<div>
              <SectionHeading>Tank Levels · PTS-2 {tankQuery.data && '('+tankObjs.length+')'}</SectionHeading>
              {tankQuery.isError?<Text>Could not refresh tanks</Text>:tankQuery.isLoading?<Text>Loading tanks…</Text>:!tankObjs.length&&<Text>No tanks configured</Text>}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 6 }}>
                {tankObjs.map(t => (
                  <div key={t.id} style={{ zoom: 0.76 }}>
                    <TankCard tank={t} showDetailsButton={false} showTrend={false} />
                  </div>
                ))}
              </div>
            </div>}

            <div style={{ marginTop: 28, background: T.card, border: `1px solid ${T.border}`, borderRadius: T.r, padding: '12px 14px' }}>
              <SectionHeading>POS &amp; Manager Functions</SectionHeading>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {can('pos.void')&&<ActionBtn icon={IconCircleX}       label="Void"        variant="danger"   size="lg" />}
                <ActionBtn icon={IconTrash}         label="Cancel"      variant="danger"   size="lg" />
                <ActionBtn icon={IconCalculator}    label="Calculator"                     size="lg" />
                {can('pos.discount')&&<ActionBtn icon={IconDiscount2}     label="Discount"                       size="lg" />}
                <ActionBtn icon={IconSearch}        label="Price Check"                    size="lg" />
                {can('supervisor.approve')&&<ActionBtn icon={IconShieldCheck}   label="Manager"     variant="warning"  size="lg" />}
                <ActionBtn icon={IconClock}         label="Clock In"                       size="lg" />
                {can('shifts.close')&&<ActionBtn icon={IconLogout}        label="Shift End"   variant="primary"  size="lg" />}
                <ActionBtn icon={IconLock}          label="No Sale"                        size="lg" />
                <ActionBtn icon={IconAlertTriangle} label="SafeDrop"    variant="warning"  size="lg" />
                {can('accounts.view')&&<ActionBtn icon={IconUser}          label="Accounts"                       size="lg" />}
                {can('settings.stations')&&<ActionBtn icon={IconSettings}      label="Settings"                       size="lg" />}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT - checkout */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: T.r, padding: '11px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <IconShoppingCart size={15} color={T.accent} />
              <Text fw={700} size="sm" style={{ color: T.txt }}>Current Transaction</Text>
            </div>
            <span style={{ fontSize: 11, fontWeight: 700, color: T.accent, background: '#deebff', border: '1px solid #4c9aff', padding: '2px 10px', borderRadius: 99 }}>
              {selectedPump==null?'No pump selected':'Pump '+selectedPump}
            </span>
          </div>

          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: T.r, padding: 14, flex: 1, minHeight: 0 }}>
            <CartPaymentPanel key={cartItems.length ? "active" : "empty"}
              items={cartItems}
              subtotal={cartSubtotal}
              vat={cartVat}
              total={cartTotal}
              onPaymentComplete={handlePaymentComplete}
              onCancelCart={handleCancelCart}
              onRemoveItem={removeCartItem}
              isProcessing={isProcessing}
            />
          </div>
        </div>
      </div>

      {/* Pump Sales popup */}
      {selectedPump!=null && selection===selectedPump && <PumpSalesPopup
        pumpId={selectedPump}
        opened={pumpSalesOpen}
        onClose={() => setPumpSalesOpen(false)}
        onAddSelected={(ids, desc) => { addTransactions(ids, desc, 0); setPumpSalesOpen(false); }}
        onAddAttendantSales={(ids, name) => { addTransactions(ids, `${name}'s Sales - Pump ${selectedPump}`, 0); setPumpSalesOpen(false); }}
        onAddAllSales={ids => { addTransactions(ids, `All Sales - Pump ${selectedPump}`, 0); setPumpSalesOpen(false); }}
      />}

      {/* Quick Clear Attendant popup */}
      <QuickClearAttendantPopup
        opened={quickClearOpen}
        onClose={() => setQuickClearOpen(false)}
        onAddToCart={(ids: string[], description: string, amount: number) => {
          addTransactions(ids, description, amount);
          setQuickClearOpen(false);
        }}
      />
    </div>
  );
}
