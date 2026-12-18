"use client";

import { useCallback, useEffect, useState } from "react";
import { createSupabaseClient } from "@midwestea/utils";
import type { PrerequisiteStatus } from "@midwestea/types";
import type { ClassPrerequisiteSubmission, StudentPrerequisiteRow } from "./classMocks";
import { itemStatusFromEvaluation } from "./prerequisiteStatus";
import { ClassInfoBox } from "./ClassInfoBox";
import { ClassDetailsCard } from "./ClassDetailsCard";
import { ClassPrerequisitesQueue } from "./ClassPrerequisitesQueue";
import { ClassPrerequisitesList } from "./ClassPrerequisitesList";
import { ClassActivityCard } from "./ClassActivityCard";
import { ClassDueInvoicesSection } from "./ClassDueInvoicesSection";
import { ClassRosterSection, type MissingPrerequisite } from "./ClassRosterSection";
import { ClassStudentPaymentsCard } from "./ClassStudentPaymentsCard";
import { ClassRevenueCard } from "./ClassRevenueCard";
import { useIsNewAdminMigrate } from "@/components/admin-migrate/patterns/client-templates/shared";
import { catalogKindForClass } from "../catalog/catalogMocks";
import { isClassClosed } from "./classTableColumns";
import {
  classDueInvoicesFor,
  classPrerequisiteQueueFor,
  classRevenueFor,
  type ClassActivityItem,
  type ClassDetail,
  type ClassRosterRow,
  type StudentToRemove,
} from "./classMocks";
import { useTransactions } from "../payments/useTransactions";
import type { StagingPrerequisiteType } from "@/lib/admin-migrate/prerequisites";

/** 24-column overview. Tweak `left` / `right` (must sum to `columns`). */
const OVERVIEW_GRID = {
  columns: 24,
  left: 17,
  right: 7,
  gap: 24,
} as const;

export type ClassOverviewPageProps = {
  classDetail: ClassDetail;
  roster: ClassRosterRow[];
  activity: ClassActivityItem[];
  onEditDetails?: () => void;
  onAddPrerequisite?: (name: string) => void;
  onRemoveStudent?: (student: StudentToRemove) => void;
  onGenerateCertificateForRow?: (row: ClassRosterRow) => void;
  prerequisiteTypes?: StagingPrerequisiteType[];
};

export function ClassOverviewPage({
  classDetail,
  roster,
  activity,
  onEditDetails,
  onAddPrerequisite,
  onRemoveStudent,
  onGenerateCertificateForRow,
  prerequisiteTypes,
}: ClassOverviewPageProps) {
  const live = useIsNewAdminMigrate();
  const { transactions } = useTransactions();
  const closed = isClassClosed(classDetail);
  const isCourse = catalogKindForClass(classDetail) === "Course";
  const showBanners = !closed && !isCourse;
  const canEdit = !closed;
  const revenue = live ? null : classRevenueFor(classDetail.id);
  const invoices = classDueInvoicesFor(classDetail.id, transactions);
  const [liveSubmissions, setLiveSubmissions] = useState<ClassPrerequisiteSubmission[]>([]);
  const submissions = live ? liveSubmissions : classPrerequisiteQueueFor(classDetail.id);
  const [unmetPrerequisiteStudentIds, setUnmetPrerequisiteStudentIds] = useState<Set<string>>(new Set());
  const [missingPrerequisitesByStudent, setMissingPrerequisitesByStudent] = useState<Map<string, MissingPrerequisite[]>>(
    new Map(),
  );
  const [livePrerequisiteRowsByStudent, setLivePrerequisiteRowsByStudent] = useState<
    Map<string, StudentPrerequisiteRow[]>
  >(new Map());
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [reviewSubmissionId, setReviewSubmissionId] = useState<string | null>(null);

  const refetchSubmissions = useCallback(async () => {
    if (!live) return;
    const supabase = await createSupabaseClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return;
    const response = await fetch("/api/admin/prerequisites/queue", {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!response.ok) return;
    const result = await response.json();
    if (!result.success) return;
    const rows = (result.rows ?? []) as Array<{
      credential_id: string;
      student_id: string;
      student_name: string;
      class_id: string | null;
      prerequisite_type_name: string;
      submitted_at: string;
    }>;
    setLiveSubmissions(
      rows
        .filter((row) => row.class_id === classDetail.id)
        .map((row) => ({
          id: row.credential_id,
          studentId: row.student_id,
          student: row.student_name,
          type: row.prerequisite_type_name,
          issuedOn: row.submitted_at,
          issuer: "Submitted by student",
        })),
    );
  }, [live, classDetail.id]);

  useEffect(() => {
    void refetchSubmissions();
  }, [refetchSubmissions]);

  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    (async () => {
      const supabase = await createSupabaseClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      const response = await fetch(
        `/api/admin/prerequisites/class-matrix?classId=${classDetail.id}`,
        { headers: { Authorization: `Bearer ${session.access_token}` } },
      );
      if (!response.ok) return;
      const result = await response.json();
      if (!result.success || cancelled) return;
      const rows = (result.payload?.rows ?? []) as Array<{
        student_id: string;
        evaluation: {
          allRequiredSatisfied: boolean;
          items: Array<{
            prerequisite_type_id: string;
            is_required: boolean;
            status: PrerequisiteStatus;
            prerequisite_type?: { name?: string } | null;
            credential?: { id: string; file_url: string | null } | null;
          }>;
        };
      }>;
      const missing = new Map<string, MissingPrerequisite[]>();
      for (const row of rows) {
        missing.set(
          row.student_id,
          row.evaluation.items
            .filter((item) => item.is_required && item.status === "missing")
            .map((item) => ({ typeId: item.prerequisite_type_id, name: item.prerequisite_type?.name ?? "Document" })),
        );
      }
      const liveRows = new Map<string, StudentPrerequisiteRow[]>();
      for (const row of rows) {
        liveRows.set(
          row.student_id,
          row.evaluation.items.map((item) => {
            const status = itemStatusFromEvaluation(item.status);
            const credentialId = item.credential?.id ?? null;
            return {
              type: item.prerequisite_type?.name ?? "Document",
              status,
              submissionId: status === "pending_review" ? credentialId : null,
              fileCredentialId: item.credential?.file_url ? credentialId : null,
            };
          }),
        );
      }
      setLivePrerequisiteRowsByStudent(liveRows);
      setMissingPrerequisitesByStudent(missing);
      setUnmetPrerequisiteStudentIds(
        new Set(rows.filter((row) => !row.evaluation.allRequiredSatisfied).map((row) => row.student_id)),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [live, classDetail.id]);

  // Certificate generation isn't tied to the class being closed — always selectable.
  const canSelectStudent = true;
  const selectedStudent = roster.find((row) => row.id === selectedStudentId) ?? null;

  function handleReviewPrerequisite(studentId: string) {
    const submission = submissions.find((row) => row.studentId === studentId);
    if (submission) setReviewSubmissionId(submission.id);
  }

  useEffect(() => {
    if (!selectedStudentId) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedStudentId(null);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selectedStudentId]);

  return (
    <div
      data-slot="class-content-page"
      className="class-overview-layout"
      style={{
        height: "100%",
        minHeight: 0,
        overflow: "hidden",
        boxSizing: "border-box",
        padding: "32px 24px 24px",
        display: "grid",
        gridTemplateColumns: `repeat(${OVERVIEW_GRID.columns}, minmax(0, 1fr))`,
        gap: OVERVIEW_GRID.gap,
        alignItems: "stretch",
      }}
    >
      <style>{`
        @media (max-width: 900px) {
          .class-overview-layout {
            overflow: auto !important;
            height: auto !important;
            align-items: start !important;
          }
          .class-overview-layout > [data-slot="class-overview-main"],
          .class-overview-layout > [data-slot="class-overview-rail"] {
            grid-column: 1 / -1 !important;
            overflow: visible !important;
            height: auto !important;
          }
        }
      `}</style>
      <div
        data-slot="class-overview-main"
        style={{
          gridColumn: `span ${OVERVIEW_GRID.left}`,
          display: "flex",
          flexDirection: "column",
          gap: OVERVIEW_GRID.gap,
          minWidth: 0,
          minHeight: 0,
          overflowY: "auto",
          paddingBottom: 40,
        }}
      >
        <ClassInfoBox classDetail={classDetail} />
        {showBanners ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: OVERVIEW_GRID.gap,
            }}
          >
            <ClassPrerequisitesQueue
              key={classDetail.id}
              classId={classDetail.id}
              submissions={submissions}
              reviewSubmissionId={reviewSubmissionId}
              onReviewClose={() => setReviewSubmissionId(null)}
              onReviewed={live ? () => void refetchSubmissions() : undefined}
            />
            <ClassDueInvoicesSection classId={classDetail.id} invoices={invoices} />
          </div>
        ) : !closed ? (
          <ClassPrerequisitesQueue
            key={classDetail.id}
            classId={classDetail.id}
            submissions={submissions}
            reviewSubmissionId={reviewSubmissionId}
            onReviewClose={() => setReviewSubmissionId(null)}
            onReviewed={live ? () => void refetchSubmissions() : undefined}
            hideBanner
          />
        ) : null}
        <ClassRosterSection
          rows={roster}
          classId={classDetail.id}
          selectedStudentId={canSelectStudent ? selectedStudentId : null}
          onSelectStudent={canSelectStudent ? setSelectedStudentId : undefined}
          onReviewPrerequisite={handleReviewPrerequisite}
          showCertificates
          showPrerequisites={!closed}
          onGenerateCertificateForRow={onGenerateCertificateForRow}
          submissions={submissions}
          unmetPrerequisiteStudentIds={live ? unmetPrerequisiteStudentIds : undefined}
          missingPrerequisitesByStudent={live ? missingPrerequisitesByStudent : undefined}
        />
      </div>
      <div
        data-slot="class-overview-rail"
        style={{
          gridColumn: `span ${OVERVIEW_GRID.right}`,
          display: "flex",
          flexDirection: "column",
          gap: OVERVIEW_GRID.gap,
          minWidth: 0,
          minHeight: 0,
          overflowY: "auto",
          paddingBottom: 40,
        }}
      >
        {canSelectStudent && selectedStudent ? (
          <ClassStudentPaymentsCard
            classId={classDetail.id}
            className={classDetail.title}
            student={selectedStudent}
            requiredPrerequisites={classDetail.prerequisites}
            livePrerequisites={live ? (livePrerequisiteRowsByStudent.get(selectedStudent.id) ?? []) : undefined}
            missingPrerequisiteTypeIds={
              live
                ? Object.fromEntries(
                    (missingPrerequisitesByStudent.get(selectedStudent.id) ?? []).map((item) => [item.name, item.typeId]),
                  )
                : undefined
            }
            onClose={() => setSelectedStudentId(null)}
            onRemove={(row) => onRemoveStudent?.(row)}
            onReviewPrerequisite={(submissionId) => setReviewSubmissionId(submissionId)}
            onGenerateCertificate={onGenerateCertificateForRow}
          />
        ) : (
          <>
            <ClassDetailsCard
              classDetail={classDetail}
              onEditDetails={canEdit ? onEditDetails : undefined}
            />
            {closed && revenue ? <ClassRevenueCard revenue={revenue} variant="total" /> : null}
            {isCourse && !closed && revenue ? (
              <ClassRevenueCard revenue={revenue} variant="active" />
            ) : null}
            <ClassPrerequisitesList
              key={classDetail.id}
              items={classDetail.prerequisites}
              editable={canEdit}
              classId={live ? classDetail.id : undefined}
              catalogTypes={prerequisiteTypes}
              onAdd={onAddPrerequisite}
            />
            <ClassActivityCard items={activity} />
          </>
        )}
      </div>
    </div>
  );
}
