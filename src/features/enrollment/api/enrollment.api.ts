/**
 * RFID Tag Enrollment API — calls /api/enrollment on the backend.
 */

import { api } from '@/lib/api/client';
import { endpoints } from '@/lib/api/endpoints';

// ─── DTOs ───────────────────────────────────────────────────────

export interface EnrollmentReaderDto {
  reader_id: number;
  reader_name: string;
  ip_address: string;
  port: number;
  device_address: number;
  location: string;
  is_active: boolean;
  purpose: string;
  connected: boolean;
  created_at: string;
  updated_at: string;
}

export interface ScannedTagDto {
  id: string;
  tag_number: string;
  label: string | null;
  attendant_id: string | null;
  attendant_name: string | null;
  is_active: boolean;
  registered_at: string | null;
  created_at: string;
}

export interface EnrollmentAttendantDto {
  id: string;
  full_name: string;
  tag_number: string | null;
  rfid_tag: string | null;
}

export interface EnrollmentScanEvent {
  tag_id: string;
  tag_number: string;
  attendant_id: string | null;
  attendant_name: string | null;
  is_new: boolean;
  is_registered: boolean;
  is_assigned: boolean;
  reader_id: number;
  timestamp: string;
}

export interface PendingTagDto {
  tag_number: string;
  station_id: string;
  company_id: string;
  reader_id: number;
  scanned_at: string;
}

// ─── API Functions ──────────────────────────────────────────────

export async function getEnrollmentReader() {
  return api.get<{ success: boolean; reader: EnrollmentReaderDto | null }>(
    endpoints.enrollment.reader
  );
}

export async function registerEnrollmentReader(body: {
  reader_name: string;
  ip_address: string;
  port?: number;
  device_address?: number;
}) {
  return api.post<{ success: boolean; reader: EnrollmentReaderDto }>(
    endpoints.enrollment.reader,
    body
  );
}

export async function removeEnrollmentReader() {
  return api.delete<{ success: boolean }>(endpoints.enrollment.reader);
}

export async function testEnrollmentReader(body: { ip_address: string; port?: number }) {
  return api.post<{ success: boolean; error?: string }>(
    endpoints.enrollment.readerTest,
    body
  );
}

export async function getScannedTags(limit = 50) {
  return api.get<{ success: boolean; count: number; tags: ScannedTagDto[] }>(
    endpoints.enrollment.scanned,
    { params: { limit } }
  );
}

export async function assignTag(body: { tag_id: string; attendant_id: string }) {
  return api.post<{ success: boolean; tag: ScannedTagDto }>(
    endpoints.enrollment.assign,
    body
  );
}

export async function unassignTag(body: { tag_id: string }) {
  return api.post<{ success: boolean; tag: ScannedTagDto }>(
    endpoints.enrollment.unassign,
    body
  );
}

export async function getEnrollmentAttendants() {
  return api.get<{ success: boolean; attendants: EnrollmentAttendantDto[] }>(
    endpoints.enrollment.attendants
  );
}

export async function getPendingTags() {
  return api.get<{ success: boolean; count: number; pending: PendingTagDto[] }>(
    endpoints.enrollment.pending
  );
}

export async function registerTag(body: { tag_number: string }) {
  return api.post<{ success: boolean; message: string; tag: ScannedTagDto }>(
    endpoints.enrollment.registerTag,
    body
  );
}

export async function dismissTag(body: { tag_number: string }) {
  return api.post<{ success: boolean; message: string }>(
    endpoints.enrollment.dismiss,
    body
  );
}

export async function deleteTag(tagId: string) {
  return api.delete<{ success: boolean; message: string }>(
    `${endpoints.enrollment.deleteTag}/${tagId}`
  );
}
