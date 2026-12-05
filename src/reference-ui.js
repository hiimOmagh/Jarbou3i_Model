/* Jarbou3i Model — accessible, cross-lens inspection UI */
import { biopolitics } from "./biopolitics.js";

(function attachReferenceUi(root) {
  "use strict";

  const escapeHtml = (value) =>
    String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  const copyByLanguage = {
    en: {
      close: "Close inspection details", details: "Inspection details",
      connections: "Linked records", incoming: "Linked from", outgoing: "Links to",
      open: "Open full record", showConnections: "Show its connections",
      identity: "Identity", type: "Record type", pillar: "Analysis pillar",
      canonicalId: "Record ID", path: "Path in the analysis", confidence: "Confidence",
      provenance: "Provenance", sourceTitle: "Source", sourceLocator: "Locator",
      sourceDate: "Source date", sourceType: "Source type", sourceTier: "Source tier",
      sourceNote: "Source note", verificationStatus: "Declared verification",
      verifiedBy: "Verified by", verificationDate: "Verification date",
      claimSourceFit: "Claim–source fit", sourceStatus: "Traceability",
      claimStatus: "Claim status", reviewStatus: "Independent review",
      approvalEligible: "Approval eligible", unavailable: "Not given in the record",
      evidence: "Evidence balance", supporting: "Supporting evidence",
      counter: "Counter-evidence records", counterText: "Authored counter-evidence",
      audit: "Technical details", schemaVersion: "Format version", contractStatus: "Format status",
      modelStatus: "Model status", analysisId: "Analysis ID", uncertainty: "Uncertainty",
      limitations: "Limitations", evidenceStrength: "Evidence strength",
      unresolvedLinks: "Unresolved links", occurrences: "Occurrences",
      occurrenceCanonical: "The record itself", occurrenceRelationship: "Relationship reference",
      occurrenceReference: "Authored reference", occurrenceOpen: "Open occurrence",
      evidenceTrail: "Evidence trail", trailSupporting: "Authored support",
      trailCounter: "Authored counter-records", backReferences: "Evidence back-references",
      citedAsSupport: "Cited as support", citedAsCounter: "Cited as counter-evidence",
      permanentLink: "Permanent link", permanentLinkText: "Link to this record",
      yes: "Yes", no: "No",
    },
    ar: {
      close: "إغلاق تفاصيل الفحص", details: "تفاصيل الفحص",
      connections: "السجلات المرتبطة", incoming: "تُشير إليه", outgoing: "يُشير إلى",
      open: "فتح السجل الكامل", showConnections: "إظهار روابطه",
      identity: "الهوية", type: "نوع السجل", pillar: "محور التحليل",
      canonicalId: "معرّف السجل", path: "المسار في التحليل", confidence: "الثقة",
      provenance: "المصدر والتتبّع", sourceTitle: "المصدر", sourceLocator: "موضع المصدر",
      sourceDate: "تاريخ المصدر", sourceType: "نوع المصدر", sourceTier: "رتبة المصدر",
      sourceNote: "ملاحظة المصدر", verificationStatus: "التحقق المعلن",
      verifiedBy: "تحقق بواسطة", verificationDate: "تاريخ التحقق",
      claimSourceFit: "ملاءمة الادعاء للمصدر", sourceStatus: "قابلية التتبع",
      claimStatus: "حالة الادعاء", reviewStatus: "المراجعة المستقلة",
      approvalEligible: "مؤهل للاعتماد", unavailable: "غير وارد في السجل",
      evidence: "توازن الأدلة", supporting: "الأدلة الداعمة",
      counter: "سجلات الأدلة المضادة", counterText: "الدليل المضاد المؤلف",
      audit: "تفاصيل تقنية", schemaVersion: "إصدار الصيغة", contractStatus: "حالة الصيغة",
      modelStatus: "حالة النموذج", analysisId: "معرّف التحليل", uncertainty: "عدم اليقين",
      limitations: "القيود", evidenceStrength: "قوة الدليل",
      unresolvedLinks: "الروابط غير المحلولة", occurrences: "مواضع الظهور",
      occurrenceCanonical: "السجل نفسه", occurrenceRelationship: "مرجع علاقة",
      occurrenceReference: "مرجع مؤلف", occurrenceOpen: "فتح موضع الظهور",
      evidenceTrail: "مسار الأدلة", trailSupporting: "الدعم المؤلف",
      trailCounter: "سجلات الأدلة المضادة المؤلفة", backReferences: "الإحالات العكسية للأدلة",
      citedAsSupport: "مذكور كدليل داعم", citedAsCounter: "مذكور كدليل مضاد",
      permanentLink: "رابط دائم", permanentLinkText: "رابط هذا السجل",
      yes: "نعم", no: "لا",
    },
    fr: {
      close: "Fermer les détails d’inspection", details: "Détails d’inspection",
      connections: "Fiches liées", incoming: "Référencé par", outgoing: "Renvoie à",
      open: "Ouvrir la fiche complète", showConnections: "Afficher ses connexions",
      identity: "Identité", type: "Type de fiche", pillar: "Pilier d’analyse",
      canonicalId: "Identifiant de la fiche", path: "Chemin dans l’analyse", confidence: "Confiance",
      provenance: "Provenance", sourceTitle: "Source", sourceLocator: "Localisation",
      sourceDate: "Date de la source", sourceType: "Type de source", sourceTier: "Niveau de source",
      sourceNote: "Note de source", verificationStatus: "Vérification déclarée",
      verifiedBy: "Vérifié par", verificationDate: "Date de vérification",
      claimSourceFit: "Adéquation énoncé–source", sourceStatus: "Traçabilité",
      claimStatus: "Statut de l’énoncé", reviewStatus: "Revue indépendante",
      approvalEligible: "Éligible à l’approbation", unavailable: "Non fourni dans la fiche",
      evidence: "Équilibre des preuves", supporting: "Preuves à l’appui",
      counter: "Fiches de contre-preuve", counterText: "Contre-preuve rédigée",
      audit: "Détails techniques", schemaVersion: "Version du format", contractStatus: "Statut du format",
      modelStatus: "Statut du modèle", analysisId: "Identifiant de l’analyse", uncertainty: "Incertitude",
      limitations: "Limites", evidenceStrength: "Force de la preuve",
      unresolvedLinks: "Liens non résolus", occurrences: "Occurrences",
      occurrenceCanonical: "La fiche elle-même", occurrenceRelationship: "Référence relationnelle",
      occurrenceReference: "Référence rédigée", occurrenceOpen: "Ouvrir l’occurrence",
      evidenceTrail: "Parcours probatoire", trailSupporting: "Appuis rédigés",
      trailCounter: "Fiches de contre-preuve rédigées", backReferences: "Rétro-références probatoires",
      citedAsSupport: "Cité comme appui", citedAsCounter: "Cité comme contre-preuve",
      permanentLink: "Lien permanent", permanentLinkText: "Lien vers cette fiche",
      yes: "Oui", no: "Non",
    },
  };

  let graph = null;
  let lang = "en";
  let onOpenRecord = null;
  let onShowConnections = null;
  let onOpenOccurrence = null;
  let sectionLabel = null;
  let returnFocus = null;
  let activeNode = null;
  let activeInspection = null;
  let wired = false;

  const humanize = (value) => String(value || "—").replaceAll("_", " ");
  // Codes the drawer names itself: provenance states, Strategic layers and
  // sample relations, and the app's own source types. English needs only the
  // format status; the Biopolitical lens names it in Arabic and French.
  const CODE_LABELS = {
    en: { canonical: "Complete" },
    ar: {
      missing: "غير متوفر", provided: "مذكور", traceable: "قابل للتتبع",
      unassessed: "لم يُقيَّم", mismatched: "غير مطابق", contextual: "سياقي",
      unreviewed: "لم يُراجَع", human_reviewed: "راجعه إنسان", approved: "معتمد",
      interests: "المصالح", actors: "الفاعلون", tools: "الأدوات", narrative: "السردية",
      results: "النتائج", feedback: "التغذية الراجعة", contradictions: "التناقضات",
      scenarios: "السيناريوهات", evidence: "الأدلة",
      motivates: "يحفّز", produces: "ينتج",
      internal_sample: "عينة مدمجة", none: "دون مصدر",
    },
    fr: {
      missing: "Absente", provided: "Indiquée", traceable: "Traçable",
      unassessed: "Non évalué", mismatched: "Non concordant", contextual: "Contextuel",
      unreviewed: "Non revu", human_reviewed: "Revu par un humain", approved: "Approuvé",
      interests: "Intérêts", actors: "Acteurs", tools: "Outils", narrative: "Narratif",
      results: "Résultats", feedback: "Rétroaction", contradictions: "Contradictions",
      scenarios: "Scénarios", evidence: "Preuves",
      motivates: "Motive", produces: "Produit",
      internal_sample: "Exemple intégré", none: "Aucune source",
    },
  };
  // A coded value in the drawer's language: a Biopolitical pillar's name, the
  // drawer's own names, then the Biopolitical lens's names for its codes.
  const codeLabel = (value, locale = lang) => {
    const token = String(value || "");
    const bio = biopolitics;
    const pillar = token && bio?.ui?.(locale, `pillars.${token}`);
    if (Array.isArray(pillar)) return pillar[0];
    if (CODE_LABELS[locale]?.[token]) return CODE_LABELS[locale][token];
    if (locale !== "en" && token && bio?.displayToken) return bio.displayToken(locale, token);
    // English reads a code in sentence case: "Internal sample", not "internal_sample".
    const text = humanize(token);
    return text.charAt(0).toUpperCase() + text.slice(1);
  };
  const validHttpUrl = (value) => {
    try { return ["http:", "https:"].includes(new URL(String(value || "")).protocol); }
    catch { return false; }
  };
  const valueHtml = (value) => `<span>${escapeHtml(humanize(value))}</span>`;

  function renderText(value, currentGraph) {
    const activeGraph = currentGraph || graph;
    const graphApi = root.Jarbou3iBiopoliticsGraph;
    if (!graphApi?.replaceReferences) return escapeHtml(value);
    return graphApi.replaceReferences(value, activeGraph, (chunk, node) => {
      if (!node) return escapeHtml(chunk);
      const type = activeGraph.typeLabel(node.type);
      const accessible = `${node.label}; ${type}; ${node.id}`;
      return `<button class="j-ref" type="button" data-reference-id="${escapeHtml(node.id)}" data-reference-type="${escapeHtml(node.type)}" aria-label="${escapeHtml(accessible)}"><span class="j-ref-label">${escapeHtml(node.label)}</span><span class="j-ref-id" aria-hidden="true">${escapeHtml(node.id)}</span></button>`;
    });
  }

  function ensureInspector() {
    let rootElement = document.getElementById("referenceInspectorRoot");
    if (rootElement) return rootElement;
    rootElement = document.createElement("div");
    rootElement.id = "referenceInspectorRoot";
    rootElement.className = "j-modal-back";
    rootElement.dataset.variant = "sheet";
    rootElement.setAttribute("aria-hidden", "true");
    // A dialog, built from divs: aside, header and footer would add landmarks inside it.
    rootElement.innerHTML = `<div class="j-root j-modal" data-size="sheet" id="referenceInspector" role="dialog" aria-modal="true" aria-labelledby="referenceInspectorTitle" tabindex="-1"><div class="j-insp-head"><div><h2 id="referenceInspectorTitle"></h2><p class="j-label" id="referenceInspectorType"></p></div><button class="j-btn" data-variant="ghost" data-size="icon" id="referenceInspectorClose" type="button" data-reference-close><svg class="j-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="j-insp-body" id="referenceInspectorBody"></div><div class="j-insp-foot"><button class="j-btn" id="referenceShowConnections" type="button"></button><button class="j-btn" data-variant="primary" id="referenceOpenRecord" type="button"></button></div></div>`;
    document.body.append(rootElement);
    return rootElement;
  }
  const isOpen = (rootElement) => rootElement?.getAttribute("aria-hidden") === "false";

  function fact(label, value, options = {}) {
    if (value === "" || value === null || value === undefined || (Array.isArray(value) && !value.length)) return "";
    const content = options.link && validHttpUrl(value)
      ? `<a href="${escapeHtml(new URL(String(value)).href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(options.linkLabel || value)}</a>`
      : escapeHtml(Array.isArray(value) ? value.join(" · ") : options.raw ? value : options.code ? codeLabel(value) : humanize(value));
    return `<div><dt class="j-label">${escapeHtml(label)}</dt><dd>${content}</dd></div>`;
  }

  function relationHtml(edge, direction) {
    const otherId = direction === "incoming" ? edge.source : edge.target;
    const other = graph.resolve(otherId);
    const relation = codeLabel(edge.relation || "related_to");
    return `<li><button class="j-insp-rec" type="button" data-reference-id="${escapeHtml(otherId)}"><span>${escapeHtml(other?.label || otherId)}</span><small>${escapeHtml(otherId)} · ${escapeHtml(relation)}</small></button></li>`;
  }

  function referenceList(ids, emptyCopy) {
    if (!ids?.length) return `<p class="j-note" data-tone="idle">${escapeHtml(emptyCopy)}</p>`;
    return `<ul class="j-insp-list" role="list">${ids.map((id) => {
      const node = graph.resolve(id);
      return `<li>${node ? `<button class="j-insp-rec" type="button" data-reference-id="${escapeHtml(id)}"><span>${escapeHtml(node.label)}</span><small>${escapeHtml(id)}</small></button>` : `<span>${escapeHtml(id)}</span>`}</li>`;
    }).join("")}</ul>`;
  }

  function provenanceHtml(inspection, copy) {
    const provenance = inspection?.provenance || {};
    const facts = [
      fact(copy.sourceTitle, provenance.sourceUrl || provenance.sourceTitle, provenance.sourceUrl ? { link: true, linkLabel: provenance.sourceTitle || provenance.sourceUrl } : {}),
      fact(copy.sourceLocator, provenance.sourceLocator), fact(copy.sourceDate, provenance.sourceDate),
      fact(copy.sourceType, provenance.sourceType, { code: true }), fact(copy.sourceTier, provenance.sourceTier, { code: true }),
      fact(copy.sourceNote, provenance.sourceNote), fact(copy.verificationStatus, provenance.verificationStatus, { code: true }),
      fact(copy.verifiedBy, provenance.verifiedBy), fact(copy.verificationDate, provenance.verificationDate),
      fact(copy.claimSourceFit, provenance.claimSourceFit, { code: true }), fact(copy.sourceStatus, provenance.sourceStatus, { code: true }),
      fact(copy.claimStatus, provenance.claimStatus, { code: true }), fact(copy.reviewStatus, provenance.reviewStatus, { code: true }),
      provenance.sourceStatus ? fact(copy.approvalEligible, provenance.approvalEligible ? copy.yes : copy.no) : "",
    ].filter(Boolean).join("");
    return facts ? `<section class="j-insp-sec" data-inspection-section="provenance"><h3>${escapeHtml(copy.provenance)}</h3><dl class="j-insp-facts">${facts}</dl></section>` : "";
  }

  function evidenceHtml(inspection, copy) {
    const evidence = inspection?.evidence || {};
    const counterText = evidence.counterEvidence?.length
      ? `<div class="j-note" data-tone="warn"><h4 class="j-label">${escapeHtml(copy.counterText)}</h4><ul>${evidence.counterEvidence.map((value) => `<li>${escapeHtml(value)}</li>`).join("")}</ul></div>`
      : "";
    if (!evidence.supportingIds?.length && !evidence.counterIds?.length && !counterText) return "";
    return `<section class="j-insp-sec" data-inspection-section="evidence"><h3>${escapeHtml(copy.evidence)}</h3><div class="j-insp-pair"><div><h4 class="j-label">${escapeHtml(copy.supporting)}</h4>${referenceList(evidence.supportingIds, copy.unavailable)}</div><div><h4 class="j-label">${escapeHtml(copy.counter)}</h4>${referenceList(evidence.counterIds, copy.unavailable)}</div></div>${counterText}</section>`;
  }

  function relationshipEvidenceHtml(inspection, copy) {
    const relationship = inspection?.relationship || {};
    const trail = relationship.evidenceTrail || {};
    const backlinks = relationship.backReferences?.evidence || [];
    const supporting = (trail.supporting || []).map((item) => item.targetId);
    const counter = (trail.counter || []).map((item) => item.targetId);
    const supportBacklinks = backlinks
      .filter((item) => item.role === "supporting")
      .map((item) => item.ownerId);
    const counterBacklinks = backlinks
      .filter((item) => item.role === "counter")
      .map((item) => item.ownerId);
    if (!supporting.length && !counter.length && !backlinks.length) return "";
    return `<section class="j-insp-sec" data-inspection-section="evidence-trail"><h3>${escapeHtml(copy.evidenceTrail)}</h3><div class="j-insp-pair"><div><h4 class="j-label">${escapeHtml(copy.trailSupporting)}</h4>${referenceList(supporting, copy.unavailable)}</div><div><h4 class="j-label">${escapeHtml(copy.trailCounter)}</h4>${referenceList(counter, copy.unavailable)}</div></div>${backlinks.length ? `<div class="j-insp-sub"><h4>${escapeHtml(copy.backReferences)}</h4><div class="j-insp-pair"><div><h5 class="j-label">${escapeHtml(copy.citedAsSupport)}</h5>${referenceList(supportBacklinks, copy.unavailable)}</div><div><h5 class="j-label">${escapeHtml(copy.citedAsCounter)}</h5>${referenceList(counterBacklinks, copy.unavailable)}</div></div></div>` : ""}</section>`;
  }

  function auditHtml(inspection, copy) {
    const audit = inspection?.audit || {};
    const facts = [
      fact(copy.schemaVersion, audit.schemaVersion), fact(copy.contractStatus, audit.contractStatus, { code: true }),
      fact(copy.modelStatus, audit.modelStatus, { code: true }), fact(copy.analysisId, audit.analysisId),
      fact(copy.path, inspection?.path, { raw: true }),
      fact(copy.uncertainty, audit.uncertainty), fact(copy.limitations, audit.limitations),
      fact(copy.evidenceStrength, audit.evidenceStrength && `${audit.evidenceStrength}/5`), fact(copy.unresolvedLinks, audit.unresolvedLinks),
    ].filter(Boolean).join("");
    return `<section class="j-insp-sec" data-inspection-section="audit"><h3>${escapeHtml(copy.audit)}</h3>${facts ? `<dl class="j-insp-facts">${facts}</dl>` : `<p class="j-note" data-tone="idle">${escapeHtml(copy.unavailable)}</p>`}</section>`;
  }

  // Where a record appears, by the record that holds it: a connection names
  // its relation and the record at the other end; the path is the last resort.
  function occurrencePlace(occurrence, id) {
    if (occurrence.kind === "canonical") return "";
    if (occurrence.kind === "relationship") {
      const edge = [...graph.incoming(id), ...graph.outgoing(id)]
        .find((item) => item.path && (occurrence.path === item.path || occurrence.path.startsWith(`${item.path}/`)));
      if (edge) {
        const otherId = edge.source === id ? edge.target : edge.source;
        return `${codeLabel(edge.relation || "related_to")} · ${graph.resolve(otherId)?.label || otherId}`;
      }
    }
    const owner = occurrence.ownerId && occurrence.ownerId !== id ? graph.resolve(occurrence.ownerId) : null;
    if (owner) return `${owner.label} · ${occurrence.ownerId}`;
    // Outside any record: the section's name, and the item's number when it has one.
    const [section, item] = occurrence.path.split("/").slice(1);
    if (!section || typeof sectionLabel !== "function") return occurrence.path;
    return /^\d+$/.test(item || "") ? `${sectionLabel(section)} · ${Number(item) + 1}` : sectionLabel(section);
  }

  function occurrencesHtml(inspection, copy) {
    const kindLabel = {
      canonical: copy.occurrenceCanonical,
      relationship: copy.occurrenceRelationship,
      reference: copy.occurrenceReference,
    };
    const occurrences = inspection?.occurrences || [];
    const content = occurrences.length
      ? `<ol class="j-insp-list j-insp-occ" role="list">${occurrences.map((occurrence, index) => {
        const kind = kindLabel[occurrence.kind] || copy.occurrenceReference;
        const place = occurrencePlace(occurrence, inspection.canonicalId);
        return `<li><button class="j-insp-rec" type="button" data-reference-occurrence="${index}" aria-label="${escapeHtml([`${copy.occurrenceOpen}: ${kind}`, place].filter(Boolean).join(" — "))}"><span>${escapeHtml(kind)}</span>${place ? `<small>${escapeHtml(place)}</small>` : ""}</button></li>`;
      }).join("")}</ol>`
      : `<p class="j-note" data-tone="idle">${escapeHtml(copy.unavailable)}</p>`;
    return `<section class="j-insp-sec" data-inspection-section="occurrences"><h3>${escapeHtml(copy.occurrences)} <span class="j-chip">${occurrences.length}</span></h3>${content}</section>`;
  }

  function populate(node) {
    const copy = copyByLanguage[lang] || copyByLanguage.en;
    const rootElement = ensureInspector();
    const inspection = graph.inspect?.(node.id) || {
      canonicalId: node.id, label: node.label, type: node.type, pillar: node.pillar,
      path: node.path, confidence: node.confidence, summary: node.subtitle,
      provenance: {}, evidence: {}, audit: {}, occurrences: [],
    };
    activeNode = node;
    activeInspection = inspection;
    rootElement.dir = lang === "ar" ? "rtl" : "ltr";
    rootElement.querySelector("#referenceInspectorClose").setAttribute("aria-label", copy.close);
    rootElement.querySelector("#referenceInspectorType").textContent = `${graph.typeLabel(node.type)} · ${node.id}`;
    rootElement.querySelector("#referenceInspectorTitle").textContent = node.label;
    const incoming = graph.incoming(node.id);
    const outgoing = graph.outgoing(node.id);
    const connections = incoming.length + outgoing.length
      ? `<section class="j-insp-sec" data-inspection-section="linked"><h3>${escapeHtml(copy.connections)}</h3>${incoming.length ? `<h4 class="j-label">${escapeHtml(copy.incoming)}</h4><ul class="j-insp-list" role="list">${incoming.map((edge) => relationHtml(edge, "incoming")).join("")}</ul>` : ""}${outgoing.length ? `<h4 class="j-label">${escapeHtml(copy.outgoing)}</h4><ul class="j-insp-list" role="list">${outgoing.map((edge) => relationHtml(edge, "outgoing")).join("")}</ul>` : ""}</section>`
      : "";
    const permanentLink = inspection.relationship?.deepLink
      ? `<div><dt class="j-label">${escapeHtml(copy.permanentLink)}</dt><dd><a data-permanent-link href="${escapeHtml(inspection.relationship.deepLink)}">${escapeHtml(copy.permanentLinkText)}</a></dd></div>`
      : "";
    const identity = `<section class="j-insp-sec" data-inspection-section="identity"><h3>${escapeHtml(copy.identity)}</h3><dl class="j-insp-facts">${fact(copy.type, graph.typeLabel(node.type))}${fact(copy.pillar, inspection.pillar, { code: true })}${fact(copy.canonicalId, inspection.canonicalId, { raw: true })}${fact(copy.confidence, inspection.confidence, { code: true })}${permanentLink}</dl></section>`;
    // A section the record leaves empty is named once here, not repeated as a note each.
    const parts = [
      [copy.provenance, provenanceHtml(inspection, copy)], [copy.evidence, evidenceHtml(inspection, copy)],
      [copy.evidenceTrail, relationshipEvidenceHtml(inspection, copy)], [copy.connections, connections],
    ];
    const missing = parts.filter(([, html]) => !html).map(([name]) => name);
    const missingNote = missing.length
      ? `<p class="j-note" data-tone="idle" data-inspection-missing>${escapeHtml(`${copy.unavailable}${lang === "fr" ? " :" : ":"} ${missing.join(" · ")}`)}</p>`
      : "";
    rootElement.querySelector("#referenceInspectorBody").innerHTML = `${inspection.summary && inspection.summary !== inspection.label ? `<p class="j-insp-summary">${escapeHtml(biopolitics.displayCode?.(lang, inspection.summary) ?? inspection.summary)}</p>` : ""}${identity}${missingNote}${parts.map(([, html]) => html).join("")}${auditHtml(inspection, copy)}${occurrencesHtml(inspection, copy)}`;
    const openButton = rootElement.querySelector("#referenceOpenRecord");
    openButton.textContent = copy.open;
    openButton.dataset.referenceOpenRecord = node.id;
    openButton.hidden = typeof onOpenRecord !== "function";
    const connectionsButton = rootElement.querySelector("#referenceShowConnections");
    connectionsButton.textContent = copy.showConnections;
    connectionsButton.dataset.referenceShowConnections = node.id;
    connectionsButton.hidden = typeof onShowConnections !== "function";
  }

  function open(id, trigger) {
    const node = graph?.resolve(id);
    if (!node) return;
    const rootElement = ensureInspector();
    if (!isOpen(rootElement)) returnFocus = trigger || document.activeElement;
    populate(node);
    rootElement.setAttribute("aria-hidden", "false");
    document.querySelector("main")?.setAttribute("inert", "");
    requestAnimationFrame(() => rootElement.querySelector("#referenceInspector").focus());
  }

  function close({ restoreFocus = true } = {}) {
    const rootElement = document.getElementById("referenceInspectorRoot");
    if (!isOpen(rootElement)) return;
    const closingId = activeNode?.id;
    document.querySelector("main")?.removeAttribute("inert");
    // Focus goes back before the sheet hides, so the element holding focus is
    // never hidden under it. Reading its box first applies the removed inert:
    // WebKit's focus() skips that while a stylesheet is still loading (the
    // relationship map's, say), finds the element inert and drops the focus.
    if (restoreFocus && returnFocus?.isConnected) {
      returnFocus.getBoundingClientRect();
      returnFocus.focus();
    }
    rootElement.setAttribute("aria-hidden", "true");
    returnFocus = null;
    activeNode = null;
    activeInspection = null;
    const linkedNode = graph?.resolveDeepLink?.(window.location.hash);
    if (closingId && linkedNode?.id === closingId) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  }

  function handleKeydown(event) {
    const rootElement = document.getElementById("referenceInspectorRoot");
    if (!isOpen(rootElement)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...rootElement.querySelectorAll('button:not([hidden]),a[href],[tabindex]:not([tabindex="-1"])')].filter((element) => !element.disabled);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === rootElement.querySelector("#referenceInspector")) {
      event.preventDefault(); last.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); first.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); last.focus();
    }
  }

  function wire() {
    if (wired) return;
    document.addEventListener("click", (event) => {
      // A click on the scrim beside the sheet closes it.
      if (event.target.id === "referenceInspectorRoot") {
        close();
        return;
      }
      const occurrenceButton = event.target.closest?.("[data-reference-occurrence]");
      if (occurrenceButton) {
        event.preventDefault();
        const occurrence = activeInspection?.occurrences?.[Number(occurrenceButton.dataset.referenceOccurrence)];
        const node = activeNode;
        close({ restoreFocus: false });
        if (node && occurrence && typeof onOpenOccurrence === "function") onOpenOccurrence(node, occurrence);
        return;
      }
      const reference = event.target.closest?.("[data-reference-id]");
      if (reference) {
        event.preventDefault();
        open(reference.dataset.referenceId, reference);
        return;
      }
      if (event.target.closest?.("[data-reference-close]")) {
        close();
        return;
      }
      const openButton = event.target.closest?.("[data-reference-open-record]");
      if (openButton && typeof onOpenRecord === "function") {
        const node = graph?.resolve(openButton.dataset.referenceOpenRecord);
        close({ restoreFocus: false });
        if (node) onOpenRecord(node);
        return;
      }
      const connectionsButton = event.target.closest?.("[data-reference-show-connections]");
      if (connectionsButton && typeof onShowConnections === "function") {
        const node = graph?.resolve(connectionsButton.dataset.referenceShowConnections);
        close({ restoreFocus: false });
        if (node) onShowConnections(node);
      }
    });
    document.addEventListener("keydown", handleKeydown);
    window.addEventListener("hashchange", () => {
      const node = graph?.resolveDeepLink?.(window.location.hash);
      if (node) open(node.id, document.activeElement);
    });
    wired = true;
  }

  function bind(nextGraph, options = {}) {
    graph = nextGraph;
    lang = copyByLanguage[options.lang] ? options.lang : "en";
    onOpenRecord = options.onOpenRecord || null;
    onShowConnections = options.onShowConnections || null;
    onOpenOccurrence = options.onOpenOccurrence || null;
    sectionLabel = options.sectionLabel || null;
    wire();
    requestAnimationFrame(() => {
      const node = graph?.resolveDeepLink?.(window.location.hash);
      if (node) open(node.id, null);
    });
  }

  root.Jarbou3iReferenceUi = Object.freeze({ bind, renderText, open, close, codeLabel });
})(typeof window !== "undefined" ? window : globalThis);
