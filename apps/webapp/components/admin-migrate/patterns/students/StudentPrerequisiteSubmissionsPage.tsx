"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { Text } from "@/components/admin-migrate/patterns/primitives/Text";
import { IconButton } from "@/components/admin-migrate/patterns/shared/IconButton";
import { CredentialFileModal } from "../classes/CredentialFile";
import { cardSurfaceStyle } from "@/components/admin-migrate/patterns/primitives/Card";
import { pixel, proportional, type TableColumn } from "@/components/admin-migrate/patterns/primitives/table";
import { GroupedTable } from "@/components/admin-migrate/patterns/grouped-table/GroupedTable";
import { PREREQUISITE_STATUS_COLOR, PREREQUISITE_STATUS_LABEL } from "../classes/prerequisiteStatus";
import type { StudentPrerequisiteSubmissionRow } from "./studentData";

export type StudentPrerequisiteSubmissionsPageProps = {
  rows: StudentPrerequisiteSubmissionRow[];
};

function buildColumns(
  onView: (row: StudentPrerequisiteSubmissionRow) => void,
): TableColumn<StudentPrerequisiteSubmissionRow>[] {
  return [
    {
      key: "submittedOn",
      header: "Submitted",
      width: pixel(120),
      renderCell: (row) => (
        <span style={{ color: "var(--linear-color-ink-subtle)" }}>{row.submittedOn || "—"}</span>
      ),
    },
    {
      key: "className",
      header: "Class",
      width: proportional(1, { minWidth: 160 }),
      renderCell: (row) => row.className,
    },
    {
      key: "type",
      header: "Prerequisite",
      width: proportional(1, { minWidth: 160 }),
      renderCell: (row) => row.type,
    },
    {
      key: "status",
      header: "Status",
      width: pixel(180),
      renderCell: (row) => (
        <span style={{ color: PREREQUISITE_STATUS_COLOR[row.status], fontSize: 13, fontWeight: 500 }}>
          {PREREQUISITE_STATUS_LABEL[row.status]}
        </span>
      ),
    },
    {
      key: "issuedOn",
      header: "Issued",
      width: pixel(120),
      renderCell: (row) => (
        <span style={{ color: "var(--linear-color-ink-subtle)" }}>{row.issuedOn || "—"}</span>
      ),
    },
    {
      key: "expiresOn",
      header: "Expires",
      width: pixel(120),
      renderCell: (row) => (
        <span style={{ color: "var(--linear-color-ink-subtle)" }}>{row.expiresOn || "Never"}</span>
      ),
    },
    {
      key: "file",
      header: "File",
      width: pixel(64),
      renderCell: (row) =>
        row.fileCredentialId ? (
          <IconButton
            label={`View ${row.type}`}
            variant="ghost"
            size="sm"
            icon={<Eye size={14} strokeWidth={1.75} />}
            onClick={() => onView(row)}
          />
        ) : (
          <span style={{ color: "var(--linear-color-ink-subtle)" }}>—</span>
        ),
    },
  ];
}

/** Full prerequisite submission history for one student, across every class. */
export function StudentPrerequisiteSubmissionsPage({ rows }: StudentPrerequisiteSubmissionsPageProps) {
  const [viewing, setViewing] = useState<StudentPrerequisiteSubmissionRow | null>(null);
  const columns = buildColumns(setViewing);

  return (
    <div style={{ boxSizing: "border-box", padding: "32px 24px 64px" }}>
      <div
        style={{
          ...cardSurfaceStyle,
          boxSizing: "border-box",
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <Text weight="semibold">Prerequisite submissions</Text>
        {rows.length ? (
          <GroupedTable data={rows} columns={columns} getRowKey={(row) => row.id} listChrome />
        ) : (
          <Text color="secondary">No prerequisite submissions yet.</Text>
        )}
      </div>
      <CredentialFileModal
        credentialId={viewing?.fileCredentialId ?? null}
        title={viewing?.type ?? "Document"}
        onClose={() => setViewing(null)}
      />
    </div>
  );
}
