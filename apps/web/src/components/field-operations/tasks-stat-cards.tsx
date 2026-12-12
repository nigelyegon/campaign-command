"use client";

type Stats = {
  OPEN: number;
  IN_PROGRESS: number;
  SUBMITTED: number;
  VERIFIED: number;
};

type Props = {
  stats: Stats;
};

const CARDS: Array<{
  key: keyof Stats;
  label: string;
  tone: string;
}> = [
  { key: "OPEN", label: "Open", tone: "neutral" },
  { key: "IN_PROGRESS", label: "In progress", tone: "info" },
  { key: "SUBMITTED", label: "Submitted", tone: "warning" },
  { key: "VERIFIED", label: "Verified", tone: "success" },
];

export function TasksStatCards({ stats }: Props) {
  return (
    <section className="tasks-stat-cards">
      {CARDS.map((card) => (
        <div
          key={card.key}
          className={`tasks-stat-card tasks-stat-card--${card.tone}`}
        >
          <span className="tasks-stat-label">{card.label}</span>
          <strong className="tasks-stat-value">{stats[card.key]}</strong>
        </div>
      ))}
    </section>
  );
}