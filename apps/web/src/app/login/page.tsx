
"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/providers/auth-provider";
import Link from "next/link";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login({ email: email.trim(), password });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in. Please check your credentials and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <div className="background-glow glow-one" aria-hidden="true" />
      <div className="background-glow glow-two" aria-hidden="true" />

      <div className="login-layout">
        <section className="brand-panel">
          <Link href="/" className="brand">
            <span className="brand-mark">CC</span>
            <span className="brand-name">CAMPAIGN COMMAND</span>
          </Link>

          <div className="brand-content">
            <span className="eyebrow">
              <span className="eyebrow-dot" />
              CAMPAIGN INTELLIGENCE PLATFORM
            </span>

            <h1>
              Lead with
              <br />
              <span>clarity.</span>
              <br />
              Organise with
              <br />
              <span>purpose.</span>
            </h1>

            <p>
              Bring your campaign operations, teams, resources and field
              intelligence together in one command centre.
            </p>
          </div>

          <div className="brand-footer">
            <span>STRATEGY. STRUCTURE. EXECUTION.</span>
            <span className="footer-indicator">
              <span /> PLATFORM ACCESS
            </span>
          </div>
        </section>

        <section className="form-panel">
          <form className="login-card" onSubmit={handleSubmit}>
            <div className="mobile-brand">
              <span className="brand-mark">CC</span>
              <span className="brand-name">CAMPAIGN COMMAND</span>
            </div>

            <div className="form-heading">
              <span className="form-kicker">WELCOME BACK</span>
              <h2>Sign in to your account</h2>
              <p>
                Enter your credentials to access your campaign workspace.
              </p>
            </div>

            {error && (
              <div className="error-message" role="alert">
                <span className="error-icon">!</span>
                <span>{error}</span>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <div className="password-label">
                <label htmlFor="password">Password</label>
              </div>

              <input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              className="submit-button"
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <span className="button-arrow">→</span>
                </>
              )}
            </button>

            <div className="register-prompt">
              <span>New to Campaign Command?</span>
              <Link href="/register">Create an account</Link>
            </div>

            <div className="security-note">
              <span className="security-icon">◆</span>
              Secure access to your campaign workspace
            </div>
          </form>

          <p className="copyright">
            © {new Date().getFullYear()} Campaign Command. All rights reserved.
          </p>
        </section>
      </div>

      <style jsx global>{`
        :root {
          --cc-green: #123b2f;
          --cc-green-dark: #0b2a22;
          --cc-green-deep: #081f1a;
          --cc-green-mid: #245c49;
          --cc-mint: #b9ddc6;
          --cc-mint-light: #e9f3ec;
          --cc-text: #172b24;
          --cc-muted: #738078;
          --cc-border: #dfe8e1;
        }

        * {
          box-sizing: border-box;
        }

        .login-page {
          min-height: 100vh;
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 40px;
          overflow: hidden;
          background: #f2f6f2;
          font-family: inherit;
          isolation: isolate;
        }

        .background-glow {
          position: absolute;
          z-index: -1;
          border-radius: 50%;
          filter: blur(2px);
          pointer-events: none;
        }

        .glow-one {
          width: 500px;
          height: 500px;
          top: -260px;
          right: -120px;
          background: radial-gradient(
            circle,
            rgba(185, 221, 198, 0.5),
            transparent 70%
          );
        }

        .glow-two {
          width: 420px;
          height: 420px;
          bottom: -250px;
          left: -120px;
          background: radial-gradient(
            circle,
            rgba(36, 92, 73, 0.12),
            transparent 70%
          );
        }

        .login-layout {
          width: 100%;
          max-width: 1120px;
          min-height: 680px;
          display: grid;
          grid-template-columns: 1fr 1fr;
          overflow: hidden;
          border-radius: 24px;
          background: #fff;
          box-shadow: 0 30px 90px rgba(13, 48, 36, 0.12);
          border: 1px solid rgba(18, 59, 47, 0.08);
        }

        /* Brand panel */

        .brand-panel {
          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 44px;
          overflow: hidden;
          color: white;
          background:
            radial-gradient(
              circle at 85% 15%,
              rgba(185, 221, 198, 0.17),
              transparent 34%
            ),
            linear-gradient(
              145deg,
              var(--cc-green) 0%,
              var(--cc-green-dark) 60%,
              var(--cc-green-deep) 100%
            );
        }

        .brand-panel::before {
          content: "";
          position: absolute;
          width: 440px;
          height: 440px;
          right: -230px;
          bottom: -190px;
          border: 1px solid rgba(185, 221, 198, 0.17);
          border-radius: 50%;
          box-shadow:
            0 0 0 35px rgba(185, 221, 198, 0.025),
            0 0 0 75px rgba(185, 221, 198, 0.025),
            0 0 0 115px rgba(185, 221, 198, 0.02);
          pointer-events: none;
        }

        .brand,
        .mobile-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          text-decoration: none;
          width: fit-content;
        }

        .brand-mark {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 42px;
          height: 42px;
          flex-shrink: 0;
          border-radius: 12px;
          background: var(--cc-mint);
          color: var(--cc-green-dark);
          font-size: 15px;
          font-weight: 900;
          letter-spacing: -1px;
        }

        .brand-name {
          color: inherit;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .brand-content {
          position: relative;
          z-index: 1;
          max-width: 440px;
          margin: 70px 0;
        }

        .eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 9px;
          color: var(--cc-mint);
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.8px;
        }

        .eyebrow-dot,
        .footer-indicator span {
          width: 7px;
          height: 7px;
          display: inline-block;
          border-radius: 50%;
          background: #9fd1ad;
          box-shadow: 0 0 12px rgba(159, 209, 173, 0.6);
        }

        .brand-content h1 {
          margin: 26px 0 20px;
          color: white;
          font-size: clamp(38px, 4.2vw, 56px);
          line-height: 1.12;
          font-weight: 750;
          letter-spacing: -2.8px;
        }

        .brand-content h1 span {
          color: var(--cc-mint);
        }

        .brand-content p {
          max-width: 390px;
          margin: 0;
          color: rgba(255, 255, 255, 0.7);
          font-size: 15px;
          line-height: 1.85;
        }

        .brand-footer {
          position: relative;
          z-index: 1;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          color: rgba(255, 255, 255, 0.52);
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1.4px;
        }

        .footer-indicator {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          color: var(--cc-mint);
          white-space: nowrap;
        }

        /* Login form */

        .form-panel {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 64px;
          background: #fff;
        }

        .login-card {
          width: 100%;
          max-width: 390px;
        }

        .mobile-brand {
          display: none;
          color: var(--cc-green);
          margin-bottom: 45px;
        }

        .form-heading {
          margin-bottom: 36px;
        }

        .form-kicker {
          display: block;
          margin-bottom: 12px;
          color: var(--cc-green-mid);
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .form-heading h2 {
          margin: 0 0 10px;
          color: var(--cc-text);
          font-size: 30px;
          line-height: 1.2;
          font-weight: 750;
          letter-spacing: -1.1px;
        }

        .form-heading p {
          margin: 0;
          color: var(--cc-muted);
          font-size: 14px;
          line-height: 1.7;
        }

        .error-message {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          margin-bottom: 22px;
          padding: 13px 15px;
          border: 1px solid #fecaca;
          border-radius: 10px;
          background: #fff1f1;
          color: #b42318;
          font-size: 13px;
          line-height: 1.5;
        }

        .error-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 18px;
          height: 18px;
          flex-shrink: 0;
          border-radius: 50%;
          background: #b42318;
          color: white;
          font-size: 12px;
          font-weight: 800;
        }

        .form-group {
          margin-bottom: 22px;
        }

        .form-group label {
          display: block;
          margin-bottom: 9px;
          color: #293a31;
          font-size: 13px;
          font-weight: 700;
        }

        .form-group input {
          display: block;
          width: 100%;
          height: 52px;
          padding: 0 15px;
          border: 1px solid var(--cc-border);
          border-radius: 9px;
          outline: none;
          background: #fbfdfb;
          color: var(--cc-text);
          font-family: inherit;
          font-size: 14px;
          transition:
            border-color 0.2s ease,
            box-shadow 0.2s ease,
            background 0.2s ease;
        }

        .form-group input::placeholder {
          color: #a3afa7;
        }

        .form-group input:hover {
          border-color: #b8cbbd;
        }

        .form-group input:focus {
          border-color: var(--cc-green-mid);
          background: #fff;
          box-shadow: 0 0 0 4px rgba(36, 92, 73, 0.1);
        }

        .form-group input:disabled {
          cursor: not-allowed;
          opacity: 0.65;
        }

        .submit-button {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          width: 100%;
          min-height: 54px;
          margin-top: 8px;
          padding: 14px 20px;
          border: 0;
          border-radius: 9px;
          background: linear-gradient(
            120deg,
            var(--cc-green),
            var(--cc-green-mid)
          );
          color: white;
          font-family: inherit;
          font-size: 14px;
          font-weight: 750;
          cursor: pointer;
          box-shadow: 0 8px 18px rgba(18, 59, 47, 0.17);
          transition:
            transform 0.2s ease,
            box-shadow 0.2s ease,
            opacity 0.2s ease;
        }

        .submit-button:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 12px 24px rgba(18, 59, 47, 0.23);
        }

        .submit-button:active:not(:disabled) {
          transform: translateY(0);
        }

        .submit-button:disabled {
          cursor: not-allowed;
          opacity: 0.7;
        }

        .button-arrow {
          font-size: 20px;
          line-height: 1;
          transition: transform 0.2s ease;
        }

        .submit-button:hover .button-arrow {
          transform: translateX(4px);
        }

        .spinner {
          width: 16px;
          height: 16px;
          border: 2px solid rgba(255, 255, 255, 0.4);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        .register-prompt {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 5px;
          margin-top: 27px;
          color: var(--cc-muted);
          font-size: 13px;
        }

        .register-prompt a {
          color: var(--cc-green);
          font-weight: 800;
          text-decoration: none;
        }

        .register-prompt a:hover {
          color: var(--cc-green-mid);
          text-decoration: underline;
        }

        .security-note {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          margin-top: 42px;
          padding-top: 20px;
          border-top: 1px solid #edf1ed;
          color: #8a978e;
          font-size: 11px;
        }

        .security-icon {
          color: var(--cc-green-mid);
          font-size: 10px;
        }

        .copyright {
          margin: 42px 0 0;
          color: #9aa59d;
          font-size: 10px;
          text-align: center;
        }

        /* Accessibility */

        .submit-button:focus-visible,
        .register-prompt a:focus-visible,
        .brand:focus-visible {
          outline: 3px solid #8bb99a;
          outline-offset: 4px;
        }

        /* Responsive layout */

        @media (max-width: 900px) {
          .login-page {
            padding: 24px;
          }

          .login-layout {
            max-width: 540px;
            min-height: auto;
            grid-template-columns: 1fr;
          }

          .brand-panel {
            display: none;
          }

          .form-panel {
            padding: 55px 45px 35px;
          }

          .mobile-brand {
            display: flex;
          }

          .copyright {
            margin-top: 30px;
          }
        }

        @media (max-width: 520px) {
          .login-page {
            align-items: flex-start;
            padding: 14px;
          }

          .login-layout {
            margin: auto 0;
            border-radius: 18px;
          }

          .form-panel {
            padding: 36px 24px 25px;
          }

          .mobile-brand {
            margin-bottom: 40px;
          }

          .form-heading h2 {
            font-size: 26px;
          }

          .security-note {
            margin-top: 32px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          *,
          *::before,
          *::after {
            scroll-behavior: auto !important;
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        }
      `}</style>
    </main>
  );
}
