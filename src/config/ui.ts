export const appName = 'Maestro-Lite';

export const limits = {
  maxTransactionsPerPage: 50,
  maxShiftsPerPage: 20,
  maxReportsPerPage: 100,
} as const;

export const pollingIntervals = {
  pumps: 5000, // 5 seconds
  tanks: 30000, // 30 seconds
  connectivity: 10000, // 10 seconds
} as const;
