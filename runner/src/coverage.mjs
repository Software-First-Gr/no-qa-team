// Coverage gate: read a Cobertura report (coverlet for .NET, istanbul/v8 for JS)
// and hold one package to a line and branch floor.
//
// A missing report FAILS the suite. A gate that quietly stops measuring is no gate.

import fs from 'node:fs';
import path from 'node:path';

/** Newest *cobertura*.xml under dir (or the file itself). */
export function findReport(target) {
  if (!target || !fs.existsSync(target)) return null;
  if (fs.statSync(target).isFile()) return target;
  let best = null;
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/cobertura.*\.xml$/i.test(e.name)) {
        const t = fs.statSync(p).mtimeMs;
        if (!best || t > best.t) best = { p, t };
      }
    }
  };
  walk(target);
  return best?.p ?? null;
}

/** All packages in a Cobertura report: [{ name, line, branch }] as percentages. */
export function readPackages(xml) {
  const out = [];
  for (const m of xml.matchAll(/<package\b([^>]*)>/g)) {
    const attrs = Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
    out.push({
      name: attrs.name ?? '',
      line: Math.round(parseFloat(attrs['line-rate'] ?? '0') * 1000) / 10,
      branch: Math.round(parseFloat(attrs['branch-rate'] ?? '0') * 1000) / 10,
    });
  }
  // istanbul writes one top-level <coverage line-rate branch-rate> and per-folder packages;
  // expose the total as package "*".
  const top = xml.match(/<coverage\b([^>]*)>/);
  if (top) {
    const lr = top[1].match(/line-rate="([^"]*)"/);
    const br = top[1].match(/branch-rate="([^"]*)"/);
    if (lr) out.push({ name: '*', line: Math.round(parseFloat(lr[1]) * 1000) / 10, branch: Math.round(parseFloat(br?.[1] ?? '0') * 1000) / 10 });
  }
  return out;
}

/**
 * @param {{ package?: string, line?: number, branch?: number }} gate
 * @param {string} target  report file or folder to search
 * @returns {{ ok: boolean, reason?: string, line?: number, branch?: number, report?: string }}
 */
export function checkCoverage(gate, target) {
  const report = findReport(target);
  if (!report) return { ok: false, reason: `no Cobertura report found in ${target}` };
  const pkgs = readPackages(fs.readFileSync(report, 'utf8'));
  const name = gate.package ?? '*';
  const pkg = pkgs.find((p) => p.name === name);
  if (!pkg) {
    return { ok: false, report, reason: `package "${name}" is not in the report (found: ${pkgs.map((p) => p.name).join(', ') || 'none'})` };
  }
  const misses = [];
  if (gate.line != null && pkg.line < gate.line) misses.push(`line ${pkg.line}% < ${gate.line}%`);
  if (gate.branch != null && pkg.branch < gate.branch) misses.push(`branch ${pkg.branch}% < ${gate.branch}%`);
  return { ok: misses.length === 0, line: pkg.line, branch: pkg.branch, report, reason: misses.join(', ') || undefined };
}

/** Extra `dotnet test` args that make coverlet write Cobertura for one assembly into dir. */
export function dotnetCoverageArgs(assembly, dir) {
  return [
    '--collect', 'XPlat Code Coverage',
    '--results-directory', dir,
    '--',
    'DataCollectionRunSettings.DataCollectors.DataCollector.Configuration.Format=cobertura',
    `DataCollectionRunSettings.DataCollectors.DataCollector.Configuration.Include=[${assembly}]*`,
  ];
}
