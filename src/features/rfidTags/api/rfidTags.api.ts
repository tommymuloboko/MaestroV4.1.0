/**
 * RFID Tags API - calls /api/rfid/tags on the backend.
 */

import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';

// ─── Types ──────────────────────────────────────────────────────

export interface RfidTagDto {
  id: number | string;
  company_id?: string;
  station_id?: string;
  tag_number: string;
  label: string | null;
  is_active: boolean;
  attendant_id: string | null;
  attendant_name: string | null;
  attendant_no: string | null;
  assigned_at: string | null;
  deactivated_at: string | null;
  registered_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface RegisterTagPayload {
  tag_number: string;
  label?: string;
  notes?: string;
}

export interface BulkRegisterTagPayload {
  tags: { tag_number: string; label?: string }[];
}

export interface AssignTagPayload {
  attendant_id: string;
}

export interface UpdateTagStatusPayload {
  is_active: boolean;
  reason?: string;
}

// ─── Response Types ─────────────────────────────────────────────

interface TagsListResponse {
  success: boolean;
  count: number;
  tags: RfidTagDto[];
}

interface TagResponse {
  success: boolean;
  tag: RfidTagDto;
  message?: string;
}

interface BulkRegisterResponse {
  success: boolean;
  message: string;
  registered: RfidTagDto[];
  errors?: { tag_number: string; error: string }[];
}

// ─── API Functions ──────────────────────────────────────────────

export async function getRfidTags(params?: {
  is_active?: boolean;
  assigned?: boolean;
}): Promise<RfidTagDto[]> {
  const res = await api.get<TagsListResponse>(endpoints.rfidTags.list, {
    params: {
      ...(params?.is_active !== undefined && { is_active: String(params.is_active) }),
      ...(params?.assigned !== undefined && { assigned: String(params.assigned) }),
    },
  });
  return res.tags ?? [];
}

export async function getRfidTag(id: string): Promise<RfidTagDto> {
  const res = await api.get<TagResponse>(endpoints.rfidTags.get(id));
  return res.tag;
}

export async function registerRfidTag(data: RegisterTagPayload): Promise<RfidTagDto> {
  const res = await api.post<TagResponse>(endpoints.rfidTags.create, data);
  return res.tag;
}

export async function bulkRegisterRfidTags(data: BulkRegisterTagPayload): Promise<BulkRegisterResponse> {
  return api.post<BulkRegisterResponse>(endpoints.rfidTags.bulk, data);
}

export async function assignRfidTag(id: string, data: AssignTagPayload): Promise<RfidTagDto> {
  const res = await api.put<TagResponse>(endpoints.rfidTags.assign(id), data);
  return res.tag;
}

export async function unassignRfidTag(id: string): Promise<RfidTagDto> {
  const res = await api.put<TagResponse>(endpoints.rfidTags.unassign(id));
  return res.tag;
}

export async function updateRfidTagStatus(id: string, data: UpdateTagStatusPayload): Promise<RfidTagDto> {
  const res = await api.put<TagResponse>(endpoints.rfidTags.status(id), data);
  return res.tag;
}
