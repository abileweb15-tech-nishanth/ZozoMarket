// Studio-rendered bespoke raster assets: SaaS & Tech (21-25) & Education & Events (26-30)

export const saasEducationScenes = [
  // 43. saas-feature-ui (16:9, 1200x600) — Linear/Vercel dark-mode workflow automation UI
  {
    file: 'saas-feature-ui.jpg',
    width: 1200,
    height: 600,
    html: `
      <svg viewBox="0 0 1200 600" width="1200" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="s43bg" cx="50%" cy="40%" r="65%"><stop offset="0%" stop-color="#1e1b4b"/><stop offset="60%" stop-color="#0f172a"/><stop offset="100%" stop-color="#090d1c"/></radialGradient>
          <linearGradient id="edge43" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#818cf8"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient>
          <filter id="s43"><feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#000000" flood-opacity="0.55"/></filter>
        </defs>
        <rect width="1200" height="600" fill="url(#s43bg)"/>
        <!-- Dot grid -->
        <g fill="#334155" opacity="0.6">
          ${Array.from({ length: 16 }).map((_, x) => Array.from({ length: 9 }).map((__, y) => `<circle cx="${60 + x * 72}" cy="${45 + y * 64}" r="2"/>`).join('')).join('')}
        </g>
        <!-- App Window Frame -->
        <rect x="64" y="42" width="1072" height="516" rx="18" fill="#0f172a" stroke="#334155" stroke-width="2" filter="url(#s43)"/>
        <rect x="64" y="42" width="1072" height="48" rx="18" fill="#1e293b"/>
        <circle cx="98" cy="66" r="6" fill="#ef4444"/><circle cx="120" cy="66" r="6" fill="#f59e0b"/><circle cx="142" cy="66" r="6" fill="#22c55e"/>
        <text x="186" y="71" fill="#cbd5e1" font-family="Arial,sans-serif" font-size="14" font-weight="700">Smart Workflow Routing · Live</text>
        <rect x="978" y="54" width="132" height="24" rx="12" fill="#4f46e5"/>
        <text x="1044" y="70" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="11" font-weight="700">99.4% DELIVERED</text>
        <!-- Bezier workflow connectors -->
        <path d="M376,280 C432,280 432,216 488,216" fill="none" stroke="url(#edge43)" stroke-width="4"/>
        <path d="M376,280 C432,280 432,374 488,374" fill="none" stroke="#6366f1" stroke-width="3" stroke-dasharray="7 5"/>
        <path d="M748,216 C798,216 798,280 848,280" fill="none" stroke="#38bdf8" stroke-width="4"/>
        <!-- Node 1: Trigger -->
        <g filter="url(#s43)">
          <rect x="122" y="214" width="254" height="132" rx="14" fill="#1e293b" stroke="#6366f1" stroke-width="2"/>
          <rect x="142" y="234" width="84" height="22" rx="11" fill="#4f46e5"/>
          <text x="184" y="249" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="10" font-weight="700">TRIGGER</text>
          <text x="142" y="286" fill="#f8fafc" font-family="Arial,sans-serif" font-size="17" font-weight="700">Workspace Signup</text>
          <text x="142" y="314" fill="#94a3b8" font-family="Arial,sans-serif" font-size="13">Instant webhook · 11ms</text>
        </g>
        <!-- Node 2: Condition -->
        <g filter="url(#s43)">
          <rect x="488" y="150" width="260" height="132" rx="14" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
          <rect x="508" y="170" width="96" height="22" rx="11" fill="#0284c7"/>
          <text x="556" y="185" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="10" font-weight="700">CONDITION</text>
          <text x="508" y="222" fill="#f8fafc" font-family="Arial,sans-serif" font-size="17" font-weight="700">Plan = Pro or Team</text>
          <text x="508" y="250" fill="#38bdf8" font-family="Courier New,monospace" font-size="13">match_rate: 84.2%</text>
        </g>
        <!-- Node 3: Branch B -->
        <g filter="url(#s43)">
          <rect x="488" y="320" width="260" height="110" rx="14" fill="#172033" stroke="#334155" stroke-width="1.5"/>
          <text x="512" y="362" fill="#cbd5e1" font-family="Arial,sans-serif" font-size="16" font-weight="700">Starter Nurture Track</text>
          <text x="512" y="390" fill="#64748b" font-family="Arial,sans-serif" font-size="13">Delay 24h → Guide email</text>
        </g>
        <!-- Node 4: Action -->
        <g filter="url(#s43)">
          <rect x="848" y="214" width="242" height="132" rx="14" fill="#1e293b" stroke="#10b981" stroke-width="2"/>
          <rect x="868" y="234" width="92" height="22" rx="11" fill="#059669"/>
          <text x="914" y="249" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="10" font-weight="700">ACTION</text>
          <text x="868" y="286" fill="#f8fafc" font-family="Arial,sans-serif" font-size="17" font-weight="700">VIP Onboarding</text>
          <text x="868" y="314" fill="#34d399" font-family="Arial,sans-serif" font-size="13">● Active · 1,482 runs</text>
        </g>
      </svg>
    `,
  },

  // 44. saas-update-1 (4:3, 800x600) — Light-mode Kite Metrics analytics chart card
  {
    file: 'saas-update-1.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="area44" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0284c7" stop-opacity="0.34"/><stop offset="100%" stop-color="#0284c7" stop-opacity="0.02"/></linearGradient>
          <filter id="s44"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#0f172a" flood-opacity="0.1"/></filter>
        </defs>
        <rect width="800" height="600" fill="#f1f5f9"/>
        <rect x="58" y="54" width="684" height="492" rx="20" fill="#ffffff" stroke="#e2e8f0" stroke-width="2" filter="url(#s44)"/>
        <text x="104" y="114" fill="#64748b" font-family="Arial,sans-serif" font-size="15" font-weight="700">WEEKLY COHORT RETENTION</text>
        <text x="104" y="168" fill="#0f172a" font-family="Arial,sans-serif" font-size="44" font-weight="700">74.8%</text>
        <rect x="268" y="132" width="112" height="36" rx="18" fill="#dcfce7"/>
        <text x="324" y="156" text-anchor="middle" fill="#15803d" font-family="Arial,sans-serif" font-size="16" font-weight="700">+18.4%</text>
        <!-- Gridlines -->
        <g stroke="#f1f5f9" stroke-width="2">
          <line x1="104" y1="248" x2="696" y2="248"/><line x1="104" y1="330" x2="696" y2="330"/><line x1="104" y1="412" x2="696" y2="412"/><line x1="104" y1="494" x2="696" y2="494"/>
        </g>
        <path d="M104,452 C190,440 248,370 336,348 C424,326 490,262 572,240 C622,226 662,202 696,192 L696,494 L104,494 Z" fill="url(#area44)"/>
        <path d="M104,452 C190,440 248,370 336,348 C424,326 490,262 572,240 C622,226 662,202 696,192" fill="none" stroke="#0284c7" stroke-width="6" stroke-linecap="round"/>
        <circle cx="572" cy="240" r="10" fill="#ffffff" stroke="#0284c7" stroke-width="5"/>
        <circle cx="696" cy="192" r="10" fill="#0284c7"/>
      </svg>
    `,
  },

  // 45. saas-update-2 (4:3, 800x600) — Light-mode Shared Approval Board UI
  {
    file: 'saas-update-2.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs><filter id="s45"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#0f172a" flood-opacity="0.1"/></filter></defs>
        <rect width="800" height="600" fill="#f1f5f9"/>
        <!-- Column 1: Review -->
        <rect x="48" y="54" width="336" height="492" rx="18" fill="#ffffff" stroke="#e2e8f0" stroke-width="2" filter="url(#s45)"/>
        <rect x="76" y="84" width="114" height="28" rx="14" fill="#fef3c7"/>
        <text x="133" y="103" text-anchor="middle" fill="#b45309" font-family="Arial,sans-serif" font-size="13" font-weight="700">IN REVIEW</text>
        <rect x="76" y="134" width="280" height="162" rx="14" fill="#f8fafc" stroke="#e2e8f0"/>
        <rect x="98" y="160" width="176" height="14" rx="7" fill="#0f172a"/>
        <rect x="98" y="188" width="224" height="10" rx="5" fill="#94a3b8"/>
        <rect x="98" y="210" width="186" height="10" rx="5" fill="#cbd5e1"/>
        <circle cx="114" cy="260" r="16" fill="#0284c7"/><circle cx="138" cy="260" r="16" fill="#6366f1"/>
        <rect x="76" y="318" width="280" height="162" rx="14" fill="#f8fafc" stroke="#e2e8f0"/>
        <rect x="98" y="344" width="194" height="14" rx="7" fill="#0f172a"/>
        <rect x="98" y="372" width="210" height="10" rx="5" fill="#94a3b8"/>
        <circle cx="114" cy="436" r="16" fill="#0d9488"/>
        <!-- Column 2: Approved -->
        <rect x="416" y="54" width="336" height="492" rx="18" fill="#ffffff" stroke="#bae6fd" stroke-width="2" filter="url(#s45)"/>
        <rect x="444" y="84" width="118" height="28" rx="14" fill="#dcfce7"/>
        <text x="503" y="103" text-anchor="middle" fill="#15803d" font-family="Arial,sans-serif" font-size="13" font-weight="700">APPROVED ✓</text>
        <rect x="444" y="134" width="280" height="180" rx="14" fill="#f0f9ff" stroke="#7dd3fc"/>
        <rect x="466" y="162" width="186" height="14" rx="7" fill="#0369a1"/>
        <rect x="466" y="190" width="226" height="10" rx="5" fill="#64748b"/>
        <rect x="466" y="214" width="170" height="10" rx="5" fill="#94a3b8"/>
        <rect x="466" y="254" width="112" height="34" rx="8" fill="#0284c7"/>
        <text x="522" y="276" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="13" font-weight="700">Scheduled</text>
      </svg>
    `,
  },

  // 46. saas-onboarding-hero (16:9, 1200x540) — Isometric 3D connected cloud workspace tiles
  {
    file: 'saas-onboarding-hero.jpg',
    width: 1200,
    height: 540,
    html: `
      <svg viewBox="0 0 1200 540" width="1200" height="540" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="ob46" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f0fdfa"/><stop offset="100%" stop-color="#ccfbf1"/></linearGradient>
          <filter id="s46"><feDropShadow dx="0" dy="22" stdDeviation="18" flood-color="#0f766e" flood-opacity="0.2"/></filter>
        </defs>
        <rect width="1200" height="540" fill="url(#ob46)"/>
        <!-- Connection flow lines -->
        <line x1="340" y1="270" x2="530" y2="270" stroke="#14b8a6" stroke-width="6" stroke-dasharray="12 8"/>
        <line x1="670" y1="270" x2="860" y2="270" stroke="#0f766e" stroke-width="6" stroke-dasharray="12 8"/>
        <!-- Isometric Tile 1: Data -->
        <g filter="url(#s46)" transform="translate(160 140)">
          <polygon points="120,0 240,68 120,136 0,68" fill="#ffffff"/>
          <polygon points="0,68 120,136 120,204 0,136" fill="#99f6e4"/>
          <polygon points="240,68 120,136 120,204 240,136" fill="#2dd4bf"/>
          <circle cx="120" cy="68" r="28" fill="#0f766e"/>
          <text x="120" y="75" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="20" font-weight="700">01</text>
        </g>
        <!-- Isometric Tile 2: Team (elevated) -->
        <g filter="url(#s46)" transform="translate(480 108)">
          <polygon points="120,0 240,68 120,136 0,68" fill="#0f766e"/>
          <polygon points="0,68 120,136 120,224 0,156" fill="#115e59"/>
          <polygon points="240,68 120,136 120,224 240,156" fill="#134e4a"/>
          <circle cx="120" cy="68" r="30" fill="#5eead4"/>
          <text x="120" y="75" text-anchor="middle" fill="#0f172a" font-family="Arial,sans-serif" font-size="20" font-weight="700">02</text>
        </g>
        <!-- Isometric Tile 3: Live -->
        <g filter="url(#s46)" transform="translate(800 140)">
          <polygon points="120,0 240,68 120,136 0,68" fill="#ffffff"/>
          <polygon points="0,68 120,136 120,204 0,136" fill="#a7f3d0"/>
          <polygon points="240,68 120,136 120,204 240,136" fill="#34d399"/>
          <circle cx="120" cy="68" r="28" fill="#059669"/>
          <path d="M108,68 L117,77 L134,58" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>
        </g>
      </svg>
    `,
  },

  // 47. saas-activate-badge (1:1, 400x400, PNG) — Glossy 3D royal-blue security shield
  {
    file: 'saas-activate-badge.png',
    width: 400,
    height: 400,
    html: `
      <svg viewBox="0 0 400 400" width="400" height="400" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="sh47" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b82f6"/><stop offset="55%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>
          <filter id="f47"><feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#1d4ed8" flood-opacity="0.34"/></filter>
        </defs>
        <rect width="400" height="400" fill="#ffffff"/>
        <circle cx="200" cy="200" r="168" fill="#eff6ff"/>
        <g filter="url(#f47)">
          <path d="M200,56 L326,104 L326,204 C326,282 268,332 200,354 C132,332 74,282 74,204 L74,104 Z" fill="url(#sh47)"/>
          <path d="M200,72 L308,114 L308,198 C308,266 258,312 200,332" fill="none" stroke="#93c5fd" stroke-width="3" opacity="0.5"/>
          <path d="M148,202 L186,240 L258,158" fill="none" stroke="#ffffff" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </svg>
    `,
  },

  // 48. edu-enroll-hero (16:9, 1200x560) — Indigo & marigold design system composition
  {
    file: 'edu-enroll-hero.jpg',
    width: 1200,
    height: 560,
    html: `
      <svg viewBox="0 0 1200 560" width="1200" height="560" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="ed48" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#312e81"/><stop offset="55%" stop-color="#4338ca"/><stop offset="100%" stop-color="#1e1b4b"/></linearGradient>
          <filter id="s48"><feDropShadow dx="0" dy="20" stdDeviation="18" flood-color="#0f0a2c" flood-opacity="0.45"/></filter>
        </defs>
        <rect width="1200" height="560" fill="url(#ed48)"/>
        <!-- Architectural grid lines -->
        <g stroke="#818cf8" stroke-width="1" opacity="0.24">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<line x1="${i * 120}" y1="0" x2="${i * 120}" y2="560"/>`).join('')}
          ${[1, 2, 3, 4].map((i) => `<line x1="0" y1="${i * 112}" x2="1200" y2="${i * 112}"/>`).join('')}
        </g>
        <!-- Typography Specimen Card -->
        <g filter="url(#s48)" transform="rotate(-6 290 280)">
          <rect x="118" y="106" width="320" height="338" rx="22" fill="#ffffff"/>
          <text x="156" y="256" fill="#1e1b4b" font-family="Georgia,serif" font-size="136" font-weight="700">Aa</text>
          <rect x="156" y="302" width="234" height="12" rx="6" fill="#4338ca"/>
          <rect x="156" y="330" width="176" height="10" rx="5" fill="#c7d2fe"/>
          <rect x="156" y="354" width="204" height="10" rx="5" fill="#e0e7ff"/>
        </g>
        <!-- Color Token Swatch Deck -->
        <g filter="url(#s48)" transform="rotate(4 785 285)">
          <rect x="520" y="92" width="540" height="370" rx="24" fill="#1e1b4b" stroke="#818cf8" stroke-width="2"/>
          <rect x="556" y="130" width="142" height="186" rx="14" fill="#f59e0b"/>
          <rect x="718" y="130" width="142" height="186" rx="14" fill="#6366f1"/>
          <rect x="880" y="130" width="142" height="186" rx="14" fill="#38bdf8"/>
          <text x="556" y="362" fill="#fde68a" font-family="Courier New,monospace" font-size="16" font-weight="700">--token-accent: #F59E0B</text>
          <rect x="556" y="388" width="466" height="36" rx="18" fill="#312e81"/>
          <rect x="564" y="394" width="290" height="24" rx="12" fill="#f59e0b"/>
        </g>
      </svg>
    `,
  },

  // 49. edu-complete-cert (16:9, 1200x580) — Embossed ivory & brushed antique-gold diploma frame
  {
    file: 'edu-complete-cert.jpg',
    width: 1200,
    height: 580,
    html: `
      <svg viewBox="0 0 1200 580" width="1200" height="580" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="c49" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffdf7"/><stop offset="100%" stop-color="#f5ecd7"/></linearGradient>
          <linearGradient id="g49" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f59e0b"/><stop offset="50%" stop-color="#d4af37"/><stop offset="100%" stop-color="#92400e"/></linearGradient>
          <filter id="s49"><feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#172554" flood-opacity="0.18"/></filter>
        </defs>
        <rect width="1200" height="580" fill="#edeae2"/>
        <g filter="url(#s49)">
          <rect x="92" y="46" width="1016" height="488" rx="8" fill="url(#c49)" stroke="url(#g49)" stroke-width="5"/>
          <rect x="116" y="70" width="968" height="440" fill="none" stroke="#172554" stroke-width="2" opacity="0.65"/>
          <rect x="128" y="82" width="944" height="416" fill="none" stroke="url(#g49)" stroke-width="1.5"/>
          <!-- Laurel Crest & Gold Medallion -->
          <circle cx="600" cy="180" r="46" fill="url(#g49)"/>
          <circle cx="600" cy="180" r="34" fill="#172554"/>
          <polygon points="600,154 607,172 626,172 611,184 617,202 600,191 583,202 589,184 574,172 593,172" fill="#fbbf24"/>
          <text x="600" y="274" text-anchor="middle" fill="#b45309" font-family="Arial,sans-serif" font-size="14" font-weight="700" letter-spacing="5">CERTIFICATE OF COMPLETION</text>
          <text x="600" y="338" text-anchor="middle" fill="#172554" font-family="Georgia,serif" font-size="44">Product Design Mastery</text>
          <line x1="360" y1="376" x2="840" y2="376" stroke="#d4af37" stroke-width="2"/>
          <text x="600" y="424" text-anchor="middle" fill="#4b5563" font-family="Georgia,serif" font-size="18" letter-spacing="2">VERIFIED CREDENTIAL · APEX INSTITUTE</text>
          <!-- Ribbons -->
          <polygon points="576,222 596,222 586,250 568,242" fill="#991b1b"/>
          <polygon points="604,222 624,222 632,242 614,250" fill="#991b1b"/>
        </g>
      </svg>
    `,
  },

  // 50. edu-complete-next (4:3, 800x600) — Tablet, stylus & royal-navy/gold design grid
  {
    file: 'edu-complete-next.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs><filter id="s50"><feDropShadow dx="10" dy="18" stdDeviation="16" flood-color="#172554" flood-opacity="0.22"/></filter></defs>
        <rect width="800" height="600" fill="#f5f3ee"/>
        <g filter="url(#s50)" transform="rotate(-6 385 305)">
          <rect x="128" y="106" width="510" height="378" rx="26" fill="#172554"/>
          <rect x="150" y="128" width="466" height="334" rx="14" fill="#ffffff"/>
          <rect x="178" y="156" width="186" height="278" rx="10" fill="#eef2ff"/>
          <rect x="386" y="156" width="202" height="128" rx="10" fill="#1e3a8a"/>
          <rect x="386" y="306" width="202" height="128" rx="10" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/>
          <circle cx="487" cy="220" r="34" fill="#fbbf24"/>
        </g>
        <!-- Aluminum stylus -->
        <g filter="url(#s50)" transform="rotate(28 650 370)">
          <rect x="520" y="362" width="240" height="14" rx="7" fill="#e2e8f0" stroke="#94a3b8"/>
          <polygon points="760,362 782,369 760,376" fill="#172554"/>
        </g>
      </svg>
    `,
  },

  // 51. edu-webinar-spk1 (1:1, 500x500) — Editorial studio headshot portrait Maya Lin
  {
    file: 'edu-webinar-spk1.jpg',
    width: 500,
    height: 500,
    html: `
      <svg viewBox="0 0 500 500" width="500" height="500" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="p51" cx="50%" cy="38%" r="65%"><stop offset="0%" stop-color="#f5f3ff"/><stop offset="100%" stop-color="#ddd6fe"/></radialGradient>
        </defs>
        <rect width="500" height="500" fill="url(#p51)"/>
        <circle cx="250" cy="212" r="145" fill="#ede9fe" opacity="0.7"/>
        <!-- Hair back -->
        <ellipse cx="250" cy="218" rx="96" ry="122" fill="#1e1b4b"/>
        <!-- Tailored navy blazer & silk blouse -->
        <path d="M88,500 C98,376 170,342 250,342 C330,342 402,376 412,500 Z" fill="#1e1b4b"/>
        <polygon points="212,344 288,344 250,438" fill="#ffffff"/>
        <polygon points="196,346 218,344 246,434 214,418" fill="#312e81"/>
        <polygon points="304,346 282,344 254,434 286,418" fill="#312e81"/>
        <!-- Neck & Face -->
        <rect x="224" y="294" width="52" height="62" rx="22" fill="#e5b89b"/>
        <ellipse cx="250" cy="216" rx="74" ry="88" fill="#f0c7ad"/>
        <!-- Styled bob hair swoop -->
        <path d="M170,214 C174,122 326,122 330,214 C308,168 258,158 214,174 C194,182 180,196 170,214 Z" fill="#1e1b4b"/>
        <!-- Expressive warm features -->
        <circle cx="222" cy="216" r="6" fill="#1e1b4b"/>
        <circle cx="278" cy="216" r="6" fill="#1e1b4b"/>
        <path d="M210,198 Q222,191 234,196" fill="none" stroke="#1e1b4b" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M266,196 Q278,191 290,198" fill="none" stroke="#1e1b4b" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M228,256 Q250,274 272,256" fill="none" stroke="#9f1239" stroke-width="4.5" stroke-linecap="round"/>
        <circle cx="206" cy="242" r="12" fill="#f43f5e" opacity="0.16"/>
        <circle cx="294" cy="242" r="12" fill="#f43f5e" opacity="0.16"/>
      </svg>
    `,
  },

  // 52. edu-webinar-spk2 (1:1, 500x500) — Editorial studio headshot portrait Daniel Brooks
  {
    file: 'edu-webinar-spk2.jpg',
    width: 500,
    height: 500,
    html: `
      <svg viewBox="0 0 500 500" width="500" height="500" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="p52" cx="50%" cy="38%" r="65%"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#e2e8f0"/></radialGradient>
        </defs>
        <rect width="500" height="500" fill="url(#p52)"/>
        <!-- Refined charcoal knit sweater & crisp collar -->
        <path d="M84,500 C96,374 166,340 250,340 C334,340 404,374 416,500 Z" fill="#334155"/>
        <polygon points="212,338 288,338 250,384" fill="#ffffff"/>
        <!-- Neck & Face -->
        <rect x="222" y="290" width="56" height="62" rx="24" fill="#c6865c"/>
        <ellipse cx="250" cy="214" rx="76" ry="90" fill="#d6976c"/>
        <!-- Short textured dark hair & trimmed beard -->
        <path d="M174,198 C172,116 328,116 326,198 C306,158 278,154 250,154 C222,154 194,158 174,198 Z" fill="#1f2937"/>
        <path d="M180,238 C184,296 220,312 250,312 C280,312 316,296 320,238 C304,268 282,276 250,276 C218,276 196,268 180,238 Z" fill="#1f2937" opacity="0.82"/>
        <!-- Modern eyeglasses & warm smile -->
        <rect x="196" y="196" width="44" height="32" rx="10" fill="none" stroke="#1e293b" stroke-width="4.5"/>
        <rect x="260" y="196" width="44" height="32" rx="10" fill="none" stroke="#1e293b" stroke-width="4.5"/>
        <line x1="240" y1="210" x2="260" y2="210" stroke="#1e293b" stroke-width="4.5"/>
        <circle cx="218" cy="212" r="5.5" fill="#111827"/>
        <circle cx="282" cy="212" r="5.5" fill="#111827"/>
        <path d="M226,258 Q250,276 274,258" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>
      </svg>
    `,
  },

  // 53. edu-event-hero (16:9, 1200x560) — Horizon Summit illuminated keynote stage
  {
    file: 'edu-event-hero.jpg',
    width: 1200,
    height: 560,
    html: `
      <svg viewBox="0 0 1200 560" width="1200" height="560" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="ev53" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#0369a1"/><stop offset="48%" stop-color="#0f172a"/><stop offset="100%" stop-color="#020617"/></radialGradient>
          <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.45"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></linearGradient>
        </defs>
        <rect width="1200" height="560" fill="url(#ev53)"/>
        <!-- Architectural keynote spotlights -->
        <polygon points="300,0 440,0 640,420 200,420" fill="url(#beam)"/>
        <polygon points="760,0 900,0 1000,420 560,420" fill="url(#beam)"/>
        <!-- Giant panoramic LED keynote screen -->
        <rect x="210" y="92" width="780" height="264" rx="14" fill="#0c1930" stroke="#38bdf8" stroke-width="3"/>
        <circle cx="600" cy="224" r="90" fill="none" stroke="#38bdf8" stroke-width="2" opacity="0.6"/>
        <circle cx="600" cy="224" r="56" fill="#0284c7" opacity="0.45"/>
        <text x="600" y="218" text-anchor="middle" fill="#ffffff" font-family="Verdana,sans-serif" font-size="36" font-weight="700" letter-spacing="8">HORIZON</text>
        <text x="600" y="256" text-anchor="middle" fill="#7dd3fc" font-family="Courier New,monospace" font-size="16" letter-spacing="5">SAN FRANCISCO · DEC 18</text>
        <!-- Stage platform & speaker silhouette -->
        <rect x="110" y="396" width="980" height="32" rx="6" fill="#1e293b"/>
        <rect x="110" y="396" width="980" height="4" fill="#38bdf8"/>
        <circle cx="600" cy="336" r="14" fill="#020617"/>
        <rect x="588" y="352" width="24" height="46" rx="8" fill="#020617"/>
        <!-- Seated engaged audience silhouettes -->
        <g fill="#020617">
          ${Array.from({ length: 14 }).map((_, i) => `<circle cx="${80 + i * 82}" cy="${490 + (i % 2) * 14}" r="26"/><path d="M${34 + i * 82},560 C${38 + i * 82},514 ${122 + i * 82},514 ${126 + i * 82},560 Z"/>`).join('')}
        </g>
      </svg>
    `,
  },

  // 54. edu-feedback-avatar (1:1, 500x500) — Friendly smiling CX lead portrait Maya Chen
  {
    file: 'edu-feedback-avatar.jpg',
    width: 500,
    height: 500,
    html: `
      <svg viewBox="0 0 500 500" width="500" height="500" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="p54" cx="50%" cy="38%" r="65%"><stop offset="0%" stop-color="#f0fdfa"/><stop offset="100%" stop-color="#99f6e4"/></radialGradient>
        </defs>
        <rect width="500" height="500" fill="url(#p54)"/>
        <!-- Hair back -->
        <ellipse cx="250" cy="222" rx="102" ry="126" fill="#292524"/>
        <!-- Warm teal cardigan & white top -->
        <path d="M88,500 C98,376 168,342 250,342 C332,342 402,376 412,500 Z" fill="#0d9488"/>
        <ellipse cx="250" cy="364" rx="54" ry="38" fill="#ffffff"/>
        <!-- Neck & Face -->
        <rect x="224" y="294" width="52" height="60" rx="22" fill="#e5b593"/>
        <ellipse cx="250" cy="214" rx="74" ry="88" fill="#f3c5a2"/>
        <!-- Soft parted hair -->
        <path d="M170,208 C176,118 324,118 330,208 C302,162 272,158 250,174 C228,158 198,162 170,208 Z" fill="#292524"/>
        <!-- Bright warm smile -->
        <circle cx="222" cy="212" r="6" fill="#1c1917"/>
        <circle cx="278" cy="212" r="6" fill="#1c1917"/>
        <path d="M210,194 Q222,188 234,193" fill="none" stroke="#292524" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M266,193 Q278,188 290,194" fill="none" stroke="#292524" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M222,250 Q250,278 278,250 Z" fill="#ffffff" stroke="#b91c1c" stroke-width="3" stroke-linejoin="round"/>
        <circle cx="204" cy="238" r="13" fill="#f43f5e" opacity="0.18"/>
        <circle cx="296" cy="238" r="13" fill="#f43f5e" opacity="0.18"/>
      </svg>
    `,
  },
]
