/**
 * React Query hooks for RFID Tag Enrollment
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { env } from '@/config/env';
import { getStoredStationId, getStoredUser } from '@/lib/storage/secureStore';
import {
  getEnrollmentReader,
  registerEnrollmentReader,
  removeEnrollmentReader,
  testEnrollmentReader,
  getScannedTags,
  getPendingTags,
  registerTag,
  dismissTag,
  deleteTag,
  assignTag,
  unassignTag,
  getEnrollmentAttendants,
} from './enrollment.api';

function stationScope() {
  const user = getStoredUser();
  return [env.apiUrl, user?.companyId, user?.stationId || getStoredStationId()];
}

export const enrollmentKeys = {
  all: ['enrollment'] as const,
  reader: () => [...enrollmentKeys.all, 'reader'] as const,
  scanned: () => [...enrollmentKeys.all, 'scanned'] as const,
  pending: () => [...enrollmentKeys.all, 'pending'] as const,
  attendants: () => [...enrollmentKeys.all, 'attendants'] as const,
};

// ─── Queries ────────────────────────────────────────────────────

export function useEnrollmentReader() {
  return useQuery({
    queryKey: [...enrollmentKeys.reader(), ...stationScope()],
    queryFn: getEnrollmentReader,
    refetchInterval: 10_000, // poll connection status
  });
}

export function useScannedTags() {
  return useQuery({
    queryKey: [...enrollmentKeys.scanned(), ...stationScope()],
    queryFn: () => getScannedTags(100),
    refetchInterval: 3_000, // fast poll to catch new scans
  });
}

export function usePendingTags() {
  return useQuery({
    queryKey: [...enrollmentKeys.pending(), ...stationScope()],
    queryFn: getPendingTags,
    refetchInterval: 2_000, // fast poll to catch new scans
  });
}

export function useEnrollmentAttendants() {
  return useQuery({
    queryKey: [...enrollmentKeys.attendants(), ...stationScope()],
    queryFn: getEnrollmentAttendants,
    refetchInterval: 15_000,
  });
}

// ─── Mutations ──────────────────────────────────────────────────

export function useRegisterReader() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: registerEnrollmentReader,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: enrollmentKeys.reader() });
    },
  });
}

export function useRemoveReader() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: removeEnrollmentReader,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: enrollmentKeys.reader() });
    },
  });
}

export function useTestReader() {
  return useMutation({ mutationFn: testEnrollmentReader });
}

export function useAssignTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: assignTag,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: enrollmentKeys.scanned() });
      qc.invalidateQueries({ queryKey: enrollmentKeys.attendants() });
    },
  });
}

export function useUnassignTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: unassignTag,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: enrollmentKeys.scanned() });
      qc.invalidateQueries({ queryKey: enrollmentKeys.attendants() });
    },
  });
}

export function useRegisterTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: registerTag,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: enrollmentKeys.pending() });
      qc.invalidateQueries({ queryKey: enrollmentKeys.scanned() });
    },
  });
}

export function useDismissTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: dismissTag,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: enrollmentKeys.pending() });
    },
  });
}

export function useDeleteTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteTag,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: enrollmentKeys.scanned() });
    },
  });
}
