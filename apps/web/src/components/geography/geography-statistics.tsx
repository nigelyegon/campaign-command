
"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";

type HistoricalRegister2022 = {
  available: boolean;
  electionYear: number;
  dataset: {
    id: string;
    name: string;
    publisher: string;
    sourceName: string;
    version: string;
    importedAt: string | null;
  } | null;
  pollingCentres: number | null;
  pollingStreams: number | null;
  registerEntries: number | null;
  registeredVoters: number | null;
};

type GeographyStatisticsData = {
  administrativeUnits: {
    counties: number;
    constituencies: number;
    wards: number;
    pollingCentres: number;
  };
  boundaries: {
    counties: number;
    operationalSubcounties: number;
  };
  historicalRegister2022: HistoricalRegister2022;
  importedDatasets: number;
  wardRegisteredVoters: {          // ← new
    total: number;
    withData: number;
  };
  generatedAt: string;
};

type SummaryCard = {
  icon: string;
  label: string;
  value: string;
  description: string;
  tone: "" | "amber" | "blue";
};

function formatNumber(value: number | null | undefined): string {
  return value == null ? "—" : value.toLocaleString();
}

function LoadingStatistics() {
  return (
    <div className="geography-summary-grid">
      {Array.from({ length: 4 }, (_, index) => (
        <article className="geography-summary-card" key={index}>
          <div>
            <span>Loading statistics...</span>
            <strong>--</strong>
            <small>Fetching database counts</small>
          </div>
        </article>
      ))}
    </div>
  );
}

function StatisticsError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="geography-statistics-error" role="alert">
      <span>{message}</span>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

function SummaryCards({
  cards,
}: {
  cards: SummaryCard[];
}) {
  return (
    <div className="geography-summary-grid">
      {cards.map((card) => (
        <article className="geography-summary-card" key={card.label}>
          <span className={`geography-summary-icon ${card.tone}`}>
            {card.icon}
          </span>

          <div>
            <span>{card.label}</span>
            <strong>{card.value}</strong>
            <small>{card.description}</small>
          </div>
        </article>
      ))}
    </div>
  );
}

function HistoricalRegister({
  register,
}: {
  register: HistoricalRegister2022;
}) {
  return (
    <section className="historical-register-panel">
      <div className="historical-register-heading">
        <div>
          <div className="geography-eyebrow">
            HISTORICAL ELECTORAL DATA
          </div>
          <h2>{register.electionYear} polling register</h2>
          <p>
            Registered voters recorded in the imported historical polling
            station register. These are historical figures, not current
            voter totals.
          </p>
        </div>

        <span className="historical-register-year">
          {register.electionYear}
        </span>
      </div>

      {register.available ? (
        <div className="historical-register-grid">
          <article>
            <strong>{formatNumber(register.registeredVoters)}</strong>
            <span>Registered voters</span>
          </article>

          <article>
            <strong>{formatNumber(register.pollingCentres)}</strong>
            <span>Centres represented</span>
          </article>

          <article>
            <strong>{formatNumber(register.pollingStreams)}</strong>
            <span>Streams represented</span>
          </article>

          <article>
            <strong>{formatNumber(register.registerEntries)}</strong>
            <span>Register entries</span>
          </article>
        </div>
      ) : (
        <p className="historical-register-unavailable">
          The {register.electionYear} historical register dataset is not
          currently available.
        </p>
      )}

      {register.dataset && (
        <div className="historical-register-source">
          Source: {register.dataset.publisher}
          {" · "}
          {register.dataset.name}
          {" · Version "}
          {register.dataset.version}
        </div>
      )}
    </section>
  );
}

export function GeographyStatistics() {
  const [statistics, setStatistics] =
    useState<GeographyStatisticsData | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStatistics = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await apiClient("/geography/statistics");

      if (!response.ok) {
        throw new Error(
          `Unable to load geography statistics (${response.status})`
        );
      }

      const data =
        (await response.json()) as GeographyStatisticsData;

      setStatistics(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatistics();
  }, [loadStatistics]);

  if (loading) {
    return <LoadingStatistics />;
  }

  if (error || !statistics) {
    return (
      <StatisticsError
        message={error ?? "Geography statistics are unavailable."}
        onRetry={() => void loadStatistics()}
      />
    );
  }

  const cards: SummaryCard[] = [
    // {
    //   icon: "♧",
    //   label: "Registered voters",
    //   value: formatNumber(statistics.wardRegisteredVoters.total),
    //   description: `${formatNumber(statistics.wardRegisteredVoters.withData)} wards with data`,
    //   tone: "blue",
    // },
    {
      icon: "⌖",
      label: "County boundaries",
      value: formatNumber(statistics.boundaries.counties),
      description: "OCHA operational dataset",
      tone: "",
    },
    {
      icon: "▧",
      label: "Operational sub-counties",
      value: formatNumber(
        statistics.boundaries.operationalSubcounties
      ),
      description: "Separate from IEBC constituencies",
      tone: "amber",
    },
    {
      icon: "◎",
      label: "Official reference hierarchy",
      value: [
        statistics.administrativeUnits.counties,
        statistics.administrativeUnits.constituencies,
        statistics.administrativeUnits.wards,
      ]
        .map(formatNumber)
        .join(" / "),
      description: "Counties, constituencies and wards",
      tone: "blue",
    },
    {
      icon: "▤",
      label: "Polling centres",
      value: formatNumber(
        statistics.administrativeUnits.pollingCentres
      ),
      description: "Currently recorded in the database",
      tone: "",
    },
  ];

  return (
    <>
      <SummaryCards cards={cards} />

      <HistoricalRegister
        register={statistics.historicalRegister2022}
      />

      <div className="geography-statistics-meta">
        {statistics.importedDatasets.toLocaleString()} datasets imported
        <span>
          Updated{" "}
          {new Date(statistics.generatedAt).toLocaleString()}
        </span>
      </div>
    </>
  );
}
