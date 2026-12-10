import csv
import json
import re
import shapefile

from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path

BASE = Path("prisma/seed-data/wards")
SNAPSHOT = BASE / "reconciliation/local-ward-snapshot.json"
SHP = BASE / "source/extracted/Kenya_Wards/kenya_wards.shp"
OUT = BASE / "reconciliation"

def norm(value):
    value = str(value or "").upper().strip()
    value = re.sub(r"\bSUB[\s-]*COUNTY\b", "", value)
    value = re.sub(r"\bWARD\b", "", value)
    value = re.sub(r"[^A-Z0-9]+", " ", value)
    return " ".join(value.split())

def similarity(a, b):
    return SequenceMatcher(None, norm(a), norm(b)).ratio()


def county_norm(value):
    """Normalize county names across punctuation and spacing differences."""
    return re.sub(r"[^A-Z0-9]+", "", str(value or "").upper())

with SNAPSHOT.open(encoding="utf-8") as f:
    snapshot = json.load(f)

reader = shapefile.Reader(str(SHP), encoding="utf-8")
fields = [field[0] for field in reader.fields[1:]]
features = [
    dict(zip(fields, record))
    for record in reader.iterRecords()
]
reader.close()

# Index source features by their GID.
source_by_gid = {str(int(f["gid"])): f for f in features}

# Identify existing source-feature-to-ward relationships.
existing_gids = set()
subcounty_constituencies = defaultdict(set)

for ward in snapshot["wards"]:
    for boundary in ward["boundaries"]:
        gid = str(boundary["sourceFeatureId"])
        existing_gids.add(gid)

        feature = source_by_gid.get(gid)
        if feature:
            county_key = county_norm(feature["county"])
            subcounty_key = norm(feature["subcounty"])
            crosswalk_key = (county_key, subcounty_key)

            subcounty_constituencies[crosswalk_key].add(
                ward["constituency"]["id"]
            )

unused_features = [
    f for f in features
    if str(int(f["gid"])) not in existing_gids
]

missing_wards = [
    w for w in snapshot["wards"]
    if not w["boundaries"]
]

assert len(features) == 1450, f"Unexpected shapefile count: {len(features)}"
assert len(existing_gids) == 1367, f"Unexpected imported GIDs: {len(existing_gids)}"
assert len(unused_features) == 83, f"Unexpected unused features: {len(unused_features)}"
assert len(missing_wards) == 83, f"Unexpected missing wards: {len(missing_wards)}"

results = []

for ward in missing_wards:
    county_key = county_norm(ward["constituency"]["county"]["name"])
    candidates = []

    for feature in unused_features:
        if county_norm(feature["county"]) != county_key:
            continue

        name_score = similarity(ward["name"], feature["ward"])

        crosswalk_key = (
            county_norm(feature["county"]),
            norm(feature["subcounty"]),
        )
        mapped_constituencies = subcounty_constituencies.get(
            crosswalk_key, set()
        )

        if not mapped_constituencies or len(mapped_constituencies) > 1:
            context = "UNKNOWN"
            context_score = 0.5
        elif ward["constituency"]["id"] in mapped_constituencies:
            context = "MATCH"
            context_score = 1.0
        else:
            context = "CONFLICT"
            context_score = 0.0

        score = (name_score * 0.8) + (context_score * 0.2)

        candidates.append({
            "source_gid": str(int(feature["gid"])),
            "source_ward": str(feature["ward"]).strip(),
            "source_subcounty": str(feature["subcounty"]).strip(),
            "source_county": str(feature["county"]).strip(),
            "database_ward": ward["name"],
            "database_code": ward["code"],
            "database_official_code": ward["officialCode"],
            "database_constituency": ward["constituency"]["name"],
            "database_county": ward["constituency"]["county"]["name"],
            "name_similarity": round(name_score, 4),
            "constituency_context": context,
            "context_score": context_score,
            "combined_score": round(score, 4),
            "exact_normalized_name": norm(ward["name"]) == norm(feature["ward"]),
        })

    candidates.sort(
        key=lambda c: (
            c["combined_score"],
            c["name_similarity"],
        ),
        reverse=True,
    )

    results.append({
        "database_ward": {
            "id": ward["id"],
            "code": ward["code"],
            "officialCode": ward["officialCode"],
            "name": ward["name"],
            "constituency": ward["constituency"]["name"],
            "county": ward["constituency"]["county"]["name"],
        },
        "candidate_count": len(candidates),
        "candidates": candidates[:3],
    })

summary = {
    "source_features": len(features),
    "unique_source_gids": len(source_by_gid),
    "existing_imported_gids": len(existing_gids),
    "unused_source_features": len(unused_features),
    "database_wards_without_geometry": len(missing_wards),
    "wards_with_same_county_candidates": sum(
        r["candidate_count"] > 0 for r in results
    ),
    "wards_without_same_county_candidates": sum(
        r["candidate_count"] == 0 for r in results
    ),
    "subcounty_crosswalk_entries": len(subcounty_constituencies),
    "crosswalk_entries_mapping_to_multiple_constituencies": sum(
        len(v) > 1 for v in subcounty_constituencies.values()
    ),
}

report = {
    "generated_from": str(SHP),
    "snapshot": str(SNAPSHOT),
    "summary": summary,
    "reconciliation": results,
}

json_path = OUT / "ward-boundary-audit.json"
csv_path = OUT / "ward-boundary-candidates.csv"

with json_path.open("w", encoding="utf-8") as f:
    json.dump(report, f, indent=2, ensure_ascii=False)

with csv_path.open("w", newline="", encoding="utf-8") as f:
    columns = [
        "database_code", "database_official_code", "database_ward",
        "database_constituency", "database_county",
        "candidate_rank", "source_gid", "source_ward",
        "source_subcounty", "source_county", "name_similarity",
        "constituency_context", "context_score", "combined_score",
        "exact_normalized_name",
    ]
    writer = csv.DictWriter(f, fieldnames=columns)
    writer.writeheader()

    for result in results:
        for rank, candidate in enumerate(result["candidates"], start=1):
            writer.writerow({
                **candidate,
                "candidate_rank": rank,
            })

print("\n===== WARD GEOMETRY RECONCILIATION AUDIT =====")
for key, value in summary.items():
    print(f"{key}: {value}")

print("\n===== TOP CANDIDATE PER MISSING WARD =====")
for result in results:
    ward = result["database_ward"]
    candidates = result["candidates"]

    if candidates:
        top = candidates[0]
        print(
            f'{ward["code"]} | {ward["name"]} | '
            f'{top["source_gid"]} | {top["source_ward"]} | '
            f'{top["constituency_context"]} | '
            f'{top["combined_score"]:.3f}'
        )
    else:
        print(f'{ward["code"]} | {ward["name"]} | NO SAME-COUNTY CANDIDATE')

print("\nReports created:")
print(json_path)
print(csv_path)
print("\nNo database records were modified.")
