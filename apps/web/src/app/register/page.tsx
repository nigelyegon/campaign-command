"use client";

import { useState } from "react";
import { useAuth } from "@/providers/auth-provider";
import Link from "next/link";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register({ name, email, password });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <form onSubmit={handleSubmit} style={{ width: "100%", maxWidth: 420, padding: 40, background: "white", borderRadius: 12, border: "1px solid #e0e6e8" }}>
        <p style={{ color: "#477386", fontWeight: 700, letterSpacing: 2, fontSize: 12, margin: "0 0 8px 0" }}>CAMPAIGN COMMAND</p>
        <h1 style={{ fontSize: 24, margin: "0 0 24px 0" }}>Create Account</h1>

        {error && (
          <div style={{ marginBottom: 16, padding: 12, background: "#fef2f2", color: "#dc2626", fontSize: 14, borderRadius: 6, border: "1px solid #fecaca" }}>
            {error}
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: "block", fontSize: 14, fontWeight: 500, marginBottom: 4 }}>Full Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
            style={{ width: "100%", padding: 10, borderRadius: 6, border: "1px solid #cbd5e1", boxSizing: "border-box", fontSize: 14 }}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: "block", fontSize: 14, fontWeight: 500, marginBottom: 4 }}>Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{ width: "100%", padding: 10, borderRadius: 6, border: "1px solid #cbd5e1", boxSizing: "border-box", fontSize: 14 }}
          />
        </div>

        <div style={{ marginBottom: 24 }}>
          <label style={{ display: "block", fontSize: 14, fontWeight: 500, marginBottom: 4 }}>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={12}
            placeholder="Minimum 12 characters"
            style={{ width: "100%", padding: 10, borderRadius: 6, border: "1px solid #cbd5e1", boxSizing: "border-box", fontSize: 14 }}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          style={{ width: "100%", padding: 12, background: "#172b36", color: "white", borderRadius: 6, border: "none", fontWeight: 500, cursor: loading ? "not-allowed" : "pointer", opacity: loading ? 0.7 : 1 }}
        >
          {loading ? "Creating account..." : "Create Account"}
        </button>

        <p style={{ marginTop: 20, textAlign: "center", fontSize: 14, color: "#53636b" }}>
          Already have an account?{" "}
          <Link href="/login" style={{ color: "#172b36", fontWeight: 500 }}>
            Sign In
          </Link>
        </p>
      </form>
    </div>
  );
}