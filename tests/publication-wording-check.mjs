import assert from 'node:assert/strict';
import fs from 'node:fs';

const standaloneLabels = {
  en: 'Checks passed; editorial approval pending',
  ar: 'اجتاز الفحوص؛ الاعتماد التحريري قيد الانتظار',
  fr: 'Contrôles réussis ; approbation éditoriale en attente',
};
for (const label of Object.values(standaloneLabels)) {
  assert.ok(fs.readFileSync('src/biopolitical-report.js', 'utf8').includes(`publishReady: "${label}"`));
}

const mvpLabels = {
  en: { draft: 'WORKING DRAFT — UNVERIFIED CLAIMS INCLUDED', ready: 'Human-approved' },
  ar: { draft: 'مسودة عمل — تتضمن ادعاءات غير موثّقة', ready: 'تم الاعتماد البشري' },
  fr: { draft: 'BROUILLON DE TRAVAIL — AFFIRMATIONS NON VÉRIFIÉES INCLUSES', ready: 'Approuvé' },
};
for (const [lang, pair] of Object.entries(mvpLabels)) {
  const { default: locale } = await import(`../src/locales/${lang}.js`);
  assert.equal(locale.exportDraftBanner, pair.draft);
  assert.equal(locale.signoffApproved, pair.ready);
  assert.ok(locale.status_approved && locale.status_needs_check && locale.status_conceptual);
}

const exportSrc = fs.readFileSync('src/core/mvp-export.js', 'utf8');
assert.ok(exportSrc.includes('buildExportReportHtml'));
assert.ok(exportSrc.includes('exportDraftBanner'));
assert.ok(exportSrc.includes('data-publication-gate'));
console.log('Publication wording: all locales, export module and standalone report labels passed');
