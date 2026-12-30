/**
 * React Query hooks for RFID Tags CRUD.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { env } from '@/config/env';
import {
  getRfidTags,
  getRfidTag,
  registerRfidTag,
  bulkRegisterRfidTags,
  assignRfidTag,
  unassignRfidTag,
  updateRfidTagStatus,
  type RegisterTagPayload,
  type BulkRegisterTagPayload,
  type AssignTagPayload,
  type UpdateTagStatusPayload,
} from './rfidTags.api';

// ─── Query Keys ─────────────────────────────────────────────────

export const rfidTagKeys = {
  all: ['rfidTags'] as const,
  lists: () => [...rfidTagKeys.all, 'list'] as const,
  detail: (id: string) => [...rfidTagKeys.all, 'detail', id] as const,
} as const;

// ─── Queries ────────────────────────────────────────────────────

export function useStationRfidTags(company: string, station: string) {
  return useQuery({
    queryKey: [...rfidTagKeys.lists(), env.apiUrl, company, station],
    queryFn: () => getRfidTags(),
    select: tags => tags.filter(tag =>
      (!tag.station_id || tag.station_id === station) && (!tag.company_id || tag.company_id === company)),
    enabled: !!station && !!company,
    refetchInterval: 3000,
    retry: false,
  });
}

export function useRfidTags(params?: { is_active?: boolean; assigned?: boolean }) {
  return useQuery({
    queryKey: [...rfidTagKeys.lists(), params],
    queryFn: () => getRfidTags(params),
  });
}

export function useRfidTag(id: string | undefined) {
  return useQuery({
    queryKey: rfidTagKeys.detail(id ?? ''),
    queryFn: () => getRfidTag(id!),
    enabled: !!id,
  });
}

// ─── Mutations ──────────────────────────────────────────────────

export function useRegisterRfidTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: RegisterTagPayload) => registerRfidTag(data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfidTagKeys.lists() });
    },
  });
}

export function useBulkRegisterRfidTags() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: BulkRegisterTagPayload) => bulkRegisterRfidTags(data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfidTagKeys.lists() });
    },
  });
}

export function useAssignRfidTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: AssignTagPayload }) =>
      assignRfidTag(id, data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfidTagKeys.lists() });
    },
  });
}

export function useUnassignRfidTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unassignRfidTag(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfidTagKeys.lists() });
    },
  });
}

export function useUpdateRfidTagStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateTagStatusPayload }) =>
      updateRfidTagStatus(id, data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: rfidTagKeys.lists() });
    },
  });
}
