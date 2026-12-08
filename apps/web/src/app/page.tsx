"use client";

import Link from "next/link";
import { useAuth } from "@/providers/auth-provider";

export default function HomePage() {
  const { user } = useAuth();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* NAVIGATION BAR */}
      <header style={{ 
        background: "white", 
        borderBottom: "1px solid #e0e6e8", 
        padding: "0 24px",
        position: "sticky",
        top: 0,
        zIndex: 10
      }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", height: 72, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 24, height: 24, background: "#172b36", borderRadius: 4 }}></div>
            <span style={{ fontWeight: 700, letterSpacing: 1, fontSize: 18 }}>CAMPAIGN COMMAND</span>
          </div>
          
          <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
            {user ? (
              <Link href="/dashboard" style={{ 
                textDecoration: "none", 
                background: "#172b36", 
                color: "white", 
                padding: "10px 20px", 
                borderRadius: 6, 
                fontWeight: 500,
                fontSize: 14
              }}>
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link href="/login" style={{ textDecoration: "none", color: "#53636b", fontWeight: 500, fontSize: 14 }}>
                  Sign In
                </Link>
                <Link href="/register" style={{ 
                  textDecoration: "none", 
                  background: "#172b36", 
                  color: "white", 
                  padding: "10px 20px", 
                  borderRadius: 6, 
                  fontWeight: 500,
                  fontSize: 14
                }}>
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <main style={{ flex: 1, maxWidth: 1100, margin: "0 auto", padding: "80px 24px" }}>
        <div style={{ maxWidth: 720 }}>
          <div style={{ display: "inline-block", background: "#e0f2fe", color: "#0369a1", padding: "6px 12px", borderRadius: 20, fontSize: 12, fontWeight: 700, letterSpacing: 1, marginBottom: 24 }}>
            GEOGRAPHIC INTELLIGENCE & OPERATIONS
          </div>
          <h1 style={{ fontSize: 56, lineHeight: 1.1, marginBottom: 24, fontWeight: 800, color: "#172b36" }}>
            Campaign operations, <br />
            <span style={{ color: "#477386" }}>connected.</span>
          </h1>
          <p style={{ color: "#53636b", fontSize: 18, lineHeight: 1.6, marginBottom: 40 }}>
            Know the territory. Understand the community. Organise the people. Track the resources. 
            Measure campaign execution from the county level down to the polling centre.
          </p>
          <div style={{ display: "flex", gap: 16 }}>
            <Link href="/register" style={{ 
              textDecoration: "none", 
              background: "#172b36", 
              color: "white", 
              padding: "14px 32px", 
              borderRadius: 8, 
              fontWeight: 600,
              fontSize: 16,
              display: "inline-block"
            }}>
              Start Your Campaign
            </Link>
            <Link href="/login" style={{ 
              textDecoration: "none", 
              background: "white", 
              color: "#172b36", 
              padding: "14px 32px", 
              borderRadius: 8, 
              fontWeight: 600,
              fontSize: 16,
              border: "1px solid #cbd5e1",
              display: "inline-block"
            }}>
              Sign In
            </Link>
          </div>
        </div>

        {/* FEATURES GRID */}
        <section style={{ marginTop: 100 }}>
          <h2 style={{ fontSize: 24, marginBottom: 8, fontWeight: 700 }}>A complete operational platform</h2>
          <p style={{ color: "#53636b", marginBottom: 40 }}>Built for modern campaigns that need real-time visibility.</p>
          
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 24 }}>
            {[
              { title: "Geographic Intelligence", desc: "Map boundaries, polling centres, and operational zones with PostGIS precision." },
              { title: "Personnel Management", desc: "Register staff, assign coordinators, and track field team attendance." },
              { title: "Field Operations", desc: "Plan activities, assign locations, and collect offline reports from the ground." },
              { title: "Financial Accountability", desc: "Track budgets, expense requests, approvals, and payment reconciliation." },
              { title: "Demographic Insights", desc: "Aggregate population data and socioeconomic indicators by ward." },
              { title: "Reporting & Analytics", desc: "Real-time dashboards to measure execution and resource utilisation." }
            ].map((feature) => (
              <article 
                key={feature.title} 
                style={{ 
                  background: "white", 
                  padding: 32, 
                  borderRadius: 12, 
                  border: "1px solid #e0e6e8",
                  transition: "box-shadow 0.2s, transform 0.2s",
                  cursor: "default"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow = "0 10px 25px -5px rgba(0,0,0,0.05)";
                  e.currentTarget.style.transform = "translateY(-2px)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.transform = "none";
                }}
              >
                <div style={{ width: 40, height: 40, background: "#f1f5f9", borderRadius: 8, marginBottom: 16 }}></div>
                <h3 style={{ fontSize: 18, marginBottom: 8, fontWeight: 600 }}>{feature.title}</h3>
                <p style={{ color: "#687980", fontSize: 14, lineHeight: 1.6, margin: 0 }}>{feature.desc}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer style={{ borderTop: "1px solid #e0e6e8", background: "white", padding: "40px 24px", marginTop: "auto" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 20, height: 20, background: "#172b36", borderRadius: 4 }}></div>
            <span style={{ fontWeight: 700, letterSpacing: 1, fontSize: 14 }}>CAMPAIGN COMMAND</span>
          </div>
          <p style={{ color: "#53636b", fontSize: 14, margin: 0 }}>
            © {new Date().getFullYear()} Interactive Craft. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
