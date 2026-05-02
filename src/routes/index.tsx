import { createHashRouter, Navigate } from 'react-router-dom';
import { paths } from './paths';
import { RequireAuth } from './guards/RequireAuth';
import { RouteErrorElement } from '@/components/common/RouteErrorElement';
import LoginScreen from '@/features/auth/screens/LoginScreen';
import DashboardScreen from '@/features/dashboard/screens/DashboardScreen';
import AppShellLayout from '@/layouts/AppShellLayout';
import { MonitoringScreen } from '@/features/monitoring/screens/MonitoringScreen';
import { MonitoringOverview } from '@/features/monitoring/components/MonitoringOverview';
import { StationShiftsScreen } from '@/features/shifts/screens/StationShiftsScreen';
import { StationShiftDetailsScreen } from '@/features/shifts/screens/StationShiftDetailsScreen';
import { PumpsScreen } from '@/features/pumps/screens/PumpsScreen';
import { PumpTransactionsScreen } from '@/features/pumps/screens/PumpTransactionsScreen';
import { TanksScreen } from '@/features/tanks/screens/TanksScreen';
import { TankDetailsScreen } from '@/features/tanks/screens/TankDetailsScreen';
import { FuelPricesScreen } from '@/features/forecourt/screens/FuelPricesScreen';
import { SetFuelPricesScreen } from '@/features/forecourt/screens/SetFuelPricesScreen';
import { PriceSchedulerScreen } from '@/features/forecourt/screens/PriceSchedulerScreen';
import { UnitMasterScreen } from '@/features/forecourt/screens/UnitMasterScreen';
import { AttendantsScreen } from '@/features/attendants/screens/AttendantsScreen';
import { DebtorsScreen } from '@/features/debtors/screens/DebtorsScreen';
import { ReportsScreen } from '@/features/reports/screens/ReportsScreen';
import { SecurityScreen } from '@/features/security/screens/SecurityScreen';
import { GeneralMaestroReportScreen } from '@/features/reports/screens/GeneralMaestroReportScreen';
import { SettingsScreen } from '@/features/settings/screens/SettingsScreen';
import { RfidTagsScreen } from '@/features/rfidTags/screens/RfidTagsScreen';
import { RfidTransactionsScreen } from '@/features/rfidTags/screens/RfidTransactionsScreen';
import { AdvancedShiftScreen } from '@/features/advancedShift/screens/AdvancedShiftScreen';
import { AdvancedShiftDetailsScreen } from '@/features/advancedShift/screens/AdvancedShiftDetailsScreen';
import { BankingScreen } from '@/features/banking/screens/BankingScreen';
import { TagEnrollmentScreen } from '@/features/enrollment/screens/TagEnrollmentScreen';
import { ShiftCashupScreen } from '@/features/shifts/screens/ShiftCashupScreen';
import { XReadReportScreen } from '@/features/shifts/screens/XReadReportScreen';
import { DayEndReportScreen } from '@/features/shifts/screens/DayEndReportScreen';

export const router = createHashRouter([
  {
    path: paths.root,
    element: <Navigate to={paths.dashboard} replace />,
    errorElement: <RouteErrorElement />,
  },
  {
    path: paths.login,
    element: <LoginScreen />,
    errorElement: <RouteErrorElement />,
  },
  {
    element: <RequireAuth />,
    errorElement: <RouteErrorElement />,
    children: [
      {
        element: <AppShellLayout />,
        errorElement: <RouteErrorElement />,
        children: [
          {
            path: paths.dashboard,
            element: <DashboardScreen />,
          },
          {
            path: 'monitoring',
            children: [
              {
                element: <MonitoringScreen />,
                children: [
                  { index: true, element: <MonitoringOverview /> },
                  { path: 'pumps', element: <PumpsScreen /> },
                  { path: 'tanks', element: <TanksScreen /> },
                ],
              },
              { path: 'pumps/:id/transactions', element: <PumpTransactionsScreen /> },
              { path: 'tanks/:id', element: <TankDetailsScreen /> },
            ],
          },
          {
            path: 'forecourt',
            children: [
              { index: true, element: <FuelPricesScreen /> },
              { path: 'fuel-prices', element: <FuelPricesScreen /> },
              { path: 'set-prices', element: <SetFuelPricesScreen /> },
              { path: 'price-scheduler', element: <PriceSchedulerScreen /> },
              { path: 'unit-master', element: <UnitMasterScreen /> },
            ],
          },
          {
            path: paths.attendants,
            element: <AttendantsScreen />,
          },
          {
            path: paths.stationShifts,
            element: <StationShiftsScreen />,
          },
          {
            path: 'station-shifts/:id',
            element: <StationShiftDetailsScreen />,
          },
          {
            path: 'station-shifts/:id/cashup',
            element: <ShiftCashupScreen />,
          },
          {
            path: 'station-shifts/:id/x-read',
            element: <XReadReportScreen />,
          },
          {
            path: 'day-end-report/:date',
            element: <DayEndReportScreen />,
          },
          {
            path: paths.advancedShifts,
            element: <AdvancedShiftScreen />,
          },
          {
            path: 'advanced-shifts/:id',
            element: <AdvancedShiftDetailsScreen />,
          },
          {
            path: paths.banking,
            element: <BankingScreen />,
          },
          {
            path: paths.tagEnrollment,
            element: <TagEnrollmentScreen />,
          },
          {
            path: paths.debtors,
            element: <DebtorsScreen />,
          },
          {
            path: 'management',
            children: [
              { index: true, element: <RfidTagsScreen /> },
              { path: 'rfid-tags', element: <RfidTagsScreen /> },
              { path: 'rfid-transactions', element: <RfidTransactionsScreen /> },
            ],
          },
          {
            path: 'reports',
            children: [
              { index: true, element: <ReportsScreen /> },
              { path: 'shift-summary', element: <ReportsScreen /> },
              { path: 'daily-sales', element: <ReportsScreen /> },
              { path: 'attendant-performance', element: <ReportsScreen /> },
              { path: 'pump-totals', element: <ReportsScreen /> },
              { path: 'tank-inventory', element: <ReportsScreen /> },
              { path: 'variance', element: <ReportsScreen /> },
              { path: 'debtors-transactions', element: <ReportsScreen /> },
              { path: 'tank-vs-pump', element: <ReportsScreen /> },
              { path: 'untagged-transactions', element: <ReportsScreen /> },
              { path: 'z-read', element: <ReportsScreen /> },
              {
                path: 'exception',
                children: [
                  { path: 'offline-sales', element: <ReportsScreen /> },
                  { path: 'tank-vs-pump-variance', element: <ReportsScreen /> },
                ],
              },
            ],
          },
          {
            path: paths.generalMaestroReport,
            element: <GeneralMaestroReportScreen />,
          },
          {
            path: paths.security,
            element: <SecurityScreen />,
          },
          {
            path: paths.settings,
            element: <SettingsScreen />,
          },
        ],
      },
    ],
  },
]);
