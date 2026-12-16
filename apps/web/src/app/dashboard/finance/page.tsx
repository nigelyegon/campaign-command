
"use client";

import Link from "next/link";
import { useCampaignWorkspace } from "@/providers/campaign-workspace-provider";

import "./finance.css";

const plannedFeatures = [
  {
    icon: "◇",
    title: "Campaign budgets",
    description:
      "Create campaign budgets, organize spending categories and track allocations.",
  },
  {
    icon: "↗",
    title: "Expenditure tracking",
    description:
      "Record campaign expenses, monitor spending and maintain transaction records.",
  },
  {
    icon: "◎",
    title: "Resource allocation",
    description:
      "Allocate financial resources across wards, teams, activities and operations.",
  },
  {
    icon: "▤",
    title: "Financial reports",
    description:
      "Review budget performance, expenditure summaries and financial reports.",
  },
  {
    icon: "✓",
    title: "Approvals and controls",
    description:
      "Introduce approval workflows, spending limits and financial accountability.",
  },
  {
    icon: "◷",
    title: "Financial activity",
    description:
      "Maintain a traceable record of financial transactions and changes.",
  },
];

export default function FinancePage() {
  const {
    campaign,
    selectedCampaignId,
    isLoading,
    isLoadingCampaign,
  } = useCampaignWorkspace();

  const campaignName = campaign?.name || "Selected campaign";

  if (isLoading || isLoadingCampaign) {
    return (
      <main className="finance-page">
        <div className="finance-loading">
          <span className="finance-spinner" />
          <p>Preparing finance workspace...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="finance-page">
      <header className="finance-header">
        <div>
          <span className="finance-eyebrow">
            CAMPAIGN COMMAND / FINANCE &amp; BUDGET
          </span>
          <h1>Finance &amp; Budget</h1>
          <p>
            Financial planning, budget management and expenditure
            oversight for your campaign.
          </p>
        </div>

        <Link
          href="/dashboard"
          className="finance-back-link"
        >
          <span aria-hidden="true">←</span>
          Back to overview
        </Link>
      </header>

      <section className="finance-hero">
        <div className="finance-hero-content">
          <span className="finance-status">
            <span />
            UNDER DEVELOPMENT
          </span>

          <div className="finance-hero-icon" aria-hidden="true">
            <svg
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect
                x="9"
                y="15"
                width="46"
                height="37"
                rx="6"
                stroke="currentColor"
                strokeWidth="2.5"
              />
              <path
                d="M9 25H55"
                stroke="currentColor"
                strokeWidth="2.5"
              />
              <path
                d="M17 34H29M17 41H24"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle
                cx="43"
                cy="39"
                r="7"
                stroke="currentColor"
                strokeWidth="2.5"
              />
              <path
                d="M43 35V43M45.5 36.5C45 35.5 44 35 43 35C41.5 35 40.5 36 40.5 37.2C40.5 40 45.5 39 45.5 41.2C45.5 42.4 44.5 43 43 43C42 43 41 42.5 40.5 41.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <path
                d="M18 15V11C18 8.8 19.8 7 22 7H42C44.2 7 46 8.8 46 11V15"
                stroke="currentColor"
                strokeWidth="2.5"
              />
            </svg>
          </div>

          <h2>
            A clearer picture of
            <br />
            campaign finances.
          </h2>

          <p>
            We're preparing a dedicated financial workspace to help
            campaign teams plan budgets, account for expenditure and
            understand how resources are being used.
          </p>

          <div className="finance-campaign-context">
            <span className="finance-context-label">
              CURRENT CAMPAIGN
            </span>
            <strong>
              {selectedCampaignId ? campaignName : "No campaign selected"}
            </strong>
          </div>
        </div>

        <div className="finance-hero-decoration" aria-hidden="true">
          <div className="finance-decoration-circle finance-circle-one" />
          <div className="finance-decoration-circle finance-circle-two" />
          <div className="finance-decoration-grid">
            <span />
            <span />
            <span />
            <span />
          </div>
          <div className="finance-decoration-card">
            <span>FINANCIAL CONTROL</span>
            <strong>Planning ahead.</strong>
            <small>Accountability at every level.</small>
          </div>
        </div>
      </section>

      <section className="finance-roadmap">
        <div className="finance-section-heading">
          <div>
            <span className="finance-eyebrow">MODULE ROADMAP</span>
            <h2>What we're building</h2>
            <p>
              The planned capabilities of the campaign finance module.
            </p>
          </div>
        </div>

        <div className="finance-feature-grid">
          {plannedFeatures.map((feature, index) => (
            <article className="finance-feature-card" key={feature.title}>
              <div className="finance-feature-top">
                <span className="finance-feature-icon">
                  {feature.icon}
                </span>
                <span className="finance-feature-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>

              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
              <span className="finance-feature-state">
                <span />
                PLANNED
              </span>
            </article>
          ))}
        </div>
      </section>

      <section className="finance-note">
        <span className="finance-note-icon" aria-hidden="true">i</span>
        <div>
          <strong>Finance functionality is not yet active.</strong>
          <p>
            This page is currently a placeholder. No financial records,
            balances, budgets or transactions are being retrieved or
            modified. Backend services and permission controls will be
            implemented before these features become operational.
          </p>
        </div>
      </section>

      <footer className="finance-footer">
        <span>CAMPAIGN COMMAND</span>
        <span>Finance &amp; Budget · Module preview</span>
      </footer>
    </main>
  );
}
