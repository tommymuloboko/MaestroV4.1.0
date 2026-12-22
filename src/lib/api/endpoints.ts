/**
 * API Endpoints - mirrors backend at maestro-lite.onrender.com/api
 */
export const endpoints = {
  // Auth
  auth: {
    login: '/auth/login',
    logout: '/auth/logout',
    refresh: '/auth/refresh',
    me: '/auth/me',
    changePassword: '/auth/password',
    changeUsername: '/auth/username',
  },

  // Transactions (new unified endpoint)
  transactions: {
    list: '/transactions',
    get: (id: string) => `/transactions/${id}`,
    summary: (stationId: string) => `/transactions/summary/${stationId}`,
    verifiedSummary: '/transactions/verified/summary',
  },

  // Attendant Shifts
  shifts: {
    listByStation: (stationId: string) => `/stations/${stationId}/attendant-shifts`,
    get: (id: string) => `/attendant-shifts/${id}`,
    open: '/attendant-shifts/open',
    end: (id: string) => `/attendant-shifts/${id}/end`,
    closeDeclaration: (id: string) => `/attendant-shifts/${id}/close-declaration`,
    verify: (id: string) => `/attendant-shifts/${id}/verify`,
    dispute: (id: string) => `/attendant-shifts/${id}/dispute`,
    verification: (id: string) => `/attendant-shifts/${id}/verification`,
  },

  // Attendants
  attendants: {
    list: '/attendants',
    get: (id: string) => `/attendants/${id}`,
    create: '/attendants',
    update: (id: string) => `/attendants/${id}`,
    delete: (id: string) => `/attendants/${id}`,
  },


  // RFID Tags (new endpoints)
  rfidTags: {
    list: '/rfid/tags',
    get: (id: string) => `/rfid/tags/${id}`,
    create: '/rfid/tags',
    bulk: '/rfid/tags/bulk',
    assign: (id: string) => `/rfid/tags/${id}/assign`,
    unassign: (id: string) => `/rfid/tags/${id}/unassign`,
    status: (id: string) => `/rfid/tags/${id}/status`,
  },

  rfidTransactions: {
    list: '/rfid/transactions',
  },

  // PTS Reports (live from PTS controller with RFID attendant resolution)
  ptsLiveReports: {
    transactions: '/reports/transactions',
    byAttendant: '/reports/by-attendant',
    byFuelGrade: '/reports/by-fuel-grade',
    byPump: '/reports/by-pump',
    summary: '/reports/summary',
  },

  // Pumps (PTS system)
  pumps: {
    list: '/pts/pumps',
    get: (id: string) => `/pts/pumps/${id}`,
    status: '/pts/pumps',
    transactions: (id: string) => `/pts/pumps/${id}/transactions`,
  },

  // Tanks (PTS system)
  tanks: {
    list: '/pts/tanks',
    get: (id: string) => `/pts/tanks/${id}`,
    readings: (id: string) => `/pts/tanks/${id}/readings`,
    history: (id: string) => `/pts/tanks/${id}/history`,
    alerts: '/pts/tanks/alerts',
  },

  // PTS Reports
  ptsReports: {
    pumpTransactions: '/pts/reports/pump-transactions',
    tankMeasurements: '/pts/reports/tank-measurements',
    tankDeliveries: '/pts/reports/tank-deliveries',
  },

  // Reports - no dedicated endpoints; derived from shifts + transactions

  // Settings
  settings: {
    station: '/settings/station',
    paymentTypes: '/settings/payment-types',
    printers: '/settings/printers',
  },

  // Dashboard
  dashboard: {
    summary: '/dashboard/summary',
    alerts: '/dashboard/alerts',
    recentShifts: '/dashboard/recent-shifts',
  },

  // Station Shifts (backend /api/shifts)
  stationShifts: {
    list: '/shifts',
    get: (id: string) => `/shifts/${id}`,
    open: '/shifts',
    close: (id: string) => `/shifts/${id}/close`,
    assignAttendants: (id: string) => `/shifts/${id}/attendants`,
    getAttendants: (id: string) => `/shifts/${id}/attendants`,
    ptsSales: (id: string) => `/shifts/${id}/pts-sales`,
    submitCashup: (id: string) => `/shifts/${id}/cashup`,
    updateCashup: (id: string, pumpId: number) => `/shifts/${id}/cashup/${pumpId}`,
    enhancedCashup: (id: string) => `/shifts/${id}/enhanced-cashup`,
    getCashups: (id: string) => `/shifts/${id}/cashup`,
    summary: (id: string) => `/shifts/${id}/summary`,
  },

  // Debtors
  debtors: {
    list: '/debtors',
    get: (id: string) => `/debtors/${id}`,
    create: '/debtors',
    update: (id: string) => `/debtors/${id}`,
    delete: (id: string) => `/debtors/${id}`,
    adjustBalance: (id: string) => `/debtors/${id}/balance`,
  },

  // Debtor Transactions (new detailed tracking)
  debtorTransactions: {
    list: '/debtor-transactions',
    get: (id: string) => `/debtor-transactions/${id}`,
    create: '/debtor-transactions',
    update: (id: string) => `/debtor-transactions/${id}`,
    delete: (id: string) => `/debtor-transactions/${id}`,
    availablePts: (shiftId: string) => `/debtor-transactions/available-pts/${shiftId}`,
    shiftSummary: (shiftId: string) => `/debtor-transactions/shift-summary/${shiftId}`,
  },

  // Debtor Vehicles
  vehicles: {
    list: '/vehicles',
    get: (id: string) => `/vehicles/${id}`,
    create: '/vehicles',
    update: (id: string) => `/vehicles/${id}`,
    delete: (id: string) => `/vehicles/${id}`,
  },

  // Drivers
  drivers: {
    list: '/drivers',
    get: (id: string) => `/drivers/${id}`,
    create: '/drivers',
    update: (id: string) => `/drivers/${id}`,
    delete: (id: string) => `/drivers/${id}`,
  },

  // Fuel Grades / Prices (PTS-2)
  fuelGrades: {
    list: '/fuel-grades',
    prices: '/fuel-grades/prices',
    setPrices: '/fuel-grades/prices',
    schedules: '/fuel-grades/schedules',
    setSchedules: '/fuel-grades/schedules',
    pumpPrices: (pump: number) => `/fuel-grades/pump/${pump}/prices`,
    priceLog: '/fuel-grades/price-log',
  },

  // PTS pump control
  ptsControl: {
    pumps: '/pts/pumps',
    lockPump: (pump: number) => `/pts/pump/${pump}/lock`,
    unlockPump: (pump: number) => `/pts/pump/${pump}/unlock`,
    stopPump: (pump: number) => `/pts/pump/${pump}/stop`,
    suspendPump: (pump: number) => `/pts/pump/${pump}/suspend`,
    resumePump: (pump: number) => `/pts/pump/${pump}/resume`,
    emergencyStop: (pump: number) => `/pts/pump/${pump}/emergency-stop`,
    emergencyStopAll: '/pts/emergency-stop-all',
  },

  // Fuel Orders
  orders: {
    list: '/orders',
    get: (id: string) => `/orders/${id}`,
    create: '/orders',
    approve: (id: string) => `/orders/${id}/approve`,
    reject: (id: string) => `/orders/${id}/reject`,
    cancel: (id: string) => `/orders/${id}/cancel`,
    complete: (id: string) => `/orders/${id}/complete`,
    resendOtp: (id: string) => `/orders/${id}/resend-otp`,
  },

  // Health check
  health: '/health',

  // RFID Advanced Shifts
  rfidShifts: {
    list: '/rfid-shifts',
    get: (id: string) => `/rfid-shifts/${id}`,
    open: '/rfid-shifts',
    close: (id: string) => `/rfid-shifts/${id}/close`,
    transactions: (id: string) => `/rfid-shifts/${id}/transactions`,
    cashup: (id: string) => `/rfid-shifts/${id}/cashup`,
    cashups: (id: string) => `/rfid-shifts/${id}/cashups`,
    summary: (id: string) => `/rfid-shifts/${id}/summary`,
  },

  // RFID Tag Enrollment
  enrollment: {
    reader: '/enrollment/reader',
    readerTest: '/enrollment/reader/test',
    scanned: '/enrollment/scanned',
    pending: '/enrollment/pending',
    registerTag: '/enrollment/register-tag',
    dismiss: '/enrollment/dismiss',
    deleteTag: '/enrollment/tag',
    assign: '/enrollment/assign',
    unassign: '/enrollment/unassign',
    attendants: '/enrollment/attendants',
  },
} as const;

