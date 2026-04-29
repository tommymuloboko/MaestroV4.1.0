/** Single fuel grade from PTS-2 */
export interface FuelGrade {
  Id: number;
  Name: string;
  Price: number;
  ExpansionCoefficient?: number;
}

/** Response from GET /api/fuel-grades and GET /api/fuel-grades/prices */
export interface FuelGradesResponse {
  success: boolean;
  timestamp: string;
  fuel_grades: FuelGrade[];
}

/** Schedule slot from PTS-2 price scheduler */
export interface PriceSchedule {
  Id: number;
  Enabled: boolean;
  FuelGradeId: number;
  Price: number;
  DateTime: string; // YYYY-MM-DDThh:mm:ss
  EveryMonday: boolean;
  EveryTuesday: boolean;
  EveryWednesday: boolean;
  EveryThursday: boolean;
  EveryFriday: boolean;
  EverySaturday: boolean;
  EverySunday: boolean;
}

/** Response from GET /api/fuel-grades/schedules */
export interface SchedulesResponse {
  success: boolean;
  timestamp: string;
  max_slots: number;
  used_slots: number;
  schedules: PriceSchedule[];
  pts_offline?: boolean;
}

/** A row from price_change_log */
export interface PriceChangeLog {
  id: string;
  fuel_grade_id: number;
  fuel_grade_name: string | null;
  new_price: number;
  changed_by: string;
  change_type: 'immediate' | 'scheduled' | 'recurring';
  scheduled_at: string | null;
  created_at: string;
}

/** Response from GET /api/fuel-grades/price-log */
export interface PriceLogResponse {
  success: boolean;
  count: number;
  log: PriceChangeLog[];
}

/** PTS pump status (from /api/pts/pumps) */
export interface PumpStatus {
  number: number;
  state: string;
  nozzle?: number;
  fuelGrade?: string;
  volume?: number;
  amount?: number;
  price?: number;
}
