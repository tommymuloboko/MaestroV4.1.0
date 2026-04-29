export const queryKeys = {
  // Auth
  auth: {
    all: ['auth'] as const,
    user: () => [...queryKeys.auth.all, 'user'] as const,
  },

  // Dashboard
  dashboard: {
    all: ['dashboard'] as const,
    summary: () => [...queryKeys.dashboard.all, 'summary'] as const,
    alerts: () => [...queryKeys.dashboard.all, 'alerts'] as const,
    pumpPerformance: (dayKey: string) => [...queryKeys.dashboard.all, 'pumpPerformance', dayKey] as const,
  },

  // Shifts
  shifts: {
    all: ['shifts'] as const,
    lists: () => [...queryKeys.shifts.all, 'list'] as const,
    list: (filters: unknown) => [...queryKeys.shifts.lists(), filters] as const,
    details: () => [...queryKeys.shifts.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.shifts.details(), id] as const,
  },

  // Transactions (new /api/transactions endpoint)
  transactions: {
    all: ['transactions'] as const,
    lists: () => [...queryKeys.transactions.all, 'list'] as const,
    list: (filters: unknown) => [...queryKeys.transactions.lists(), filters] as const,
    summary: (stationId?: string) => [...queryKeys.transactions.all, 'summary', stationId] as const,
    verifiedSummary: (stationId?: string) => [...queryKeys.transactions.all, 'verifiedSummary', stationId] as const,
  },

  // Pumps
  pumps: {
    all: ['pumps'] as const,
    list: () => [...queryKeys.pumps.all, 'list'] as const,
    detail: (id: string) => [...queryKeys.pumps.all, 'detail', id] as const,
    status: () => [...queryKeys.pumps.all, 'status'] as const,
    transactions: (id: string) => [...queryKeys.pumps.all, 'transactions', id] as const,
  },

  // Tanks
  tanks: {
    all: ['tanks'] as const,
    list: () => [...queryKeys.tanks.all, 'list'] as const,
    detail: (id: string) => [...queryKeys.tanks.all, 'detail', id] as const,
    readings: (id: string) => [...queryKeys.tanks.all, 'readings', id] as const,
    alerts: () => [...queryKeys.tanks.all, 'alerts'] as const,
  },

  // Reports
  reports: {
    all: ['reports'] as const,
    shiftSummary: (filters: unknown) => [...queryKeys.reports.all, 'shiftSummary', filters] as const,
    dailySales: (filters: unknown) => [...queryKeys.reports.all, 'dailySales', filters] as const,
    attendantPerformance: (filters: unknown) => [...queryKeys.reports.all, 'attendantPerformance', filters] as const,
    pumpTotals: (filters: unknown) => [...queryKeys.reports.all, 'pumpTotals', filters] as const,
    tankInventory: () => [...queryKeys.reports.all, 'tankInventory'] as const,
    variance: (filters: unknown) => [...queryKeys.reports.all, 'variance', filters] as const,
    debtorsTransactions: (filters: unknown) => [...queryKeys.reports.all, 'debtorsTransactions', filters] as const,
  },

  // PTS Live Reports
  ptsLiveReports: {
    all: ['ptsLiveReports'] as const,
    transactions: (params: unknown) => [...queryKeys.ptsLiveReports.all, 'transactions', params] as const,
    byAttendant: (params: unknown) => [...queryKeys.ptsLiveReports.all, 'byAttendant', params] as const,
    byFuelGrade: (params: unknown) => [...queryKeys.ptsLiveReports.all, 'byFuelGrade', params] as const,
    byPump: (params: unknown) => [...queryKeys.ptsLiveReports.all, 'byPump', params] as const,
    summary: (params: unknown) => [...queryKeys.ptsLiveReports.all, 'summary', params] as const,
  },

  // Settings
  settings: {
    all: ['settings'] as const,
    station: () => [...queryKeys.settings.all, 'station'] as const,
    attendants: () => [...queryKeys.settings.all, 'attendants'] as const,
    paymentTypes: () => [...queryKeys.settings.all, 'paymentTypes'] as const,
    printers: () => [...queryKeys.settings.all, 'printers'] as const,
  },
} as const;
