import {
  Badge,
  Button,
  Card,
  Container,
  Grid,
  Group,
  Paper,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { IconArrowLeft, IconGasStation } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { paths } from '@/routes/paths';

const metrics = [
  { label: "Today's sample sales", value: 'K 4,820.00' },
  { label: 'Sample transactions', value: '128' },
  { label: 'Pumps in sample', value: '6' },
  { label: 'Open sample shifts', value: '2' },
];

const samplePumps = [
  { pump: 'Pump 1', product: 'Unleaded', status: 'Sample data' },
  { pump: 'Pump 2', product: 'Diesel', status: 'Sample data' },
  { pump: 'Pump 3', product: 'Unleaded', status: 'Sample data' },
];

export default function DemoModeScreen() {
  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        <Paper withBorder radius="md" p="lg">
          <Group justify="space-between" align="flex-start">
            <Group align="flex-start" wrap="nowrap">
              <IconGasStation size={32} color="#f97316" />
              <div>
                <Title order={2}>Maestro Lite demo</Title>
                <Text c="dimmed" mt={4}>Station overview preview</Text>
              </div>
            </Group>
            <Badge color="orange" variant="light" size="lg">LOCAL MOCK DATA</Badge>
          </Group>
          <Text mt="md" role="note">
            This is an offline preview. All values are fictional examples; this page does not connect to a station,
            account, or backend and cannot perform transactions or changes.
          </Text>
        </Paper>

        <Grid>
          {metrics.map((metric) => (
            <Grid.Col key={metric.label} span={{ base: 12, sm: 6, lg: 3 }}>
              <Card withBorder radius="md" padding="lg">
                <Text size="sm" c="dimmed">{metric.label}</Text>
                <Title order={3} mt="xs">{metric.value}</Title>
              </Card>
            </Grid.Col>
          ))}
        </Grid>

        <Paper withBorder radius="md" p="lg">
          <Title order={3} mb="md">Example pumps</Title>
          <Table striped highlightOnHover={false}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Pump</Table.Th>
                <Table.Th>Product</Table.Th>
                <Table.Th>Data status</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {samplePumps.map((pump) => (
                <Table.Tr key={pump.pump}>
                  <Table.Td>{pump.pump}</Table.Td>
                  <Table.Td>{pump.product}</Table.Td>
                  <Table.Td><Badge color="gray" variant="light">{pump.status}</Badge></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Paper>

        <Group justify="flex-end">
          <Button component={Link} to={paths.login} variant="light" leftSection={<IconArrowLeft size={16} />}>
            Back to sign in
          </Button>
        </Group>
      </Stack>
    </Container>
  );
}
