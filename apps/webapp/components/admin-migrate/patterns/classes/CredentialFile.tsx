"use client";

import { useEffect, useState } from "react";
import { getSession } from "@/lib/auth";
import { Text } from "@/components/admin-migrate/patterns/primitives/Text";
import { Modal } from "@/components/admin-migrate/patterns/shared/Modal";

/**
 * Same-origin URL for an uploaded credential file, or an error flag.
 *
 * The file route needs a Bearer token, which an iframe can't send, so mint
 * the signed URL here and point the iframe at the same-origin /view proxy.
 */
export function useCredentialFileSrc(credentialId: string | null): { src: string | null; error: boolean } {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    setError(false);
    if (!credentialId) return;
    (async () => {
      try {
        const { session } = await getSession();
        if (!session) throw new Error("no session");
        const response = await fetch(`/api/prerequisites/credentials/${credentialId}/file`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        const result = await response.json();
        if (!result.success || !result.url) throw new Error(result.error || "no url");
        if (!cancelled) {
          setSrc(`/api/prerequisites/credentials/${credentialId}/view?src=${encodeURIComponent(result.url)}`);
        }
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [credentialId]);

  return { src, error };
}

/** The uploaded file in an iframe, with loading and missing-file states. */
export function CredentialFileFrame({ credentialId, title }: { credentialId: string; title: string }) {
  const { src, error } = useCredentialFileSrc(credentialId);
  if (src) {
    return <iframe src={src} title={title} style={{ width: "100%", height: "100%", border: "none" }} />;
  }
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
      <Text size="sm">{error ? "No file available for this submission." : "Loading file…"}</Text>
    </div>
  );
}

/** Read-only full-screen viewer for one uploaded credential file. */
export function CredentialFileModal({
  credentialId,
  title,
  onClose,
}: {
  credentialId: string | null;
  title: string;
  onClose: () => void;
}) {
  return (
    <Modal isOpen={credentialId != null} onClose={onClose} title={title} fullScreenInset={64}>
      {credentialId ? <CredentialFileFrame credentialId={credentialId} title={title} /> : null}
    </Modal>
  );
}
