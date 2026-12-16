"use client";

import { ProfileForm } from "@/components/profile/profile-form";

export default function ProfilePage() {
  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="page-kicker">ACCOUNT</p>
          <h1>Your profile</h1>
          <p className="page-hint">
            How you appear across the workspace.
          </p>
        </div>
      </header>

      <ProfileForm />
    </div>
  );
}