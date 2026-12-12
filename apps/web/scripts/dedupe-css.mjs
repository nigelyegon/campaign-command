#!/usr/bin/env node
/**
 * Robust CSS deduplication using PostCSS.
 * Requires: postcss (already a dependency of Prettier, Next, etc.)
 */

import fs from "node:fs";
import postcss from "postcss";
import { execFileSync } from "node:child_process";

const inputPath = process.argv[2] || "src/app/globals.css";
const outputPath = process.argv[3] || inputPath.replace(/\.css$/, ".deduped.css");

const css = fs.readFileSync(inputPath, "utf8");
const root = postcss.parse(css, { from: inputPath });

/* ─── Group top-level rules by selector ─────────────────────────── */

const groups = new Map();
let totalRules = 0;

root.walkRules((rule) => {
  // Only touch rules whose parent is the root (skip rules inside @media)
  if (rule.parent.type !== "root") return;
  totalRules++;

  const sel = rule.selector;
  const existing = groups.get(sel);

  const decls = [];
  rule.walkDecls((d) => {
    decls.push({ prop: d.prop, value: d.value, important: d.important });
  });

  if (!existing) {
    groups.set(sel, {
      selector: sel,
      declarations: decls,
      mergeCount: 1,
      raws: { before: rule.raws.before },
      conflicts: [],
    });
  } else {
    const propMap = new Map(existing.declarations.map((d) => [d.prop, d]));
    for (const decl of decls) {
      const prev = propMap.get(decl.prop);
      if (prev && prev.value !== decl.value) {
        existing.conflicts.push({
          prop: decl.prop,
          prev: prev.value,
          next: decl.value,
        });
      }
      propMap.set(decl.prop, decl);
    }
    existing.declarations = Array.from(propMap.values());
    existing.mergeCount++;
  }
});

/* ─── Report ────────────────────────────────────────────────────── */

const merged = [...groups.values()].filter((g) => g.mergeCount > 1);
const dupesRemoved = merged.reduce((sum, g) => sum + g.mergeCount - 1, 0);

console.log(`Top-level rules parsed: ${totalRules}`);
console.log(`Unique selectors: ${groups.size}`);
console.log(`Selectors with multiple definitions: ${merged.length}`);
console.log(`Duplicate rules collapsed: ${dupesRemoved}`);

const withConflicts = merged.filter((g) => g.conflicts.length > 0);
if (withConflicts.length > 0) {
  console.log(`\n⚠️  ${withConflicts.length} selector(s) had conflicting property values (later wins):\n`);
  for (const g of withConflicts) {
    console.log(`  ${g.selector}`);
    for (const c of g.conflicts) {
      console.log(`    ${c.prop}: ${c.prev}  →  ${c.next}`);
    }
  }
}

/* ─── Rewrite the tree ──────────────────────────────────────────── */

const newRoot = postcss.root();

// Preserve at-rules (media/supports) in original order, deduped within
const seenMedia = new Set();

root.walkAtRules((atRule) => {
  // Only top-level at-rules
  if (atRule.parent.type !== "root") return;

  // Dedup identical @media/@supports blocks (same params + same body)
  const key = `${atRule.name}|${atRule.params}|${atRule.toString()}`;
  if (seenMedia.has(key)) return;
  seenMedia.add(key);

  // Clone and keep as-is (we don't dedupe selectors inside media)
  newRoot.append(atRule.clone());
});

// Add merged top-level rules (skip selectors that look like at-rules — there aren't any now)
const orderedSelectors = [...groups.values()].sort(
  (a, b) => (a.raws?.before?.match(/\n/g)?.length || 0) - (b.raws?.before?.match(/\n/g)?.length || 0),
);

// Simpler: preserve original order by walking rules in order and emitting unique selectors only once
const emitted = new Set();
root.walkRules((rule) => {
  if (rule.parent.type !== "root") return;
  if (emitted.has(rule.selector)) return;
  emitted.add(rule.selector);

  const group = groups.get(rule.selector);
  const newRule = postcss.rule({ selector: group.selector });
  for (const decl of group.declarations) {
    const d = postcss.decl({
      prop: decl.prop,
      value: decl.value,
      important: decl.important,
    });
    newRule.append(d);
  }
  newRoot.append(newRule);
});

/* ─── Write ────────────────────────────────────────────────────── */

fs.writeFileSync(outputPath, newRoot.toString(), "utf8");
console.log(`\n✓ Wrote ${outputPath}`);

/* ─── Prettier ─────────────────────────────────────────────────── */

try {
  execFileSync("npx", ["--no-install", "prettier", "--write", outputPath], {
    stdio: "inherit",
  });
  console.log("✓ Prettier formatted");
} catch {
  console.log("(prettier not available)");
}
