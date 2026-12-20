import { AccessScreen } from '@/features/access/AccessScreen';
import { PersonalScreen } from '@/features/access/PersonalScreen';
import { RunDayEnd } from '@/features/dayEnd/RunDayEnd';
import { LiveTransactionsScreen } from '@/features/reports/screens/LiveTransactionsScreen';
import { fraudLibrary } from '@/features/reports/fraudLibrary';
import { FraudReportScreen } from '@/features/reports/screens/FraudReportScreen';
import { financeLibrary } from '@/features/reports/financeLibrary';
import { FinanceReportScreen } from '@/features/reports/screens/FinanceReportScreen';
import { shopLibrary } from '@/features/reports/shopLibrary';
import { ShopReportScreen } from '@/features/reports/screens/ShopReportScreen';
import { paymentLibrary } from '@/features/reports/paymentLibrary';
import { PaymentReportScreen } from '@/features/reports/screens/PaymentReportScreen';
import { tankLibrary } from '@/features/reports/tankLibrary';
import { TankReportScreen } from '@/features/reports/screens/TankReportScreen';
import { pumpLibrary } from '@/features/reports/pumpLibrary';
import { PumpReportScreen } from '@/features/reports/screens/PumpReportScreen';
import { shiftLibrary } from '@/features/reports/shiftLibrary';
import { ShiftReportScreen } from '@/features/reports/screens/ShiftReportScreen';
import { ReportsOverview } from '@/features/reports/screens/ReportsOverview';
import { FuelReportScreen } from '@/features/reports/screens/FuelReportScreen';
import { fuelLibrary } from '@/features/reports/fuelLibrary';
import { createHashRouter, Navigate } from 'react-router-dom';
import { paths } from './paths';
import { RequireAuth } from './guards/RequireAuth';
import { AppProvidersOutlet } from './AppProvidersOutlet';
import { RouteErrorElement } from '@/components/common/RouteErrorElement';
import LoginScreen from '@/features/auth/screens/LoginScreen';
import DemoModeScreen from '@/features/dashboard/screens/DemoModeScreen';
import DashboardScreen from '@/features/dashboard/screens/DashboardScreen';
import AppShellLayout from '@/layouts/AppShellLayout';
import { AuthProvider } from '@/context/AuthContext';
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
import { ReportsScreen } from '@/features/reports/screens/ReportsScreen';
import { SecurityScreen } from '@/features/security/screens/SecurityScreen';
import { AdminFunctionsScreen } from '@/features/admin/screens/AdminFunctionsScreen';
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
import { FuelPosAccountsScreen } from '@/features/fuelPos/screens/FuelPosAccountsScreen';
import { FuelPosFleetScreen } from '@/features/fuelPos/screens/FuelPosFleetScreen';
import { FuelPosTransactionsScreen } from '@/features/fuelPos/screens/FuelPosTransactionsScreen';
import { FuelPosStatementsScreen } from '@/features/fuelPos/screens/FuelPosStatementsScreen';
import { FuelPosInvoicesScreen } from '@/features/fuelPos/screens/FuelPosInvoicesScreen';
import { FuelPosRulesScreen } from '@/features/fuelPos/screens/FuelPosRulesScreen';
import { FuelPosReportsScreen } from '@/features/fuelPos/screens/FuelPosReportsScreen';
import { MonitorOtpOrdersScreen } from '@/features/fuelPos/screens/MonitorOtpOrdersScreen';
import { PosTerminalScreen } from '@/features/fuelPos/screens/PosTerminalScreen';
import { FuelDeliveryReportScreen } from '@/features/reports/screens/FuelDeliveryReportScreen';
import { InventoryScreen } from '@/features/inventory/screens/InventoryScreen';
import { FuelDeliveriesScreen } from '@/features/fuelDeliveries/screens/FuelDeliveriesScreen';
import { ExpensesScreen } from '@/features/accounts/screens/ExpensesScreen';
import { DebtorsScreen } from '@/features/debtors/screens/DebtorsScreen';

export const router = createHashRouter([
  {
    path: paths.root,
    element: <Navigate to={paths.dashboard} replace />,
    errorElement: <RouteErrorElement />,
  },
  {
    path: paths.login,
    element: <AuthProvider><LoginScreen /></AuthProvider>,
    errorElement: <RouteErrorElement />,
  },
  {
    path: paths.demo,
    element: <DemoModeScreen />,
    errorElement: <RouteErrorElement />,
  },
  {
    element: <AuthProvider><RequireAuth /></AuthProvider>,
    errorElement: <RouteErrorElement />,
    children: [
      {
        element: <AppProvidersOutlet />,
        children: [
          {
            path: paths.posTerminal,
            element: <PosTerminalScreen />,
          },
          {
            element: <AppShellLayout />,
            errorElement: <RouteErrorElement />,
            children: [
          {
            path: paths.dashboard,
            element: <DashboardScreen />,
          },
          {
            path: paths.inventory,
            element: <InventoryScreen />,
          },
          {
            path: paths.fuelDeliveries,
            element: <FuelDeliveriesScreen />,
          },
          {
            path: paths.accountExpenses,
            element: <ExpensesScreen />,
          },
          {
            path: paths.debtors,
            element: <DebtorsScreen />,
          },
          {
            path: 'monitoring',
            children: [
              { index: true, element: <Navigate to={paths.monitoringPumps} replace /> },
              { path: 'pumps', element: <PumpsScreen /> },
              { path: 'tanks', element: <TanksScreen /> },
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
            path: 'run-day-end', element: <RunDayEnd/>,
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
              { index: true, element: <ReportsOverview /> },
              ...fuelLibrary.slice(1).map(report => ({
                path: report.slug,
                element: <FuelReportScreen key={report.slug} report={report} />,
              })),
              { path: 'shift-summary', element: <ReportsScreen /> },
              { path: 'daily-sales-summary', element: <ReportsScreen /> },
              { path: 'daily-sales', element: <ReportsScreen /> },
              { path: 'attendant-performance', element: <ReportsScreen /> },
              { path: 'pump-totals', element: <ReportsScreen /> },
              { path: 'tank-inventory', element: <ReportsScreen /> },
              { path: 'fuel-delivery', element: <FuelDeliveryReportScreen /> },
              { path: 'variance', element: <ReportsScreen /> },
              { path: 'debtors-transactions', element: <ReportsScreen /> },
              { path: 'tank-vs-pump', element: <ReportsScreen /> },
              { path: 'untagged-transactions', element: <ReportsScreen /> },
              ...fraudLibrary.map(report => ({path:report.slug,element:<FraudReportScreen key={report.slug} report={report}/>})),
              ...financeLibrary.map(report => ({path:report.slug,element:<FinanceReportScreen key={report.slug} report={report}/>})),
              ...shopLibrary.map(report => ({path:report.slug,element:<ShopReportScreen key={report.slug} report={report}/>})),
              ...paymentLibrary.map(report => ({path:report.slug,element:<PaymentReportScreen key={report.slug} report={report}/>})),
              ...tankLibrary.map(report => ({path:report.slug,element:<TankReportScreen key={report.slug} report={report}/>})),
              ...pumpLibrary.map(report => ({path:report.slug,element:report.slug==='live-transactions'?<LiveTransactionsScreen/>:<PumpReportScreen key={report.slug} report={report}/>})),
              ...shiftLibrary.map(report => ({
                path: report.slug,
                element: <ShiftReportScreen key={report.slug} report={report} />,
              })),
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
            path: 'fuel-pos',
            children: [
              { index: true, element: <FuelPosAccountsScreen /> },
              { path: 'accounts', element: <FuelPosAccountsScreen /> },
              { path: 'fleet', element: <FuelPosFleetScreen /> },
              { path: 'transactions', element: <FuelPosTransactionsScreen /> },
              { path: 'statements', element: <FuelPosStatementsScreen /> },
              { path: 'invoices', element: <FuelPosInvoicesScreen /> },
              { path: 'rules', element: <FuelPosRulesScreen /> },
              { path: 'reports', element: <FuelPosReportsScreen /> },
              { path: 'otp-orders', element: <MonitorOtpOrdersScreen /> },
            ],
          },
          {
            path: paths.security,
            element: <SecurityScreen />,
          },
          {
            path: paths.adminFunctions,
            element: <AdminFunctionsScreen />,
          },
          {
            path: 'settings/:section', element:<AccessScreen/>,
          },
          { path:'me/:section', element:<PersonalScreen/> },
          {
            path: paths.settings,
            element: <SettingsScreen />,
          },
            ],
          },
        ],
      },
    ],
  },
]);
