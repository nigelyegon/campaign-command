"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";

type ProfileData = {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
  platformRole: string;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  profile: {
    id: string;
    avatarUrl: string | null;
    phone: string | null;
    bio: string | null;
    timezone: string;
    locale: string;
  };
};

const TIMEZONES = [
  "Africa/Nairobi",
  "Africa/Kampala",
  "Africa/Dar_es_Salaam",
  "Africa/Johannesburg",
  "UTC",
];

const LOCALES = ["en-KE", "en-UG", "en-TZ", "en-ZA", "en-US"];

const ROLE_LABEL: Record<string, string> = {
  USER: "User",
  GEOGRAPHY_ADMIN: "Geography Admin",
  SUPER_ADMIN: "Super Admin",
};

export function ProfileForm() {
  const [data, setData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Editable form state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [timezone, setTimezone] = useState("Africa/Nairobi");
  const [locale, setLocale] = useState("en-KE");
  const [avatarUrl, setAvatarUrl] = useState("");

  const hydrate = (d: ProfileData) => {
    setData(d);
    setName(d.name ?? "");
    setPhone(d.profile?.phone ?? "");
    setBio(d.profile?.bio ?? "");
    setTimezone(d.profile?.timezone ?? "Africa/Nairobi");
    setLocale(d.profile?.locale ?? "en-KE");
    setAvatarUrl(d.profile?.avatarUrl ?? "");
  };

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient("/profile/me");
        if (!res.ok) throw new Error("Unable to load profile");
        const payload: ProfileData = await res.json();
        hydrate(payload);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to load profile");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const flash = (kind: "ok" | "err", text: string) => {
    setBanner({ kind, text });
    setTimeout(() => setBanner(null), 3500);
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await apiClient("/profile/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim() || undefined,
          phone: phone.trim() || undefined,
          bio: bio.trim() || undefined,
          timezone,
          locale,
          avatarUrl: avatarUrl.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const msg = await res.json().catch(() => ({}));
        throw new Error(msg?.message || "Could not save profile");
      }
      const updated: ProfileData = await res.json();
      hydrate(updated);
      flash("ok", "Profile updated");
    } catch (e) {
      flash("err", e instanceof Error ? e.message : "Could not save profile");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="page-hint">Loading profile…</p>;
  if (error)
    return (
      <div className="form-banner form-banner-err" role="alert">
        {error}
      </div>
    );
  if (!data) return null;

  return (
    <section className="profile-card">
      <header className="profile-header">
        <div className="profile-avatar">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt="" />
          ) : (
            (data.name || data.email || "U").charAt(0).toUpperCase()
          )}
        </div>
        <div>
          <h2>{data.name}</h2>
          <p className="profile-email">{data.email}</p>
          <div className="profile-badges">
            <span className={`badge badge-role badge-${data.platformRole.toLowerCase()}`}>
              {ROLE_LABEL[data.platformRole] ?? data.platformRole}
            </span>
            {data.emailVerifiedAt ? (
              <span className="badge badge-ok">Email verified</span>
            ) : (
              <span className="badge badge-warn">Email not verified</span>
            )}
            {data.isActive ? (
              <span className="badge badge-ok">Active</span>
            ) : (
              <span className="badge badge-err">Inactive</span>
            )}
          </div>
        </div>
      </header>

      {banner && (
        <div
          className={`form-banner ${banner.kind === "ok" ? "form-banner-ok" : "form-banner-err"}`}
          role="status"
        >
          {banner.text}
        </div>
      )}

      <div className="profile-form">
        <div className="form-row">
          <label htmlFor="profile-name">Full name</label>
          <input
            id="profile-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
          />
        </div>

        <div className="form-row">
          <label htmlFor="profile-email">Email</label>
          <input id="profile-email" type="email" value={data.email} disabled />
          <small className="form-hint">
            Email is your sign-in identity and can&apos;t be changed here.
          </small>
        </div>

        <div className="form-row">
          <label htmlFor="profile-phone">Phone</label>
          <input
            id="profile-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+254 7XX XXX XXX"
            maxLength={30}
          />
        </div>

        <div className="form-row">
          <label htmlFor="profile-bio">Bio</label>
          <textarea
            id="profile-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="A short description shown to your team."
          />
        </div>

        <div className="form-row form-row-split">
          <div>
            <label htmlFor="profile-tz">Timezone</label>
            <select
              id="profile-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="profile-locale">Locale</label>
            <select
              id="profile-locale"
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
            >
              {LOCALES.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <label htmlFor="profile-avatar">Avatar URL</label>
          <input
            id="profile-avatar"
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://example.com/avatar.jpg"
          />
          <small className="form-hint">
            Paste a public image URL. Upload isn&apos;t enabled yet.
          </small>
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={save}
            disabled={saving}
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </section>
  );
}