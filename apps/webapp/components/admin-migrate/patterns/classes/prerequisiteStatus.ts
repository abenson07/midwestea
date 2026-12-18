import type { CredentialReviewStatus, PrerequisiteStatus } from "@midwestea/types";
import type { PrerequisiteItemStatus } from "./classMocks";

/** Single source of truth for prerequisite status labels + badge colors. */
export const PREREQUISITE_STATUS_LABEL: Record<PrerequisiteItemStatus, string> = {
  not_started: "Not started",
  pending_review: "Pending review",
  approved: "Approved",
  expired: "Expired",
  needs_resubmission: "Needs resubmission",
  optional: "Optional",
  expires_before_class_starts: "Expires before class starts",
  superseded: "Replaced",
};

export const PREREQUISITE_STATUS_COLOR: Record<PrerequisiteItemStatus, string> = {
  not_started: "#8a8f98",
  pending_review: "#f2994a",
  approved: "#27a644",
  expired: "#eb5757",
  needs_resubmission: "#eb5757",
  optional: "#8a8f98",
  expires_before_class_starts: "#f2c94c",
  superseded: "#8a8f98",
};

/** Maps the real class evaluator's status onto the admin UI's status set. */
export function itemStatusFromEvaluation(status: PrerequisiteStatus): PrerequisiteItemStatus {
  switch (status) {
    case "satisfied":
      return "approved";
    case "expired":
      return "expired";
    case "pending_review":
      return "pending_review";
    case "rejected":
      return "needs_resubmission";
    case "not_required":
      return "optional";
    case "expiring_before_class":
      return "expires_before_class_starts";
    case "missing":
    default:
      return "not_started";
  }
}

/** Maps one stored submission's review status onto the admin UI's status set. */
export function itemStatusFromReview(
  reviewStatus: CredentialReviewStatus,
  expiresAt: string | null,
): PrerequisiteItemStatus {
  if (reviewStatus === "pending") return "pending_review";
  if (reviewStatus === "rejected") return "needs_resubmission";
  if (reviewStatus === "superseded") return "superseded";
  if (expiresAt && expiresAt < new Date().toISOString().slice(0, 10)) return "expired";
  return "approved";
}
