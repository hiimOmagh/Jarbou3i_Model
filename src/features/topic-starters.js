/* Localized topic starters, worked examples, and inline SVG icon primitives. */

import { LAYER_META } from "../core/mvp-parser.js";

export const ICONS = Object.freeze({
  arrow: '<svg class="j-icon" data-flip="rtl" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>',
  check: '<svg class="j-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  lock: '<svg class="j-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  alert: '<svg class="j-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>',
  copy: '<svg class="j-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  chevDown: '<svg class="j-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  chevUp: '<svg class="j-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>',
  close: '<svg class="j-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
});

export const TOPIC_STARTERS = Object.freeze([
  {
    id: "semi",
    lens: "strategic",
    color: "var(--j-l2)",
    stations: 6,
    title: {
      ar: "توطين سلاسل إمداد أشباه الموصلات في المتوسط وأوروبا",
      en: "European & Mediterranean semiconductor supply-chain reshoring",
      fr: "Relocalisation des semi-conducteurs en Europe et Méditerranée",
    },
    context: {
      ar: "2022–2026، قانون الرقائق الأوروبي",
      en: "2022–2026, EU Chips Act",
      fr: "2022–2026, EU Chips Act",
    },
  },
  {
    id: "health",
    lens: "biopolitical",
    color: "var(--j-l4)",
    stations: 9,
    title: {
      ar: "الشهادات الصحية الرقمية وتقييد التنقل المشروط",
      en: "Digital health passes and conditional mobility",
      fr: "Passes sanitaires numériques et mobilité conditionnelle",
    },
    context: {
      ar: "2020–2022، تجارب أوروبية منتقاة",
      en: "2020–2022, selected European jurisdictions",
      fr: "2020–2022, juridictions européennes",
    },
  },
  {
    id: "transit",
    lens: "biopolitical",
    color: "var(--j-l5)",
    stations: 9,
    title: {
      ar: "البوابات البيومترية وتخصيص الرسوم في النقل الحضري",
      en: "Biometric transit gates and dynamic commuter pricing",
      fr: "Portiques biométriques et tarification dynamique dans les transports",
    },
    context: {
      ar: "2024–2026، الشبكات الحضرية الكبرى",
      en: "2024–2026, major metro networks",
      fr: "2024–2026, grands réseaux métropolitains",
    },
  },
]);

export const SAMPLES = Object.freeze({
  strategic: {
    analysis_id: "semi-med-2026",
    schema_version: "1.1.0",
    analysis_contract: "strategic-analysis-v1",
    analysis_lens: "strategic",
    language: "en",
    isExample: true,
    subject: {
      title: {
        ar: "توطين سلاسل إمداد أشباه الموصلات في المتوسط وأوروبا",
        en: "European & Mediterranean semiconductor supply-chain reshoring",
        fr: "Relocalisation des semi-conducteurs en Europe et Méditerranée",
      },
      question: {
        ar: "من يقود حوافز توطين الرقائق الإلكترونية، وبأي أدوات، وما المقايضات المترتبة؟",
        en: "Who drives semiconductor reshoring subsidies, through what tools, and with what tradeoffs?",
        fr: "Qui pilote les subventions aux semi-conducteurs, avec quels outils et quels arbitrages ?",
      },
      thesis: {
        ar: "تخفّض الإعانات العامة كلفة رأس المال للمصانع المحلية، لكنها تركّز قوة التفاوض بيد مورّدي المعدات والمسابك الكبرى.",
        en: "Public subsidies lower domestic fab capex but concentrate bargaining leverage in incumbent equipment and foundry firms.",
        fr: "Les subventions abaissent le capex des usines locales mais concentrent le pouvoir chez les équipementiers et fondeurs.",
      },
      whoWantsWhat: {
        ar: "وزارات الصناعة تطلب استقلالية الإمداد عبر منح 40%؛ والمسابك الكبرى تطلب تمويلًا مشتركًا دون التزام بنقل التقنية الدقيقة.",
        en: "Industrial ministries seek supply security via 40% grants; foundries leverage capex subsidies while retaining leading-edge bottlenecks.",
        fr: "Les ministères visent l’autonomie via 40 % de subventions ; les fondeurs obtiennent du co-financement tout en gardant les nœuds critiques.",
      },
      whatChangesIt: {
        ar: "أوراق مالية أولية تُثبت التزامات عقود الشراء وتوطين تقنيات ما دون 5 نانومتر مع تدقيق مائي محلي.",
        en: "Primary filings proving sub-5nm tooling commitments and binding municipal water/grid impact audits.",
        fr: "Dépôts officiels prouvant l’implantation sous-5 nm et des audits indépendants eau/réseau.",
      },
    },
    aiSelfClaim: {
      ar: "تغطية جميع المحطات الست بتماسك داخلي مرتفع.",
      en: "All 6 stations populated with internal coherence.",
      fr: "Les 6 stations sont renseignées avec cohérence.",
    },
    layers: [
      {
        id: "interests",
        records: [
          {
            id: "I1",
            title: { ar: "تقليص الاعتماد على إقليم واحد في العقد المتقدمة", en: "Reduce single-region advanced node dependency", fr: "Réduire la dépendance régionale aux nœuds avancés" },
            detail: { ar: "تسعى وزارات الصناعة لضمان استمرارية إمداد إلكترونيات السيارات والدفاع.", en: "Ministries seek sovereign supply continuity for automotive and defense electronics.", fr: "Les ministères visent la continuité d’approvisionnement automobile et défense." },
            refs: ["E1"],
            meta: { ar: "شدة: 5/5", en: "Intensity 5/5", fr: "Intensité 5/5" },
          },
          {
            id: "I2",
            title: { ar: "توسّع رأسمالي مدعوم دون تآكل الهوامش", en: "Subsidized capital expansion without margin dilution", fr: "Expansion du capital subventionnée sans diluer les marges" },
            detail: { ar: "يطلب مشغّلو المسابك تمويلًا مشتركًا لتعويض كلفة الطاقة والعمالة.", en: "Foundry operators seek co-investment to offset higher European energy and labor costs.", fr: "Les fondeurs cherchent un co-investissement face aux coûts énergétiques." },
            refs: ["E2"],
            meta: { ar: "شدة: 4/5", en: "Intensity 4/5", fr: "Intensité 4/5" },
          },
        ],
      },
      {
        id: "actors",
        records: [
          {
            id: "A1",
            title: { ar: "المفوضية الأوروبية وصناديق الصناعة الوطنية", en: "European Commission & Member State Industrial Funds", fr: "Commission européenne & fonds industriels nationaux" },
            detail: { ar: "تتحكم في استثناءات دعم الدولة بقيمة 43 مليار يورو وموافقات IPCEI.", en: "Controls €43B Chips Act state-aid exemptions and cross-border IPCEI approvals.", fr: "Pilote les 43 Md€ d’exemptions Chips Act et les validations IPCEI." },
            refs: ["E1"],
            meta: { ar: "دولة / فوق وطني", en: "State / Supranational", fr: "État / Supranational" },
          },
          {
            id: "A2",
            title: { ar: "المسابك العالمية ومورّدو الطباعة الضوئية", en: "Global Tier-1 Foundries & Lithography Suppliers", fr: "Fondeurs mondiaux & fournisseurs de lithographie" },
            detail: { ar: "تمتلك براءات التصنيع الحرجة وعنق زجاجة معدات الطباعة الضوئية.", en: "Hold irreplaceable process IP and fab tooling bottlenecks.", fr: "Détiennent la propriété intellectuelle critique et l’outillage." },
            refs: ["E2"],
            meta: { ar: "شركات", en: "Corporate", fr: "Entreprises" },
          },
        ],
      },
      {
        id: "tools",
        records: [
          {
            id: "T1",
            title: { ar: "إعفاءات دعم الدولة وتسريع تراخيص المصانع", en: "State-aid waivers & fast-track fab permitting", fr: "Dérogations aux aides d’État & permis accélérés" },
            detail: { ar: "منح مباشرة تغطي حتى 40% من النفقات الرأسمالية للمنشآت الرائدة.", en: "Direct grants covering up to 40% of capital expenditure for first-of-a-kind facilities.", fr: "Subventions directes couvrant jusqu’à 40 % du capex des usines pionnières." },
            refs: ["E1", "E2"],
            meta: { ar: "اقتصادي / تنظيمي", en: "Economic / Regulatory", fr: "Économique / Réglementaire" },
          },
        ],
      },
      {
        id: "narrative",
        records: [
          {
            id: "N1",
            title: { ar: "الاستقلالية الاستراتيجية والسيادة الرقمية", en: "Strategic autonomy & green-digital sovereignty", fr: "Autonomie stratégique & souveraineté numérique" },
            detail: { ar: "تؤطّر الإعانات بوصفها تأمينًا للمرونة لا حماية صناعية.", en: "Frames subsidies as resilience insurance rather than industrial protectionism.", fr: "Présente les subventions comme une assurance de résilience." },
            refs: ["E1"],
            meta: { ar: "اتساق: 4/5", en: "Coherence 4/5", fr: "Cohérence 4/5" },
          },
        ],
      },
      {
        id: "results",
        records: [
          {
            id: "R1",
            title: { ar: "نمو طاقة العقد الناضجة وتأخر العقد المتقدمة", en: "Mature-node capacity expanded; leading-edge lags 2030 target", fr: "Capacité mature en hausse ; retard des nœuds avancés" },
            detail: { ar: "بدأت خطوط 28 نانومتر بينما تواجه مصانع دون 5 نانومتر تأخرًا في الشبكة والكفاءات.", en: "28nm lines broke ground, while sub-5nm fabs face grid and talent delays.", fr: "Les lignes 28 nm démarrent alors que le sous-5 nm bute sur le réseau." },
            refs: ["E2", "E3"],
            meta: { ar: "نتيجة مختلطة", en: "Mixed balance", fr: "Bilan mixte" },
          },
        ],
      },
      {
        id: "feedback",
        records: [
          {
            id: "F1",
            title: { ar: "سباق الإعانات ينقل التركيز إلى اختناقات الكهرباء والمياه", en: "Subsidy race shifts focus toward grid, water, and talent bottlenecks", fr: "Attention déplacée vers les goulots eau, énergie et talents" },
            detail: { ar: "تعترض البلديات على استهلاك المياه المرتفع ما يفرض شروطًا إصلاحية.", en: "Local municipalities push back on water-intensive zoning, forcing conditionality reforms.", fr: "Les municipalités contestent la consommation d’eau, imposant des conditions." },
            refs: ["E3"],
            meta: { ar: "تكيّف متوسط", en: "Adapts tools", fr: "Rétroaction moyenne" },
          },
        ],
      },
    ],
    connections: [
      { from: "I1", to: "A1", layerColor: "var(--j-l1)", note: { ar: "تفويض السيادة يوجّه تصميم دعم الدولة", en: "Sovereignty mandate drives EU state-aid design", fr: "Le mandat de souveraineté oriente les aides d’État" } },
      { from: "A1", to: "T1", layerColor: "var(--j-l2)", note: { ar: "الدول الأعضاء تضخ منح رأس المال عبر IPCEI", en: "Member states deploy IPCEI capex grants", fr: "Les États déploient les subventions IPCEI" } },
      { from: "T1", to: "R1", layerColor: "var(--j-l3-stroke)", note: { ar: "المنح تجذب خطوط 28nm دون سد فجوة ما دون 5nm", en: "Grants attract mature fabs but miss sub-5nm parity", fr: "Les aides attirent le 28 nm mais manquent le sous-5 nm" } },
      { from: "R1", to: "F1", layerColor: "var(--j-l5)", note: { ar: "ضغط الموارد يعيد تشكيل شروط التراخيص", en: "Resource strain feeds back into local permitting", fr: "La tension sur les ressources durcit les permis locaux" } },
    ],
    evidence: [
      {
        id: "E1",
        title: { ar: "النص الرسمي للائحة قانون الرقائق الأوروبي (EU) 2023/1781", en: "EU Chips Act Regulation (EU) 2023/1781 Official Text", fr: "Règlement (UE) 2023/1781 — Texte officiel Chips Act" },
        url: "https://eur-lex.europa.eu/eli/reg/2023/1781/oj",
        date: "2023-09-13",
        status: "verified",
        quote: "Authorizes €43B framework for first-of-a-kind European fabs.",
        design: { ar: "نص تشريعي رسمي أولي", en: "Primary legislative text", fr: "Texte législatif officiel" },
        limits: { ar: "يفوّض الإطار ولا يقيس الإنتاج الفعلي بعد 2024.", en: "Authorizes framework; does not measure post-2024 output.", fr: "Autorise le cadre sans mesurer la production post-2024." },
        counter: { ar: "يشير نقّاد إلى تركّز الدعم في الدول الكبرى.", en: "Critics note aid favors larger member states.", fr: "Les critiques notent une concentration vers les grands États." },
      },
      {
        id: "E2",
        title: { ar: "متتبع الإنفاق الرأسمالي للمصانع 2025 (مؤقت)", en: "Industry Fab Capex Tracker 2025 (placeholder)", fr: "Suivi capex des usines 2025 (à vérifier)" },
        url: "",
        date: "2025-04-01",
        status: "unverified",
        design: { ar: "ملخص سوقي ذُكر بالذكاء الاصطناعي دون رابط", en: "AI-cited market summary (URL missing)", fr: "Synthèse citée par l’IA (URL manquante)" },
        limits: { ar: "يحتاج إلى إفصاحات الشركات الأولية.", en: "Requires primary company filings.", fr: "Nécessite les dépôts officiels des entreprises." },
        counter: { ar: "قد تتأخر الجداول بسبب محطات الطاقة.", en: "Timelines may slip due to grid delays.", fr: "Les calendriers peuvent glisser faute de réseau." },
      },
      {
        id: "E3",
        title: { ar: "موجز أثر المياه والشبكة البلدية (مؤقت)", en: "Municipal Water & Grid Impact Brief (placeholder)", fr: "Note d’impact eau et réseau municipal (à vérifier)" },
        url: "",
        date: "2025-06-10",
        status: "unverified",
        design: { ar: "تقدير صحفي ثانوي دون رابط مباشر", en: "Secondary press estimate (URL missing)", fr: "Estimation de presse secondaire (sans lien)" },
        limits: { ar: "يفتقد خط الأساس الهيدرولوجي.", en: "No hydrological baseline cited yet.", fr: "Aucune base hydrologique citée." },
        counter: { ar: "التزامات إعادة تدوير المياه تختلف حسب الموقع.", en: "Closed-loop commitments vary by site.", fr: "Le recyclage en boucle fermée varie selon le site." },
      },
    ],
    notes: [
      {
        id: "N-1",
        title: { ar: "الخطاب مقابل الفعل: الاستقلالية وتبعية المعدات", en: "Rhetoric vs Action: Autonomy vs Tooling Dependency", fr: "Discours vs Action : autonomie et outillage" },
        detail: { ar: "يدّعي الخطاب استقلالية كاملة بينما تتركز معدات ما دون 5nm خارج الاتحاد.", en: "Narrative claims full autonomy while sub-5nm tooling stays concentrated outside the EU.", fr: "Le récit proclame l’autonomie alors que l’outillage sous-5 nm reste hors UE." },
        disposition: "open",
      },
    ],
  },
  biopolitical: {
    analysis_id: "health-pass-en",
    schema_version: "2.1.0",
    analysis_contract: "biopolitical-training-map-v2",
    analysis_lens: "biopolitical",
    language: "en",
    isExample: true,
    subject: {
      title: { ar: "الشهادات الصحية الرقمية وتقييد التنقل المشروط", en: "Digital health passes and conditional mobility", fr: "Passes sanitaires numériques et mobilité conditionnelle" },
      question: { ar: "تحت أي شروط حمت الشهادات الصحية الصحة العامة مقابل إنتاج تصنيف دائم وتنقل مشروط؟", en: "Under what conditions did health passes protect public health vs create durable classification?", fr: "Quand les passes sanitaires ont-ils protégé la santé publique ou créé une classification durable ?" },
      thesis: { ar: "خفضت بنية التحقق القابلة للتشغيل البيني مخاطر العدوى الحادة، لكنها طبّعت بوابات QR للوصول اليومي.", en: "Interoperable credentials lowered acute transmission risk while normalizing QR eligibility gates for everyday access.", fr: "Les justificatifs interopérables ont réduit la transmission aiguë tout en normalisant les portiques QR au quotidien." },
      whoWantsWhat: { ar: "وزارات الصحة طلبت استمرارية الفتح الاقتصادي؛ والمشغّلون طبّقوا فحصًا ثنائيًا (مقبول/مرفوض) نقل عبئه لغير المسجلين رقميًا.", en: "Health ministries sought safe venue reopening; private verifiers enforced binary QR checks that burdened digitally excluded groups.", fr: "Les ministères cherchaient une réouverture sûre ; les vérificateurs ont imposé un tri binaire pesant sur les exclus du numérique." },
      whatChangesIt: { ar: "إدراج تدقيق رسمي لفجوة الإقصاء الرقمي ومقارنة وبائية محكمة لقرارات الإلغاء لعام 2022.", en: "Primary ombudsman exclusion audits and counterfactual transmission studies across the 2022 sunset transitions.", fr: "Rapports officiels sur l’exclusion numérique et études contrefactuelles sur les clauses d’extinction de 2022." },
    },
    aiSelfClaim: {
      ar: "مسودة تغطي الركائز التسع ومعايير الاستحواذ والبدائل.",
      en: "Covers all 9 Biopolitics stations and capture safeguards.",
      fr: "Couvre les 9 stations Biopolitique et les garanties de sortie.",
    },
    layers: [
      { id: "framing", records: [{ id: "Q1", title: { ar: "مصطلح متنازع عليه: شهادة صحية مقابل بوابة وصول شاملة", en: "Contested term: Health Pass vs Generalized Access Gate", fr: "Terme contesté : Passe sanitaire vs Portique d’accès" }, detail: { ar: "يربط وثيقة حيوية محددة بدخول المرافق والنقل والعمل.", en: "Links biomedical credential to venue entry, transit, and employment.", fr: "Relie le justificatif biomédical aux lieux publics, transports et emploi." }, refs: ["E1"], meta: { ar: "2020–2022", en: "EU/EEA 2020–2022", fr: "UE/EEE 2020–2022" } }] },
      { id: "functions", records: [{ id: "HF1", title: { ar: "التنقل المكاني والتجمع الاجتماعي", en: "Spatial mobility & social assembly", fr: "Mobilité spatiale & rassemblement social" }, detail: { ar: "ربط دخول العمل والضيافة والسفر بالتحقق عبر QR.", en: "Made workplaces, hospitality, and cross-border movement conditional on QR checks.", fr: "Accès au travail, cafés et frontières conditionné au QR." }, refs: ["E1", "E2"], meta: { ar: "تنقل جسدي", en: "Bodily mobility", fr: "Mobilité" } }] },
      { id: "actors", records: [{ id: "AP1", title: { ar: "وزارات الصحة ومدققو الأماكن الخاصة", en: "Health ministries & private venue verifiers", fr: "Ministères & vérificateurs privés" }, detail: { ar: "تفويض الإنفاذ إلى أرباب العمل وموظفي النقل.", en: "Devolved enforcement onto employers and hospitality staff.", fr: "Délégation du contrôle aux employeurs et commerces." }, refs: ["E1"], meta: { ar: "إنفاذ غير متكافئ", en: "Asymmetric", fr: "Asymétrique" } }] },
      { id: "mechanisms", records: [{ id: "MC1", title: { ar: "التحقق التشفيري عبر QR وبوابة EUDCC", en: "Cryptographic QR verification & EUDCC gateway", fr: "Vérification QR & passerelle EUDCC" }, detail: { ar: "فحص توقيع محلي مع سجل وطني للجهات المصدرة.", en: "Offline signature checks paired with national issuer registries.", fr: "Contrôle hors-ligne associé aux registres nationaux." }, refs: ["E1"], meta: { ar: "معايير + قانون", en: "Standards + Law", fr: "Normes + Loi" } }] },
      { id: "meaning", records: [{ id: "CL1", title: { ar: "حالة أهلية ثنائية (أخضر / أحمر)", en: "Binary green/red eligibility status", fr: "Statut binaire vert/rouge" }, detail: { ar: "اختزال حالات مناعية مركبة في قرار قبول أو رفض.", en: "Collapsed complex immunological states into pass/fail civic participation.", fr: "Réduit des états immunitaires complexes à un feu vert/rouge." }, refs: ["E2"], meta: { ar: "خطر الوصم", en: "Stigma risk", fr: "Risque de tri" } }] },
      { id: "capture", records: [{ id: "CP1", title: { ar: "بنود الانقضاء حدّت من الاستحواذ الدائم", en: "Sunset clauses limited durable capture", fr: "Clauses d’extinction limitant la capture" }, detail: { ar: "تفكيك الشهادات المحلية عام 2022 منع رسوخ التصنيف الدائم.", en: "Parliamentary sunset dates dismantled domestic passes in 2022.", fr: "Les échéances parlementaires ont levé les passes nationaux en 2022." }, refs: ["E2", "E3"], meta: { ar: "حماية مشروطة", en: "Conditional", fr: "Conditionnel" } }] },
      { id: "distribution", records: [{ id: "DS1", title: { ar: "عبء مضاعف على المقصيين رقميًا", en: "Unequal burden on digitally excluded residents", fr: "Charge accrue sur les exclus du numérique" }, detail: { ar: "غياب الهواتف الذكية أو الهوية الرقمية خلق احتكاكًا يوميًا.", en: "Lack of ID or smartphones created friction despite free test exemptions.", fr: "L’absence de smartphone ou pièce d’identité a freiné l’accès." }, refs: ["E3"], meta: { ar: "كلفة خروج عالية", en: "High friction", fr: "Friction élevée" } }] },
      { id: "evidence", records: [{ id: "EX1", title: { ar: "تراجع العدوى قصير الأمد مقابل عدم يقين طويل الأمد", en: "Short-term transmission drop; long-term normalization uncertain", fr: "Baisse à court terme ; normalisation à long terme incertaine" }, detail: { ar: "تقارن الأدلة بين الأثر الوبائي والتأقلم المؤسسي.", en: "Balances epidemiological effect against institutional habit formation.", fr: "Compare l’effet épidémiologique et l’habitude institutionnelle." }, refs: ["E1", "E3"], meta: { ar: "ثقة متوسطة", en: "Moderate confidence", fr: "Confiance modérée" } }] },
      { id: "agency", records: [{ id: "AG1", title: { ar: "المراجعة القضائية والبدائل الورقية غير الرقمية", en: "Judicial review, sunset laws & paper alternatives", fr: "Contrôle judiciaire, échéances & papier" }, detail: { ar: "آجال الانتهاء والنسخ الورقية قلّلت الإكراه الرقمي.", en: "Parliamentary sunsets and paper QR certificates curbed lock-in.", fr: "Les certificats papier et délais légaux ont limité l’enfermement." }, refs: ["E1"], meta: { ar: "بديل أقل ضررًا", en: "Lower-harm exit", fr: "Issue moindre mal" } }] },
    ],
    connections: [
      { from: "HF1", to: "MC1", layerColor: "var(--j-l2)", note: { ar: "حوكمة التنقل عبر التحقق التشفيري لرمز QR", en: "Mobility governed via cryptographic QR verification", fr: "Mobilité régie par vérification QR cryptographique" } },
      { from: "MC1", to: "CL1", layerColor: "var(--j-l4)", note: { ar: "البوابة التقنية تفرض أهلية ثنائية", en: "Gateway standards enforce binary eligibility status", fr: "La passerelle impose un statut binaire" } },
      { from: "CL1", to: "DS1", layerColor: "var(--j-l5)", note: { ar: "الأهلية الثنائية تزيد عبء غير المسجلين رقميًا", en: "Binary status burdens unbanked/unregistered groups", fr: "Le tri binaire pénalise les publics non équipés" } },
      { from: "AG1", to: "CP1", layerColor: "var(--j-l9)", note: { ar: "القضاء وبنود الانقضاء كبحت توسع الوظيفة", en: "Sunset clauses and courts curbed permanent creep", fr: "Les tribunaux et délais ont freiné l’extension durable" } },
    ],
    evidence: [
      {
        id: "E1",
        title: { ar: "اللائحة الأوروبية (EU) 2021/953 — شهادة كوفيد الرقمية", en: "Regulation (EU) 2021/953 — EU Digital COVID Certificate", fr: "Règlement (UE) 2021/953 — Certificat COVID numérique" },
        url: "https://eur-lex.europa.eu/eli/reg/2021/953/oj",
        date: "2021-06-14",
        status: "verified",
        quote: "Establishes binding sunset and cross-border interoperability rules.",
        design: { ar: "لائحة أوروبية ملزمة مع بند انقضاء صريح", en: "Binding EU regulation with explicit sunset", fr: "Règlement UE contraignant avec clause de fin" },
        limits: { ar: "ينظم السفر العابر للحدود وتفاوتت التطبيقات المحلية.", en: "Governs cross-border travel; domestic rules varied.", fr: "Régit les frontières ; usages nationaux variables." },
        counter: { ar: "بعض التوسعات المحلية تجاوزت حدود التناسب.", en: "Some domestic expansions stretched proportionality.", fr: "Certains usages nationaux ont élargi le champ initial." },
      },
      {
        id: "E2",
        title: { ar: "دراسة مقارنة لاستخدام الشهادات المحلية (مؤقت)", en: "Comparative Domestic Pass Uptake Study (placeholder)", fr: "Étude comparative des passes nationaux (à vérifier)" },
        url: "",
        date: "2022-03-01",
        status: "unverified",
        design: { ar: "مرجع مولّد بالذكاء الاصطناعي دون رابط", en: "AI-cited summary (URL missing)", fr: "Résumé cité par l’IA (URL manquante)" },
        limits: { ar: "يحتاج مقارنة محكّمة ومقابلة.", en: "Needs peer-reviewed counterfactual comparison.", fr: "Nécessite une comparaison contrefactuelle." },
        counter: { ar: "تداخل مع إلزامات الكمامات والتهوية.", en: "Confounded by concurrent mask/ventilation mandates.", fr: "Brouillé par les mandats simultanés de masques." },
      },
      {
        id: "E3",
        title: { ar: "تقرير وسيط الجمهورية حول الإقصاء الرقمي (مؤقت)", en: "Ombudsman Digital Exclusion Report (placeholder)", fr: "Rapport du médiateur sur l’exclusion numérique (à vérifier)" },
        url: "",
        date: "2022-05-12",
        status: "unverified",
        design: { ar: "ملخص غير موثّق بعد", en: "Unverified summary reference", fr: "Référence sommaire non vérifiée" },
        limits: { ar: "يفتقد رقم الصفحة والرابط الرسمي.", en: "Exact locator URL missing.", fr: "Lien et page exacts manquants." },
        counter: { ar: "البدائل الورقية خففت الإقصاء عند تمويلها جيدًا.", en: "Paper alternatives mitigated exclusion where funded.", fr: "Les alternatives papier ont réduit l’exclusion." },
      },
    ],
    notes: [
      {
        id: "BIO-1",
        title: { ar: "وجود مصدرين مؤقتين دون رابط رسمي", en: "Placeholder gate: E2 and E3 lack official links", fr: "Preuves en attente : E2 et E3 sans lien officiel" },
        detail: { ar: "يمكن التحقق من الرابطين أو اعتمادهما كخلفية دون مصدر.", en: "Verify URLs or mark them as unsourced background claims.", fr: "Vérifiez les URL ou classez-les sans source." },
        disposition: "open",
      },
    ],
  },
});

export function cloneSample(lens, activeLang) {
  const s = JSON.parse(JSON.stringify(SAMPLES[lens] || SAMPLES.strategic));
  const meta = LAYER_META[lens] || LAYER_META.strategic;
  if (activeLang) s.language = activeLang;
  s.layers = s.layers.map((l, i) => ({
    ...l,
    num: meta[i].num,
    color: meta[i].color,
    name: meta[i].name,
  }));
  return s;
}
