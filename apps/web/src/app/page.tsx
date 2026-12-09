
"use client";

import Link from "next/link";
import { useAuth } from "@/providers/auth-provider";

const features = [
  {
    number: "01",
    icon: "◈",
    title: "Geographic Intelligence",
    description:
      "Understand the geography of your operations. Explore Kenya's administrative boundaries, counties, constituencies, wards and polling centres through a unified geographic interface.",
    tags: ["Interactive maps", "Administrative hierarchy", "Spatial data"],
  },
  {
    number: "02",
    icon: "◎",
    title: "Polling Centre Intelligence",
    description:
      "Work with structured polling-centre and historical register data. Explore polling streams, registered-voter totals and geographic relationships to support operational planning.",
    tags: ["Polling centres", "Polling streams", "Historical registers"],
  },
  {
    number: "03",
    icon: "⌘",
    title: "Field Operations",
    description:
      "Organise activities across operational areas. Coordinate assignments, monitor activity progress and maintain visibility of what is happening in the field.",
    tags: ["Activity planning", "Assignments", "Field reporting"],
  },
  {
    number: "04",
    icon: "♙",
    title: "Personnel & Coordination",
    description:
      "Bring your operational structure together. Organise personnel, define responsibilities and coordinate teams across counties, constituencies and wards.",
    tags: ["Team organisation", "Responsibilities", "Coordination"],
  },
  {
    number: "05",
    icon: "▤",
    title: "Financial Accountability",
    description:
      "Maintain oversight of campaign resources. Organise budgets, track expenditure, review requests and improve accountability throughout the operation.",
    tags: ["Budget oversight", "Expense tracking", "Approvals"],
  },
  {
    number: "06",
    icon: "↗",
    title: "Reporting & Analytics",
    description:
      "Turn operational information into useful visibility. Review activity, geographic coverage and resource utilisation through structured reports and dashboards.",
    tags: ["Operational reports", "Performance indicators", "Dashboards"],
  },
];

const levels = [
  { name: "National", detail: "Central oversight", code: "01" },
  { name: "County", detail: "Regional coordination", code: "02" },
  { name: "Constituency", detail: "Local organisation", code: "03" },
  { name: "Ward", detail: "Community-level operations", code: "04" },
  { name: "Polling Centre", detail: "Ground-level visibility", code: "05" },
];

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="brand" aria-label="Campaign Command home">
      <span className="brand-mark" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </span>
      <span className="brand-name">
        CAMPAIGN<span>COMMAND</span>
        {!compact && (
          <small>GEOGRAPHIC INTELLIGENCE & OPERATIONS</small>
        )}
      </span>
    </Link>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="section-label">
      <span />
      {children}
    </div>
  );
}

export default function HomePage() {
  const { user } = useAuth();

  return (
    <div className="landing-page">
      <style jsx global>{`
        :root {
          --cc-primary: #123d2b;
          --cc-primary-dark: #0b2c20;
          --cc-primary-deep: #071f17;
          --cc-primary-soft: #20553e;
          --cc-sage: #a6c4a7;
          --cc-sage-light: #e6efe5;
          --cc-lime: #c4df86;
          --cc-paper: #f6f8f3;
          --cc-surface: #ffffff;
          --cc-text: #18372a;
          --cc-muted: #68796e;
          --cc-border: #dce6dc;
        }

        * {
          box-sizing: border-box;
        }

        html {
          scroll-behavior: smooth;
          scroll-padding-top: 90px;
        }

        body {
          margin: 0;
          background: var(--cc-paper);
          color: var(--cc-text);
          font-family: Arial, Helvetica, sans-serif;
        }

        a {
          color: inherit;
        }

        .landing-page {
          min-height: 100vh;
          overflow: hidden;
          background: var(--cc-paper);
        }

        .site-header {
          height: 78px;
          padding: 0 6%;
          position: sticky;
          top: 0;
          z-index: 50;
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: rgba(255, 255, 255, 0.96);
          border-bottom: 1px solid var(--cc-border);
          backdrop-filter: blur(16px);
        }

        .brand {
          display: inline-flex;
          align-items: center;
          gap: 11px;
          text-decoration: none;
        }

        .brand-mark {
          width: 36px;
          height: 36px;
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 3px;
          padding: 5px;
          background: var(--cc-primary);
          border-radius: 7px;
        }

        .brand-mark span {
          display: block;
          background: var(--cc-sage);
          border-radius: 2px;
        }

        .brand-mark span:nth-child(2),
        .brand-mark span:nth-child(3) {
          background: white;
        }

        .brand-name {
          display: flex;
          flex-direction: column;
          gap: 3px;
          font-size: 14px;
          font-weight: 900;
          letter-spacing: 1.2px;
          color: var(--cc-primary-dark);
        }

        .brand-name > span {
          display: inline;
          color: #668b64;
        }

        .brand-name small {
          font-size: 8px;
          font-weight: 700;
          letter-spacing: 1.25px;
          color: #829087;
        }

        .header-actions {
          display: flex;
          align-items: center;
          gap: 28px;
        }

        .nav-link {
          text-decoration: none;
          font-size: 13px;
          font-weight: 600;
          color: #596b60;
          transition: color 0.2s;
        }

        .nav-link:hover {
          color: var(--cc-primary);
        }

        .button {
          display: inline-flex;
          justify-content: center;
          align-items: center;
          gap: 10px;
          padding: 14px 21px;
          border-radius: 6px;
          text-decoration: none;
          font-size: 13px;
          font-weight: 700;
          transition:
            background 0.2s ease,
            border-color 0.2s ease,
            color 0.2s ease,
            transform 0.2s ease,
            box-shadow 0.2s ease;
          cursor: pointer;
        }

        .button:focus-visible,
        .nav-link:focus-visible,
        .brand:focus-visible,
        .footer-links a:focus-visible {
          outline: 3px solid var(--cc-lime);
          outline-offset: 4px;
          border-radius: 4px;
        }

        .button-primary {
          background: var(--cc-primary);
          color: white;
          border: 1px solid var(--cc-primary);
          box-shadow: 0 5px 15px rgba(11, 44, 32, 0.13);
        }

        .button-primary:hover {
          background: var(--cc-primary-soft);
          border-color: var(--cc-primary-soft);
          transform: translateY(-2px);
          box-shadow: 0 9px 22px rgba(11, 44, 32, 0.19);
        }

        .button-outline {
          border: 1px solid #c8d8c8;
          color: var(--cc-primary);
          background: rgba(255,255,255,.85);
        }

        .button-outline:hover {
          border-color: var(--cc-primary);
          background: white;
          transform: translateY(-2px);
        }

        /* HERO */

        .hero {
          position: relative;
          padding: 100px 6% 105px;
          background:
            radial-gradient(
              ellipse at 85% 30%,
              rgba(166,196,167,.15),
              transparent 38%
            ),
            linear-gradient(
              115deg,
              var(--cc-primary-deep) 0%,
              var(--cc-primary) 55%,
              #194b35 100%
            );
          color: white;
          overflow: hidden;
        }

        .hero::before {
          content: "";
          position: absolute;
          width: 550px;
          height: 550px;
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 50%;
          right: -190px;
          top: -240px;
          pointer-events: none;
        }

        .hero::after {
          content: "";
          position: absolute;
          width: 380px;
          height: 380px;
          border: 1px solid rgba(255,255,255,.06);
          border-radius: 50%;
          right: -100px;
          top: -155px;
          pointer-events: none;
        }

        .hero-grid {
          position: relative;
          z-index: 1;
          max-width: 1250px;
          margin: auto;
          display: grid;
          grid-template-columns: 1.05fr .95fr;
          gap: 65px;
          align-items: center;
        }

        .eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 9px;
          padding: 9px 13px;
          border: 1px solid rgba(198,224,193,.28);
          background: rgba(255,255,255,.07);
          color: #c8dfbd;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.5px;
          border-radius: 4px;
        }

        .eyebrow-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--cc-lime);
          box-shadow: 0 0 12px rgba(196,223,134,.7);
        }

        .hero h1 {
          margin: 27px 0 23px;
          max-width: 700px;
          font-size: clamp(43px, 5.4vw, 70px);
          line-height: 1.06;
          letter-spacing: -3px;
          font-weight: 850;
          color: white;
        }

        .hero h1 span {
          color: var(--cc-lime);
        }

        .hero-description {
          max-width: 560px;
          color: #d0ded4;
          font-size: 16px;
          line-height: 1.9;
          margin: 0 0 31px;
        }

        .hero-buttons {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
        }

        .hero .button-primary {
          color: var(--cc-primary-deep);
          background: var(--cc-lime);
          border-color: var(--cc-lime);
          box-shadow: none;
        }

        .hero .button-primary:hover {
          background: #d6eba7;
          border-color: #d6eba7;
        }

        .hero .button-outline {
          color: white;
          border-color: rgba(255,255,255,.3);
          background: rgba(255,255,255,.06);
        }

        .hero .button-outline:hover {
          color: var(--cc-primary-deep);
          background: white;
          border-color: white;
        }

        .hero-note {
          display: flex;
          align-items: center;
          gap: 9px;
          margin-top: 27px;
          font-size: 11px;
          color: #b3c9ba;
        }

        .hero-note span {
          width: 6px;
          height: 6px;
          background: var(--cc-lime);
          border-radius: 50%;
        }

        /* DASHBOARD PREVIEW */

        .dashboard-preview {
          position: relative;
          padding: 13px;
          background: #ffffff;
          border: 1px solid rgba(255,255,255,.55);
          border-radius: 12px;
          box-shadow: 0 30px 80px rgba(0,0,0,.27);
          transform: rotate(1deg);
        }

        .preview-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 9px 8px 16px;
          border-bottom: 1px solid #e8eee8;
        }

        .preview-heading {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: .8px;
          color: var(--cc-primary);
        }

        .preview-status {
          padding: 6px 9px;
          border-radius: 4px;
          background: #e9f3e8;
          color: #326c43;
          font-size: 9px;
          font-weight: 800;
        }

        .preview-body {
          padding: 16px 7px 7px;
        }

        .preview-caption {
          font-size: 9px;
          letter-spacing: 1px;
          color: #85948a;
          font-weight: 800;
          margin-bottom: 13px;
        }

        .preview-metrics {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 9px;
          margin-bottom: 15px;
        }

        .metric {
          padding: 13px 10px;
          background: #f4f7f2;
          border: 1px solid #e6ece3;
          border-radius: 6px;
        }

        .metric small {
          display: block;
          font-size: 8px;
          color: #829087;
          margin-bottom: 8px;
        }

        .metric strong {
          display: block;
          font-size: 21px;
          letter-spacing: -.7px;
          color: var(--cc-primary);
        }

        .metric span {
          display: block;
          font-size: 8px;
          color: #608567;
          margin-top: 5px;
        }

        .preview-map {
          position: relative;
          min-height: 205px;
          overflow: hidden;
          border-radius: 7px;
          background-color: #e9efe6;
          background-image:
            linear-gradient(30deg, transparent 46%, rgba(255,255,255,.8) 47%, rgba(255,255,255,.8) 48%, transparent 49%),
            linear-gradient(115deg, transparent 45%, rgba(255,255,255,.85) 46%, rgba(255,255,255,.85) 47%, transparent 48%),
            linear-gradient(rgba(77,124,84,.08) 1px, transparent 1px),
            linear-gradient(90deg, rgba(77,124,84,.08) 1px, transparent 1px);
          background-size: 130px 100px, 160px 110px, 23px 23px, 23px 23px;
        }

        .map-shape {
          position: absolute;
          width: 120px;
          height: 145px;
          left: 40%;
          top: 17px;
          background: rgba(52,116,71,.18);
          border: 2px solid rgba(35,91,52,.65);
          clip-path: polygon(38% 0%,77% 12%,93% 42%,76% 62%,88% 89%,45% 100%,18% 80%,5% 46%,19% 17%);
        }

        .map-pin {
          position: absolute;
          width: 9px;
          height: 9px;
          border: 2px solid white;
          border-radius: 50%;
          background: #27683c;
          box-shadow: 0 0 0 4px rgba(39,104,60,.16);
        }

        .pin-one { top: 34%; left: 48%; }
        .pin-two { top: 58%; left: 59%; }
        .pin-three { top: 68%; left: 41%; }
        .pin-four { top: 43%; left: 68%; }
        .pin-five { top: 76%; left: 53%; }

        .map-label {
          position: absolute;
          left: 12px;
          bottom: 12px;
          padding: 7px 9px;
          background: rgba(255,255,255,.94);
          border-radius: 4px;
          color: #385c40;
          font-size: 8px;
          font-weight: 700;
        }

        .preview-bottom {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          padding: 13px 5px 3px;
          font-size: 9px;
          color: #809087;
        }

        .preview-bottom strong {
          color: var(--cc-primary);
        }

        /* CONTENT SECTIONS */

        .section {
          padding: 95px 6%;
        }

        .section-inner {
          max-width: 1250px;
          margin: auto;
        }

        .section-label {
          display: flex;
          align-items: center;
          gap: 10px;
          color: #497c4d;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.6px;
          text-transform: uppercase;
          margin-bottom: 17px;
        }

        .section-label span {
          display: block;
          width: 23px;
          height: 2px;
          background: #497c4d;
        }

        .section-heading {
          max-width: 730px;
          margin: 0;
          color: var(--cc-primary-dark);
          font-size: clamp(30px, 4vw, 45px);
          line-height: 1.15;
          letter-spacing: -1.7px;
          font-weight: 800;
        }

        .section-description {
          max-width: 690px;
          margin: 17px 0 0;
          color: var(--cc-muted);
          font-size: 15px;
          line-height: 1.85;
        }

        .intro-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 75px;
          align-items: start;
        }

        .intro-aside {
          padding: 27px;
          border-left: 4px solid #56875a;
          background: var(--cc-sage-light);
          color: #586f5b;
          font-size: 14px;
          line-height: 1.85;
          border-radius: 0 7px 7px 0;
        }

        .intro-aside strong {
          display: block;
          margin-bottom: 9px;
          color: var(--cc-primary);
          font-size: 15px;
        }

        .features-section {
          background: white;
          border-top: 1px solid var(--cc-border);
          border-bottom: 1px solid var(--cc-border);
        }

        .feature-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 18px;
          margin-top: 48px;
        }

        .feature-card {
          min-height: 280px;
          padding: 27px;
          background: #fbfcf9;
          border: 1px solid #e2eade;
          border-radius: 8px;
          transition:
            transform .2s,
            box-shadow .2s,
            border-color .2s;
        }

        .feature-card:hover {
          transform: translateY(-5px);
          border-color: #9dbb9d;
          box-shadow: 0 15px 35px rgba(18,61,43,.09);
        }

        .feature-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 25px;
        }

        .feature-icon {
          display: grid;
          place-items: center;
          width: 45px;
          height: 45px;
          border-radius: 7px;
          background: var(--cc-sage-light);
          color: var(--cc-primary);
          font-size: 23px;
        }

        .feature-number {
          color: #a3b5a3;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .feature-card h3 {
          margin: 0 0 11px;
          font-size: 17px;
          color: var(--cc-primary);
        }

        .feature-card p {
          margin: 0;
          color: #718075;
          font-size: 13px;
          line-height: 1.8;
        }

        .feature-tags {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 20px;
        }

        .feature-tags span {
          padding: 6px 8px;
          border-radius: 3px;
          background: #eaf1e7;
          color: #416d48;
          font-size: 9px;
          font-weight: 700;
        }

        /* GEOGRAPHIC STRUCTURE */

        .structure-section {
          background:
            radial-gradient(circle at 85% 15%, rgba(166,196,167,.10), transparent 32%),
            var(--cc-primary-dark);
          color: white;
        }

        .structure-section .section-label {
          color: var(--cc-lime);
        }

        .structure-section .section-label span {
          background: var(--cc-lime);
        }

        .structure-section .section-heading {
          color: white;
        }

        .structure-section .section-description {
          color: #c1d0c3;
        }

        .structure-grid {
          display: grid;
          grid-template-columns: .8fr 1.2fr;
          gap: 75px;
          align-items: center;
          margin-top: 50px;
        }

        .structure-list {
          display: flex;
          flex-direction: column;
          gap: 9px;
        }

        .structure-row {
          display: flex;
          align-items: center;
          gap: 15px;
          padding: 15px;
          border: 1px solid rgba(255,255,255,.12);
          border-radius: 5px;
          background: rgba(255,255,255,.045);
          transition: background .2s, border-color .2s;
        }

        .structure-row:hover {
          background: rgba(255,255,255,.09);
          border-color: rgba(196,223,134,.4);
        }

        .structure-code {
          display: grid;
          place-items: center;
          width: 36px;
          height: 36px;
          flex-shrink: 0;
          background: rgba(196,223,134,.13);
          color: var(--cc-lime);
          border-radius: 4px;
          font-size: 10px;
          font-weight: 800;
        }

        .structure-row strong {
          display: block;
          font-size: 13px;
          margin-bottom: 4px;
        }

        .structure-row small {
          color: #afc2b1;
          font-size: 11px;
        }

        .structure-copy {
          padding: 29px;
          border: 1px solid rgba(255,255,255,.15);
          border-radius: 8px;
          background: rgba(255,255,255,.055);
        }

        .structure-copy h3 {
          margin: 0 0 13px;
          font-size: 22px;
        }

        .structure-copy p {
          margin: 0;
          color: #c1d0c3;
          font-size: 14px;
          line-height: 1.9;
        }

        .structure-stat {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 12px;
          margin-top: 25px;
        }

        .structure-stat div {
          padding: 15px;
          background: rgba(255,255,255,.065);
          border-radius: 5px;
        }

        .structure-stat strong {
          display: block;
          color: var(--cc-lime);
          font-size: 24px;
          margin-bottom: 5px;
        }

        .structure-stat span {
          color: #bdcdbf;
          font-size: 10px;
        }

        /* WORKFLOW */

        .workflow-section {
          background: #eef3eb;
        }

        .workflow-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 25px;
          margin-top: 45px;
        }

        .workflow-step {
          padding: 25px 0;
          border-top: 3px solid #91b18e;
        }

        .workflow-step > span {
          color: #48794c;
          font-size: 11px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .workflow-step h3 {
          margin: 14px 0 10px;
          font-size: 17px;
          color: var(--cc-primary);
        }

        .workflow-step p {
          margin: 0;
          color: #68796e;
          font-size: 13px;
          line-height: 1.8;
        }

        /* CTA */

        .cta-section {
          padding: 80px 6%;
          background:
            radial-gradient(circle at 90% 30%, rgba(196,223,134,.13), transparent 35%),
            var(--cc-primary);
          color: white;
        }

        .cta-inner {
          max-width: 1250px;
          margin: auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 35px;
        }

        .cta-inner h2 {
          max-width: 650px;
          margin: 0 0 12px;
          font-size: clamp(27px, 3.5vw, 39px);
          letter-spacing: -1.4px;
          color: white;
        }

        .cta-inner p {
          max-width: 650px;
          margin: 0;
          color: #d0dfd2;
          font-size: 14px;
          line-height: 1.7;
        }

        .cta-inner .button {
          flex-shrink: 0;
          background: var(--cc-lime);
          color: var(--cc-primary-deep);
          border-color: var(--cc-lime);
        }

        .cta-inner .button:hover {
          background: white;
          border-color: white;
        }

        /* FOOTER */

        .site-footer {
          padding: 35px 6%;
          background: #071f17;
          color: white;
        }

        .footer-inner {
          max-width: 1250px;
          margin: auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 25px;
        }

        .footer-inner .brand-name {
          color: white;
        }

        .footer-inner .brand-name > span {
          color: var(--cc-sage);
        }

        .footer-copy {
          color: #a5b7a8;
          font-size: 11px;
        }

        .footer-links {
          display: flex;
          gap: 20px;
        }

        .footer-links a {
          color: #c3d0c4;
          text-decoration: none;
          font-size: 11px;
        }

        .footer-links a:hover {
          color: var(--cc-lime);
        }

        @media (max-width: 900px) {
          .hero-grid {
            grid-template-columns: 1fr;
            gap: 55px;
          }

          .hero-copy {
            max-width: 720px;
          }

          .dashboard-preview {
            max-width: 650px;
            width: 100%;
            margin: auto;
          }

          .feature-grid {
            grid-template-columns: repeat(2, 1fr);
          }

          .structure-grid {
            grid-template-columns: 1fr;
            gap: 35px;
          }
        }

        @media (max-width: 650px) {
          .site-header {
            height: 68px;
            padding: 0 5%;
          }

          .brand-name {
            font-size: 12px;
          }

          .brand-name small {
            font-size: 7px;
          }

          .header-actions {
            gap: 13px;
          }

          .header-actions .nav-link {
            font-size: 12px;
          }

          .header-actions .button {
            padding: 10px 12px;
            font-size: 11px;
          }

          .hero {
            padding: 68px 6% 75px;
          }

          .hero h1 {
            letter-spacing: -2px;
          }

          .hero-description {
            font-size: 14px;
          }

          .section {
            padding: 70px 6%;
          }

          .intro-grid {
            grid-template-columns: 1fr;
            gap: 30px;
          }

          .feature-grid {
            grid-template-columns: 1fr;
            margin-top: 35px;
          }

          .feature-card {
            min-height: auto;
          }

          .workflow-grid {
            grid-template-columns: 1fr;
            gap: 5px;
          }

          .cta-inner {
            align-items: flex-start;
            flex-direction: column;
          }

          .footer-inner {
            align-items: flex-start;
            flex-direction: column;
          }

          .footer-links {
            flex-wrap: wrap;
          }
        }

        @media (max-width: 390px) {
          .brand-name small {
            display: none;
          }

          .header-actions {
            gap: 9px;
          }

          .header-actions .button {
            padding: 9px 10px;
          }

          .preview-metrics {
            gap: 5px;
          }

          .metric {
            padding: 10px 7px;
          }

          .metric strong {
            font-size: 17px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          *,
          *::before,
          *::after {
            scroll-behavior: auto !important;
            transition-duration: .01ms !important;
            animation-duration: .01ms !important;
          }
        }
      `}</style>

      <header className="site-header">
        <Brand />

        <nav className="header-actions" aria-label="Main navigation">
          <a className="nav-link" href="#platform">Platform</a>
          <a className="nav-link" href="#capabilities">Capabilities</a>

          {user ? (
            <Link href="/dashboard" className="button button-primary">
              Open Dashboard <span>→</span>
            </Link>
          ) : (
            <>
              <Link href="/login" className="nav-link">Sign In</Link>
              <Link href="/register" className="button button-primary">
                Get Started <span>→</span>
              </Link>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="hero-grid">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="eyebrow-dot" />
                GEOGRAPHIC INTELLIGENCE & OPERATIONS
              </div>

              <h1>
                See the bigger picture.
                <br />
                <span>Command the details.</span>
              </h1>

              <p className="hero-description">
                Campaign Command brings geographic intelligence, operational
                coordination, personnel, resources and reporting into one
                connected platform. Understand your territory, organise your
                operations and maintain visibility from the county level down
                to the polling centre.
              </p>

              <div className="hero-buttons">
                <Link
                  href={user ? "/dashboard" : "/register"}
                  className="button button-primary"
                >
                  {user ? "Go to Dashboard" : "Get Started"} <span>→</span>
                </Link>

                <a href="#platform" className="button button-outline">
                  Explore the Platform
                </a>
              </div>

              <div className="hero-note">
                <span />
                One operational picture. Connected geographic intelligence.
              </div>
            </div>

            <div className="dashboard-preview">
              <div className="preview-top">
                <div className="preview-heading">
                  CAMPAIGN COMMAND / OVERVIEW
                </div>
                <div className="preview-status">PLATFORM PREVIEW</div>
              </div>

              <div className="preview-body">
                <div className="preview-caption">
                  GEOGRAPHIC DATA OVERVIEW
                </div>

                <div className="preview-metrics">
                  <div className="metric">
                    <small>COUNTIES</small>
                    <strong>47</strong>
                    <span>Administrative units</span>
                  </div>

                  <div className="metric">
                    <small>WARDS</small>
                    <strong>1,450</strong>
                    <span>Across the country</span>
                  </div>

                  <div className="metric">
                    <small>POLLING CENTRES</small>
                    <strong>27,274</strong>
                    <span>Geographic records</span>
                  </div>
                </div>

                <div className="preview-map">
                  <div className="map-shape" />
                  <span className="map-pin pin-one" />
                  <span className="map-pin pin-two" />
                  <span className="map-pin pin-three" />
                  <span className="map-pin pin-four" />
                  <span className="map-pin pin-five" />
                  <div className="map-label">
                    KENYA / GEOGRAPHIC OVERVIEW
                  </div>
                </div>

                <div className="preview-bottom">
                  <span>Administrative geography</span>
                  <strong>Kenya · 2022 reference data</strong>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="platform">
          <div className="section-inner">
            <div className="intro-grid">
              <div>
                <SectionLabel>The platform</SectionLabel>

                <h2 className="section-heading">
                  Campaign operations need more than disconnected tools.
                </h2>

                <p className="section-description">
                  Campaign Command is designed to bring the different moving
                  parts of an operation into a shared information environment.
                  Instead of treating geography, people, activities and
                  resources as separate concerns, the platform connects them
                  through a common operational structure.
                </p>
              </div>

              <div className="intro-aside">
                <strong>One connected operational environment</strong>
                From understanding administrative boundaries and polling
                infrastructure to coordinating field activities and reviewing
                operational information, Campaign Command provides a
                structured foundation for planning, coordination and
                accountability.
              </div>
            </div>
          </div>
        </section>

        <section className="section features-section" id="capabilities">
          <div className="section-inner">
            <SectionLabel>Platform capabilities</SectionLabel>

            <h2 className="section-heading">
              The tools to organise complex operations.
            </h2>

            <p className="section-description">
              A connected set of capabilities for understanding territory,
              organising teams, coordinating activities and maintaining
              operational oversight.
            </p>

            <div className="feature-grid">
              {features.map((feature) => (
                <article className="feature-card" key={feature.number}>
                  <div className="feature-top">
                    <div className="feature-icon">{feature.icon}</div>
                    <span className="feature-number">{feature.number}</span>
                  </div>

                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>

                  <div className="feature-tags">
                    {feature.tags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section structure-section">
          <div className="section-inner">
            <SectionLabel>Built around geography</SectionLabel>

            <h2 className="section-heading">
              From national oversight to local detail.
            </h2>

            <p className="section-description">
              Campaign Command uses Kenya's administrative and electoral
              geography as an organising framework. Information can be
              understood in context, rather than as disconnected lists of
              places and records.
            </p>

            <div className="structure-grid">
              <div className="structure-list">
                {levels.map((level) => (
                  <div className="structure-row" key={level.code}>
                    <div className="structure-code">{level.code}</div>
                    <div>
                      <strong>{level.name}</strong>
                      <small>{level.detail}</small>
                    </div>
                  </div>
                ))}
              </div>

              <div className="structure-copy">
                <h3>Geography creates the operational framework.</h3>

                <p>
                  Explore administrative units and their relationships, move
                  between geographic levels and connect operational
                  information to the places where work takes place. This
                  structure provides a consistent reference for coordination,
                  reporting and geographic analysis.
                </p>

                <div className="structure-stat">
                  <div>
                    <strong>47</strong>
                    <span>Counties represented</span>
                  </div>

                  <div>
                    <strong>290</strong>
                    <span>Constituencies represented</span>
                  </div>

                  <div>
                    <strong>1,450</strong>
                    <span>Wards represented</span>
                  </div>

                  <div>
                    <strong>27,274</strong>
                    <span>Polling-centre records</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section workflow-section">
          <div className="section-inner">
            <SectionLabel>How it fits together</SectionLabel>

            <h2 className="section-heading">
              A clearer path from information to execution.
            </h2>

            <p className="section-description">
              The platform is organised around three connected operational
              priorities.
            </p>

            <div className="workflow-grid">
              <div className="workflow-step">
                <span>01 / UNDERSTAND</span>
                <h3>Build geographic context</h3>
                <p>
                  Explore administrative boundaries, polling infrastructure
                  and available historical datasets to understand the
                  geographic environment.
                </p>
              </div>

              <div className="workflow-step">
                <span>02 / ORGANISE</span>
                <h3>Coordinate people and resources</h3>
                <p>
                  Structure responsibilities, organise teams and connect
                  operational activities with the areas they serve.
                </p>
              </div>

              <div className="workflow-step">
                <span>03 / MONITOR</span>
                <h3>Maintain operational visibility</h3>
                <p>
                  Review activity, monitor progress and use reporting to
                  understand resource utilisation and operational coverage.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="cta-section">
          <div className="cta-inner">
            <div>
              <h2>Bring your operations into one command environment.</h2>
              <p>
                Get started with Campaign Command and explore a more connected
                approach to geographic intelligence and operational
                coordination.
              </p>
            </div>

            <Link
              href={user ? "/dashboard" : "/register"}
              className="button"
            >
              {user ? "Open Dashboard" : "Get Started"} <span>→</span>
            </Link>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <Brand compact />

          <div className="footer-links">
            <a href="#platform">Platform</a>
            <a href="#capabilities">Capabilities</a>
            <Link href="/login">Sign In</Link>
          </div>

          <div className="footer-copy">
            © {new Date().getFullYear()} Interactive Craft. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
