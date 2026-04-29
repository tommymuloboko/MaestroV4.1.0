# Enhanced Debtor Transactions Integration

This integration adds detailed debtor fuel transaction tracking to the Maestro-Lite frontend, connecting to the new `/api/debtor-transactions` endpoints.

## 🆕 New Features Added

### 1. **Enhanced Cashup Workflow**
Component: `EnhancedCashupModal`
- Select specific PTS transactions for each debtor during cashup
- Automatic balance updates for debtor accounts
- Prevents duplicate transaction assignment
- Real-time variance calculation

### 2. **Detailed Transaction History**
Component: `DebtorTransactionsList`
- View all debtor fuel transactions with filtering
- Search by debtor, driver, vehicle, or PTS transaction ID
- Date range filtering
- Transaction management (view details, delete)

### 3. **New API Hooks**
All powered by React Query for caching and real-time updates:

```typescript
// Fetch debtor fuel transactions
const { data: transactions } = useDebtorFuelTransactions({
  shift_id: 'uuid',
  debtor_id: 'uuid', 
  start_date: '2024-01-01',
  end_date: '2024-12-31'
});

// Get available PTS transactions for assignment
const { data: availablePts } = useAvailablePtsTransactions(shiftId, pumpId);

// Submit enhanced cashup with debtor transactions
const submitCashup = useSubmitEnhancedCashup();
await submitCashup.mutateAsync({ shiftId, data: cashupData });
```

## 📊 New TypeScript Types

```typescript
interface DebtorFuelTransaction {
  id: string;
  shift_id: string;
  debtor_id: string;
  pts_transaction_id: string;
  driver_name: string;
  vehicle_id: string | null;
  pump_id: number;
  amount: number;
  volume: number;
  fuel_grade: string;
  price_per_litre: number;
  transaction_time: string;
  // ... plus joined fields from API
}

interface EnhancedCashupRequest {
  pump_id: number;
  attendant_id?: string;
  declared_card?: number;
  declared_mobile?: number;
  declared_cash?: number;
  debtor_transactions: EnhancedCashupDebtorTransaction[];
}
```

## 🛠 Integration Examples

### Using Enhanced Cashup in Shift Management

```tsx
import { EnhancedCashupModal } from '@/features/debtors/components';

function ShiftCashupScreen({ shiftId }: { shiftId: string }) {
  const [showEnhancedCashup, setShowEnhancedCashup] = useState(false);
  const [selectedPump, setSelectedPump] = useState<number | null>(null);

  return (
    <div>
      <Button onClick={() => {
        setSelectedPump(1);
        setShowEnhancedCashup(true);
      }}>
        Enhanced Cashup - Pump 1
      </Button>

      <EnhancedCashupModal
        opened={showEnhancedCashup}
        onClose={() => setShowEnhancedCashup(false)}
        shiftId={shiftId}
        pumpId={selectedPump!}
        pumpName={`Pump ${selectedPump}`}
        attendantId="attendant-uuid"
      />
    </div>
  );
}
```

### Adding Transaction History to Debtor Profile

```tsx
import { DebtorTransactionsList } from '@/features/debtors/components';

function DebtorProfileScreen({ debtorId }: { debtorId: string }) {
  return (
    <div>
      <h2>Debtor Profile</h2>
      
      {/* Existing debtor info tabs */}
      <Tabs>
        <Tabs.Tab value="general">General Info</Tabs.Tab>
        <Tabs.Tab value="vehicles">Vehicles</Tabs.Tab>
        <Tabs.Tab value="fuel-transactions">Fuel Transactions</Tabs.Tab>
      </Tabs>
      
      <Tabs.Panel value="fuel-transactions">
        <DebtorTransactionsList 
          debtorId={debtorId} 
          limit={25} 
        />
      </Tabs.Panel>
    </div>
  );
}
```

### Shift Summary with Debtor Breakdown

```tsx
import { useShiftDebtorSummary } from '@/features/debtors/api/debtors.hooks';

function ShiftSummary({ shiftId }: { shiftId: string }) {
  const { data: summary } = useShiftDebtorSummary(shiftId);

  return (
    <Card>
      <Text fw={600}>Shift Debtor Summary</Text>
      
      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Debtor</Table.Th>
            <Table.Th>Transactions</Table.Th>
            <Table.Th>Volume</Table.Th>
            <Table.Th>Amount</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {summary?.debtor_summary.map(debtor => (
            <Table.Tr key={debtor.debtor_id}>
              <Table.Td>{debtor.customer_name}</Table.Td>
              <Table.Td>{debtor.transaction_count}</Table.Td>
              <Table.Td>{debtor.total_volume.toFixed(1)}L</Table.Td>
              <Table.Td>R{debtor.total_amount.toFixed(2)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      
      <Group justify="space-between" mt="md">
        <Text>Total Credit Sales:</Text>
        <Text fw={600}>R{summary?.totals.total_amount.toFixed(2)}</Text>
      </Group>
    </Card>
  );
}
```

## 🔧 Backend Requirements

Ensure your backend server is running with the new endpoints:

1. **Start the backend server:**
   ```bash
   cd /path/to/MAESTRO-LITE
   npm start
   ```

2. **Verify endpoints are available:**
   - `GET /api/debtor-transactions` - List transactions
   - `POST /api/debtor-transactions` - Create transaction  
   - `GET /api/debtor-transactions/available-pts/:shiftId` - Available PTS transactions
   - `POST /api/shifts/:id/enhanced-cashup` - Enhanced cashup workflow

## ⚙️ Environment Configuration

The frontend is already configured in `.env`:

```bash
VITE_API_URL=http://localhost:3000/api
VITE_WS_URL=ws://localhost:3000/ws
VITE_STATION_ID=station-001
```

## 🚀 Testing the Integration

1. **Start both servers:**
   ```bash
   # Backend (Port 3000)
   cd /path/to/MAESTRO-LITE
   npm start

   # Frontend (Port 5173)  
   cd /path/to/frontend/Maestro-Lite
   npm run dev
   ```

2. **Test the workflow:**
   - Open an attendant shift
   - Add some PTS sales transactions  
   - Use the Enhanced Cashup modal
   - Select PTS transactions for debtor accounts
   - Submit cashup and verify balance updates

3. **View transaction history:**
   - Navigate to debtor management
   - View the new "Fuel Transactions" tab
   - Filter and search transactions

## 🎯 Next Steps

The integration is complete and ready to use! The components are designed to be:

- **Responsive** - Works on desktop and tablets
- **Accessible** - Proper ARIA labels and keyboard navigation
- **Real-time** - React Query handles caching and updates  
- **Type-safe** - Full TypeScript integration
- **User-friendly** - Intuitive Mantine UI components

You can now integrate these components into your existing screens and workflows as needed.

## 📞 Support

If you need help integrating or customizing these components, the code includes:
- Comprehensive TypeScript types
- JSDoc documentation  
- Error handling with user-friendly messages
- Loading states and validation
- Responsive design patterns