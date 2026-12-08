
import { GeographyMap } from "@/components/geography/geography-map";
import { GeographyStatistics } from "@/components/geography/geography-statistics";
import { ConstituencyExplorer } from "@/components/geography/constituency-explorer";
import { GeographySelectionProvider } from "@/components/geography/geography-selection-provider";

export default function GeographyPage() {
  return (
    <GeographySelectionProvider>
      <div className="geography-page">
        <div className="geography-page-heading">
          <div>
            <div className="geography-eyebrow">
              CAMPAIGN INTELLIGENCE
            </div>
            <h1>Geographic Intelligence</h1>
            <p>
              Explore Kenya&apos;s administrative geography and the
              operational areas available to your campaign.
            </p>
          </div>

          <div className="geography-heading-meta">
            <span className="geography-live-dot" />
            Geographic data available
          </div>
        </div>

        <GeographyStatistics />

        <ConstituencyExplorer />

        <div className="geography-map-heading">
          <div>
            <h2>Administrative map</h2>
            <p>
              Select an administrative area to inspect its geography
              and source metadata.
            </p>
          </div>

          <span className="geography-map-region">KENYA</span>
        </div>

        <GeographyMap />

        <div className="geography-provenance">
          <div className="geography-provenance-mark">i</div>

          <div>
            <strong>Understand the boundary classifications</strong>
            <p>
              The 47 county polygons and 290 operational sub-county
              polygons originate from the OCHA / HDX Kenya subnational
              administrative boundaries dataset. The sub-county layer
              is retained separately because its classifications do
              not reliably correspond to IEBC constituency records.
              Official IEBC constituency and ward reference records
              remain separate.
            </p>
          </div>
        </div>
      </div>
    </GeographySelectionProvider>
  );
}
