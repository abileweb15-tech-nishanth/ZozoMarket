// Studio-rendered bespoke raster assets: Promotional (11-15) & Newsletter (16-20)

export const promoNewsletterScenes = [
  // 18. promo-bf-hero (16:9, 1200x580) — Dark luxury Black Friday flatlay
  {
    file: 'promo-bf-hero.jpg',
    width: 1200,
    height: 580,
    html: `
      <svg viewBox="0 0 1200 580" width="1200" height="580" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="bfbg" cx="50%" cy="42%" r="60%">
            <stop offset="0%" stop-color="#27272a"/><stop offset="55%" stop-color="#0f0f12"/><stop offset="100%" stop-color="#050506"/>
          </radialGradient>
          <linearGradient id="bfgold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fde68a"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#b45309"/>
          </linearGradient>
          <filter id="s18"><feDropShadow dx="0" dy="26" stdDeviation="24" flood-color="#000000" flood-opacity="0.82"/></filter>
        </defs>
        <rect width="1200" height="580" fill="url(#bfbg)"/>
        <!-- Dramatic diagonal studio light shaft -->
        <polygon points="180,0 560,0 920,580 500,580" fill="#f59e0b" opacity="0.06"/>
        <!-- Matte-black luxury leather cardholder left -->
        <g filter="url(#s18)" transform="rotate(-14 250 320)">
          <rect x="115" y="196" width="270" height="190" rx="14" fill="#18181b" stroke="#3f3f46" stroke-width="2"/>
          <path d="M115,244 Q250,268 385,244" fill="none" stroke="#27272a" stroke-width="3"/>
          <path d="M115,292 Q250,316 385,292" fill="none" stroke="#27272a" stroke-width="3"/>
          <rect x="224" y="334" width="52" height="10" rx="5" fill="url(#bfgold)"/>
        </g>
        <!-- Hero Matte-Black & Gold Chronograph Watch Center -->
        <g filter="url(#s18)">
          <rect x="556" y="42" width="88" height="496" rx="14" fill="#18181b" stroke="#27272a" stroke-width="2"/>
          <circle cx="600" cy="290" r="144" fill="#141417" stroke="url(#bfgold)" stroke-width="5"/>
          <circle cx="600" cy="290" r="126" fill="#09090b" stroke="#27272a" stroke-width="2"/>
          <!-- Gold hour indices -->
          <g stroke="url(#bfgold)" stroke-width="4" stroke-linecap="round">
            <line x1="600" y1="180" x2="600" y2="202"/><line x1="600" y1="378" x2="600" y2="400"/>
            <line x1="490" y1="290" x2="512" y2="290"/><line x1="688" y1="290" x2="710" y2="290"/>
          </g>
          <!-- Subdials -->
          <circle cx="556" cy="290" r="24" fill="none" stroke="#3f3f46" stroke-width="2"/>
          <circle cx="644" cy="290" r="24" fill="none" stroke="#3f3f46" stroke-width="2"/>
          <circle cx="600" cy="336" r="24" fill="none" stroke="#3f3f46" stroke-width="2"/>
          <!-- Watch hands -->
          <line x1="600" y1="290" x2="545" y2="236" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
          <line x1="600" y1="290" x2="672" y2="250" stroke="url(#bfgold)" stroke-width="4" stroke-linecap="round"/>
          <circle cx="600" cy="290" r="9" fill="url(#bfgold)"/>
          <rect x="742" y="274" width="18" height="32" rx="4" fill="url(#bfgold)"/>
        </g>
        <!-- Sleek matte-black wireless earbuds case right -->
        <g filter="url(#s18)" transform="rotate(11 955 310)">
          <rect x="850" y="210" width="210" height="196" rx="42" fill="#18181b" stroke="#3f3f46" stroke-width="2.5"/>
          <line x1="850" y1="274" x2="1060" y2="274" stroke="#09090b" stroke-width="5"/>
          <rect x="928" y="294" width="54" height="6" rx="3" fill="url(#bfgold)"/>
        </g>
      </svg>
    `,
  },

  // 19. promo-bf-prod1 (4:3, 800x600) — Matte Obsidian Chrono 01 close-up
  {
    file: 'promo-bf-prod1.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="bfp1" cx="50%" cy="46%" r="60%"><stop offset="0%" stop-color="#27272a"/><stop offset="100%" stop-color="#09090b"/></radialGradient>
          <linearGradient id="g19" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde68a"/><stop offset="100%" stop-color="#d97706"/></linearGradient>
          <filter id="s19"><feDropShadow dx="0" dy="22" stdDeviation="20" flood-color="#000" flood-opacity="0.78"/></filter>
        </defs>
        <rect width="800" height="600" fill="url(#bfp1)"/>
        <polygon points="160,470 640,470 720,565 80,565" fill="#18181b"/>
        <g filter="url(#s19)">
          <rect x="348" y="52" width="104" height="496" rx="18" fill="#1c1c20" stroke="#3f3f46" stroke-width="2"/>
          <circle cx="400" cy="300" r="162" fill="#141417" stroke="url(#g19)" stroke-width="6"/>
          <circle cx="400" cy="300" r="142" fill="#09090b"/>
          <g stroke="url(#g19)" stroke-width="5" stroke-linecap="round">
            <line x1="400" y1="174" x2="400" y2="198"/><line x1="400" y1="402" x2="400" y2="426"/>
            <line x1="274" y1="300" x2="298" y2="300"/><line x1="502" y1="300" x2="526" y2="300"/>
          </g>
          <line x1="400" y1="300" x2="342" y2="232" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
          <line x1="400" y1="300" x2="482" y2="262" stroke="url(#g19)" stroke-width="4.5" stroke-linecap="round"/>
          <circle cx="400" cy="300" r="10" fill="url(#g19)"/>
        </g>
      </svg>
    `,
  },

  // 20. promo-bf-prod2 (1:1, 600x600) — Stealth Matte-Black Commuter Backpack
  {
    file: 'promo-bf-prod2.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="bfp2" cx="50%" cy="42%" r="60%"><stop offset="0%" stop-color="#27272a"/><stop offset="100%" stop-color="#09090b"/></radialGradient>
          <filter id="s20"><feDropShadow dx="0" dy="22" stdDeviation="18" flood-color="#000" flood-opacity="0.72"/></filter>
        </defs>
        <rect width="600" height="600" fill="url(#bfp2)"/>
        <g filter="url(#s20)">
          <path d="M258,128 C258,84 342,84 342,128" fill="none" stroke="#3f3f46" stroke-width="14" stroke-linecap="round"/>
          <rect x="148" y="126" width="304" height="386" rx="64" fill="#18181b" stroke="#3f3f46" stroke-width="3"/>
          <path d="M168,266 L432,266 L432,462 C432,482 414,496 392,496 L208,496 C186,496 168,482 168,462 Z" fill="#141417" stroke="#27272a" stroke-width="2"/>
          <line x1="200" y1="266" x2="400" y2="266" stroke="#f59e0b" stroke-width="3"/>
          <rect x="284" y="256" width="32" height="18" rx="4" fill="#f59e0b"/>
          <line x1="300" y1="306" x2="300" y2="452" stroke="#27272a" stroke-width="3"/>
        </g>
      </svg>
    `,
  },

  // 21. promo-bf-prod3 (1:1, 600x600) — Monolith 75 Matte Mechanical Keyboard with Amber Glow
  {
    file: 'promo-bf-prod3.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="bfp3" cx="50%" cy="50%" r="58%"><stop offset="0%" stop-color="#3b2609"/><stop offset="55%" stop-color="#141417"/><stop offset="100%" stop-color="#09090b"/></radialGradient>
          <filter id="s21"><feDropShadow dx="0" dy="22" stdDeviation="20" flood-color="#f59e0b" flood-opacity="0.28"/></filter>
        </defs>
        <rect width="600" height="600" fill="url(#bfp3)"/>
        <g filter="url(#s21)" transform="rotate(-11 300 300)">
          <rect x="66" y="182" width="468" height="236" rx="18" fill="#18181b" stroke="#f59e0b" stroke-width="2.5"/>
          <rect x="84" y="200" width="432" height="200" rx="10" fill="#09090b"/>
          <!-- Sculpted key rows -->
          <g fill="#27272a" stroke="#f59e0b" stroke-opacity="0.35">
            ${[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => `<rect x="${98 + c * 40}" y="${214 + r * 38}" width="32" height="28" rx="5"/>`).join('')).join('')}
          </g>
          <rect x="98" y="214" width="32" height="28" rx="5" fill="#f59e0b"/>
          <rect x="178" y="366" width="204" height="24" rx="5" fill="#27272a" stroke="#f59e0b" stroke-opacity="0.6"/>
          <rect x="466" y="328" width="36" height="62" rx="6" fill="#f59e0b" opacity="0.9"/>
        </g>
      </svg>
    `,
  },

  // 22. promo-cyber-hero (16:9, 1200x560) — Electric cyan & cobalt neon Cyber Monday desk
  {
    file: 'promo-cyber-hero.jpg',
    width: 1200,
    height: 560,
    html: `
      <svg viewBox="0 0 1200 560" width="1200" height="560" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="cybg" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stop-color="#1e1b4b"/><stop offset="55%" stop-color="#0b1026"/><stop offset="100%" stop-color="#050816"/>
          </radialGradient>
          <linearGradient id="neon" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#06b6d4"/><stop offset="50%" stop-color="#6366f1"/><stop offset="100%" stop-color="#22d3ee"/></linearGradient>
          <filter id="g22"><feDropShadow dx="0" dy="0" stdDeviation="16" flood-color="#06b6d4" flood-opacity="0.55"/></filter>
        </defs>
        <rect width="1200" height="560" fill="url(#cybg)"/>
        <!-- Subtle cyber perspective grid -->
        <g stroke="#312e81" stroke-width="1" opacity="0.45">
          ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<line x1="0" y1="${350 + i * 32}" x2="1200" y2="${350 + i * 32}"/>`).join('')}
          ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `<line x1="${i * 120}" y1="350" x2="${600 + (i - 5) * 240}" y2="560"/>`).join('')}
        </g>
        <!-- Glowing neon light bar -->
        <rect x="210" y="72" width="780" height="6" rx="3" fill="url(#neon)" filter="url(#g22)"/>
        <!-- Ultrawide sleek monitor -->
        <g filter="url(#g22)">
          <rect x="270" y="114" width="660" height="292" rx="18" fill="#0f172a" stroke="url(#neon)" stroke-width="3"/>
          <rect x="290" y="134" width="620" height="252" rx="8" fill="#090d22"/>
          <!-- Abstract geometric wave inside display -->
          <path d="M290,320 Q440,180 600,260 T910,196 L910,386 L290,386 Z" fill="url(#neon)" opacity="0.24"/>
          <path d="M290,320 Q440,180 600,260 T910,196" fill="none" stroke="#22d3ee" stroke-width="4"/>
          <rect x="556" y="406" width="88" height="44" fill="#1e293b"/>
          <rect x="470" y="446" width="260" height="14" rx="7" fill="#334155"/>
        </g>
        <!-- Compact charging dock & wireless mouse -->
        <rect x="978" y="346" width="96" height="114" rx="16" fill="#131b3a" stroke="#06b6d4" stroke-width="2"/>
        <circle cx="1026" cy="396" r="24" fill="none" stroke="#22d3ee" stroke-width="3"/>
        <ellipse cx="182" cy="434" rx="56" ry="26" fill="#131b3a" stroke="#6366f1" stroke-width="2.5"/>
      </svg>
    `,
  },

  // 23. promo-cyber-bundle (4:3, 800x600) — Portable NVMe SSD, GaN charger & travel tech pouch
  {
    file: 'promo-cyber-bundle.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="cb23" cx="50%" cy="48%" r="60%"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#0b1026"/></radialGradient>
          <filter id="s23"><feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#06b6d4" flood-opacity="0.28"/></filter>
        </defs>
        <rect width="800" height="600" fill="url(#cb23)"/>
        <!-- Weatherproof Tech Pouch -->
        <g filter="url(#s23)" transform="rotate(-7 265 310)">
          <rect x="108" y="176" width="318" height="248" rx="28" fill="#131b3a" stroke="#6366f1" stroke-width="3"/>
          <line x1="108" y1="242" x2="426" y2="242" stroke="#06b6d4" stroke-width="3"/>
          <rect x="230" y="302" width="76" height="14" rx="7" fill="#312e81"/>
        </g>
        <!-- Portable 2TB Aluminum SSD -->
        <g filter="url(#s23)" transform="rotate(8 565 235)">
          <rect x="466" y="124" width="196" height="224" rx="22" fill="#1e293b" stroke="#06b6d4" stroke-width="3"/>
          <line x1="498" y1="168" x2="630" y2="168" stroke="#334155" stroke-width="6" stroke-linecap="round"/>
          <line x1="498" y1="196" x2="630" y2="196" stroke="#334155" stroke-width="6" stroke-linecap="round"/>
          <line x1="498" y1="224" x2="630" y2="224" stroke="#334155" stroke-width="6" stroke-linecap="round"/>
          <circle cx="564" cy="306" r="8" fill="#22d3ee"/>
        </g>
        <!-- 140W GaN Charger -->
        <g filter="url(#s23)">
          <rect x="462" y="376" width="160" height="136" rx="18" fill="#0f172a" stroke="#6366f1" stroke-width="2.5"/>
          <rect x="494" y="424" width="26" height="12" rx="6" fill="#06b6d4"/>
          <rect x="534" y="424" width="26" height="12" rx="6" fill="#06b6d4"/>
          <rect x="574" y="424" width="20" height="12" rx="4" fill="#6366f1"/>
        </g>
      </svg>
    `,
  },

  // 24. promo-summer-hero (16:9, 1200x580) — Mediterranean coastal arch overlooking turquoise sea
  {
    file: 'promo-summer-hero.jpg',
    width: 1200,
    height: 580,
    html: `
      <svg viewBox="0 0 1200 580" width="1200" height="580" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="sky24" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="65%" stop-color="#bae6fd"/><stop offset="100%" stop-color="#fef3c7"/></linearGradient>
          <linearGradient id="sea24" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0284c7"/><stop offset="55%" stop-color="#06b6d4"/><stop offset="100%" stop-color="#22d3ee"/></linearGradient>
        </defs>
        <rect width="1200" height="580" fill="url(#sky24)"/>
        <!-- Radiant Mediterranean sun -->
        <circle cx="765" cy="156" r="68" fill="#fde047"/>
        <circle cx="765" cy="156" r="110" fill="#fef08a" opacity="0.32"/>
        <!-- Turquoise ocean horizon -->
        <rect x="0" y="315" width="1200" height="150" fill="url(#sea24)"/>
        <!-- Shimmering water highlights -->
        <g stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.5">
          <line x1="690" y1="348" x2="840" y2="348"/><line x1="720" y1="376" x2="815" y2="376"/>
          <line x1="390" y1="362" x2="495" y2="362"/><line x1="485" y1="406" x2="620" y2="406"/>
        </g>
        <!-- Warm terracotta-ivory resort terrace arch framing the view -->
        <path d="M0,0 L1200,0 L1200,580 L945,580 L945,270 A345,235 0 0,0 255,270 L255,580 L0,580 Z" fill="#fff7ed"/>
        <rect x="0" y="458" width="1200" height="122" fill="#fed7aa"/>
        <!-- Coral resort umbrella & woven straw hat -->
        <g transform="translate(810 290)">
          <line x1="95" y1="35" x2="72" y2="215" stroke="#9a3412" stroke-width="8"/>
          <path d="M-24,62 C18,-18 172,-18 214,62 Z" fill="#ea580c"/>
          <path d="M35,62 C55,-8 135,-8 155,62 Z" fill="#fff7ed"/>
        </g>
        <g transform="translate(300 458)">
          <ellipse cx="95" cy="42" rx="108" ry="26" fill="#eab308" opacity="0.88"/>
          <ellipse cx="95" cy="34" rx="52" ry="24" fill="#ca8a04"/>
          <path d="M43,40 Q95,54 147,40" fill="none" stroke="#ea580c" stroke-width="8"/>
        </g>
      </svg>
    `,
  },

  // 25. promo-summer-1 (4:3, 800x600) — Coral linen resort shirt on sunlit sand
  {
    file: 'promo-summer-1.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="sand25" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef3c7"/><stop offset="100%" stop-color="#fde68a"/></linearGradient>
          <filter id="s25"><feDropShadow dx="12" dy="18" stdDeviation="14" flood-color="#9a3412" flood-opacity="0.22"/></filter>
        </defs>
        <rect width="800" height="600" fill="url(#sand25)"/>
        <!-- Palm leaf sunlight shadow -->
        <path d="M0,0 Q180,90 250,230 Q140,175 0,145 Z" fill="#b45309" opacity="0.1"/>
        <!-- Breezy Coral Linen Shirt -->
        <g filter="url(#s25)" transform="rotate(-6 390 300)">
          <path d="M250,140 L124,218 L174,316 L246,274 Z" fill="#dc4f0a"/>
          <path d="M530,140 L656,218 L606,316 L534,274 Z" fill="#dc4f0a"/>
          <path d="M248,136 L342,116 L438,116 L532,136 L546,482 L234,482 Z" fill="#ea580c"/>
          <polygon points="342,116 390,192 308,162" fill="#fb923c"/>
          <polygon points="438,116 390,192 472,162" fill="#fb923c"/>
          <circle cx="390" cy="236" r="6" fill="#fff7ed"/>
          <circle cx="390" cy="304" r="6" fill="#fff7ed"/>
          <circle cx="390" cy="372" r="6" fill="#fff7ed"/>
        </g>
      </svg>
    `,
  },

  // 26. promo-summer-2 (4:3, 800x600) — Sunglasses & woven tote beside turquoise pool
  {
    file: 'promo-summer-2.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="pool26" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#06b6d4"/><stop offset="100%" stop-color="#0e7490"/></linearGradient>
          <filter id="s26"><feDropShadow dx="10" dy="16" stdDeviation="14" flood-color="#164e63" flood-opacity="0.3"/></filter>
        </defs>
        <rect width="800" height="600" fill="#fffbf2"/>
        <polygon points="0,0 440,0 280,600 0,600" fill="url(#pool26)"/>
        <path d="M40,140 Q140,115 240,145" fill="none" stroke="#a5f3fc" stroke-width="4" opacity="0.5"/>
        <path d="M25,295 Q130,265 230,300" fill="none" stroke="#a5f3fc" stroke-width="4" opacity="0.5"/>
        <!-- Woven straw tote -->
        <g filter="url(#s26)" transform="rotate(6 520 330)">
          <path d="M430,220 C430,128 600,128 600,220" fill="none" stroke="#92400e" stroke-width="14"/>
          <path d="M352,216 L678,216 L634,474 L396,474 Z" fill="#eab308"/>
          <path d="M372,276 L658,276 M382,336 L648,336 M392,396 L638,396" stroke="#ca8a04" stroke-width="6"/>
        </g>
        <!-- Tortoiseshell sunglasses -->
        <g filter="url(#s26)" transform="rotate(-14 315 415)">
          <rect x="190" y="384" width="102" height="72" rx="28" fill="#1c1917" stroke="#b45309" stroke-width="10"/>
          <rect x="332" y="384" width="102" height="72" rx="28" fill="#1c1917" stroke="#b45309" stroke-width="10"/>
          <path d="M292,406 Q312,392 332,406" fill="none" stroke="#b45309" stroke-width="10"/>
        </g>
      </svg>
    `,
  },

  // 27. promo-halloween-hero (16:9, 1200x580) — Editorial candlelit autumn midnight-plum still life
  {
    file: 'promo-halloween-hero.jpg',
    width: 1200,
    height: 580,
    html: `
      <svg viewBox="0 0 1200 580" width="1200" height="580" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="hw27" cx="50%" cy="42%" r="60%">
            <stop offset="0%" stop-color="#3b1d52"/><stop offset="55%" stop-color="#1a102b"/><stop offset="100%" stop-color="#0c0814"/>
          </radialGradient>
          <radialGradient id="flame" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fef08a"/><stop offset="45%" stop-color="#f97316"/><stop offset="100%" stop-color="#f97316" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="1200" height="580" fill="url(#hw27)"/>
        <rect x="0" y="438" width="1200" height="142" fill="#110b1c"/>
        <!-- Warm glowing bokeh -->
        <circle cx="290" cy="145" r="78" fill="url(#flame)" opacity="0.28"/>
        <circle cx="880" cy="135" r="95" fill="url(#flame)" opacity="0.24"/>
        <!-- Sculptural heirloom velvet pumpkins -->
        <g transform="translate(470 300)">
          <ellipse cx="78" cy="96" rx="68" ry="62" fill="#9a3412"/>
          <ellipse cx="182" cy="96" rx="68" ry="62" fill="#9a3412"/>
          <ellipse cx="130" cy="98" rx="76" ry="68" fill="#ea580c"/>
          <ellipse cx="130" cy="98" rx="44" ry="68" fill="#f97316"/>
          <path d="M126,34 C122,4 148,-4 156,12" fill="none" stroke="#451a03" stroke-width="14" stroke-linecap="round"/>
        </g>
        <!-- Small obsidian velvet pumpkin -->
        <g transform="translate(720 356)">
          <ellipse cx="52" cy="56" rx="48" ry="42" fill="#2e1d47"/>
          <ellipse cx="102" cy="56" rx="48" ry="42" fill="#2e1d47"/>
          <ellipse cx="77" cy="58" rx="44" ry="44" fill="#3b265c"/>
          <path d="M77,16 L84,2" stroke="#d4af37" stroke-width="8" stroke-linecap="round"/>
        </g>
        <!-- Glowing amber taper candles -->
        <g>
          <circle cx="315" cy="158" r="72" fill="url(#flame)" opacity="0.65"/>
          <ellipse cx="315" cy="158" rx="10" ry="24" fill="#fef08a"/>
          <rect x="303" y="182" width="24" height="238" rx="4" fill="#fff7ed"/>
          <rect x="285" y="420" width="60" height="24" rx="4" fill="#d4af37"/>
          <circle cx="910" cy="198" r="64" fill="url(#flame)" opacity="0.6"/>
          <ellipse cx="910" cy="198" rx="9" ry="22" fill="#fef08a"/>
          <rect x="899" y="220" width="22" height="200" rx="4" fill="#fed7aa"/>
          <rect x="882" y="420" width="56" height="24" rx="4" fill="#d4af37"/>
        </g>
      </svg>
    `,
  },

  // 28. promo-halloween-1 (1:1, 600x600) — Matte-black seasonal dark roast pouch
  {
    file: 'promo-halloween-1.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="hw1" cx="50%" cy="45%" r="60%"><stop offset="0%" stop-color="#3b2259"/><stop offset="100%" stop-color="#110b1c"/></radialGradient>
          <filter id="s28"><feDropShadow dx="0" dy="22" stdDeviation="18" flood-color="#000" flood-opacity="0.72"/></filter>
        </defs>
        <rect width="600" height="600" fill="url(#hw1)"/>
        <g filter="url(#s28)">
          <path d="M168,108 L432,108 L452,484 C452,500 436,512 418,512 L182,512 C164,512 148,500 148,484 Z" fill="#18181b" stroke="#3f3f46" stroke-width="2"/>
          <line x1="168" y1="146" x2="432" y2="146" stroke="#27272a" stroke-width="3"/>
          <!-- Amber foil minimalist geometric label -->
          <rect x="196" y="206" width="208" height="214" rx="8" fill="#221836" stroke="#f97316" stroke-width="2"/>
          <circle cx="300" cy="284" r="36" fill="none" stroke="#f97316" stroke-width="3"/>
          <circle cx="312" cy="284" r="28" fill="#221836"/>
          <text x="300" y="362" text-anchor="middle" fill="#fff7ed" font-family="Georgia,serif" font-size="18" letter-spacing="4">EMBER</text>
          <text x="300" y="388" text-anchor="middle" fill="#f97316" font-family="Arial,sans-serif" font-size="11" letter-spacing="3">MIDNIGHT ROAST</text>
        </g>
      </svg>
    `,
  },

  // 29. promo-halloween-2 (1:1, 600x600) — Spiced dark chocolate truffles on obsidian plate
  {
    file: 'promo-halloween-2.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="hw2" cx="50%" cy="46%" r="60%"><stop offset="0%" stop-color="#3b2259"/><stop offset="100%" stop-color="#110b1c"/></radialGradient>
          <radialGradient id="truf" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#7c2d12"/><stop offset="60%" stop-color="#431407"/><stop offset="100%" stop-color="#1c0a04"/></radialGradient>
          <filter id="s29"><feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#000" flood-opacity="0.72"/></filter>
        </defs>
        <rect width="600" height="600" fill="url(#hw2)"/>
        <circle cx="300" cy="312" r="204" fill="#18181b" stroke="#f97316" stroke-width="2" stroke-opacity="0.45" filter="url(#s29)"/>
        <circle cx="300" cy="312" r="168" fill="#121215"/>
        <g filter="url(#s29)">
          <circle cx="242" cy="256" r="48" fill="url(#truf)"/>
          <circle cx="358" cy="256" r="48" fill="url(#truf)"/>
          <circle cx="242" cy="368" r="48" fill="url(#truf)"/>
          <circle cx="358" cy="368" r="48" fill="url(#truf)"/>
          <circle cx="300" cy="312" r="52" fill="url(#truf)" stroke="#f97316" stroke-width="1.5" stroke-opacity="0.4"/>
          <!-- Gold leaf flakes -->
          <polygon points="292,296 312,290 306,308" fill="#f59e0b"/>
          <polygon points="236,246 250,240 246,256" fill="#f59e0b"/>
          <polygon points="354,358 370,352 364,368" fill="#f59e0b"/>
        </g>
      </svg>
    `,
  },

  // 30. promo-christmas-hero (16:9, 1200x580) — Evergreen pine, ivory gift boxes, crimson silk bows & gold glow
  {
    file: 'promo-christmas-hero.jpg',
    width: 1200,
    height: 580,
    html: `
      <svg viewBox="0 0 1200 580" width="1200" height="580" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="xmbg" cx="50%" cy="42%" r="65%"><stop offset="0%" stop-color="#1f4d3a"/><stop offset="60%" stop-color="#143326"/><stop offset="100%" stop-color="#0b1f17"/></radialGradient>
          <linearGradient id="xmGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="50%" stop-color="#d4af37"/><stop offset="100%" stop-color="#9a7b4f"/></linearGradient>
          <filter id="s30"><feDropShadow dx="0" dy="22" stdDeviation="20" flood-color="#04100b" flood-opacity="0.6"/></filter>
        </defs>
        <rect width="1200" height="580" fill="url(#xmbg)"/>
        <!-- Warm golden fairy-light bokeh -->
        <circle cx="170" cy="110" r="32" fill="#fde68a" opacity="0.22"/><circle cx="1025" cy="95" r="44" fill="#fde68a" opacity="0.18"/>
        <circle cx="965" cy="485" r="36" fill="#fde68a" opacity="0.16"/><circle cx="240" cy="485" r="28" fill="#fde68a" opacity="0.18"/>
        <!-- Gold baubles -->
        <circle cx="215" cy="245" r="56" fill="url(#xmGold)" filter="url(#s30)"/>
        <circle cx="990" cy="315" r="64" fill="#991b1b" stroke="#d4af37" stroke-width="3" filter="url(#s30)"/>
        <!-- Hero Ivory Gift Box with Crimson Velvet Ribbon -->
        <g filter="url(#s30)">
          <rect x="405" y="156" width="390" height="318" rx="10" fill="#faf6f0"/>
          <rect x="392" y="138" width="416" height="58" rx="8" fill="#f3ece0" stroke="#e5dccb" stroke-width="2"/>
          <!-- Crimson silk ribbon -->
          <rect x="572" y="138" width="56" height="336" fill="#991b1b"/>
          <rect x="405" y="292" width="390" height="48" fill="#991b1b"/>
          <!-- Bow loops -->
          <ellipse cx="556" cy="126" rx="52" ry="26" transform="rotate(-18 556 126)" fill="#b91c1c"/>
          <ellipse cx="644" cy="126" rx="52" ry="26" transform="rotate(18 644 126)" fill="#b91c1c"/>
          <circle cx="600" cy="134" r="22" fill="#7f1d1d"/>
          <!-- Gold wax seal -->
          <circle cx="600" cy="316" r="28" fill="url(#xmGold)"/>
        </g>
        <!-- Companion small dark-emerald gift -->
        <g filter="url(#s30)" transform="rotate(-8 275 415)">
          <rect x="195" y="346" width="160" height="140" rx="8" fill="#0f261c" stroke="#d4af37" stroke-width="2"/>
          <rect x="262" y="346" width="26" height="140" fill="url(#xmGold)"/>
        </g>
      </svg>
    `,
  },

  // 31. news-weekly-lead (16:9, 1200x600) — Scandinavian glass creative studio interior
  {
    file: 'news-weekly-lead.jpg',
    width: 1200,
    height: 600,
    html: `
      <svg viewBox="0 0 1200 600" width="1200" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="nwbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#dbeafe"/></linearGradient>
        </defs>
        <rect width="1200" height="600" fill="url(#nwbg)"/>
        <!-- Architectural glass skylight mullions -->
        <polygon points="0,0 1200,0 1200,360 0,360" fill="#e2e8f0"/>
        <rect x="85" y="45" width="315" height="290" fill="#f8fafc"/>
        <rect x="442" y="45" width="315" height="290" fill="#eff6ff"/>
        <rect x="800" y="45" width="315" height="290" fill="#f8fafc"/>
        <!-- Diagonal warm sunlight floor beams -->
        <polygon points="85,335 400,335 580,600 180,600" fill="#ffffff" opacity="0.55"/>
        <polygon points="442,335 757,335 960,600 580,600" fill="#ffffff" opacity="0.45"/>
        <!-- Oak studio worktable -->
        <rect x="200" y="388" width="800" height="28" rx="6" fill="#d4a373"/>
        <rect x="246" y="416" width="18" height="150" fill="#1e293b"/>
        <rect x="936" y="416" width="18" height="150" fill="#1e293b"/>
        <!-- Minimal studio monitors & desk lamps -->
        <rect x="330" y="294" width="150" height="84" rx="8" fill="#0f172a"/>
        <rect x="394" y="378" width="22" height="12" fill="#475569"/>
        <rect x="655" y="294" width="150" height="84" rx="8" fill="#0f172a"/>
        <rect x="719" y="378" width="22" height="12" fill="#475569"/>
        <circle cx="575" cy="245" r="28" fill="#2563eb"/>
        <line x1="575" y1="0" x2="575" y2="217" stroke="#0f172a" stroke-width="4"/>
      </svg>
    `,
  },

  // 32. news-weekly-1 (3:2, 600x400) — Designer sketchbook, fountain pen & ruler
  {
    file: 'news-weekly-1.jpg',
    width: 600,
    height: 400,
    html: `
      <svg viewBox="0 0 600 400" width="600" height="400" xmlns="http://www.w3.org/2000/svg">
        <defs><filter id="s32"><feDropShadow dx="8" dy="14" stdDeviation="12" flood-color="#0f172a" flood-opacity="0.16"/></filter></defs>
        <rect width="600" height="400" fill="#f1f5f9"/>
        <g filter="url(#s32)" transform="rotate(-4 280 205)">
          <rect x="88" y="64" width="335" height="274" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
          <g stroke="#e2e8f0" stroke-width="1">
            ${[1, 2, 3, 4, 5, 6].map((i) => `<line x1="112" y1="${88 + i * 34}" x2="398" y2="${88 + i * 34}"/>`).join('')}
          </g>
          <!-- Wireframe sketch -->
          <rect x="132" y="106" width="145" height="94" rx="6" fill="none" stroke="#2563eb" stroke-width="3"/>
          <circle cx="332" cy="153" r="42" fill="none" stroke="#0f172a" stroke-width="3" stroke-dasharray="6 4"/>
          <line x1="132" y1="238" x2="372" y2="238" stroke="#0f172a" stroke-width="4"/>
          <line x1="132" y1="262" x2="294" y2="262" stroke="#64748b" stroke-width="3"/>
        </g>
        <!-- Aluminum ruler -->
        <rect x="466" y="48" width="54" height="304" rx="4" fill="#cbd5e1" stroke="#94a3b8" filter="url(#s32)"/>
        ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `<line x1="466" y1="${74 + i * 25}" x2="${i % 2 === 0 ? 492 : 482}" y2="${74 + i * 25}" stroke="#475569" stroke-width="2"/>`).join('')}
      </svg>
    `,
  },

  // 33. news-weekly-2 (3:2, 600x400) — Espresso cup & minimalist metrics smartphone
  {
    file: 'news-weekly-2.jpg',
    width: 600,
    height: 400,
    html: `
      <svg viewBox="0 0 600 400" width="600" height="400" xmlns="http://www.w3.org/2000/svg">
        <defs><filter id="s33"><feDropShadow dx="10" dy="16" stdDeviation="12" flood-color="#0f172a" flood-opacity="0.18"/></filter></defs>
        <rect width="600" height="400" fill="#e2e8f0"/>
        <!-- Sleek smartphone -->
        <g filter="url(#s33)" transform="rotate(-6 225 205)">
          <rect x="128" y="46" width="194" height="316" rx="28" fill="#0f172a"/>
          <rect x="142" y="64" width="166" height="280" rx="18" fill="#ffffff"/>
          <rect x="160" y="96" width="84" height="10" rx="5" fill="#0f172a"/>
          <rect x="160" y="128" width="24" height="122" rx="6" fill="#bfdbfe"/>
          <rect x="196" y="156" width="24" height="94" rx="6" fill="#93c5fd"/>
          <rect x="232" y="114" width="24" height="136" rx="6" fill="#2563eb"/>
          <rect x="268" y="138" width="24" height="112" rx="6" fill="#0f172a"/>
          <rect x="160" y="274" width="130" height="44" rx="8" fill="#eff6ff"/>
        </g>
        <!-- Espresso cup -->
        <g filter="url(#s33)">
          <circle cx="445" cy="232" r="76" fill="#ffffff"/>
          <circle cx="445" cy="232" r="52" fill="#3f2305"/>
          <circle cx="445" cy="232" r="38" fill="#7c4a2d" opacity="0.5"/>
          <rect x="514" y="222" width="28" height="18" rx="9" fill="#ffffff"/>
        </g>
      </svg>
    `,
  },

  // 34. news-editorial-hero (16:9, 1200x580) — Golden-hour Lisbon travertine courtyard
  {
    file: 'news-editorial-hero.jpg',
    width: 1200,
    height: 580,
    html: `
      <svg viewBox="0 0 1200 580" width="1200" height="580" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="edSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fde68a"/><stop offset="100%" stop-color="#f5e6d3"/></linearGradient>
          <linearGradient id="edWall" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ece3d4"/><stop offset="100%" stop-color="#c9baa3"/></linearGradient>
        </defs>
        <rect width="1200" height="580" fill="url(#edSky)"/>
        <rect x="0" y="420" width="1200" height="160" fill="#d8cbb7"/>
        <!-- Colonnade travertine arches -->
        <path d="M0,0 L1200,0 L1200,440 L1080,440 L1080,260 A120,130 0 0,0 840,260 L840,440 L720,440 L720,260 A120,130 0 0,0 480,260 L480,440 L360,440 L360,260 A120,130 0 0,0 120,260 L120,440 L0,440 Z" fill="url(#edWall)"/>
        <!-- Dramatic architectural sunlight shadow -->
        <polygon points="120,440 360,440 160,580 0,580" fill="#fffbeb" opacity="0.45"/>
        <polygon points="480,440 720,440 520,580 300,580" fill="#fffbeb" opacity="0.45"/>
        <polygon points="840,440 1080,440 880,580 660,580" fill="#fffbeb" opacity="0.45"/>
        <!-- Solitary terracotta planter & olive tree -->
        <path d="M552,390 L648,390 L634,476 L566,476 Z" fill="#9f1239" opacity="0.72"/>
        <path d="M600,390 L600,265" stroke="#57534e" stroke-width="8" stroke-linecap="round"/>
        <circle cx="600" cy="236" r="68" fill="#6b775c" opacity="0.9"/>
        <circle cx="566" cy="252" r="46" fill="#556147" opacity="0.82"/>
        <circle cx="634" cy="248" r="44" fill="#7d8a6c" opacity="0.82"/>
      </svg>
    `,
  },

  // 35. news-editorial-side (4:3, 800x600) — Stacked linen-bound art monographs
  {
    file: 'news-editorial-side.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs><filter id="s35"><feDropShadow dx="14" dy="18" stdDeviation="14" flood-color="#1c1917" flood-opacity="0.22"/></filter></defs>
        <rect width="800" height="600" fill="#f3efe6"/>
        <rect x="0" y="458" width="800" height="142" fill="#e5dfd3"/>
        <g filter="url(#s35)">
          <rect x="135" y="388" width="530" height="72" rx="4" fill="#1c1917"/>
          <rect x="155" y="402" width="490" height="44" fill="#292524"/>
          <rect x="165" y="314" width="470" height="74" rx="4" fill="#9f1239"/>
          <rect x="188" y="330" width="424" height="42" fill="#881337"/>
          <rect x="198" y="242" width="404" height="72" rx="4" fill="#d6cfc2"/>
          <rect x="218" y="256" width="364" height="44" fill="#ebe5da"/>
          <rect x="236" y="176" width="328" height="66" rx="4" fill="#44403c"/>
          <text x="400" y="216" text-anchor="middle" fill="#faf8f5" font-family="Georgia,serif" font-size="18" letter-spacing="5">MONOGRAPH IV</text>
        </g>
      </svg>
    `,
  },

  // 36. news-company-team (16:9, 1200x580) — Modern editorial product team studio collaboration
  {
    file: 'news-company-team.jpg',
    width: 1200,
    height: 580,
    html: `
      <svg viewBox="0 0 1200 580" width="1200" height="580" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="tmBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#e0e7ff"/></linearGradient>
          <filter id="s36"><feDropShadow dx="0" dy="16" stdDeviation="16" flood-color="#1e293b" flood-opacity="0.14"/></filter>
        </defs>
        <rect width="1200" height="580" fill="url(#tmBg)"/>
        <!-- Studio glass wall & roadmap board -->
        <rect x="210" y="46" width="780" height="256" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" filter="url(#s36)"/>
        <rect x="252" y="84" width="185" height="178" rx="10" fill="#eef2ff"/>
        <rect x="468" y="84" width="185" height="178" rx="10" fill="#f1f5f9"/>
        <rect x="684" y="84" width="264" height="178" rx="10" fill="#1e293b"/>
        <!-- Growth bar curve on dark screen -->
        <polyline points="716,226 768,196 822,204 878,144 922,118" fill="none" stroke="#818cf8" stroke-width="5" stroke-linecap="round"/>
        <circle cx="922" cy="118" r="8" fill="#34d399"/>
        <!-- Stylized editorial team figures around studio oak table -->
        <g>
          <!-- Person 1 -->
          <circle cx="320" cy="340" r="38" fill="#e2b49a"/>
          <path d="M282,334 C282,292 358,292 358,334 Z" fill="#1e293b"/>
          <path d="M248,476 C248,402 392,402 392,476 Z" fill="#3730a3"/>
          <!-- Person 2 -->
          <circle cx="600" cy="328" r="40" fill="#8d5524"/>
          <path d="M558,320 C562,276 638,276 642,320 Z" fill="#0f172a"/>
          <path d="M520,476 C520,398 680,398 680,476 Z" fill="#0f766e"/>
          <!-- Person 3 -->
          <circle cx="880" cy="340" r="38" fill="#f1c27d"/>
          <path d="M842,336 C842,292 918,292 918,336 Z" fill="#7c2d12"/>
          <path d="M808,476 C808,402 952,402 952,476 Z" fill="#4f46e5"/>
        </g>
        <!-- Conference oak table + laptops -->
        <rect x="130" y="458" width="940" height="122" rx="14" fill="#d9b38c"/>
        <rect x="278" y="424" width="120" height="36" rx="6" fill="#cbd5e1"/>
        <rect x="546" y="418" width="132" height="40" rx="6" fill="#e2e8f0"/>
        <rect x="812" y="424" width="120" height="36" rx="6" fill="#cbd5e1"/>
      </svg>
    `,
  },

  // 37. news-digest-1 (1:1, 600x600) — 3D geometric emerald & graphite data bars
  {
    file: 'news-digest-1.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs><filter id="s37"><feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#059669" flood-opacity="0.24"/></filter></defs>
        <rect width="600" height="600" fill="#f8fafc"/>
        <g filter="url(#s37)">
          <rect x="92" y="320" width="84" height="186" rx="14" fill="#1f2937"/>
          <rect x="202" y="252" width="84" height="254" rx="14" fill="#374151"/>
          <rect x="312" y="182" width="84" height="324" rx="14" fill="#059669"/>
          <rect x="422" y="96" width="84" height="410" rx="14" fill="#10b981"/>
        </g>
        <polyline points="134,290 244,224 354,152 464,72" fill="none" stroke="#111827" stroke-width="5" stroke-linecap="round"/>
        <circle cx="464" cy="72" r="12" fill="#10b981" stroke="#111827" stroke-width="4"/>
      </svg>
    `,
  },

  // 38. news-digest-2 (1:1, 600x600) — Luminous emerald & teal fiber-optic data ribbons
  {
    file: 'news-digest-2.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="d38" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="#064e3b"/><stop offset="100%" stop-color="#111827"/></radialGradient>
        </defs>
        <rect width="600" height="600" fill="url(#d38)"/>
        <g fill="none" stroke-linecap="round">
          <path d="M-20,380 C140,180 280,460 440,220 C510,115 570,150 630,120" stroke="#10b981" stroke-width="10" opacity="0.9"/>
          <path d="M-20,420 C160,220 300,500 460,260 C530,155 580,190 630,160" stroke="#34d399" stroke-width="6" opacity="0.6"/>
          <path d="M-20,340 C120,140 260,420 420,180 C490,75 550,110 630,80" stroke="#2dd4bf" stroke-width="4" opacity="0.45"/>
        </g>
        <circle cx="242" cy="316" r="14" fill="#34d399"/>
        <circle cx="440" cy="220" r="18" fill="#10b981" stroke="#ffffff" stroke-width="4"/>
      </svg>
    `,
  },

  // 39. news-monthly-cover (16:9, 1200x580) — Sunlit botanical conservatory with blush armchair
  {
    file: 'news-monthly-cover.jpg',
    width: 1200,
    height: 580,
    html: `
      <svg viewBox="0 0 1200 580" width="1200" height="580" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="mc39" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fdf2f8"/><stop offset="55%" stop-color="#fce7f3"/><stop offset="100%" stop-color="#f5e6e8"/></linearGradient>
        </defs>
        <rect width="1200" height="580" fill="url(#mc39)"/>
        <!-- Greenhouse arched windows -->
        <g fill="#ffffff" stroke="#fbcfe8" stroke-width="6">
          <path d="M120,440 L120,190 A140,140 0 0,1 400,190 L400,440 Z"/>
          <path d="M460,440 L460,190 A140,140 0 0,1 740,190 L740,440 Z"/>
          <path d="M800,440 L800,190 A140,140 0 0,1 1080,190 L1080,440 Z"/>
        </g>
        <rect x="0" y="438" width="1200" height="142" fill="#e7d7d4"/>
        <!-- Lush indoor botanical foliage -->
        <g fill="#15803d" opacity="0.88">
          <ellipse cx="265" cy="260" rx="52" ry="96" transform="rotate(-24 265 260)"/>
          <ellipse cx="322" cy="282" rx="48" ry="86" transform="rotate(20 322 282)"/>
          <ellipse cx="900" cy="255" rx="56" ry="100" transform="rotate(-18 900 255)"/>
          <ellipse cx="964" cy="278" rx="46" ry="88" transform="rotate(26 964 278)"/>
        </g>
        <!-- Terracotta planters -->
        <path d="M242,356 L346,356 L328,468 L260,468 Z" fill="#c2410c"/>
        <path d="M874,356 L978,356 L960,468 L892,468 Z" fill="#c2410c"/>
        <!-- Berry-blush modern reading armchair center -->
        <g>
          <rect x="492" y="294" width="216" height="144" rx="46" fill="#9d174d"/>
          <rect x="526" y="366" width="148" height="72" rx="22" fill="#be185d"/>
          <rect x="512" y="438" width="16" height="46" rx="6" fill="#7c2d12"/>
          <rect x="672" y="438" width="16" height="46" rx="6" fill="#7c2d12"/>
        </g>
      </svg>
    `,
  },

  // 40. news-monthly-1 (4:3, 800x600) — Matcha ceramic bowl & bamboo whisk
  {
    file: 'news-monthly-1.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs><filter id="s40"><feDropShadow dx="10" dy="16" stdDeviation="14" flood-color="#1c1917" flood-opacity="0.18"/></filter></defs>
        <rect width="800" height="600" fill="#f5f1eb"/>
        <g filter="url(#s40)">
          <circle cx="348" cy="316" r="158" fill="#292524"/>
          <circle cx="348" cy="316" r="134" fill="#65a30d"/>
          <circle cx="348" cy="316" r="98" fill="#84cc16" opacity="0.6"/>
          <circle cx="326" cy="292" r="24" fill="#bef264" opacity="0.5"/>
        </g>
        <!-- Bamboo whisk -->
        <g filter="url(#s40)" transform="rotate(24 590 290)">
          <rect x="562" y="138" width="52" height="118" rx="18" fill="#d4a373"/>
          <path d="M562,256 L614,256 L640,420 L536,420 Z" fill="#e9c46a"/>
          ${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="${566 + i * 9}" y1="256" x2="${546 + i * 17}" y2="418" stroke="#b08968" stroke-width="3"/>`).join('')}
        </g>
      </svg>
    `,
  },

  // 41. news-monthly-2 (4:3, 800x600) — Misty coastal autumn cliffside trail
  {
    file: 'news-monthly-2.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="tr41" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fde68a"/><stop offset="50%" stop-color="#fed7aa"/><stop offset="100%" stop-color="#f5d0fe"/></linearGradient>
        </defs>
        <rect width="800" height="600" fill="url(#tr41)"/>
        <circle cx="595" cy="148" r="52" fill="#fffbeb"/>
        <!-- Misty ocean & layered autumn coastal cliffs -->
        <rect x="0" y="310" width="800" height="290" fill="#94a3b8"/>
        <path d="M0,330 Q180,220 390,310 T800,290 L800,600 L0,600 Z" fill="#9d174d" opacity="0.5"/>
        <path d="M0,375 Q240,260 510,395 L800,360 L800,600 L0,600 Z" fill="#57534e"/>
        <path d="M0,445 Q290,340 620,490 L800,455 L800,600 L0,600 Z" fill="#7c2d12"/>
        <!-- Winding golden dirt path -->
        <path d="M180,600 Q290,495 365,432 Q415,392 460,382" fill="none" stroke="#fde68a" stroke-width="26" stroke-linecap="round"/>
      </svg>
    `,
  },

  // 42. news-monthly-3 (4:3, 800x600) — Pottery studio wooden shelves with ceramic vessels
  {
    file: 'news-monthly-3.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <rect width="800" height="600" fill="#faf5f5"/>
        <!-- Wooden studio shelves -->
        <rect x="75" y="254" width="650" height="20" rx="4" fill="#b08968"/>
        <rect x="75" y="476" width="650" height="20" rx="4" fill="#b08968"/>
        <!-- Top row handcrafted vessels -->
        <path d="M145,146 L205,146 L220,254 L130,254 Z" fill="#d6cfc2"/>
        <ellipse cx="340" cy="212" rx="64" ry="42" fill="#9d174d" opacity="0.82"/>
        <rect x="468" y="128" width="76" height="126" rx="18" fill="#e5d5c5"/>
        <path d="M600,176 L678,176 L660,254 L618,254 Z" fill="#57534e"/>
        <!-- Bottom row handcrafted vessels -->
        <ellipse cx="215" cy="422" rx="76" ry="54" fill="#d4a373"/>
        <rect x="358" y="346" width="94" height="130" rx="22" fill="#e2d9cd"/>
        <path d="M522,380 L664,380 L642,476 L544,476 Z" fill="#be185d" opacity="0.72"/>
      </svg>
    `,
  },
]
