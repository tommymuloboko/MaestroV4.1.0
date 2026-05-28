const fs = require('fs');

const fuelPosKeys = {
  accounts: {
    title: 'Fuel POS \u2014 Accounts',
    newAccount: 'New Account',
    editAccount: 'Edit Account',
    createAccount: 'Create Account',
    saveChanges: 'Save Changes',
    searchPlaceholder: 'Search accounts\u2026',
    accountNo: 'Account #',
    accountName: 'Account Name',
    accountNumber: 'Account Number',
    accountCompanyName: 'Account / Company Name',
    accountType: 'Account Type',
    contactPerson: 'Contact Person',
    billingAddress: 'Billing Address',
    creditLimitZmw: 'Credit Limit (ZMW)',
    paymentTermsDays: 'Payment Terms (days)',
    openingBalanceZmw: 'Opening Balance (ZMW)',
    billingCycle: 'Billing Cycle',
    balanceOutstanding: 'Balance / Outstanding',
    creditLimit: 'Credit Limit',
    contact: 'Contact',
    totalAccounts: 'Total Accounts',
    prepaid: 'Prepaid',
    postpaid: 'Postpaid',
    totalOutstanding: 'Total Outstanding',
    weekly: 'Weekly',
    monthly: 'Monthly',
    suspended: 'Suspended',
    closed: 'Closed',
    noAccountsFound: 'No accounts found.',
    required: 'Required',
    accountNameNumberRequired: 'Account name and number are required.'
  },
  fleet: {
    title: 'Fuel POS \u2014 Fleet Management',
    vehicles: 'Vehicles',
    drivers: 'Drivers',
    addVehicle: 'Add Vehicle',
    editVehicle: 'Edit Vehicle',
    addDriver: 'Add Driver',
    editDriver: 'Edit Driver',
    searchVehicles: 'Search vehicles\u2026',
    searchDrivers: 'Search drivers\u2026',
    plateNumber: 'Plate Number',
    makeModel: 'Make / Model',
    allowedProduct: 'Allowed Product',
    capacity: 'Capacity',
    dailyLimit: 'Daily Limit',
    weeklyLimit: 'Weekly Limit',
    tankCapacity: 'Tank Capacity (L)',
    dailyLimitL: 'Daily Limit (L)',
    weeklyLimitL: 'Weekly Limit (L)',
    noVehicles: 'No vehicles registered.',
    driverName: 'Driver Name',
    phone: 'Phone',
    authMethod: 'Auth Method',
    rfidTag: 'RFID Tag',
    noDrivers: 'No drivers registered.',
    diesel: 'Diesel',
    unleaded: 'Unleaded',
    both: 'Both',
    noLimit: 'No limit'
  },
  transactions: {
    title: 'Fuel POS \u2014 Transactions',
    allAccounts: 'All Accounts',
    allTypes: 'All Types',
    totalLitresDispensed: 'Total Litres Dispensed',
    totalAmount: 'Total Amount',
    todayTransactions: "Today's Transactions",
    dateTime: 'Date & Time',
    reference: 'Reference',
    vehicle: 'Vehicle',
    driver: 'Driver',
    litres: 'Litres',
    balanceAfter: 'Balance After',
    auth: 'Auth',
    attendant: 'Attendant',
    noTransactions: 'No transactions found.'
  },
  statements: {
    title: 'Fuel POS \u2014 Account Statements',
    selectAccount: 'Select an account to view its statement.',
    selectAccountPlaceholder: 'Select account\u2026',
    customerStatement: 'Customer Statement',
    debitK: 'Debit (K)',
    creditK: 'Credit (K)',
    balanceK: 'Balance (K)',
    totals: 'TOTALS',
    noTransactions: 'No transactions on record for this account.',
    totalFuel: 'Total Fuel:',
    totalPaid: 'Total Paid:',
    outstanding: 'Outstanding:'
  },
  invoices: {
    title: 'Fuel POS \u2014 Invoices & Payments',
    invoicesTab: 'Invoices',
    paymentsTab: 'Payments',
    overdueAlert: 'Overdue Invoice(s)',
    overdueMessage: 'You have overdue invoices. Please follow up with the respective accounts.',
    totalOutstanding: 'TOTAL OUTSTANDING',
    totalInvoices: 'TOTAL INVOICES',
    overdue: 'OVERDUE',
    invoiceNo: 'Invoice #',
    period: 'Period',
    issued: 'Issued',
    due: 'Due',
    totalInclVat: 'Total (incl VAT)',
    noInvoices: 'No invoices yet.',
    view: 'View',
    printInvoice: 'Print Invoice',
    subtotal: 'Subtotal',
    vat: 'VAT (16%)',
    amountPaid: 'Amount Paid',
    balanceDue: 'BALANCE DUE',
    totalReceived: 'TOTAL RECEIVED',
    recordPayment: 'Record Payment',
    enterPin: 'Enter PIN to Record Payment',
    enter8DigitPin: 'Enter your 8-digit PIN to proceed',
    incorrectPin: 'Incorrect PIN. Please try again.',
    amountReceivedZmw: 'Amount Received (ZMW)',
    notes: 'Notes',
    savePayment: 'Save Payment',
    noPayments: 'No payments recorded.',
    bankTransfer: 'Bank Transfer',
    card: 'Card',
    required: 'Required',
    accountAmountRequired: 'Account and amount are required.',
    paymentRecorded: 'Payment Recorded'
  },
  rules: {
    title: 'Fuel POS \u2014 Fueling Rules',
    newRule: 'New Rule',
    viewOnly: 'View Only',
    viewOnlyMessage: 'Fueling rules are managed by administrators. Contact your admin to create or modify rules.',
    totalRules: 'Total Rules',
    activeRules: 'Active Rules',
    accountsCovered: 'Accounts Covered',
    ruleName: 'Rule Name',
    maxLitresTxn: 'Max Litres/Txn',
    maxAmountTxn: 'Max Amount/Txn',
    allowedHours: 'Allowed Hours',
    freqPerDay: 'Freq/Day',
    editRule: 'Edit Rule',
    newFuelingRule: 'New Fueling Rule',
    ruleLabel: 'Rule Name / Label',
    maxLitresPerTxn: 'Max Litres per Transaction',
    maxAmountPerTxn: 'Max Amount per Transaction (ZMW)',
    maxTxnsPerDay: 'Max Transactions per Day',
    allowedFrom: 'Allowed From (hour)',
    allowedUntil: 'Allowed Until (hour)',
    ruleActive: 'Rule Active',
    noLimit: 'No limit',
    unlimited: 'Unlimited',
    anyTime: 'Any time',
    saveChanges: 'Save Changes',
    createRule: 'Create Rule',
    deleteRuleTitle: 'Delete Fueling Rule',
    deleteRuleConfirm: 'Are you sure you want to delete this rule? This action cannot be undone.',
    deleteRuleBtn: 'Delete Rule',
    noRules: 'No fueling rules defined.',
    required: 'Required',
    accountRuleLabelRequired: 'Account and rule label are required.'
  },
  reports: {
    title: 'Fuel POS \u2014 Reports',
    totalLitres: 'Total Litres',
    totalRevenue: 'Total Revenue',
    activeAccounts: 'Active Accounts',
    creditAlerts: 'Credit Alerts',
    consumptionByAccount: 'Fuel Consumption by Account',
    vehicleConsumption: 'Vehicle Consumption Report',
    agingReport: 'Account Aging Report',
    litresDispensed: 'Litres Dispensed',
    creditUsage: 'Credit Usage',
    current: 'Current',
    thirtyDays: '0\u201330 Days',
    sixtyDays: '31\u201360 Days',
    sixtyPlus: '60+ Days',
    totalDue: 'Total Due',
    noVehicleData: 'No vehicle data yet.'
  },
  otpOrders: {
    title: 'Monitor OTP Orders',
    refresh: 'Refresh orders',
    fulfil: 'Fulfil order \u2014 enter OTP to confirm',
    cancelOrder: 'Cancel order',
    pendingAlert: 'Pending OTP Order(s) Awaiting Fulfilment',
    pendingMessage: 'Customers are waiting at the pump. Verify the OTP code from the customer and click the green tick to fulfil.',
    pending: 'Pending',
    fulfilledToday: 'Fulfilled Today',
    expired: 'Expired',
    searchPlaceholder: 'Search order, account, vehicle, OTP...',
    allStatuses: 'All Statuses',
    fulfilled: 'Fulfilled',
    cancelled: 'Cancelled',
    orderNo: 'Order #',
    vehicleDriver: 'Vehicle / Driver',
    productQty: 'Product / Qty',
    otpCode: 'OTP Code',
    createdAt: 'Created',
    pumpAttendant: 'Pump / Attendant',
    noOrders: 'No OTP orders found.',
    fulfilOrder: 'Fulfil OTP Order',
    order: 'Order',
    qty: 'Qty',
    enterOtp: 'Enter OTP Code from Customer',
    pumpNumber: 'Pump Number',
    attendantName: 'Attendant Name',
    otpDescription: 'Ask the customer to read out their OTP code',
    otpPlaceholder: '6-digit OTP',
    confirmFulfilment: 'Confirm Fulfilment',
    invalidOtp: 'Invalid OTP',
    invalidOtpMessage: 'The OTP code you entered does not match. Please check and try again.',
    orderFulfilled: 'Order Fulfilled',
    orderCancelled: 'Order Cancelled'
  }
};

const reportAdditions = {
  fuelDelivery: {
    title: 'Fuel Delivery Report',
    subtitle: 'Auto-detected from PTS tank measurements',
    noTanks: 'No tanks configured'
  },
  generalMaestro: {
    title: 'General Maestro Reports',
    allPumps: 'All Pumps',
    allGrades: 'All Grades',
    all: 'All',
    paid: 'Paid',
    unpaid: 'Unpaid',
    dashboard: 'Dashboard',
    transactions: 'Transactions',
    totalVolume: 'Total Volume',
    totalSales: 'Total Sales',
    avgPerTxn: 'Avg per Txn',
    offlineTxns: 'Offline Txns',
    salesByFuelGrade: 'Sales by Fuel Grade',
    salesByPump: 'Sales & Volume by Pump',
    fuelGradeBreakdown: 'Fuel Grade Breakdown',
    fuelGrade: 'Fuel Grade',
    volumeL: 'Volume (L)',
    salesK: 'Sales (K)',
    txnNo: 'Txn #',
    nozzle: 'Nozzle',
    tcVolume: 'TC Volume',
    amountK: 'Amount (K)',
    tagRfid: 'Tag (RFID)',
    flowRate: 'Flow Rate',
    offline: 'Offline',
    startTime: 'Start Time',
    endTime: 'End Time',
    noData: 'No data for selected period',
    noTransactions: 'No transactions found'
  }
};

const settingsAdditions = {
  stationConfigPanel: {
    alertText: 'Configure your station identification. To change the server connection, use the Server Connection tab.',
    stationIdentification: 'Station Identification',
    stationDetails: 'Station Details',
    stationId: 'Station ID',
    stationName: 'Station Name',
    stationIdDesc: 'Unique identifier for your station',
    stationNameDesc: 'Display name for your station',
    stationIdPlaceholder: 'e.g., station-001',
    stationNamePlaceholder: 'e.g., Main Street Station',
    saveConfiguration: 'Save Configuration',
    settingsSaved: 'Settings Saved',
    settingsSavedMessage: 'Station configuration has been updated successfully.',
    stationIdRequired: 'Station ID is required',
    stationNameRequired: 'Station name is required'
  },
  accountPanel: {
    changePassword: 'Change Password',
    changeUsername: 'Change Username',
    currentPassword: 'Current Password',
    newPassword: 'New Password',
    confirmPassword: 'Confirm New Password',
    enterCurrentPassword: 'Enter current password',
    atLeast6Chars: 'At least 6 characters',
    repeatNewPassword: 'Repeat new password',
    updatePassword: 'Update Password',
    usernameChangeAlert: 'Changing your username will not log you out, but your next login must use the new username.',
    newUsername: 'New Username',
    usernamePlaceholder: 'e.g. john.doe',
    confirmIdentity: 'Confirm your identity',
    updateUsername: 'Update Username',
    passwordUpdated: 'Password Updated',
    usernameUpdated: 'Username Updated',
    failed: 'Failed',
    passwordChangedSuccess: 'Your password has been changed successfully.',
    required: 'Required',
    minSixChars: 'Must be at least 6 characters',
    passwordsMustMatch: 'Passwords do not match',
    requiredToConfirm: 'Required to confirm identity',
    minThreeChars: 'Must be at least 3 characters',
    usernameCharsAllowed: 'Only letters, numbers and . _ @ - allowed'
  }
};

// Translations for each language
const translations = {
  es: {
    fuelPos: {
      accounts: {
        title: 'Fuel POS \u2014 Cuentas', newAccount: 'Nueva Cuenta', editAccount: 'Editar Cuenta',
        createAccount: 'Crear Cuenta', saveChanges: 'Guardar Cambios', searchPlaceholder: 'Buscar cuentas\u2026',
        accountNo: 'Cuenta #', accountName: 'Nombre de Cuenta', accountNumber: 'N\u00famero de Cuenta',
        accountCompanyName: 'Cuenta / Empresa', accountType: 'Tipo de Cuenta', contactPerson: 'Persona de Contacto',
        billingAddress: 'Direcci\u00f3n de Facturaci\u00f3n', creditLimitZmw: 'L\u00edmite de Cr\u00e9dito (ZMW)',
        paymentTermsDays: 'T\u00e9rminos de Pago (d\u00edas)', openingBalanceZmw: 'Saldo Inicial (ZMW)',
        billingCycle: 'Ciclo de Facturaci\u00f3n', balanceOutstanding: 'Saldo / Pendiente',
        creditLimit: 'L\u00edmite de Cr\u00e9dito', contact: 'Contacto', totalAccounts: 'Total de Cuentas',
        prepaid: 'Prepago', postpaid: 'Postpago', totalOutstanding: 'Total Pendiente',
        weekly: 'Semanal', monthly: 'Mensual', suspended: 'Suspendido', closed: 'Cerrado',
        noAccountsFound: 'No se encontraron cuentas.', required: 'Requerido',
        accountNameNumberRequired: 'El nombre y n\u00famero de cuenta son requeridos.'
      },
      fleet: {
        title: 'Fuel POS \u2014 Gesti\u00f3n de Flota', vehicles: 'Veh\u00edculos', drivers: 'Conductores',
        addVehicle: 'Agregar Veh\u00edculo', editVehicle: 'Editar Veh\u00edculo',
        addDriver: 'Agregar Conductor', editDriver: 'Editar Conductor',
        searchVehicles: 'Buscar veh\u00edculos\u2026', searchDrivers: 'Buscar conductores\u2026',
        plateNumber: 'N\u00famero de Placa', makeModel: 'Marca / Modelo', allowedProduct: 'Producto Permitido',
        capacity: 'Capacidad', dailyLimit: 'L\u00edmite Diario', weeklyLimit: 'L\u00edmite Semanal',
        tankCapacity: 'Capacidad del Tanque (L)', dailyLimitL: 'L\u00edmite Diario (L)',
        weeklyLimitL: 'L\u00edmite Semanal (L)', noVehicles: 'No hay veh\u00edculos registrados.',
        driverName: 'Nombre del Conductor', phone: 'Tel\u00e9fono', authMethod: 'M\u00e9todo de Auth',
        rfidTag: 'Etiqueta RFID', noDrivers: 'No hay conductores registrados.',
        diesel: 'Di\u00e9sel', unleaded: 'Sin Plomo', both: 'Ambos', noLimit: 'Sin l\u00edmite'
      },
      transactions: {
        title: 'Fuel POS \u2014 Transacciones', allAccounts: 'Todas las Cuentas', allTypes: 'Todos los Tipos',
        totalLitresDispensed: 'Total Litros Dispensados', totalAmount: 'Monto Total',
        todayTransactions: 'Transacciones de Hoy', dateTime: 'Fecha y Hora',
        reference: 'Referencia', vehicle: 'Veh\u00edculo', driver: 'Conductor',
        litres: 'Litros', balanceAfter: 'Saldo Despu\u00e9s', auth: 'Auth',
        attendant: 'Asistente', noTransactions: 'No se encontraron transacciones.'
      },
      statements: {
        title: 'Fuel POS \u2014 Estados de Cuenta', selectAccount: 'Seleccione una cuenta para ver su estado.',
        selectAccountPlaceholder: 'Seleccionar cuenta\u2026', customerStatement: 'Estado de Cliente',
        debitK: 'D\u00e9bito (K)', creditK: 'Cr\u00e9dito (K)', balanceK: 'Saldo (K)',
        totals: 'TOTALES', noTransactions: 'No hay transacciones para esta cuenta.',
        totalFuel: 'Total Combustible:', totalPaid: 'Total Pagado:', outstanding: 'Pendiente:'
      },
      invoices: {
        title: 'Fuel POS \u2014 Facturas y Pagos', invoicesTab: 'Facturas', paymentsTab: 'Pagos',
        overdueAlert: 'Factura(s) Vencida(s)', overdueMessage: 'Tiene facturas vencidas. Por favor haga seguimiento.',
        totalOutstanding: 'TOTAL PENDIENTE', totalInvoices: 'TOTAL FACTURAS', overdue: 'VENCIDO',
        invoiceNo: 'Factura #', period: 'Per\u00edodo', issued: 'Emitida', due: 'Vencimiento',
        totalInclVat: 'Total (inc. IVA)', noInvoices: 'No hay facturas a\u00fan.',
        view: 'Ver', printInvoice: 'Imprimir Factura', subtotal: 'Subtotal', vat: 'IVA (16%)',
        amountPaid: 'Monto Pagado', balanceDue: 'SALDO PENDIENTE', totalReceived: 'TOTAL RECIBIDO',
        recordPayment: 'Registrar Pago', enterPin: 'Ingrese PIN para Registrar Pago',
        enter8DigitPin: 'Ingrese su PIN de 8 d\u00edgitos para continuar',
        incorrectPin: 'PIN incorrecto. Int\u00e9ntelo de nuevo.',
        amountReceivedZmw: 'Monto Recibido (ZMW)', notes: 'Notas', savePayment: 'Guardar Pago',
        noPayments: 'No hay pagos registrados.', bankTransfer: 'Transferencia Bancaria', card: 'Tarjeta',
        required: 'Requerido', accountAmountRequired: 'La cuenta y el monto son requeridos.',
        paymentRecorded: 'Pago Registrado'
      },
      rules: {
        title: 'Fuel POS \u2014 Reglas de Combustible', newRule: 'Nueva Regla', viewOnly: 'Solo Lectura',
        viewOnlyMessage: 'Las reglas son gestionadas por administradores. Contacte a su admin para crear o modificar reglas.',
        totalRules: 'Total de Reglas', activeRules: 'Reglas Activas', accountsCovered: 'Cuentas Cubiertas',
        ruleName: 'Nombre de Regla', maxLitresTxn: 'M\u00e1x Litros/Txn', maxAmountTxn: 'M\u00e1x Monto/Txn',
        allowedHours: 'Horas Permitidas', freqPerDay: 'Frec/D\u00eda', editRule: 'Editar Regla',
        newFuelingRule: 'Nueva Regla de Combustible', ruleLabel: 'Nombre / Etiqueta de Regla',
        maxLitresPerTxn: 'M\u00e1x Litros por Transacci\u00f3n', maxAmountPerTxn: 'M\u00e1x Monto por Transacci\u00f3n (ZMW)',
        maxTxnsPerDay: 'M\u00e1x Transacciones por D\u00eda', allowedFrom: 'Desde (hora)',
        allowedUntil: 'Hasta (hora)', ruleActive: 'Regla Activa', noLimit: 'Sin l\u00edmite',
        unlimited: 'Ilimitado', anyTime: 'Cualquier hora', saveChanges: 'Guardar Cambios',
        createRule: 'Crear Regla', deleteRuleTitle: 'Eliminar Regla de Combustible',
        deleteRuleConfirm: '\u00bfEst\u00e1 seguro de eliminar esta regla? Esta acci\u00f3n no se puede deshacer.',
        deleteRuleBtn: 'Eliminar Regla', noRules: 'No hay reglas de combustible definidas.',
        required: 'Requerido', accountRuleLabelRequired: 'La cuenta y la etiqueta de la regla son requeridos.'
      },
      reports: {
        title: 'Fuel POS \u2014 Reportes', totalLitres: 'Total Litros', totalRevenue: 'Ingresos Totales',
        activeAccounts: 'Cuentas Activas', creditAlerts: 'Alertas de Cr\u00e9dito',
        consumptionByAccount: 'Consumo de Combustible por Cuenta',
        vehicleConsumption: 'Reporte de Consumo de Veh\u00edculos',
        agingReport: 'Reporte de Cartera', litresDispensed: 'Litros Dispensados',
        creditUsage: 'Uso de Cr\u00e9dito', current: 'Corriente', thirtyDays: '0\u201330 D\u00edas',
        sixtyDays: '31\u201360 D\u00edas', sixtyPlus: '60+ D\u00edas', totalDue: 'Total Adeudado',
        noVehicleData: 'No hay datos de veh\u00edculos a\u00fan.'
      },
      otpOrders: {
        title: 'Monitorear \u00d3rdenes OTP', refresh: 'Actualizar \u00f3rdenes',
        fulfil: 'Cumplir orden \u2014 ingresar OTP para confirmar', cancelOrder: 'Cancelar orden',
        pendingAlert: 'Orden(es) OTP Pendiente(s) en Espera de Cumplimiento',
        pendingMessage: 'Clientes esperando en el surtidor. Verifique el c\u00f3digo OTP del cliente y presione el check verde.',
        pending: 'Pendiente', fulfilledToday: 'Cumplidas Hoy', expired: 'Expirado',
        searchPlaceholder: 'Buscar orden, cuenta, veh\u00edculo, OTP...',
        allStatuses: 'Todos los Estados', fulfilled: 'Cumplida', cancelled: 'Cancelada',
        orderNo: 'Orden #', vehicleDriver: 'Veh\u00edculo / Conductor', productQty: 'Producto / Cant.',
        otpCode: 'C\u00f3digo OTP', createdAt: 'Creada', pumpAttendant: 'Surtidor / Asistente',
        noOrders: 'No se encontraron \u00f3rdenes OTP.', fulfilOrder: 'Cumplir Orden OTP',
        order: 'Orden', qty: 'Cant.', enterOtp: 'Ingrese el C\u00f3digo OTP del Cliente',
        pumpNumber: 'N\u00famero de Surtidor', attendantName: 'Nombre del Asistente',
        otpDescription: 'Pida al cliente que lea su c\u00f3digo OTP', otpPlaceholder: 'OTP de 6 d\u00edgitos',
        confirmFulfilment: 'Confirmar Cumplimiento', invalidOtp: 'OTP Inv\u00e1lido',
        invalidOtpMessage: 'El c\u00f3digo OTP no coincide. Verifique e int\u00e9ntelo de nuevo.',
        orderFulfilled: 'Orden Cumplida', orderCancelled: 'Orden Cancelada'
      }
    },
    reportAdditions: {
      fuelDelivery: { title: 'Reporte de Entrega de Combustible', subtitle: 'Auto-detectado desde mediciones del tanque PTS', noTanks: 'No hay tanques configurados' },
      generalMaestro: {
        title: 'Reportes Generales Maestro', allPumps: 'Todos los Surtidores', allGrades: 'Todos los Grados',
        all: 'Todos', paid: 'Pagado', unpaid: 'No Pagado', dashboard: 'Panel', transactions: 'Transacciones',
        totalVolume: 'Volumen Total', totalSales: 'Ventas Totales', avgPerTxn: 'Prom por Txn',
        offlineTxns: 'Txns Fuera de L\u00ednea', salesByFuelGrade: 'Ventas por Grado de Combustible',
        salesByPump: 'Ventas y Volumen por Surtidor', fuelGradeBreakdown: 'Desglose por Grado',
        fuelGrade: 'Grado de Combustible', volumeL: 'Volumen (L)', salesK: 'Ventas (K)',
        txnNo: 'N\u00b0 Txn', nozzle: 'Boquilla', tcVolume: 'Volumen TC', amountK: 'Monto (K)',
        tagRfid: 'Etiqueta (RFID)', flowRate: 'Tasa de Flujo', offline: 'Fuera de L\u00ednea',
        startTime: 'Hora Inicio', endTime: 'Hora Fin', noData: 'Sin datos para el per\u00edodo seleccionado',
        noTransactions: 'No se encontraron transacciones'
      }
    },
    settingsAdditions: {
      stationConfigPanel: {
        alertText: 'Configure la identificaci\u00f3n de su estaci\u00f3n. Para cambiar la conexi\u00f3n al servidor, use la pesta\u00f1a Conexi\u00f3n al Servidor.',
        stationIdentification: 'Identificaci\u00f3n de Estaci\u00f3n', stationDetails: 'Detalles de Estaci\u00f3n',
        stationId: 'ID de Estaci\u00f3n', stationName: 'Nombre de Estaci\u00f3n',
        stationIdDesc: 'Identificador \u00fanico de su estaci\u00f3n', stationNameDesc: 'Nombre de visualizaci\u00f3n de su estaci\u00f3n',
        stationIdPlaceholder: 'ej., station-001', stationNamePlaceholder: 'ej., Estaci\u00f3n Calle Principal',
        saveConfiguration: 'Guardar Configuraci\u00f3n', settingsSaved: 'Configuraci\u00f3n Guardada',
        settingsSavedMessage: 'La configuraci\u00f3n de la estaci\u00f3n se ha actualizado exitosamente.',
        stationIdRequired: 'El ID de estaci\u00f3n es requerido', stationNameRequired: 'El nombre de estaci\u00f3n es requerido'
      },
      accountPanel: {
        changePassword: 'Cambiar Contrase\u00f1a', changeUsername: 'Cambiar Usuario',
        currentPassword: 'Contrase\u00f1a Actual', newPassword: 'Nueva Contrase\u00f1a',
        confirmPassword: 'Confirmar Nueva Contrase\u00f1a', enterCurrentPassword: 'Ingrese contrase\u00f1a actual',
        atLeast6Chars: 'M\u00ednimo 6 caracteres', repeatNewPassword: 'Repetir nueva contrase\u00f1a',
        updatePassword: 'Actualizar Contrase\u00f1a',
        usernameChangeAlert: 'Cambiar su usuario no lo desconectar\u00e1, pero su pr\u00f3ximo inicio de sesi\u00f3n debe usar el nuevo usuario.',
        newUsername: 'Nuevo Usuario', usernamePlaceholder: 'ej. john.doe',
        confirmIdentity: 'Confirme su identidad', updateUsername: 'Actualizar Usuario',
        passwordUpdated: 'Contrase\u00f1a Actualizada', usernameUpdated: 'Usuario Actualizado',
        failed: 'Error', passwordChangedSuccess: 'Su contrase\u00f1a ha sido cambiada exitosamente.',
        required: 'Requerido', minSixChars: 'M\u00ednimo 6 caracteres', passwordsMustMatch: 'Las contrase\u00f1as no coinciden',
        requiredToConfirm: 'Requerido para confirmar identidad', minThreeChars: 'M\u00ednimo 3 caracteres',
        usernameCharsAllowed: 'Solo letras, n\u00fameros y . _ @ - permitidos'
      }
    }
  },
  fr: {
    fuelPos: {
      accounts: {
        title: 'Fuel POS \u2014 Comptes', newAccount: 'Nouveau Compte', editAccount: 'Modifier Compte',
        createAccount: 'Cr\u00e9er Compte', saveChanges: 'Enregistrer', searchPlaceholder: 'Rechercher des comptes\u2026',
        accountNo: 'Compte #', accountName: 'Nom du Compte', accountNumber: 'Num\u00e9ro de Compte',
        accountCompanyName: 'Compte / Entreprise', accountType: 'Type de Compte', contactPerson: 'Personne de Contact',
        billingAddress: 'Adresse de Facturation', creditLimitZmw: 'Limite de Cr\u00e9dit (ZMW)',
        paymentTermsDays: 'D\u00e9lais de Paiement (jours)', openingBalanceZmw: 'Solde Initial (ZMW)',
        billingCycle: 'Cycle de Facturation', balanceOutstanding: 'Solde / En Attente',
        creditLimit: 'Limite de Cr\u00e9dit', contact: 'Contact', totalAccounts: 'Total des Comptes',
        prepaid: 'Pr\u00e9pay\u00e9', postpaid: 'Postpay\u00e9', totalOutstanding: 'Total en Attente',
        weekly: 'Hebdomadaire', monthly: 'Mensuel', suspended: 'Suspendu', closed: 'Ferm\u00e9',
        noAccountsFound: 'Aucun compte trouv\u00e9.', required: 'Requis',
        accountNameNumberRequired: 'Le nom et le num\u00e9ro de compte sont requis.'
      },
      fleet: {
        title: 'Fuel POS \u2014 Gestion de Flotte', vehicles: 'V\u00e9hicules', drivers: 'Chauffeurs',
        addVehicle: 'Ajouter V\u00e9hicule', editVehicle: 'Modifier V\u00e9hicule',
        addDriver: 'Ajouter Chauffeur', editDriver: 'Modifier Chauffeur',
        searchVehicles: 'Rechercher des v\u00e9hicules\u2026', searchDrivers: 'Rechercher des chauffeurs\u2026',
        plateNumber: 'Num\u00e9ro de Plaque', makeModel: 'Marque / Mod\u00e8le', allowedProduct: 'Produit Autoris\u00e9',
        capacity: 'Capacit\u00e9', dailyLimit: 'Limite Journali\u00e8re', weeklyLimit: 'Limite Hebdomadaire',
        tankCapacity: 'Capacit\u00e9 du R\u00e9servoir (L)', dailyLimitL: 'Limite Journali\u00e8re (L)',
        weeklyLimitL: 'Limite Hebdomadaire (L)', noVehicles: 'Aucun v\u00e9hicule enregistr\u00e9.',
        driverName: 'Nom du Chauffeur', phone: 'T\u00e9l\u00e9phone', authMethod: 'M\u00e9thode Auth',
        rfidTag: '\u00c9tiquette RFID', noDrivers: 'Aucun chauffeur enregistr\u00e9.',
        diesel: 'Diesel', unleaded: 'Sans Plomb', both: 'Les deux', noLimit: 'Sans limite'
      },
      transactions: {
        title: 'Fuel POS \u2014 Transactions', allAccounts: 'Tous les Comptes', allTypes: 'Tous les Types',
        totalLitresDispensed: 'Total Litres Distribu\u00e9s', totalAmount: 'Montant Total',
        todayTransactions: "Transactions d'Aujourd'hui", dateTime: 'Date et Heure',
        reference: 'R\u00e9f\u00e9rence', vehicle: 'V\u00e9hicule', driver: 'Chauffeur',
        litres: 'Litres', balanceAfter: 'Solde Apr\u00e8s', auth: 'Auth',
        attendant: 'Employ\u00e9', noTransactions: 'Aucune transaction trouv\u00e9e.'
      },
      statements: {
        title: 'Fuel POS \u2014 Relev\u00e9s de Compte', selectAccount: 'S\u00e9lectionnez un compte pour voir son relev\u00e9.',
        selectAccountPlaceholder: 'S\u00e9lectionner un compte\u2026', customerStatement: 'Relev\u00e9 Client',
        debitK: 'D\u00e9bit (K)', creditK: 'Cr\u00e9dit (K)', balanceK: 'Solde (K)',
        totals: 'TOTAUX', noTransactions: 'Aucune transaction pour ce compte.',
        totalFuel: 'Total Carburant:', totalPaid: 'Total Pay\u00e9:', outstanding: 'En Attente:'
      },
      invoices: {
        title: 'Fuel POS \u2014 Factures et Paiements', invoicesTab: 'Factures', paymentsTab: 'Paiements',
        overdueAlert: 'Facture(s) en Retard', overdueMessage: 'Vous avez des factures en retard. Veuillez faire le suivi.',
        totalOutstanding: 'TOTAL EN ATTENTE', totalInvoices: 'TOTAL FACTURES', overdue: 'EN RETARD',
        invoiceNo: 'Facture #', period: 'P\u00e9riode', issued: 'Emise', due: '\u00c9ch\u00e9ance',
        totalInclVat: 'Total (TVA incl.)', noInvoices: 'Aucune facture encore.',
        view: 'Voir', printInvoice: 'Imprimer Facture', subtotal: 'Sous-total', vat: 'TVA (16%)',
        amountPaid: 'Montant Pay\u00e9', balanceDue: 'SOLDE D\u00db', totalReceived: 'TOTAL RE\u00c7U',
        recordPayment: 'Enregistrer Paiement', enterPin: 'Entrez le PIN pour Enregistrer le Paiement',
        enter8DigitPin: 'Entrez votre PIN \u00e0 8 chiffres pour continuer',
        incorrectPin: 'PIN incorrect. Veuillez r\u00e9essayer.',
        amountReceivedZmw: 'Montant Re\u00e7u (ZMW)', notes: 'Notes', savePayment: 'Enregistrer Paiement',
        noPayments: 'Aucun paiement enregistr\u00e9.', bankTransfer: 'Virement Bancaire', card: 'Carte',
        required: 'Requis', accountAmountRequired: 'Le compte et le montant sont requis.',
        paymentRecorded: 'Paiement Enregistr\u00e9'
      },
      rules: {
        title: 'Fuel POS \u2014 R\u00e8gles de Carburant', newRule: 'Nouvelle R\u00e8gle', viewOnly: 'Lecture Seule',
        viewOnlyMessage: 'Les r\u00e8gles sont g\u00e9r\u00e9es par les administrateurs. Contactez votre admin pour cr\u00e9er ou modifier des r\u00e8gles.',
        totalRules: 'Total R\u00e8gles', activeRules: 'R\u00e8gles Actives', accountsCovered: 'Comptes Couverts',
        ruleName: 'Nom de la R\u00e8gle', maxLitresTxn: 'Max Litres/Txn', maxAmountTxn: 'Max Montant/Txn',
        allowedHours: 'Heures Autoris\u00e9es', freqPerDay: 'Fr\u00e9q/Jour', editRule: 'Modifier R\u00e8gle',
        newFuelingRule: 'Nouvelle R\u00e8gle de Carburant', ruleLabel: 'Nom / \u00c9tiquette de la R\u00e8gle',
        maxLitresPerTxn: 'Max Litres par Transaction', maxAmountPerTxn: 'Max Montant par Transaction (ZMW)',
        maxTxnsPerDay: 'Max Transactions par Jour', allowedFrom: 'Autoris\u00e9 De (heure)',
        allowedUntil: "Jusqu'\u00e0 (heure)", ruleActive: 'R\u00e8gle Active', noLimit: 'Sans limite',
        unlimited: 'Illimit\u00e9', anyTime: "N'importe quand", saveChanges: 'Enregistrer',
        createRule: 'Cr\u00e9er R\u00e8gle', deleteRuleTitle: 'Supprimer la R\u00e8gle de Carburant',
        deleteRuleConfirm: '\u00cates-vous s\u00fbr de vouloir supprimer cette r\u00e8gle ? Cette action ne peut pas \u00eatre annul\u00e9e.',
        deleteRuleBtn: 'Supprimer R\u00e8gle', noRules: 'Aucune r\u00e8gle de carburant d\u00e9finie.',
        required: 'Requis', accountRuleLabelRequired: 'Le compte et l\u2019\u00e9tiquette de la r\u00e8gle sont requis.'
      },
      reports: {
        title: 'Fuel POS \u2014 Rapports', totalLitres: 'Total Litres', totalRevenue: 'Revenu Total',
        activeAccounts: 'Comptes Actifs', creditAlerts: 'Alertes Cr\u00e9dit',
        consumptionByAccount: 'Consommation de Carburant par Compte',
        vehicleConsumption: 'Rapport de Consommation V\u00e9hicules',
        agingReport: 'Rapport de Vieillissement', litresDispensed: 'Litres Distribu\u00e9s',
        creditUsage: 'Utilisation du Cr\u00e9dit', current: 'Courant', thirtyDays: '0\u201330 Jours',
        sixtyDays: '31\u201360 Jours', sixtyPlus: '60+ Jours', totalDue: 'Total D\u00fb',
        noVehicleData: "Aucune donn\u00e9e de v\u00e9hicule pour l'instant."
      },
      otpOrders: {
        title: 'Surveiller les Commandes OTP', refresh: 'Actualiser les commandes',
        fulfil: 'Traiter la commande \u2014 entrer OTP pour confirmer', cancelOrder: 'Annuler la commande',
        pendingAlert: 'Commande(s) OTP En Attente de Traitement',
        pendingMessage: 'Des clients attendent \u00e0 la pompe. V\u00e9rifiez le code OTP et cliquez sur la coche verte.',
        pending: 'En Attente', fulfilledToday: 'Trait\u00e9es Aujourd\'hui', expired: 'Expir\u00e9',
        searchPlaceholder: 'Rechercher commande, compte, v\u00e9hicule, OTP...',
        allStatuses: 'Tous les Statuts', fulfilled: 'Trait\u00e9e', cancelled: 'Annul\u00e9e',
        orderNo: 'Commande #', vehicleDriver: 'V\u00e9hicule / Chauffeur', productQty: 'Produit / Qte',
        otpCode: 'Code OTP', createdAt: 'Cr\u00e9\u00e9e', pumpAttendant: 'Pompe / Employ\u00e9',
        noOrders: 'Aucune commande OTP trouv\u00e9e.', fulfilOrder: 'Traiter Commande OTP',
        order: 'Commande', qty: 'Qte', enterOtp: 'Entrez le Code OTP du Client',
        pumpNumber: 'Num\u00e9ro de Pompe', attendantName: "Nom de l'Employ\u00e9",
        otpDescription: 'Demandez au client de lire son code OTP', otpPlaceholder: 'OTP 6 chiffres',
        confirmFulfilment: 'Confirmer le Traitement', invalidOtp: 'OTP Invalide',
        invalidOtpMessage: "Le code OTP ne correspond pas. V\u00e9rifiez et r\u00e9essayez.",
        orderFulfilled: 'Commande Trait\u00e9e', orderCancelled: 'Commande Annul\u00e9e'
      }
    },
    reportAdditions: {
      fuelDelivery: { title: 'Rapport de Livraison de Carburant', subtitle: 'Auto-d\u00e9tect\u00e9 depuis les mesures du r\u00e9servoir PTS', noTanks: 'Aucun r\u00e9servoir configur\u00e9' },
      generalMaestro: {
        title: 'Rapports G\u00e9n\u00e9raux Maestro', allPumps: 'Toutes les Pompes', allGrades: 'Tous les Grades',
        all: 'Tous', paid: 'Pay\u00e9', unpaid: 'Non Pay\u00e9', dashboard: 'Tableau de Bord', transactions: 'Transactions',
        totalVolume: 'Volume Total', totalSales: 'Ventes Totales', avgPerTxn: 'Moy par Txn',
        offlineTxns: 'Txns Hors Ligne', salesByFuelGrade: 'Ventes par Grade de Carburant',
        salesByPump: 'Ventes et Volume par Pompe', fuelGradeBreakdown: 'D\u00e9tail par Grade',
        fuelGrade: 'Grade de Carburant', volumeL: 'Volume (L)', salesK: 'Ventes (K)',
        txnNo: 'N\u00b0 Txn', nozzle: 'Buse', tcVolume: 'Volume TC', amountK: 'Montant (K)',
        tagRfid: '\u00c9tiquette (RFID)', flowRate: 'D\u00e9bit', offline: 'Hors Ligne',
        startTime: 'Heure D\u00e9but', endTime: 'Heure Fin', noData: 'Aucune donn\u00e9e pour la p\u00e9riode s\u00e9lectionn\u00e9e',
        noTransactions: 'Aucune transaction trouv\u00e9e'
      }
    },
    settingsAdditions: {
      stationConfigPanel: {
        alertText: 'Configurez l\'identification de votre station. Pour modifier la connexion au serveur, utilisez l\'onglet Connexion Serveur.',
        stationIdentification: 'Identification de la Station', stationDetails: 'D\u00e9tails de la Station',
        stationId: 'ID Station', stationName: 'Nom de la Station',
        stationIdDesc: 'Identifiant unique de votre station', stationNameDesc: 'Nom d\'affichage de votre station',
        stationIdPlaceholder: 'ex., station-001', stationNamePlaceholder: 'ex., Station Rue Principale',
        saveConfiguration: 'Enregistrer la Configuration', settingsSaved: 'Configuration Enregistr\u00e9e',
        settingsSavedMessage: 'La configuration de la station a \u00e9t\u00e9 mise \u00e0 jour avec succ\u00e8s.',
        stationIdRequired: "L'ID de station est requis", stationNameRequired: 'Le nom de station est requis'
      },
      accountPanel: {
        changePassword: 'Changer le Mot de Passe', changeUsername: "Changer le Nom d'Utilisateur",
        currentPassword: 'Mot de Passe Actuel', newPassword: 'Nouveau Mot de Passe',
        confirmPassword: 'Confirmer le Nouveau Mot de Passe', enterCurrentPassword: 'Entrez le mot de passe actuel',
        atLeast6Chars: 'Au moins 6 caract\u00e8res', repeatNewPassword: 'R\u00e9p\u00e9ter le nouveau mot de passe',
        updatePassword: 'Mettre \u00e0 Jour le Mot de Passe',
        usernameChangeAlert: "Changer votre nom d'utilisateur ne vous d\u00e9connectera pas, mais votre prochaine connexion devra utiliser le nouveau nom.",
        newUsername: "Nouveau Nom d'Utilisateur", usernamePlaceholder: 'ex. john.doe',
        confirmIdentity: 'Confirmez votre identit\u00e9', updateUsername: "Mettre \u00e0 Jour l'Utilisateur",
        passwordUpdated: 'Mot de Passe Mis \u00e0 Jour', usernameUpdated: 'Utilisateur Mis \u00e0 Jour',
        failed: '\u00c9chec', passwordChangedSuccess: 'Votre mot de passe a \u00e9t\u00e9 chang\u00e9 avec succ\u00e8s.',
        required: 'Requis', minSixChars: 'Au moins 6 caract\u00e8res', passwordsMustMatch: 'Les mots de passe ne correspondent pas',
        requiredToConfirm: 'Requis pour confirmer l\'identit\u00e9', minThreeChars: 'Au moins 3 caract\u00e8res',
        usernameCharsAllowed: 'Seuls les lettres, chiffres et . _ @ - sont autoris\u00e9s'
      }
    }
  },
  pt: {
    fuelPos: {
      accounts: {
        title: 'Fuel POS \u2014 Contas', newAccount: 'Nova Conta', editAccount: 'Editar Conta',
        createAccount: 'Criar Conta', saveChanges: 'Salvar Altera\u00e7\u00f5es', searchPlaceholder: 'Pesquisar contas\u2026',
        accountNo: 'Conta #', accountName: 'Nome da Conta', accountNumber: 'N\u00famero da Conta',
        accountCompanyName: 'Conta / Empresa', accountType: 'Tipo de Conta', contactPerson: 'Pessoa de Contato',
        billingAddress: 'Endere\u00e7o de Cobran\u00e7a', creditLimitZmw: 'Limite de Cr\u00e9dito (ZMW)',
        paymentTermsDays: 'Prazo de Pagamento (dias)', openingBalanceZmw: 'Saldo Inicial (ZMW)',
        billingCycle: 'Ciclo de Cobran\u00e7a', balanceOutstanding: 'Saldo / Pendente',
        creditLimit: 'Limite de Cr\u00e9dito', contact: 'Contato', totalAccounts: 'Total de Contas',
        prepaid: 'Pr\u00e9-pago', postpaid: 'P\u00f3s-pago', totalOutstanding: 'Total Pendente',
        weekly: 'Semanal', monthly: 'Mensal', suspended: 'Suspenso', closed: 'Fechado',
        noAccountsFound: 'Nenhuma conta encontrada.', required: 'Obrigat\u00f3rio',
        accountNameNumberRequired: 'Nome e n\u00famero de conta s\u00e3o obrigat\u00f3rios.'
      },
      fleet: {
        title: 'Fuel POS \u2014 Gest\u00e3o de Frota', vehicles: 'Ve\u00edculos', drivers: 'Motoristas',
        addVehicle: 'Adicionar Ve\u00edculo', editVehicle: 'Editar Ve\u00edculo',
        addDriver: 'Adicionar Motorista', editDriver: 'Editar Motorista',
        searchVehicles: 'Pesquisar ve\u00edculos\u2026', searchDrivers: 'Pesquisar motoristas\u2026',
        plateNumber: 'N\u00famero da Placa', makeModel: 'Marca / Modelo', allowedProduct: 'Produto Permitido',
        capacity: 'Capacidade', dailyLimit: 'Limite Di\u00e1rio', weeklyLimit: 'Limite Semanal',
        tankCapacity: 'Capacidade do Tanque (L)', dailyLimitL: 'Limite Di\u00e1rio (L)',
        weeklyLimitL: 'Limite Semanal (L)', noVehicles: 'Nenhum ve\u00edculo registrado.',
        driverName: 'Nome do Motorista', phone: 'Telefone', authMethod: 'M\u00e9todo Auth',
        rfidTag: 'Etiqueta RFID', noDrivers: 'Nenhum motorista registrado.',
        diesel: 'Diesel', unleaded: 'Sem Chumbo', both: 'Ambos', noLimit: 'Sem limite'
      },
      transactions: {
        title: 'Fuel POS \u2014 Transa\u00e7\u00f5es', allAccounts: 'Todas as Contas', allTypes: 'Todos os Tipos',
        totalLitresDispensed: 'Total Litros Dispensados', totalAmount: 'Valor Total',
        todayTransactions: 'Transa\u00e7\u00f5es de Hoje', dateTime: 'Data e Hora',
        reference: 'Refer\u00eancia', vehicle: 'Ve\u00edculo', driver: 'Motorista',
        litres: 'Litros', balanceAfter: 'Saldo Ap\u00f3s', auth: 'Auth',
        attendant: 'Atendente', noTransactions: 'Nenhuma transa\u00e7\u00e3o encontrada.'
      },
      statements: {
        title: 'Fuel POS \u2014 Extratos de Conta', selectAccount: 'Selecione uma conta para ver o extrato.',
        selectAccountPlaceholder: 'Selecionar conta\u2026', customerStatement: 'Extrato do Cliente',
        debitK: 'D\u00e9bito (K)', creditK: 'Cr\u00e9dito (K)', balanceK: 'Saldo (K)',
        totals: 'TOTAIS', noTransactions: 'Nenhuma transa\u00e7\u00e3o para esta conta.',
        totalFuel: 'Total Combust\u00edvel:', totalPaid: 'Total Pago:', outstanding: 'Pendente:'
      },
      invoices: {
        title: 'Fuel POS \u2014 Faturas e Pagamentos', invoicesTab: 'Faturas', paymentsTab: 'Pagamentos',
        overdueAlert: 'Fatura(s) Vencida(s)', overdueMessage: 'Voc\u00ea tem faturas vencidas. Por favor, fa\u00e7a o acompanhamento.',
        totalOutstanding: 'TOTAL PENDENTE', totalInvoices: 'TOTAL FATURAS', overdue: 'VENCIDO',
        invoiceNo: 'Fatura #', period: 'Per\u00edodo', issued: 'Emitida', due: 'Vencimento',
        totalInclVat: 'Total (incl. IVA)', noInvoices: 'Nenhuma fatura ainda.',
        view: 'Ver', printInvoice: 'Imprimir Fatura', subtotal: 'Subtotal', vat: 'IVA (16%)',
        amountPaid: 'Valor Pago', balanceDue: 'SALDO DEVEDOR', totalReceived: 'TOTAL RECEBIDO',
        recordPayment: 'Registrar Pagamento', enterPin: 'Digite o PIN para Registrar Pagamento',
        enter8DigitPin: 'Digite seu PIN de 8 d\u00edgitos para continuar',
        incorrectPin: 'PIN incorreto. Tente novamente.',
        amountReceivedZmw: 'Valor Recebido (ZMW)', notes: 'Notas', savePayment: 'Salvar Pagamento',
        noPayments: 'Nenhum pagamento registrado.', bankTransfer: 'Transfer\u00eancia Banc\u00e1ria', card: 'Cart\u00e3o',
        required: 'Obrigat\u00f3rio', accountAmountRequired: 'Conta e valor s\u00e3o obrigat\u00f3rios.',
        paymentRecorded: 'Pagamento Registrado'
      },
      rules: {
        title: 'Fuel POS \u2014 Regras de Abastecimento', newRule: 'Nova Regra', viewOnly: 'Somente Leitura',
        viewOnlyMessage: 'As regras s\u00e3o gerenciadas pelos administradores. Contate seu admin para criar ou modificar regras.',
        totalRules: 'Total de Regras', activeRules: 'Regras Ativas', accountsCovered: 'Contas Cobertas',
        ruleName: 'Nome da Regra', maxLitresTxn: 'M\u00e1x Litros/Txn', maxAmountTxn: 'M\u00e1x Valor/Txn',
        allowedHours: 'Horas Permitidas', freqPerDay: 'Freq/Dia', editRule: 'Editar Regra',
        newFuelingRule: 'Nova Regra de Abastecimento', ruleLabel: 'Nome / R\u00f3tulo da Regra',
        maxLitresPerTxn: 'M\u00e1x Litros por Transa\u00e7\u00e3o', maxAmountPerTxn: 'M\u00e1x Valor por Transa\u00e7\u00e3o (ZMW)',
        maxTxnsPerDay: 'M\u00e1x Transa\u00e7\u00f5es por Dia', allowedFrom: 'Permitido De (hora)',
        allowedUntil: 'At\u00e9 (hora)', ruleActive: 'Regra Ativa', noLimit: 'Sem limite',
        unlimited: 'Ilimitado', anyTime: 'Qualquer hora', saveChanges: 'Salvar Altera\u00e7\u00f5es',
        createRule: 'Criar Regra', deleteRuleTitle: 'Excluir Regra de Abastecimento',
        deleteRuleConfirm: 'Tem certeza que deseja excluir esta regra? Esta a\u00e7\u00e3o n\u00e3o pode ser desfeita.',
        deleteRuleBtn: 'Excluir Regra', noRules: 'Nenhuma regra de abastecimento definida.',
        required: 'Obrigat\u00f3rio', accountRuleLabelRequired: 'Conta e r\u00f3tulo da regra s\u00e3o obrigat\u00f3rios.'
      },
      reports: {
        title: 'Fuel POS \u2014 Relat\u00f3rios', totalLitres: 'Total Litros', totalRevenue: 'Receita Total',
        activeAccounts: 'Contas Ativas', creditAlerts: 'Alertas de Cr\u00e9dito',
        consumptionByAccount: 'Consumo de Combust\u00edvel por Conta',
        vehicleConsumption: 'Relat\u00f3rio de Consumo de Ve\u00edculos',
        agingReport: 'Relat\u00f3rio de Vencimentos', litresDispensed: 'Litros Dispensados',
        creditUsage: 'Uso de Cr\u00e9dito', current: 'Corrente', thirtyDays: '0\u201330 Dias',
        sixtyDays: '31\u201360 Dias', sixtyPlus: '60+ Dias', totalDue: 'Total Devido',
        noVehicleData: 'Nenhum dado de ve\u00edculo ainda.'
      },
      otpOrders: {
        title: 'Monitorar Pedidos OTP', refresh: 'Atualizar pedidos',
        fulfil: 'Atender pedido \u2014 inserir OTP para confirmar', cancelOrder: 'Cancelar pedido',
        pendingAlert: 'Pedido(s) OTP Pendente(s) Aguardando Atendimento',
        pendingMessage: 'Clientes aguardando na bomba. Verifique o c\u00f3digo OTP do cliente e clique no check verde.',
        pending: 'Pendente', fulfilledToday: 'Atendidos Hoje', expired: 'Expirado',
        searchPlaceholder: 'Pesquisar pedido, conta, ve\u00edculo, OTP...',
        allStatuses: 'Todos os Status', fulfilled: 'Atendido', cancelled: 'Cancelado',
        orderNo: 'Pedido #', vehicleDriver: 'Ve\u00edculo / Motorista', productQty: 'Produto / Qtd',
        otpCode: 'C\u00f3digo OTP', createdAt: 'Criado', pumpAttendant: 'Bomba / Atendente',
        noOrders: 'Nenhum pedido OTP encontrado.', fulfilOrder: 'Atender Pedido OTP',
        order: 'Pedido', qty: 'Qtd', enterOtp: 'Digite o C\u00f3digo OTP do Cliente',
        pumpNumber: 'N\u00famero da Bomba', attendantName: 'Nome do Atendente',
        otpDescription: 'Pe\u00e7a ao cliente que leia seu c\u00f3digo OTP', otpPlaceholder: 'OTP de 6 d\u00edgitos',
        confirmFulfilment: 'Confirmar Atendimento', invalidOtp: 'OTP Inv\u00e1lido',
        invalidOtpMessage: 'O c\u00f3digo OTP n\u00e3o corresponde. Verifique e tente novamente.',
        orderFulfilled: 'Pedido Atendido', orderCancelled: 'Pedido Cancelado'
      }
    },
    reportAdditions: {
      fuelDelivery: { title: 'Relat\u00f3rio de Entrega de Combust\u00edvel', subtitle: 'Auto-detectado a partir de medi\u00e7\u00f5es do tanque PTS', noTanks: 'Nenhum tanque configurado' },
      generalMaestro: {
        title: 'Relat\u00f3rios Gerais Maestro', allPumps: 'Todas as Bombas', allGrades: 'Todos os Graus',
        all: 'Todos', paid: 'Pago', unpaid: 'N\u00e3o Pago', dashboard: 'Painel', transactions: 'Transa\u00e7\u00f5es',
        totalVolume: 'Volume Total', totalSales: 'Vendas Totais', avgPerTxn: 'M\u00e9dia por Txn',
        offlineTxns: 'Txns Offline', salesByFuelGrade: 'Vendas por Grau de Combust\u00edvel',
        salesByPump: 'Vendas e Volume por Bomba', fuelGradeBreakdown: 'Detalhe por Grau',
        fuelGrade: 'Grau de Combust\u00edvel', volumeL: 'Volume (L)', salesK: 'Vendas (K)',
        txnNo: 'N\u00ba Txn', nozzle: 'Bico', tcVolume: 'Volume TC', amountK: 'Valor (K)',
        tagRfid: 'Etiqueta (RFID)', flowRate: 'Vaz\u00e3o', offline: 'Offline',
        startTime: 'Hora In\u00edcio', endTime: 'Hora Fim', noData: 'Sem dados para o per\u00edodo selecionado',
        noTransactions: 'Nenhuma transa\u00e7\u00e3o encontrada'
      }
    },
    settingsAdditions: {
      stationConfigPanel: {
        alertText: 'Configure a identifica\u00e7\u00e3o da sua esta\u00e7\u00e3o. Para alterar a conex\u00e3o com o servidor, use a aba Conex\u00e3o com Servidor.',
        stationIdentification: 'Identifica\u00e7\u00e3o da Esta\u00e7\u00e3o', stationDetails: 'Detalhes da Esta\u00e7\u00e3o',
        stationId: 'ID da Esta\u00e7\u00e3o', stationName: 'Nome da Esta\u00e7\u00e3o',
        stationIdDesc: 'Identificador \u00fanico da sua esta\u00e7\u00e3o', stationNameDesc: 'Nome de exibi\u00e7\u00e3o da sua esta\u00e7\u00e3o',
        stationIdPlaceholder: 'ex., station-001', stationNamePlaceholder: 'ex., Esta\u00e7\u00e3o Rua Principal',
        saveConfiguration: 'Salvar Configura\u00e7\u00e3o', settingsSaved: 'Configura\u00e7\u00e3o Salva',
        settingsSavedMessage: 'A configura\u00e7\u00e3o da esta\u00e7\u00e3o foi atualizada com sucesso.',
        stationIdRequired: 'O ID da esta\u00e7\u00e3o \u00e9 obrigat\u00f3rio', stationNameRequired: 'O nome da esta\u00e7\u00e3o \u00e9 obrigat\u00f3rio'
      },
      accountPanel: {
        changePassword: 'Alterar Senha', changeUsername: 'Alterar Nome de Usu\u00e1rio',
        currentPassword: 'Senha Atual', newPassword: 'Nova Senha',
        confirmPassword: 'Confirmar Nova Senha', enterCurrentPassword: 'Digite a senha atual',
        atLeast6Chars: 'No m\u00ednimo 6 caracteres', repeatNewPassword: 'Repetir nova senha',
        updatePassword: 'Atualizar Senha',
        usernameChangeAlert: 'Alterar seu nome de usu\u00e1rio n\u00e3o far\u00e1 logout, mas seu pr\u00f3ximo login deve usar o novo nome.',
        newUsername: 'Novo Nome de Usu\u00e1rio', usernamePlaceholder: 'ex. john.doe',
        confirmIdentity: 'Confirme sua identidade', updateUsername: 'Atualizar Usu\u00e1rio',
        passwordUpdated: 'Senha Atualizada', usernameUpdated: 'Usu\u00e1rio Atualizado',
        failed: 'Falhou', passwordChangedSuccess: 'Sua senha foi alterada com sucesso.',
        required: 'Obrigat\u00f3rio', minSixChars: 'No m\u00ednimo 6 caracteres', passwordsMustMatch: 'As senhas n\u00e3o coincidem',
        requiredToConfirm: 'Obrigat\u00f3rio para confirmar identidade', minThreeChars: 'No m\u00ednimo 3 caracteres',
        usernameCharsAllowed: 'Apenas letras, n\u00fameros e . _ @ - s\u00e3o permitidos'
      }
    }
  },
  sw: {
    fuelPos: {
      accounts: {
        title: 'Fuel POS \u2014 Akaunti', newAccount: 'Akaunti Mpya', editAccount: 'Hariri Akaunti',
        createAccount: 'Unda Akaunti', saveChanges: 'Hifadhi Mabadiliko', searchPlaceholder: 'Tafuta akaunti\u2026',
        accountNo: 'Akaunti #', accountName: 'Jina la Akaunti', accountNumber: 'Nambari ya Akaunti',
        accountCompanyName: 'Akaunti / Kampuni', accountType: 'Aina ya Akaunti', contactPerson: 'Mtu wa Mawasiliano',
        billingAddress: 'Anwani ya Bili', creditLimitZmw: 'Kikomo cha Mkopo (ZMW)',
        paymentTermsDays: 'Masharti ya Malipo (siku)', openingBalanceZmw: 'Salio la Awali (ZMW)',
        billingCycle: 'Mzunguko wa Bili', balanceOutstanding: 'Salio / Inayodaiwa',
        creditLimit: 'Kikomo cha Mkopo', contact: 'Mawasiliano', totalAccounts: 'Jumla ya Akaunti',
        prepaid: 'Malipo ya Awali', postpaid: 'Malipo ya Baadaye', totalOutstanding: 'Jumla Inayodaiwa',
        weekly: 'Kila Wiki', monthly: 'Kila Mwezi', suspended: 'Imesimamishwa', closed: 'Imefungwa',
        noAccountsFound: 'Hakuna akaunti zilizopatikana.', required: 'Inahitajika',
        accountNameNumberRequired: 'Jina na nambari ya akaunti zinahitajika.'
      },
      fleet: {
        title: 'Fuel POS \u2014 Usimamizi wa Msafara', vehicles: 'Magari', drivers: 'Madereva',
        addVehicle: 'Ongeza Gari', editVehicle: 'Hariri Gari',
        addDriver: 'Ongeza Dereva', editDriver: 'Hariri Dereva',
        searchVehicles: 'Tafuta magari\u2026', searchDrivers: 'Tafuta madereva\u2026',
        plateNumber: 'Nambari ya Bamba', makeModel: 'Chapa / Mfano', allowedProduct: 'Bidhaa Inayoruhusiwa',
        capacity: 'Uwezo', dailyLimit: 'Kikomo cha Kila Siku', weeklyLimit: 'Kikomo cha Kila Wiki',
        tankCapacity: 'Uwezo wa Tangi (L)', dailyLimitL: 'Kikomo cha Kila Siku (L)',
        weeklyLimitL: 'Kikomo cha Kila Wiki (L)', noVehicles: 'Hakuna magari yaliyosajiliwa.',
        driverName: 'Jina la Dereva', phone: 'Simu', authMethod: 'Njia ya Uthibitisho',
        rfidTag: 'Lebo ya RFID', noDrivers: 'Hakuna madereva walilosajiliwa.',
        diesel: 'Dizeli', unleaded: 'Bila Risasi', both: 'Vyote Viwili', noLimit: 'Bila kikomo'
      },
      transactions: {
        title: 'Fuel POS \u2014 Miamala', allAccounts: 'Akaunti Zote', allTypes: 'Aina Zote',
        totalLitresDispensed: 'Jumla ya Lita Zilizotolewa', totalAmount: 'Kiasi Jumla',
        todayTransactions: 'Miamala ya Leo', dateTime: 'Tarehe na Wakati',
        reference: 'Kumbukumbu', vehicle: 'Gari', driver: 'Dereva',
        litres: 'Lita', balanceAfter: 'Salio Baada', auth: 'Uthibitisho',
        attendant: 'Mhudumu', noTransactions: 'Hakuna miamala iliyopatikana.'
      },
      statements: {
        title: 'Fuel POS \u2014 Taarifa za Akaunti', selectAccount: 'Chagua akaunti kuona taarifa yake.',
        selectAccountPlaceholder: 'Chagua akaunti\u2026', customerStatement: 'Taarifa ya Mteja',
        debitK: 'Debit (K)', creditK: 'Kredi (K)', balanceK: 'Salio (K)',
        totals: 'JUMLA', noTransactions: 'Hakuna miamala kwa akaunti hii.',
        totalFuel: 'Jumla Mafuta:', totalPaid: 'Jumla Iliyolipwa:', outstanding: 'Inayodaiwa:'
      },
      invoices: {
        title: 'Fuel POS \u2014 Ankara na Malipo', invoicesTab: 'Ankara', paymentsTab: 'Malipo',
        overdueAlert: 'Ankara Zilizochelewa', overdueMessage: 'Una ankara zilizochelewa. Tafadhali fuatilia na akaunti husika.',
        totalOutstanding: 'JUMLA INAYODAIWA', totalInvoices: 'JUMLA ANKARA', overdue: 'IMECHELEWA',
        invoiceNo: 'Ankara #', period: 'Kipindi', issued: 'Ilitolewa', due: 'Inamaliza',
        totalInclVat: 'Jumla (na VAT)', noInvoices: 'Hakuna ankara bado.',
        view: 'Angalia', printInvoice: 'Chapisha Ankara', subtotal: 'Jumla ndogo', vat: 'VAT (16%)',
        amountPaid: 'Kiasi Kilicholipwa', balanceDue: 'SALIO LINALODAIWA', totalReceived: 'JUMLA ILIYOPOKELEWA',
        recordPayment: 'Rekodi Malipo', enterPin: 'Weka PIN Kurekodi Malipo',
        enter8DigitPin: 'Weka PIN yako ya tarakimu 8 kuendelea',
        incorrectPin: 'PIN si sahihi. Tafadhali jaribu tena.',
        amountReceivedZmw: 'Kiasi Kilichopokelewa (ZMW)', notes: 'Maelezo', savePayment: 'Hifadhi Malipo',
        noPayments: 'Hakuna malipo yaliyorekodiwa.', bankTransfer: 'Uhamisho wa Benki', card: 'Kadi',
        required: 'Inahitajika', accountAmountRequired: 'Akaunti na kiasi vinahitajika.',
        paymentRecorded: 'Malipo Yamerekodiwa'
      },
      rules: {
        title: 'Fuel POS \u2014 Sheria za Kujaza', newRule: 'Sheria Mpya', viewOnly: 'Kusoma Tu',
        viewOnlyMessage: 'Sheria zinasimamiwaa na wasimamizi. Wasiliana na msimamizi wako kuunda au kubadilisha sheria.',
        totalRules: 'Jumla ya Sheria', activeRules: 'Sheria Zinazotumika', accountsCovered: 'Akaunti Zilizofunikwa',
        ruleName: 'Jina la Sheria', maxLitresTxn: 'Lita za Juu/Txn', maxAmountTxn: 'Kiasi cha Juu/Txn',
        allowedHours: 'Masaa Yanayoruhusiwa', freqPerDay: 'Mara/Siku', editRule: 'Hariri Sheria',
        newFuelingRule: 'Sheria Mpya ya Kujaza', ruleLabel: 'Jina / Lebo ya Sheria',
        maxLitresPerTxn: 'Lita za Juu kwa Muamala', maxAmountPerTxn: 'Kiasi cha Juu kwa Muamala (ZMW)',
        maxTxnsPerDay: 'Miamala ya Juu kwa Siku', allowedFrom: 'Inaruhusiwa Kutoka (saa)',
        allowedUntil: 'Hadi (saa)', ruleActive: 'Sheria Inafanya Kazi', noLimit: 'Bila kikomo',
        unlimited: 'Bila Mpaka', anyTime: 'Wakati Wowote', saveChanges: 'Hifadhi Mabadiliko',
        createRule: 'Unda Sheria', deleteRuleTitle: 'Futa Sheria ya Kujaza',
        deleteRuleConfirm: 'Una uhakika wa kufuta sheria hii? Kitendo hiki hakiwezi kutenduliwa.',
        deleteRuleBtn: 'Futa Sheria', noRules: 'Hakuna sheria za kujaza zilizofafanuliwa.',
        required: 'Inahitajika', accountRuleLabelRequired: 'Akaunti na lebo ya sheria vinahitajika.'
      },
      reports: {
        title: 'Fuel POS \u2014 Ripoti', totalLitres: 'Jumla ya Lita', totalRevenue: 'Mapato Jumla',
        activeAccounts: 'Akaunti Zinazotumika', creditAlerts: 'Arifa za Mkopo',
        consumptionByAccount: 'Matumizi ya Mafuta kwa Akaunti',
        vehicleConsumption: 'Ripoti ya Matumizi ya Magari',
        agingReport: 'Ripoti ya Madeni', litresDispensed: 'Lita Zilizotolewa',
        creditUsage: 'Matumizi ya Mkopo', current: 'ya Sasa', thirtyDays: 'Siku 0\u201330',
        sixtyDays: 'Siku 31\u201360', sixtyPlus: '60+ Siku', totalDue: 'Jumla Inayodaiwa',
        noVehicleData: 'Bado hakuna data ya magari.'
      },
      otpOrders: {
        title: 'Fuatilia Maagizo ya OTP', refresh: 'Onyesha upya maagizo',
        fulfil: 'Tekeleza agizo \u2014 weka OTP kuthibitisha', cancelOrder: 'Futa agizo',
        pendingAlert: 'Agizo(s) la OTP Linangoja Utekelezaji',
        pendingMessage: 'Wateja wanasubiri kwenye pampu. Thibitisha nambari ya OTP na ubonyeze alama ya kijani.',
        pending: 'Inasubiri', fulfilledToday: 'Zilizotekelezwa Leo', expired: 'Imekwisha Muda',
        searchPlaceholder: 'Tafuta agizo, akaunti, gari, OTP...',
        allStatuses: 'Hali Zote', fulfilled: 'Imetekelezwa', cancelled: 'Imefutwa',
        orderNo: 'Agizo #', vehicleDriver: 'Gari / Dereva', productQty: 'Bidhaa / Idadi',
        otpCode: 'Nambari ya OTP', createdAt: 'Iliundwa', pumpAttendant: 'Pampu / Mhudumu',
        noOrders: 'Hakuna maagizo ya OTP yaliyopatikana.', fulfilOrder: 'Tekeleza Agizo la OTP',
        order: 'Agizo', qty: 'Idadi', enterOtp: 'Weka Nambari ya OTP ya Mteja',
        pumpNumber: 'Nambari ya Pampu', attendantName: 'Jina la Mhudumu',
        otpDescription: 'Omba mteja kusoma nambari yake ya OTP', otpPlaceholder: 'OTP ya tarakimu 6',
        confirmFulfilment: 'Thibitisha Utekelezaji', invalidOtp: 'OTP si Sahihi',
        invalidOtpMessage: 'Nambari ya OTP haifanani. Angalia na ujaribu tena.',
        orderFulfilled: 'Agizo Limetekelezwa', orderCancelled: 'Agizo Limefutwa'
      }
    },
    reportAdditions: {
      fuelDelivery: { title: 'Ripoti ya Usambazaji wa Mafuta', subtitle: 'Inagunduliwa kiotomatiki kutoka vipimo vya tangi la PTS', noTanks: 'Hakuna matangi yaliyosanidiwa' },
      generalMaestro: {
        title: 'Ripoti za Jumla za Maestro', allPumps: 'Pampu Zote', allGrades: 'Darasa Zote',
        all: 'Zote', paid: 'Imelipwa', unpaid: 'Haijalipiwa', dashboard: 'Dashibodi', transactions: 'Miamala',
        totalVolume: 'Kiasi Jumla', totalSales: 'Mauzo Jumla', avgPerTxn: 'Wastani kwa Txn',
        offlineTxns: 'Txns za Nje ya Mtandao', salesByFuelGrade: 'Mauzo kwa Darasa la Mafuta',
        salesByPump: 'Mauzo na Kiasi kwa Pampu', fuelGradeBreakdown: 'Muhtasari wa Darasa',
        fuelGrade: 'Darasa la Mafuta', volumeL: 'Kiasi (L)', salesK: 'Mauzo (K)',
        txnNo: 'Nambari Txn', nozzle: 'Nozzle', tcVolume: 'Kiasi TC', amountK: 'Kiasi (K)',
        tagRfid: 'Lebo (RFID)', flowRate: 'Kiwango cha Mtiririko', offline: 'Nje ya Mtandao',
        startTime: 'Wakati wa Kuanza', endTime: 'Wakati wa Kumaliza', noData: 'Hakuna data kwa kipindi kilichochaguliwa',
        noTransactions: 'Hakuna miamala iliyopatikana'
      }
    },
    settingsAdditions: {
      stationConfigPanel: {
        alertText: 'Sanidi utambulisho wa kituo chako. Kubadilisha muunganisho wa seva, tumia kichupo cha Muunganisho wa Seva.',
        stationIdentification: 'Utambulisho wa Kituo', stationDetails: 'Maelezo ya Kituo',
        stationId: 'ID ya Kituo', stationName: 'Jina la Kituo',
        stationIdDesc: 'Kitambulishi cha kipekee cha kituo chako', stationNameDesc: 'Jina linaloonyeshwa la kituo chako',
        stationIdPlaceholder: 'mf., station-001', stationNamePlaceholder: 'mf., Kituo cha Barabara Kuu',
        saveConfiguration: 'Hifadhi Usanidi', settingsSaved: 'Mipangilio Imehifadhiwa',
        settingsSavedMessage: 'Usanidi wa kituo umesasishwa kwa mafanikio.',
        stationIdRequired: 'ID ya kituo inahitajika', stationNameRequired: 'Jina la kituo linahitajika'
      },
      accountPanel: {
        changePassword: 'Badilisha Nenosiri', changeUsername: 'Badilisha Jina la Mtumiaji',
        currentPassword: 'Nenosiri la Sasa', newPassword: 'Nenosiri Jipya',
        confirmPassword: 'Thibitisha Nenosiri Jipya', enterCurrentPassword: 'Weka nenosiri la sasa',
        atLeast6Chars: 'Angalau herufi 6', repeatNewPassword: 'Rudia nenosiri jipya',
        updatePassword: 'Sasisha Nenosiri',
        usernameChangeAlert: 'Kubadilisha jina la mtumiaji haitakufanya utoke, lakini kuingia kwako kunaofuata lazima kutumie jina jipya.',
        newUsername: 'Jina Jipya la Mtumiaji', usernamePlaceholder: 'mf. john.doe',
        confirmIdentity: 'Thibitisha utambulisho wako', updateUsername: 'Sasisha Mtumiaji',
        passwordUpdated: 'Nenosiri Limesasishwa', usernameUpdated: 'Mtumiaji Amesasishwa',
        failed: 'Imeshindwa', passwordChangedSuccess: 'Nenosiri lako limebadilishwa kwa mafanikio.',
        required: 'Inahitajika', minSixChars: 'Angalau herufi 6', passwordsMustMatch: 'Manenosiri hayafanani',
        requiredToConfirm: 'Inahitajika kuthibitisha utambulisho', minThreeChars: 'Angalau herufi 3',
        usernameCharsAllowed: 'Herufi, nambari na . _ @ - tu zinaruhusiwa'
      }
    }
  }
};

// Update all locale files
const locales = ['en', 'es', 'fr', 'pt', 'sw'];
for (const lang of locales) {
  const filePath = `./public/locales/${lang}/translation.json`;
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  
  if (lang === 'en') {
    data.fuelPos = fuelPosKeys;
    data.reports = { ...data.reports, ...reportAdditions };
    data.settings = { ...data.settings, ...settingsAdditions };
  } else {
    const t = translations[lang];
    data.fuelPos = t.fuelPos;
    data.reports = { ...data.reports, ...t.reportAdditions };
    data.settings = { ...data.settings, ...t.settingsAdditions };
  }
  
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  console.log(`${lang}: done`);
}
console.log('All locales updated.');
