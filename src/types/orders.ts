/** Fuel Order statuses */
export type OrderStatus = 'pending' | 'approved' | 'dispensing' | 'completed' | 'rejected' | 'cancelled';

/** A fuel order placed by an account holder */
export interface FuelOrder {
  id: string;
  orderNumber: string;
  siteId: string;
  vehiclePlate: string;
  driverName: string;
  driverPhone: string;
  fuelGrade: string;
  litresAllocated: number;
  litresDispensed: number;
  tankCapacity: number | null;
  odometer: number | null;
  status: OrderStatus;
  otp: string | null;
  otpSentAt: string | null;
  accountHolderId: string;
  accountHolderName: string;
  approvedById: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  rejectedReason: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
