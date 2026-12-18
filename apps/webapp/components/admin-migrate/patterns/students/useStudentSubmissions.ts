"use client";

import { useCallback, useEffect, useState } from "react";
import { getSession } from "@/lib/auth";
import type { StudentSubmissionRow } from "@/lib/admin-prerequisites";
import type { ClassPrerequisiteSubmission } from "../classes/classMocks";
import { itemStatusFromReview } from "../classes/prerequisiteStatus";
import type { StudentPrerequisiteSubmissionRow } from "./studentData";
import type { StudentDocument } from "./types";

/**
 * Live mode: every prerequisite submission for one student, newest first,
 * from /api/admin/prerequisites/student. Returns [] while loading or when
 * `enabled` is false (demo mode).
 */
export function useStudentSubmissions(studentId: string, enabled: boolean) {
  const [rows, setRows] = useState<StudentSubmissionRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refetch = useCallback(async () => {
    if (!enabled) return;
    try {
      const { session } = await getSession();
      if (!session) return;
      const response = await fetch(
        `/api/admin/prerequisites/student?studentId=${encodeURIComponent(studentId)}`,
        { headers: { Authorization: `Bearer ${session.access_token}` } },
      );
      if (!response.ok) return;
      const result = await response.json();
      if (result.success) setRows((result.rows ?? []) as StudentSubmissionRow[]);
    } finally {
      setLoaded(true);
    }
  }, [studentId, enabled]);

  useEffect(() => {
    setRows([]);
    setLoaded(false);
    void refetch();
  }, [refetch]);

  return { rows, loaded, refetch };
}

/** "Nov 18, 2026" from a timestamp or a date-only string (no timezone shift). */
export function formatSubmissionDate(value: string | null): string | undefined {
  if (!value) return undefined;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function toSubmissionHistoryRow(row: StudentSubmissionRow): StudentPrerequisiteSubmissionRow {
  return {
    id: row.credential_id,
    classId: row.class_id ?? "",
    className: row.class_name ?? "—",
    type: row.prerequisite_type_name,
    status: itemStatusFromReview(row.review_status, row.expires_at),
    issuedOn: formatSubmissionDate(row.issued_at),
    expiresOn: formatSubmissionDate(row.expires_at),
    submittedOn: formatSubmissionDate(row.submitted_at),
    rejectionReason: row.rejection_reason ?? undefined,
    fileCredentialId: row.has_file ? row.credential_id : null,
  };
}

/** The current (non-replaced) uploaded file for each prerequisite, as profile documents. */
export function toStudentDocuments(rows: StudentSubmissionRow[]): StudentDocument[] {
  return rows
    .filter((row) => row.has_file && row.review_status !== "superseded")
    .map((row) => ({
      id: row.credential_id,
      studentId: row.student_id,
      kind: "upload" as const,
      name: row.prerequisite_type_name,
      href: "",
      classId: row.class_id ?? undefined,
      date: formatSubmissionDate(row.submitted_at) ?? "",
      credentialId: row.credential_id,
    }));
}

/** Submissions awaiting review, in the shape the review queue expects. */
export function toPendingSubmissions(
  rows: StudentSubmissionRow[],
  studentName: string,
): ClassPrerequisiteSubmission[] {
  return rows
    .filter((row) => row.review_status === "pending")
    .map((row) => ({
      id: row.credential_id,
      studentId: row.student_id,
      student: studentName,
      type: row.prerequisite_type_name,
      issuedOn: formatSubmissionDate(row.submitted_at) ?? "",
      issuer: "Submitted by student",
    }));
}
