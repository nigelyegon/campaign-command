
"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Personnel, PersonnelFormValues, Ward } from "./types";

type PersonnelFormProps = {
  personnel?: Personnel | null;
  wards: Ward[];
  saving?: boolean;
  error?: string;
  onSubmit: (values: PersonnelFormValues) => void;
  onCancel: () => void;
};

export function PersonnelForm({
  personnel,
  wards,
  saving = false,
  error,
  onSubmit,
  onCancel,
}: PersonnelFormProps) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [wardId, setWardId] = useState("");

  useEffect(() => {
    setFullName(personnel?.fullName ?? "");
    setPhone(personnel?.phone ?? "");
    setWardId(personnel?.wardId ?? personnel?.ward?.id ?? "");
  }, [personnel]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    onSubmit({
      fullName: fullName.trim(),
      phone: phone.trim(),
      wardId,
    });
  }

  return (
    <section className="personnel-form-panel">
      <div className="personnel-form-heading">
        <div>
          <h2>{personnel ? "Edit personnel" : "Register personnel"}</h2>
          <p>
            Enter the person's details and campaign ward assignment.
          </p>
        </div>

        <button type="button" className="btn-text" onClick={onCancel}>
          Close
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <form onSubmit={handleSubmit} className="personnel-form">
        <div className="form-field">
          <label htmlFor="personnel-name">Full name</label>
          <input
            id="personnel-name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="e.g. Jane Wanjiku"
            minLength={2}
            maxLength={100}
            required
          />
        </div>

        <div className="form-field">
          <label htmlFor="personnel-phone">Phone number</label>
          <input
            id="personnel-phone"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+254..."
            maxLength={24}
          />
        </div>

        <div className="form-field">
          <label htmlFor="personnel-ward">Assigned ward</label>
          <select
            id="personnel-ward"
            value={wardId}
            onChange={(event) => setWardId(event.target.value)}
          >
            <option value="">Unassigned</option>

            {wards.map((ward) => (
              <option key={ward.id} value={ward.id}>
                {ward.name}
              </option>
            ))}
          </select>

          {wards.length === 0 && (
            <small>No ward options were returned for this campaign.</small>
          )}
        </div>

        <div className="personnel-form-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || fullName.trim().length < 2}
          >
            {saving
              ? "Saving..."
              : personnel
                ? "Save changes"
                : "Register personnel"}
          </button>
        </div>
      </form>
    </section>
  );
}
