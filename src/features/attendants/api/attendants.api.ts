/**
 * Attendants API - calls /api/attendants on the backend.
 */

import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';

export interface AttendantDto {
  id: string;
  company_id: string;
  station_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  nrc: string | null;
  country: string;
  is_active?: boolean;
  blocked?: boolean;
  created_at: string;
  tag_number?: string | null;
  start_date?: string | null;
  profile_notes?: string | null;
}

export interface CreateAttendantPayload {
  start_date?: string;
  profile_notes?: string;
  company_id: string;
  station_id: string;
  full_name: string;
  phone?: string;
  email?: string;
  nrc?: string;
  country?: string;
}

export interface UpdateAttendantPayload {
  start_date?: string;
  profile_notes?: string;
  full_name?: string;
  phone?: string;
  email?: string;
  nrc?: string;
  country?: string;
}

interface AttendantsListResponse {
  success: boolean;
  count: number;
  attendants: AttendantDto[];
}

interface AttendantResponse {
  success: boolean;
  attendant: AttendantDto;
}

// ─── API Functions ──────────────────────────────────────────────

export async function getAttendants(params?: {
  company_id?: string;
  station_id?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<AttendantDto[]> {
  const res = await api.get<AttendantsListResponse>(endpoints.attendants.list, {
    params: {
      limit: params?.limit ?? 100,
      offset: params?.offset ?? 0,
      ...(params?.company_id && { company_id: params.company_id }),
      ...(params?.station_id && { station_id: params.station_id }),
      ...(params?.search && { search: params.search }),
    },
  });
  return res.attendants ?? [];
}

export async function getAttendant(id: string): Promise<AttendantDto> {
  const res = await api.get<AttendantResponse>(endpoints.attendants.get(id));
  return res.attendant;
}

export async function createAttendant(data: CreateAttendantPayload): Promise<AttendantDto> {
  const res = await api.post<AttendantResponse>(endpoints.attendants.create, data);
  return res.attendant;
}

export async function updateAttendant(id: string, data: UpdateAttendantPayload): Promise<AttendantDto> {
  const res = await api.put<AttendantResponse>(endpoints.attendants.update(id), data);
  return res.attendant;
}

export async function deleteAttendant(id: string): Promise<void> {
  await api.delete(endpoints.attendants.delete(id));
}
