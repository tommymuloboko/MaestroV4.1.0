import { useAccess } from '@/features/access/useAccess';
import { assertOpenDay } from '@/features/dayEnd/lock';
import { useState } from 'react';
import { Alert, Button, Group, NumberInput, Paper, Select, Stack, Table, Text, TextInput } from '@mantine/core';
import { IconAlertTriangle, IconPlus } from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';

import { useAuth } from '@/hooks/useAuth';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { expenseKey,readExpenses } from '../expenses';

export function ExpensesScreen(){
  const {user}=useAuth();
  const station=user?.stationId||getStoredStationId();
  return station?<Expenses key={station} station={station}/>:<Alert>Select a station.</Alert>;
}

function Expenses({station}:{station:string}){
  const {can}=useAccess();
  const [expenses,setExpenses]=useState(()=>{try{return readExpenses(station);}catch{return null;}});
  const [error,setError]=useState('');
  const today=getLocalDayKey(new Date());
  const [date,setDate]=useState(today);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Operations');
  const [amount, setAmount] = useState<number | string>('');

  const addExpense = () => {
    if (!description.trim() || amount === '' || Number(amount) <= 0) return;
    if(!date||date>today||!Number.isFinite(Number(amount)))return;
    try{
    assertOpenDay(station,date);
    const next=[{
      reference: `EXP-${Date.now()}`,
      description: description.trim(),
      category,
      amount: Number(amount),
      date,
    }, ...readExpenses(station)];
    localStorage.setItem(expenseKey(station),JSON.stringify(next));
    setExpenses(next);
    setError('');
    }catch(e){setError(e instanceof Error?e.message:'Could not save this expense on this device.');return;}
    setDescription('');
    setAmount('');
  };

  if(!expenses)return <Alert color="red">Unable to read saved expenses.</Alert>;
  return (
    <Screen title="Accounts - Expenses">
      <Stack gap="md">
        <Alert icon={<IconAlertTriangle size={18} />} color="blue" title="Station expenses">
          Saved on this device and included in the Expense Report.
        </Alert>
        {error&&<Alert color="red">{error}</Alert>}
        <Paper withBorder p="md" radius="md">
          <Text fw={600} mb="sm">Record an expense</Text>
          <Group align="end" grow wrap="wrap">
            <TextInput label="Description" placeholder="e.g. Generator service" value={description} onChange={(event) => setDescription(event.currentTarget.value)} />
            <Select label="Category" data={['Operations', 'Maintenance', 'Utilities', 'Supplies', 'Other']} value={category} onChange={(value) => setCategory(value ?? 'Operations')} />
            <TextInput type="date" label="Date" max={today} value={date} onChange={event=>setDate(event.currentTarget.value)}/>
            <NumberInput label="Amount (ZMW)" decimalScale={2} min={0} value={amount} onChange={setAmount} />
            <Button leftSection={<IconPlus size={16} />} disabled={!can('accounts.post')} onClick={addExpense}>Add expense</Button>
          </Group>
        </Paper>
        <Paper withBorder p="sm" radius="md">
          <Table.ScrollContainer minWidth={560}>
            <Table striped highlightOnHover>
              <Table.Thead>
                <Table.Tr><Table.Th>Reference</Table.Th><Table.Th>Description</Table.Th><Table.Th>Category</Table.Th><Table.Th ta="right">Amount</Table.Th><Table.Th>Date</Table.Th></Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {expenses.map((expense) => (
                  <Table.Tr key={expense.reference}>
                    <Table.Td>{expense.reference}</Table.Td>
                    <Table.Td fw={600}>{expense.description}</Table.Td>
                    <Table.Td>{expense.category}</Table.Td>
                    <Table.Td ta="right">K {expense.amount.toLocaleString('en-ZM', { minimumFractionDigits: 2 })}</Table.Td>
                    <Table.Td>{expense.date}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Paper>
      </Stack>
    </Screen>
  );
}
