/**
 * React Query hooks for Attendants CRUD.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getAttendants,
  getAttendant,
  createAttendant,
  updateAttendant,
  deleteAttendant,
  type CreateAttendantPayload,
  type UpdateAttendantPayload,
} from './attendants.api';

// ─── Query Keys ─────────────────────────────────────────────────

export const attendantKeys = {
  all: ['attendants'] as const,
  lists: () => [...attendantKeys.all, 'list'] as const,
  detail: (id: string) => [...attendantKeys.all, 'detail', id] as const,
} as const;

// ─── Queries ────────────────────────────────────────────────────

export function useAttendants(params?: { station_id?: string; search?: string }) {
  return useQuery({
    queryKey: [...attendantKeys.lists(), params],
    queryFn: () => getAttendants(params),
  });
}

export function useAttendant(id: string | undefined) {
  return useQuery({
    queryKey: attendantKeys.detail(id ?? ''),
    queryFn: () => getAttendant(id!),
    enabled: !!id,
  });
}

// ─── Mutations ──────────────────────────────────────────────────

export function useCreateAttendant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateAttendantPayload) => createAttendant(data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: attendantKeys.lists() });
    },
  });
}

export function useUpdateAttendant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateAttendantPayload }) =>
      updateAttendant(id, data),
    onSuccess: (_result, { id }) => {
      void qc.invalidateQueries({ queryKey: attendantKeys.lists() });
      void qc.invalidateQueries({ queryKey: attendantKeys.detail(id) });
    },
  });
}

export function useDeleteAttendant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteAttendant(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: attendantKeys.lists() });
    },
  });
}
