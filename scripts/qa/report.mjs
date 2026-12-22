// Markdown rendering of the QA report (the JSON report is the source of truth).

const cell = (v) =>
  String(v ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\n/g, ' ');
const table = (head, rows) =>
  [
    `| ${head.join(' | ')} |`,
    `| ${head.map(() => '---').join(' | ')} |`,
    ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`),
  ].join('\n');
const mark = (ok) => (ok ? 'pass' : '**FAIL**');

export function renderMarkdown(report) {
  const out = [];
  out.push(`# QA report: ${report.verdict.toUpperCase()}`, '');
  if (report.site) out.push(`- Site: \`sites/${report.site}\``);
  out.push(`- Run: \`${report.runId}\` (${report.durationMs} ms)`);
  out.push(
    `- Source: ${report.source.kind}${report.source.dist ? ` of \`${report.source.dist}\`` : ''}, ${report.pages.length} page(s)`,
  );
  out.push(`- Failures: ${report.failures.length}`, '');

  if (report.failures.length) {
    out.push('## Failures', '');
    out.push(
      table(
        [
          'Check',
          'Page',
          'Viewport',
          'Metric',
          'Measured',
          'Threshold',
          'Detail',
        ],
        report.failures.map((f) => [
          f.check,
          f.page ?? '-',
          f.viewport ?? '-',
          f.metric,
          f.measured,
          f.threshold,
          f.message,
        ]),
      ),
      '',
    );
  }

  out.push('## Pages', '');
  for (const page of report.pages) {
    out.push(`### \`${page.path}\``, '');
    if (page.loadError) {
      out.push(`Page failed to load: ${page.loadError}`, '');
      continue;
    }
    out.push('Layout (overflow and clipped text)', '');
    out.push(
      table(
        [
          'Viewport',
          'Doc scrollWidth',
          'Overflowing elements',
          'Clipped text',
          'Result',
          'Screenshot',
        ],
        Object.entries(page.viewports).map(([w, v]) => [
          `${w}px`,
          v.documentScrollWidth,
          v.overflowing.length,
          v.clipped.length,
          mark(v.pass),
          v.screenshot,
        ]),
      ),
      '',
    );
    if (page.privacy) {
      const pr = page.privacy;
      const names = pr.cookies.map((c) => `${c.name} (${c.domain})`);
      out.push(
        `Privacy record (${pr.viewport}px; names and keys only, never values): cookies: ${names.join(', ') || 'none'}; localStorage keys: ${pr.storage.local.join(', ') || 'none'}; sessionStorage keys: ${pr.storage.session.join(', ') || 'none'}; third-party hosts: ${pr.thirdPartyHosts.join(', ') || 'none'}`,
        '',
      );
    }
    if (page.reducedMotion) {
      const rm = page.reducedMotion;
      out.push(
        `Reduced motion (${rm.viewportWidth}px): ${mark(rm.pass)}; ${rm.revealCount} reveal element(s), ${rm.hiddenReveals.length} hidden, Lenis classes: ${rm.lenisClasses.length}, pin-spacers: ${rm.pinSpacers.length}`,
        '',
      );
    }
    if (page.scenes) {
      const sc = page.scenes;
      out.push(`3D scenes: ${sc.names.join(', ')}`, '');
      if (sc.reducedMotion)
        out.push(
          `- Reduced motion (${sc.reducedMotion.viewportWidth}px): ${mark(sc.reducedMotion.pass)}; canvases: ${sc.reducedMotion.scenes.reduce((n, s) => n + s.canvases, 0)}, 3D scripts downloaded: ${sc.reducedMotion.threeDownloaded.length}`,
        );
      if (sc.noJs)
        out.push(
          `- Without JavaScript: ${mark(sc.noJs.pass)}; posters visible: ${sc.noJs.scenes.filter((s) => s.posterVisible).length}/${sc.noJs.scenes.length}`,
        );
      if (sc.runtime)
        out.push(
          `- Runtime (${sc.runtime.viewportWidth}px): ${mark(sc.runtime.pass)}; ${sc.runtime.scenes.map((s) => `${s.name}: ${s.canvas ? 'canvas' : 'no canvas'}${s.progress ? `, progress ${s.progress.join(' / ')}` : ''}`).join('; ')}; errors: ${sc.runtime.errors.length}`,
        );
      if (sc.budget)
        out.push(
          `- 3D budget: ${mark(sc.budget.pass)}; ${sc.budget.gzipKb} KB gzip of ${sc.budget.maxGzipKb} KB (${sc.budget.chunks.map((c) => c.url.split('/').pop()).join(', ') || 'no chunk with Three.js loaded'})`,
        );
      out.push('');
    }
    if (page.video) {
      const v = page.video;
      out.push(`Video: ${v.count} clip(s)`, '');
      if (v.reducedMotion)
        out.push(
          `- Reduced motion (${v.reducedMotion.viewportWidth}px): ${mark(v.reducedMotion.pass)}; posters visible: ${v.reducedMotion.clips.filter((c) => c.posterVisible).length}/${v.reducedMotion.clips.length}, playing: ${v.reducedMotion.clips.filter((c) => c.playing).length}`,
        );
      if (v.noJs)
        out.push(
          `- Without JavaScript: ${mark(v.noJs.pass)}; posters visible: ${v.noJs.clips.filter((c) => c.posterVisible).length}/${v.noJs.clips.length}, playing: ${v.noJs.clips.filter((c) => c.playing).length}`,
        );
      if (v.runtime)
        out.push(
          `- Runtime (${v.runtime.viewportWidth}px): ${mark(v.runtime.pass)}; ${v.runtime.h264 ? v.runtime.clips.map((c) => `clip ${c.index + 1}: ${c.playing ? 'plays' : 'does not play'}`).join('; ') : 'this browser cannot decode H.264, so playback was not verified'}; errors: ${v.runtime.errors.length}`,
        );
      if (v.budget)
        out.push(
          `- Video budget: ${mark(v.budget.pass)}; ${v.budget.count} of ${v.budget.maxPerPage} clips; ${v.budget.files.map((f) => `${f.url.split('/').pop()} ${f.kb} KB of ${v.budget.maxKb} KB`).join(', ') || 'no .mp4 referenced'}`,
        );
      out.push('');
    }
    if (page.consent) {
      const c = page.consent;
      out.push('Consent', '');
      if (c.firstLoad)
        out.push(
          `- First load: ${mark(c.firstLoad.pass)}; GA or Meta hosts requested: ${c.firstLoad.hosts.join(', ') || 'none'}; consent cookies: ${c.firstLoad.cookies.join(', ') || 'none'}`,
        );
      if (c.reject)
        out.push(
          `- Banner shown: ${mark(c.banner)}; "Reject all": ${mark(c.reject.pass)}; hosts: ${c.reject.hosts.join(', ') || 'none'}; cookies: ${c.reject.cookies.join(', ') || 'none'}`,
        );
      if (c.accept && c.banner)
        out.push(
          `- "Accept all": ${mark(c.accept.pass)}; requested (answered locally): ${c.accept.requested.join(', ') || 'none'}${c.accept.missing.length ? `; missing: ${c.accept.missing.join(', ')}` : ''}`,
        );
      out.push('');
    }
    if (page.lighthouse) {
      const lh = page.lighthouse;
      const cats = Object.keys(lh.worst);
      out.push(
        `Lighthouse (worst of mobile/desktop, ${lh.runs} run(s) each${lh.skippedAudits.length ? `; skipped audits: ${lh.skippedAudits.join(', ')} because the page is noindex` : ''})`,
        '',
      );
      out.push(
        table(
          ['Preset', ...cats],
          [
            ...lh.presets.map((p) => [
              p.preset,
              ...cats.map((c) => p.scores[c]),
            ]),
            ['**worst**', ...cats.map((c) => lh.worst[c])],
            [
              'threshold',
              ...cats.map((c) => lh.thresholds[c] ?? 'report only'),
            ],
          ],
        ),
        '',
      );
      for (const p of lh.presets) {
        const d = p.detail;
        if (d?.lcpMs != null)
          out.push(
            `- ${p.preset} LCP ${d.lcpMs} ms${d.lcpElement ? ` on \`${d.lcpElement.selector}\`` : ''}`,
          );
      }
      if (lh.presets.some((p) => p.detail?.lcpMs != null)) out.push('');
      for (const f of lh.failedCategories) {
        out.push(
          `Highest-impact audits for ${f.category} (${f.preset}, ${f.score} < ${f.threshold}):`,
          '',
        );
        for (const a of f.topAudits)
          out.push(
            `- \`${a.id}\`: ${a.title}${a.displayValue ? ` (${a.displayValue})` : ''}, impact ${a.impact}`,
          );
        out.push('');
      }
    }
  }

  if (report.impeccable) {
    const imp = report.impeccable;
    out.push('## impeccable detect', '');
    if (imp.error) out.push(`Could not run: ${imp.error}`, '');
    else {
      out.push(
        `${imp.findings.length} finding(s): ${imp.counts.major} major, ${imp.counts.minor} minor, ${imp.counts.info} info (target \`${imp.target}\`, impeccable@${imp.version}).`,
        '',
      );
      if (imp.findings.length)
        out.push(
          table(
            ['Level', 'Rule', 'File', 'Line', 'Snippet'],
            imp.findings.map((f) => [
              f.level,
              f.rule,
              f.file,
              f.line ?? '-',
              f.snippet,
            ]),
          ),
          '',
        );
    }
  }
  return `${out.join('\n')}\n`;
}
