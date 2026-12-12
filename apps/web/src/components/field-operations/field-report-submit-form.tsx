"use client";

import { useState, type FormEvent } from "react";
import { apiClient } from "@/lib/api-client";
import type { TaskAssignment } from "./types";

type Props = {
  campaignId: string;
  taskId: string;
  assignments: TaskAssignment[];
  onCancel: () => void;
  onSuccess: () => Promise<void> | void;
};

async function parseError(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json();
    if (Array.isArray(body?.message)) return body.message.join(", ");
    return body?.message || fallback;
  } catch {
    return fallback;
  }
}

function getMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function FieldReportSubmitForm({
  campaignId,
  taskId,
  assignments,
  onCancel,
  onSuccess,
}: Props) {
  const [assignmentId, setAssignmentId] = useState(
    assignments[0]?.id ?? "",
  );
  const [summary, setSummary] = useState("");
  const [evidenceUrls, setEvidenceUrls] = useState<string[]>([""]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!assignmentId) {
      setError("Choose an assignment to report on.");
      return;
    }
    if (summary.trim().length < 5) {
      setError("Please provide a longer summary.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const cleanUrls = evidenceUrls
        .map((u) => u.trim())
        .filter((u) => u.length > 0);

      const res = await apiClient(
        `/campaigns/${campaignId}/assignments/${assignmentId}/reports`,
        {
          method: "POST",
          body: JSON.stringify({
            summary: summary.trim(),
            evidenceUrls: cleanUrls.length > 0 ? cleanUrls : undefined,
          }),
        },
      );
      if (!res.ok) {
        throw new Error(await parseError(res, "Unable to submit report."));
      }
      await onSuccess();
    } catch (err) {
      setError(getMessage(err, "Unable to submit report."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="field-report-form" onSubmit={handleSubmit}>
      {error && (
        <div className="field-report-form-error" role="alert">
          {error}
        </div>
      )}

      <div className="field-report-form-row">
        <label htmlFor="report-assignment">Assignment</label>
        <select
          id="report-assignment"
          value={assignmentId}
          onChange={(e) => setAssignmentId(e.target.value)}
          disabled={saving}
        >
          {assignments.length === 0 && (
            <option value="">No assignments available</option>
          )}
          {assignments.map((a) => {
            const label =
              a.targetType === "PERSONNEL"
                ? a.personnel?.fullName ?? "Personnel"
                : `Team · ${a.team?.name ?? "Team"}`;
            return (
              <option key={a.id} value={a.id}>
                {label}
              </option>
            );
          })}
        </select>
      </div>

      <div className="field-report-form-row">
        <label htmlFor="report-summary">Summary</label>
        <textarea
          id="report-summary"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          rows={4}
          maxLength={5000}
          disabled={saving}
          required
        />
      </div>

      <div className="field-report-form-row">
        <label>Evidence URLs (optional)</label>
        {evidenceUrls.map((url, idx) => (
          <div key={idx} className="field-report-evidence-row">
            <input
              type="url"
              value={url}
              onChange={(e) => {
                const next = [...evidenceUrls];
                next[idx] = e.target.value;
                setEvidenceUrls(next);
              }}
              placeholder="https://example.com/photo.jpg"
              disabled={saving}
            />
            <button
              type="button"
              className="field-report-evidence-remove"
              onClick={() => {
                const next = evidenceUrls.filter((_, i) => i !== idx);
                setEvidenceUrls(next.length > 0 ? next : [""]);
              }}
              disabled={saving}
              aria-label="Remove evidence URL"
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          className="field-report-evidence-add"
          onClick={() => setEvidenceUrls([...evidenceUrls, ""])}
          disabled={saving || evidenceUrls.length >= 20}
        >
          + Add another URL
        </button>
      </div>

      <div className="field-report-form-actions">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={
            saving || assignments.length === 0 || summary.trim().length < 5
          }
        >
          {saving ? "Submitting..." : "Submit report"}
        </button>
      </div>
    </form>
  );
}