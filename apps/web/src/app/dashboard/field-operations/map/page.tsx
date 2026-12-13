"use client";

import { useAuth } from "@/providers/auth-provider";
import { apiClient } from "@/lib/api-client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MapView } from "@/components/field-operations/map-view";
import type { MapData } from "@/components/field-operations/map-types";

export default function FieldOperationsMapPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();

  const [campaigns, setCampaigns] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const [mapData, setMapData] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load campaigns
  useEffect(() => {
    if (authLoading || !user) return;
    (async () => {
      try {
        const res = await apiClient("/campaigns");
        if (!res.ok) throw new Error("Failed");
        const list = await res.json();
        setCampaigns(list);
        if (list[0]) setSelectedCampaignId(list[0].id);
        else setLoading(false);
      } catch {
        setError("Unable to load campaigns.");
        setLoading(false);
      }
    })();
  }, [authLoading, user]);

  // Load map data
  useEffect(() => {
    if (!selectedCampaignId) return;
    setLoading(true);
    setError("");
    (async () => {
      try {
        const res = await apiClient(
          `/campaigns/${selectedCampaignId}/field-operations/map`,
        );
        if (!res.ok) throw new Error("Failed");
        const data: MapData = await res.json();
        setMapData(data);
      } catch {
        setError("Unable to load map data.");
      } finally {
        setLoading(false);
      }
    })();
  }, [selectedCampaignId]);

  return (
    <main className="dashboard-overview">
      <header className="overview-welcome">
        <div>
          <span className="overview-eyebrow">FIELD OPERATIONS</span>
          <h1>Operations Map</h1>
          <p>
            Activities, tasks and personnel positioned by polling centre and
            target ward.
          </p>
        </div>

        {campaigns.length > 1 && (
          <select
            className="map-campaign-select"
            value={selectedCampaignId}
            onChange={(e) => setSelectedCampaignId(e.target.value)}
          >
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </header>

      {error && (
        <div className="overview-error" role="alert">
          <span>{error}</span>
          <button onClick={() => setError("")}>Dismiss</button>
        </div>
      )}

      {loading ? (
        <div className="dashboard-overview-loading">
          <span className="campaign-loading-indicator" />
          <p>Loading map data...</p>
        </div>
      ) : mapData && mapData.wards.length > 0 ? (
        <MapView data={mapData} />
      ) : (
        <div className="overview-empty-state">
          <div className="overview-empty-icon">◈</div>
          <h3>No geographic data</h3>
          <p>
            This campaign has no target wards with boundary data. Add wards and
            geography boundaries first.
          </p>
        </div>
      )}
    </main>
  );
}