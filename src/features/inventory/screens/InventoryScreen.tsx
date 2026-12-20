import { assertOpenDay } from '@/features/dayEnd/lock';
import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Group,
  Modal,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
} from '@mantine/core';
import { IconAlertTriangle, IconPlus, IconTransfer, IconPackage } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';

import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { getStoredStationId } from '@/lib/storage/secureStore';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { availableUnits,directions,incoming,inventoryKey,moveInventory,readInventory,type Entry,type Inventory,type Movement,type Product } from '../inventoryData';

const initialProducts: Product[] = [
  { sku: 'SHOP-001', name: 'Engine Oil 1L', category: 'Lubricants', supplier: 'Zed Petroleum Supplies', stock: 24, reorderAt: 10 },
  { sku: 'SHOP-002', name: 'Coolant 1L', category: 'Automotive', supplier: 'Central Auto Parts', stock: 8, reorderAt: 12 },
  { sku: 'SHOP-003', name: 'Bottled Water 500ml', category: 'Convenience', supplier: 'Freshway Distributors', stock: 96, reorderAt: 24 },
];

const demoSuppliers = [
  { name: 'Zed Petroleum Supplies', contact: 'L. Phiri', phone: '+260 211 555 014', products: 1 },
  { name: 'Central Auto Parts', contact: 'M. Banda', phone: '+260 211 555 027', products: 1 },
  { name: 'Freshway Distributors', contact: 'R. Tembo', phone: '+260 211 555 039', products: 1 },
];

const initialMovements: Movement[] = [
  { id: 'MOV-1048', sku: 'SHOP-003', product: 'Bottled Water 500ml', direction: 'Stock in', quantity: 48, reference: 'GRN-2081', date: 'Today, 09:14' },
  { id: 'MOV-1047', sku: 'SHOP-001', product: 'Engine Oil 1L', direction: 'Stock out', quantity: 2, reference: 'POS-8834', date: 'Today, 08:42' },
];

const emptyEntry:Entry={sku:'',direction:'Stock in',quantity:0,reference:'',price:'',unitCost:'',expiry:''};
export function InventoryScreen(){
  const {user}=useAuth();
  const station=user?.stationId||getStoredStationId();
  const [demo,setDemo]=useState(false);
  if(!station)return <Alert>Select a station to view inventory.</Alert>;
  return <InventoryEditor station={station} key={station+String(demo)} storageKey={inventoryKey(station)} demo={demo} toggle={()=>setDemo(!demo)}/>;
}

function InventoryEditor({station,storageKey,demo,toggle}:{station:string;storageKey:string;demo:boolean;toggle:()=>void}){
  const [inventory,setInventory]=useState<Inventory|null>(()=>{
    if(demo)return {products:initialProducts,movements:initialMovements,batches:initialProducts.map(p=>({
      sku:p.sku,quantity:p.stock,expiry:'',reference:'Demo',received:'',unitCost:null,
    }))};
    try{return readInventory(storageKey);}catch{return null;}
  });
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [productForm, setProductForm] = useState({ sku: '', name: '', category: '', supplier: '', reorderAt: 0 });
  const [movementForm,setMovementForm]=useState<Entry>(emptyEntry);
  if(!inventory)return <Alert color="red">Inventory records could not be read on this device.</Alert>;
  const {products,movements}=inventory;
  const suppliers=demo?demoSuppliers:[...new Set(products.map(p=>p.supplier))].map(name=>({
    name,contact:'—',phone:'—',products:products.filter(p=>p.supplier===name).length,
  }));
  const commit=(next:Inventory)=>{
    try{
      if(!demo){
        if(JSON.stringify(readInventory(storageKey))!==JSON.stringify(inventory))throw new Error('Inventory changed in another window. Reload before saving.');
        localStorage.setItem(storageKey,JSON.stringify(next));
      }
      setInventory(next);
      return true;
    }catch(error){
      notifications.show({color:'red',message:error instanceof Error?error.message:'Unable to save inventory.'});
      return false;
    }
  };

  const available=(product:Product)=>availableUnits(inventory,product,getLocalDayKey(new Date()));
  const lowStock = products.filter((product) => available(product) <= product.reorderAt).length;
  const formatCount = (value: number) => value.toLocaleString('en-US');

  const addProduct = () => {
    if (!productForm.sku.trim() || !productForm.name.trim()) {
      notifications.show({ color: 'orange', title: 'Required fields', message: 'Enter a SKU and product name.' });
      return;
    }
    if (products.some((product) => product.sku.toLowerCase() === productForm.sku.trim().toLowerCase())) {
      notifications.show({ color: 'red', title: 'SKU already exists', message: 'Choose a unique SKU.' });
      return;
    }
    if(!commit({...inventory,products:[...products,{
      sku: productForm.sku.trim(),
      name: productForm.name.trim(),
      category: productForm.category.trim() || 'Uncategorized',
      supplier: productForm.supplier.trim() || '—',
      stock: 0,
      reorderAt: productForm.reorderAt,
    }]}))return;
    setProductForm({ sku: '', name: '', category: '', supplier: '', reorderAt: 0 });
    setProductModalOpen(false);
  };

  const recordMovement = () => {
    try{
      if(!demo)assertOpenDay(station,new Date(Date.now()+7200000).toISOString());
      const next=moveInventory(inventory,movementForm,new Date().toISOString(),'MOV-'+Date.now());
      if(!commit(next))return;
      setMovementForm(emptyEntry);
      setMovementModalOpen(false);
    }catch(error){
      notifications.show({color:'orange',message:error instanceof Error?error.message:'Check movement details.'});
    }
  };

  return (
    <Screen
      title="Inventory"
      actions={
        <Group gap="xs">
          <Button variant="light" leftSection={<IconTransfer size={16} />} onClick={() => setMovementModalOpen(true)}>
            Record movement
          </Button>
          <Button leftSection={<IconPlus size={16} />} onClick={() => setProductModalOpen(true)}>
            Add product
          </Button>
        </Group>
      }
    >
      <Stack gap="md">
        <Alert icon={<IconAlertTriangle size={18}/>} color={demo?'yellow':'blue'} title={demo?'Sample inventory':'Station inventory · this device'}>
          {demo?'Sample data is excluded from reports and resets when you leave.':'Record receipts and sales here to update shop reports. Data is saved locally.'}
          <Group mt="xs">
            <Button variant="light" size="xs" onClick={toggle}>{demo?'Return to station inventory':'Preview sample data'}</Button>
            <Link to="/reports?library=shop">Shop &amp; Inventory Reports</Link>
          </Group>
        </Alert>

        <SimpleGrid cols={{ base: 1, sm: 3 }}>
          <Paper withBorder p="md" radius="md">
            <Text size="xs" c="dimmed" tt="uppercase" fw={600}>Products</Text>
            <Text size="xl" fw={700}>{formatCount(products.length)}</Text>
          </Paper>
          <Paper withBorder p="md" radius="md">
            <Text size="xs" c="dimmed" tt="uppercase" fw={600}>Low-stock items</Text>
            <Text size="xl" fw={700} c={lowStock ? 'orange' : undefined}>{formatCount(lowStock)}</Text>
          </Paper>
          <Paper withBorder p="md" radius="md">
            <Text size="xs" c="dimmed" tt="uppercase" fw={600}>Movements today</Text>
            <Text size="xl" fw={700}>{formatCount(movements.filter(m=>m.date.startsWith('Today')||getLocalDayKey(new Date(m.date))===getLocalDayKey(new Date())).length)}</Text>
          </Paper>
        </SimpleGrid>

        <Tabs defaultValue="products">
          <Tabs.List>
            <Tabs.Tab value="products" leftSection={<IconPackage size={15} />}>Products</Tabs.Tab>
            <Tabs.Tab value="movements" leftSection={<IconTransfer size={15} />}>Stock movements</Tabs.Tab>
            <Tabs.Tab value="suppliers">Suppliers</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="products" pt="md">
            <Paper withBorder radius="md" p="sm">
              <Table.ScrollContainer minWidth={720}>
                <Table striped highlightOnHover>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>SKU</Table.Th><Table.Th>Product</Table.Th><Table.Th>Category</Table.Th>
                      <Table.Th>Supplier</Table.Th><Table.Th ta="right">On hand</Table.Th><Table.Th ta="right">Available</Table.Th><Table.Th>Status</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {products.map((product) => (
                      <Table.Tr key={product.sku}>
                        <Table.Td>{product.sku}</Table.Td>
                        <Table.Td fw={600}>{product.name}</Table.Td>
                        <Table.Td>{product.category}</Table.Td>
                        <Table.Td>{product.supplier}</Table.Td>
                        <Table.Td ta="right">{formatCount(product.stock)}</Table.Td>
                        <Table.Td ta="right">{formatCount(available(product))}</Table.Td>
                        <Table.Td>
                          <Badge color={available(product) <= product.reorderAt ? 'orange' : 'green'} variant="light">
                            {available(product) <= product.reorderAt ? 'Reorder' : 'In stock'}
                          </Badge>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </Paper>
          </Tabs.Panel>

          <Tabs.Panel value="movements" pt="md">
            <Paper withBorder radius="md" p="sm">
              <Table.ScrollContainer minWidth={660}>
                <Table striped highlightOnHover>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Reference</Table.Th><Table.Th>Product</Table.Th><Table.Th>Movement</Table.Th>
                      <Table.Th ta="right">Quantity</Table.Th><Table.Th>Date</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {movements.map((movement) => (
                      <Table.Tr key={movement.id}>
                        <Table.Td>{movement.reference}</Table.Td>
                        <Table.Td>{movement.product}</Table.Td>
                        <Table.Td>
                          <Badge color={movement.direction === 'Stock in' ? 'green' : 'orange'} variant="light">
                            {movement.direction}
                          </Badge>
                        </Table.Td>
                        <Table.Td ta="right">{formatCount(movement.quantity)}</Table.Td>
                        <Table.Td>{movement.date.startsWith('Today')?movement.date:new Date(movement.date).toLocaleString('en-GB')}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </Paper>
          </Tabs.Panel>

          <Tabs.Panel value="suppliers" pt="md">
            <Paper withBorder radius="md" p="sm">
              <Table.ScrollContainer minWidth={560}>
                <Table striped highlightOnHover>
                  <Table.Thead>
                    <Table.Tr><Table.Th>Supplier</Table.Th><Table.Th>Contact</Table.Th><Table.Th>Phone</Table.Th><Table.Th ta="right">Products</Table.Th></Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {suppliers.map((supplier) => (
                      <Table.Tr key={supplier.name}>
                        <Table.Td fw={600}>{supplier.name}</Table.Td>
                        <Table.Td>{supplier.contact}</Table.Td>
                        <Table.Td>{supplier.phone}</Table.Td>
                        <Table.Td ta="right">{supplier.products}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </Paper>
          </Tabs.Panel>
        </Tabs>
      </Stack>

      <Modal opened={productModalOpen} onClose={() => setProductModalOpen(false)} title="Add product" centered>
        <Stack>
          <TextInput label="SKU" required value={productForm.sku} onChange={(event) => setProductForm(({ ...productForm, sku: event.currentTarget.value }))} />
          <TextInput label="Product name" required value={productForm.name} onChange={(event) => setProductForm(({ ...productForm, name: event.currentTarget.value }))} />
          <TextInput label="Category" value={productForm.category} onChange={(event) => setProductForm(({ ...productForm, category: event.currentTarget.value }))} />
          <TextInput label="Supplier" value={productForm.supplier} onChange={(event) => setProductForm(({ ...productForm, supplier: event.currentTarget.value }))} />
          <NumberInput label="Reorder point" min={0} value={productForm.reorderAt} onChange={(value) => setProductForm((current) => ({ ...current, reorderAt: typeof value === 'number' ? value : 0 }))} />
          <Button onClick={addProduct}>Add product</Button>
        </Stack>
      </Modal>

      <Modal opened={movementModalOpen} onClose={() => setMovementModalOpen(false)} title="Record stock movement" centered>
        <Stack>
          <Select
            label="Product"
            placeholder="Select product"
            data={products.map((product) => ({ value: product.sku, label: `${product.name} (${product.sku})` }))}
            value={movementForm.sku || null}
            onChange={(sku) => setMovementForm((current) => ({ ...current, sku: sku ?? '' }))}
          />
          <Select
            label="Movement type"
            data={[...directions]}
            value={movementForm.direction}
            onChange={(value) => setMovementForm((current) => ({ ...current, direction: (value??'Stock in') as Movement['direction'] }))}
          />
          {incoming(movementForm.direction)&&<>
            <NumberInput label="Unit cost (ZMW)" description="Needed for gross profit" min={0} decimalScale={2} value={movementForm.unitCost} onChange={v=>setMovementForm({...movementForm,unitCost:typeof v==='number'?v:''})}/>
            <TextInput label="Batch expiry (optional)" type="date" value={movementForm.expiry} onChange={e=>setMovementForm({...movementForm,expiry:e.target.value})}/>
          </>}
          {movementForm.direction==='Sale'&&<NumberInput label="Unit selling price (ZMW)" required min={0} decimalScale={2} value={movementForm.price} onChange={v=>setMovementForm({...movementForm,price:typeof v==='number'?v:''})}/>}
          {movementForm.direction==='Stocktake'&&<Text size="sm">Records the count without changing stock. Use a separate adjustment to correct inventory.</Text>}
          <NumberInput label={movementForm.direction==='Stocktake'?'Physical count':'Quantity'} allowDecimal={false} min={movementForm.direction==='Stocktake'?0:1} value={movementForm.quantity} onChange={(value) => setMovementForm((current) => ({ ...current, quantity: typeof value === 'number' ? value : 0 }))} />
          {movementForm.direction==='Sale' && <Text size="xs">Sales use the earliest expiry first, excluding expired units. Use the same receipt reference for products sold together.</Text>}
          <TextInput label="Reference" placeholder="e.g. GRN or POS reference" value={movementForm.reference} onChange={(event) => setMovementForm(({ ...movementForm, reference: event.currentTarget.value }))} />
          <Button onClick={recordMovement}>Save movement</Button>
        </Stack>
      </Modal>
    </Screen>
  );
}
