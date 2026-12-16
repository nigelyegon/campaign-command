
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { apiClient } from "@/lib/api-client";
import type { Campaign } from "@/components/personnel/types";

type CampaignWorkspaceContextValue = {
  campaigns: Campaign[];
  selectedCampaignId: string;
  campaign: Campaign | null;
  isLoading: boolean;
  isLoadingCampaign: boolean;
  error: string;
  switchCampaign: (campaignId: string) => void;
  refreshCampaigns: () => Promise<void>;
};

const STORAGE_KEY = "campaign-command.active-campaign";

const CampaignWorkspaceContext =
  createContext<CampaignWorkspaceContextValue | null>(null);

async function getResponseError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = await response.json();

    if (Array.isArray(body.message)) {
      return body.message.join(", ");
    }

    return body.message || fallback;
  } catch {
    return fallback;
  }
}

export function CampaignWorkspaceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const [campaign, setCampaign] = useState<Campaign | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingCampaign, setIsLoadingCampaign] = useState(false);
  const [error, setError] = useState("");

  const refreshCampaigns = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const response = await apiClient("/campaigns");

      if (!response.ok) {
        throw new Error(
          await getResponseError(
            response,
            "Unable to load campaigns.",
          ),
        );
      }

      const result: Campaign[] = await response.json();

      setCampaigns(result);

      const savedId =
        typeof window !== "undefined"
          ? window.localStorage.getItem(STORAGE_KEY)
          : null;

      const nextId =
        result.find((item) => item.id === savedId)?.id ??
        result[0]?.id ??
        "";

      setSelectedCampaignId(nextId);

      if (nextId) {
        window.localStorage.setItem(STORAGE_KEY, nextId);
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch (err) {
      setCampaigns([]);
      setSelectedCampaignId("");
      setCampaign(null);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load campaigns.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCampaigns();
  }, [refreshCampaigns]);

  useEffect(() => {
    if (!selectedCampaignId) {
      setCampaign(null);
      setIsLoadingCampaign(false);
      return;
    }

    let cancelled = false;

    async function loadCampaign() {
      setIsLoadingCampaign(true);
      setCampaign(null);

      try {
        const response = await apiClient(
          `/campaigns/${selectedCampaignId}`,
        );

        if (!response.ok) {
          throw new Error(
            await getResponseError(
              response,
              "Unable to load campaign details.",
            ),
          );
        }

        const result: Campaign = await response.json();

        if (!cancelled) {
          setCampaign(result);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setCampaign(null);
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load campaign details.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingCampaign(false);
        }
      }
    }

    void loadCampaign();

    return () => {
      cancelled = true;
    };
  }, [selectedCampaignId]);

  const switchCampaign = useCallback(
    (campaignId: string) => {
      if (
        campaignId === selectedCampaignId ||
        !campaigns.some((item) => item.id === campaignId)
      ) {
        return;
      }

      setError("");
      setSelectedCampaignId(campaignId);
      window.localStorage.setItem(STORAGE_KEY, campaignId);
    },
    [campaigns, selectedCampaignId],
  );

  const value = useMemo(
    () => ({
      campaigns,
      selectedCampaignId,
      campaign,
      isLoading,
      isLoadingCampaign,
      error,
      switchCampaign,
      refreshCampaigns,
    }),
    [
      campaigns,
      selectedCampaignId,
      campaign,
      isLoading,
      isLoadingCampaign,
      error,
      switchCampaign,
      refreshCampaigns,
    ],
  );

  return (
    <CampaignWorkspaceContext.Provider value={value}>
      {children}
    </CampaignWorkspaceContext.Provider>
  );
}

export function useCampaignWorkspace() {
  const context = useContext(CampaignWorkspaceContext);

  if (!context) {
    throw new Error(
      "useCampaignWorkspace must be used within CampaignWorkspaceProvider.",
    );
  }

  return context;
}
