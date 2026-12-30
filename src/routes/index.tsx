import {calibrationReports} from '@/features/reports/reportGroups'
import { fraudLibrary } from '@/features/reports/fraudLibrary';
import { financeLibrary } from '@/features/reports/financeLibrary';
import { shopLibrary } from '@/features/reports/shopLibrary';
import { paymentLibrary } from '@/features/reports/paymentLibrary';
import { tankLibrary } from '@/features/reports/tankLibrary';
import { pumpLibrary } from '@/features/reports/pumpLibrary';
import { shiftLibrary } from '@/features/reports/shiftLibrary';
import { ReportsOverview } from '@/features/reports/screens/ReportsOverview';
import { fuelLibrary } from '@/features/reports/fuelLibrary';
import { createHashRouter, Navigate, useLocation } from 'react-router-dom';
import { paths } from './paths';
import { RequireAuth } from './guards/RequireAuth';
import { AppProvidersOutlet } from './AppProvidersOutlet';
import { RouteErrorElement } from '@/components/common/RouteErrorElement';
import LoginScreen from '@/features/auth/screens/LoginScreen';
import DashboardScreen from '@/features/dashboard/screens/DashboardScreen';
import AppShellLayout from '@/layouts/AppShellLayout';
import { AuthProvider } from '@/context/AuthContext';
import { lazyScreen } from './lazyScreen';

const AccessScreen = lazyScreen(() => import('@/features/access/AccessScreen'), 'AccessScreen');
const PersonalScreen = lazyScreen(() => import('@/features/access/PersonalScreen'), 'PersonalScreen');
const RunDayEnd = lazyScreen(() => import('@/features/dayEnd/RunDayEnd'), 'RunDayEnd');
const SmartQuestions = lazyScreen(() => import('@/features/reports/SmartQuestions'), 'SmartQuestions');
const LiveTransactionsScreen = lazyScreen(() => import('@/features/reports/screens/LiveTransactionsScreen'), 'LiveTransactionsScreen');
const FraudReportScreen = lazyScreen(() => import('@/features/reports/screens/FraudReportScreen'), 'FraudReportScreen');
const FinanceReportScreen = lazyScreen(() => import('@/features/reports/screens/FinanceReportScreen'), 'FinanceReportScreen');
const ShopReportScreen = lazyScreen(() => import('@/features/reports/screens/ShopReportScreen'), 'ShopReportScreen');
const PaymentReportScreen = lazyScreen(() => import('@/features/reports/screens/PaymentReportScreen'), 'PaymentReportScreen');
const TankReportScreen = lazyScreen(() => import('@/features/reports/screens/TankReportScreen'), 'TankReportScreen');
const PumpReportScreen = lazyScreen(() => import('@/features/reports/screens/PumpReportScreen'), 'PumpReportScreen');
const ShiftReportScreen = lazyScreen(() => import('@/features/reports/screens/ShiftReportScreen'), 'ShiftReportScreen');
const FuelReportScreen = lazyScreen(() => import('@/features/reports/screens/FuelReportScreen'), 'FuelReportScreen');
const DemoModeScreen = lazyScreen(() => import('@/features/dashboard/screens/DemoModeScreen'), 'default');
const StationShiftDetailsScreen = lazyScreen(() => import('@/features/shifts/screens/StationShiftDetailsScreen'), 'StationShiftDetailsScreen');
const StationShiftsScreen = lazyScreen(() => import('@/features/shifts/screens/ShiftManagement'), 'StationShiftsScreen');
const PumpsScreen = lazyScreen(() => import('@/features/pumps/screens/PumpsScreen'), 'PumpsScreen');
const PumpTransactionsScreen = lazyScreen(() => import('@/features/pumps/screens/PumpTransactionsScreen'), 'PumpTransactionsScreen');
const CalibrationScreen = lazyScreen(() => import('@/features/calibration/CalibrationScreen'), 'CalibrationScreen');
const TanksScreen = lazyScreen(() => import('@/features/tanks/screens/TanksScreen'), 'TanksScreen');
const TankDetailsScreen = lazyScreen(() => import('@/features/tanks/screens/TankDetailsScreen'), 'TankDetailsScreen');
const FuelPricesScreen = lazyScreen(() => import('@/features/forecourt/screens/FuelPricesScreen'), 'FuelPricesScreen');
const SetFuelPricesScreen = lazyScreen(() => import('@/features/forecourt/screens/SetFuelPricesScreen'), 'SetFuelPricesScreen');
const PriceSchedulerScreen = lazyScreen(() => import('@/features/forecourt/screens/PriceSchedulerScreen'), 'PriceSchedulerScreen');
const UnitMasterScreen = lazyScreen(() => import('@/features/forecourt/screens/UnitMasterScreen'), 'UnitMasterScreen');
const AttendantsScreen = lazyScreen(() => import('@/features/attendants/screens/AttendantsScreen'), 'AttendantsScreen');
const ReportsScreen = lazyScreen(() => import('@/features/reports/screens/ReportsScreen'), 'ReportsScreen');
const SecurityScreen = lazyScreen(() => import('@/features/security/screens/SecurityScreen'), 'SecurityScreen');
const NozzlesScreen = lazyScreen(() => import('@/features/security/screens/NozzlesScreen'), 'NozzlesScreen');
const AdminFunctionsScreen = lazyScreen(() => import('@/features/admin/screens/AdminFunctionsScreen'), 'AdminFunctionsScreen');
const SettingsScreen = lazyScreen(() => import('@/features/settings/screens/SettingsScreen'), 'SettingsScreen');
const SupportScreen = lazyScreen(() => import('@/features/support/SupportScreen'), 'SupportScreen');
const TranslationScreen = lazyScreen(() => import('@/features/settings/screens/TranslationScreen'), 'TranslationScreen');
const DataBackupScreen = lazyScreen(() => import('@/features/settings/screens/DataBackupScreen'), 'DataBackupScreen');
const DocumentDesignScreen = lazyScreen(() => import('@/features/settings/screens/DocumentDesignScreen'), 'DocumentDesignScreen');
const RfidTagsScreen = lazyScreen(() => import('@/features/rfidTags/screens/RfidTagsScreen'), 'RfidTagsScreen');
const AttendantTransactionsScreen = lazyScreen(() => import('@/features/reports/screens/AttendantTransactionsScreen'), 'AttendantTransactionsScreen');
function LegacyAttendantTransactions(){
  const {search}=useLocation()
  return <Navigate replace to={{pathname:paths.reportAttendantTransactions,search}}/>
}
const AdvancedShiftScreen = lazyScreen(() => import('@/features/advancedShift/screens/AdvancedShiftScreen'), 'AdvancedShiftScreen');
const AdvancedShiftDetailsScreen = lazyScreen(() => import('@/features/advancedShift/screens/AdvancedShiftDetailsScreen'), 'AdvancedShiftDetailsScreen');
const BankingScreen = lazyScreen(() => import('@/features/banking/screens/BankingScreen'), 'BankingScreen');
const TagEnrollmentScreen = lazyScreen(() => import('@/features/enrollment/screens/TagEnrollmentScreen'), 'TagEnrollmentScreen');
const ShiftCashupScreen = lazyScreen(() => import('@/features/shifts/screens/ShiftCashupScreen'), 'ShiftCashupScreen');
const XReadReportScreen = lazyScreen(() => import('@/features/shifts/screens/ShiftXRead'), 'XReadReportScreen');
const DayEndReportScreen = lazyScreen(() => import('@/features/shifts/screens/DayEndReportScreen'), 'DayEndReportScreen');
const FuelPosAccountsScreen = lazyScreen(() => import('@/features/fuelPos/screens/FuelPosAccountsScreen'), 'FuelPosAccountsScreen');
const FuelPosFleetScreen = lazyScreen(() => import('@/features/fuelPos/screens/FuelPosFleetScreen'), 'FuelPosFleetScreen');
const FuelPosTransactionsScreen = lazyScreen(() => import('@/features/fuelPos/screens/FuelPosTransactionsScreen'), 'FuelPosTransactionsScreen');
const FuelPosStatementsScreen = lazyScreen(() => import('@/features/fuelPos/screens/FuelPosStatementsScreen'), 'FuelPosStatementsScreen');
const FuelPosInvoicesScreen = lazyScreen(() => import('@/features/fuelPos/screens/FuelPosInvoicesScreen'), 'FuelPosInvoicesScreen');
const FuelPosRulesScreen = lazyScreen(() => import('@/features/fuelPos/screens/FuelPosRulesScreen'), 'FuelPosRulesScreen');
const FuelPosReportsScreen = lazyScreen(() => import('@/features/fuelPos/screens/FuelPosReportsScreen'), 'FuelPosReportsScreen');
const MonitorOtpOrdersScreen = lazyScreen(() => import('@/features/fuelPos/screens/MonitorOtpOrdersScreen'), 'MonitorOtpOrdersScreen');
const PosTerminalScreen = lazyScreen(() => import('@/features/fuelPos/screens/PosTerminalScreen'), 'PosTerminalScreen');
const FuelDeliveryReportScreen = lazyScreen(() => import('@/features/reports/screens/FuelDeliveryReportScreen'), 'FuelDeliveryReportScreen');
const Stockroom = lazyScreen(() => import('@/features/inventory/screens/Stockroom'), 'Stockroom');
const InventoryScreen = lazyScreen(() => import('@/features/inventory/screens/InventoryScreen'), 'InventoryScreen');
const FuelDeliveriesScreen = lazyScreen(() => import('@/features/fuelDeliveries/screens/FuelDeliveriesScreen'), 'FuelDeliveriesScreen');
const ExpensesScreen = lazyScreen(() => import('@/features/accounts/screens/ExpensesScreen'), 'ExpensesScreen');
const CustomersScreen = lazyScreen(() => import('@/features/customers/CustomersScreen'), 'CustomersScreen');
const AccountingScreen = lazyScreen(() => import('@/features/accounts/screens/AccountingScreen'), 'AccountingScreen');
const DebtorsScreen = lazyScreen(() => import('@/features/debtors/screens/DebtorsScreen'), 'DebtorsScreen');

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
            element: <Stockroom />,
          },
          {path:'/inventory/device',element:<InventoryScreen />},
          {path:'/inventory/:page',element:<Stockroom />,
          },
          {
            path: paths.fuelDeliveries,
            element: <FuelDeliveriesScreen />,
          },
          {path:'/customers/:page?', element:<CustomersScreen/>},
          {path:'/accounts', element:<Navigate replace to={paths.fuelPosAccounts}/>},
          {
            path: paths.accountExpenses,
            element: <ExpensesScreen />,
          },
          {
            path: paths.debtors,
            element: <DebtorsScreen />,
          },
          {
            path: 'tank-stock/:page', element:<CalibrationScreen />,
          },
          {
            path: 'monitoring',
            children: [
              { index: true, element: <Navigate to={paths.nozzleMonitoring} replace /> },
              { path: 'nozzles', element: <NozzlesScreen /> },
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
          { path: 'station-shifts/:id', element: <StationShiftDetailsScreen /> },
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
            path: '/advanced-shifts', element: <Navigate replace to={paths.advancedShifts}/>
          },
          {path:'advanced-shifts/:id', element:<AdvancedShiftDetailsScreen/>},
          {
            path: paths.advancedShifts,
            element: <AdvancedShiftScreen />,
          },
          {
            path: 'station-shifts/manage/:id',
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
              { path: 'rfid-transactions', element: <LegacyAttendantTransactions /> },
            ],
          },
          { path: 'smart-questions', element: <SmartQuestions /> },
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
              { path: 'attendant-transactions', element: <AttendantTransactionsScreen /> },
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
              ...calibrationReports.map((report,i)=>({path:report.slug,element:<CalibrationScreen reportIndex={i}/>})),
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
            path: 'fuel-pos',
            children: [
              { index: true, element: <FuelPosAccountsScreen /> },
              { path: 'accounts', element: <AccountingScreen /> },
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
          { path: '/security/nozzles', element: <Navigate to={paths.nozzleMonitoring} replace /> },
          {
            path: paths.adminFunctions,
            element: <AdminFunctionsScreen />,
          },
          { path: paths.documentDesign, element: <DocumentDesignScreen/> },
          { path: paths.translations, element: <TranslationScreen/> },
          { path: paths.dataBackup, element: <DataBackupScreen/> },
          { path: paths.support, element: <SupportScreen/> },
          { path: 'settings/:section', element:<AccessScreen/> },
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
