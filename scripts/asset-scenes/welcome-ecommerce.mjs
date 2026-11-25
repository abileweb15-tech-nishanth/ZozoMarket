// Studio-rendered bespoke raster assets: Welcome (1-5) & E-commerce (6-10)

export const welcomeEcommerceScenes = [
  // 1. welcome-modern-hero (4:3, 800x600) — Bright sunlit Scandinavian desk
  {
    file: 'welcome-modern-hero.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="wall" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f8fafc"/><stop offset="60%" stop-color="#eef2f6"/><stop offset="100%" stop-color="#e2e8f0"/>
          </linearGradient>
          <linearGradient id="oak" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#e6cba8"/><stop offset="55%" stop-color="#d7b48a"/><stop offset="100%" stop-color="#c39a6b"/>
          </linearGradient>
          <linearGradient id="sun" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.72"/><stop offset="100%" stop-color="#fff7ed" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="mug" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#ffffff"/><stop offset="65%" stop-color="#f1f5f9"/><stop offset="100%" stop-color="#cbd5e1"/>
          </linearGradient>
          <filter id="sh" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="12" dy="18" stdDeviation="14" flood-color="#0f172a" flood-opacity="0.14"/>
          </filter>
        </defs>
        <rect width="800" height="600" fill="url(#wall)"/>
        <!-- Window sunbeams -->
        <polygon points="0,0 380,0 620,420 140,420" fill="url(#sun)"/>
        <polygon points="440,0 680,0 800,260 800,420 670,420" fill="url(#sun)" opacity="0.5"/>
        <!-- Framed minimalist art on wall -->
        <g filter="url(#sh)">
          <rect x="480" y="62" width="210" height="260" rx="4" fill="#ffffff" stroke="#d6b48a" stroke-width="10"/>
          <rect x="502" y="84" width="166" height="216" fill="#f8fafc"/>
          <circle cx="585" cy="176" r="56" fill="#2563eb" opacity="0.88"/>
          <path d="M525,248 Q585,180 645,248 Z" fill="#0f172a" opacity="0.82"/>
        </g>
        <!-- Scandinavian oak tabletop -->
        <rect x="0" y="380" width="800" height="220" fill="url(#oak)"/>
        <line x1="0" y1="380" x2="800" y2="380" stroke="#f5e6d3" stroke-width="3"/>
        <!-- Linen notebook -->
        <g filter="url(#sh)" transform="rotate(-7 290 480)">
          <rect x="120" y="395" width="330" height="175" rx="10" fill="#1e3a8a"/>
          <rect x="132" y="405" width="308" height="155" rx="6" fill="#ffffff"/>
          <line x1="286" y1="405" x2="286" y2="560" stroke="#e2e8f0" stroke-width="2"/>
          <rect x="154" y="432" width="96" height="8" rx="4" fill="#2563eb" opacity="0.7"/>
          <rect x="154" y="454" width="110" height="5" rx="2.5" fill="#cbd5e1"/>
          <rect x="154" y="468" width="92" height="5" rx="2.5" fill="#cbd5e1"/>
          <rect x="154" y="482" width="104" height="5" rx="2.5" fill="#cbd5e1"/>
          <rect x="308" y="432" width="106" height="54" rx="6" fill="#eff6ff" stroke="#bfdbfe"/>
          <circle cx="336" cy="459" r="14" fill="#3b82f6"/>
          <rect x="360" y="450" width="42" height="6" rx="3" fill="#93c5fd"/>
          <rect x="360" y="463" width="30" height="5" rx="2.5" fill="#bfdbfe"/>
        </g>
        <!-- Brass pen -->
        <g transform="rotate(14 430 495)" filter="url(#sh)">
          <rect x="340" y="490" width="195" height="11" rx="5.5" fill="#1e293b"/>
          <rect x="340" y="490" width="54" height="11" rx="5.5" fill="#d4af37"/>
          <polygon points="535,490 554,495.5 535,501" fill="#d4af37"/>
        </g>
        <!-- Ceramic coffee mug -->
        <g filter="url(#sh)">
          <ellipse cx="615" cy="482" rx="68" ry="18" fill="#cbd5e1" opacity="0.5"/>
          <path d="M664,392 C698,392 698,452 664,452" fill="none" stroke="#e2e8f0" stroke-width="14" stroke-linecap="round"/>
          <path d="M562,368 L668,368 L660,468 C658,484 572,484 570,468 Z" fill="url(#mug)"/>
          <ellipse cx="615" cy="368" rx="53" ry="13" fill="#e2e8f0"/>
          <ellipse cx="615" cy="369" rx="45" ry="10" fill="#5c3a21"/>
          <ellipse cx="615" cy="369" rx="22" ry="5" fill="#b08968" opacity="0.6"/>
        </g>
        <!-- Soft eucalyptus stem -->
        <g opacity="0.88">
          <path d="M90,382 Q130,270 190,185" fill="none" stroke="#64748b" stroke-width="3"/>
          <ellipse cx="122" cy="312" rx="22" ry="12" transform="rotate(-35 122 312)" fill="#94a3b8"/>
          <ellipse cx="152" cy="264" rx="24" ry="13" transform="rotate(20 152 264)" fill="#64748b"/>
          <ellipse cx="158" cy="218" rx="20" ry="11" transform="rotate(-40 158 218)" fill="#94a3b8"/>
          <ellipse cx="192" cy="182" rx="18" ry="10" transform="rotate(15 192 182)" fill="#64748b"/>
        </g>
      </svg>
    `,
  },

  // 2. welcome-luxury-hero (16:9, 1200x640) — Kinfolk travertine arch & ceramic vessel
  {
    file: 'welcome-luxury-hero.jpg',
    width: 1200,
    height: 640,
    html: `
      <svg viewBox="0 0 1200 640" width="1200" height="640" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="plaster" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f5efe6"/><stop offset="55%" stop-color="#e8dfd1"/><stop offset="100%" stop-color="#d8ccb8"/>
          </linearGradient>
          <linearGradient id="arch" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#cabba6"/><stop offset="100%" stop-color="#e5dac8"/>
          </linearGradient>
          <linearGradient id="plinth" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#e6dccd"/><stop offset="65%" stop-color="#d7c9b6"/><stop offset="100%" stop-color="#c3b39d"/>
          </linearGradient>
          <linearGradient id="vase" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#f7f2ea"/><stop offset="55%" stop-color="#ddd1bf"/><stop offset="100%" stop-color="#b5a48e"/>
          </linearGradient>
          <filter id="s2"><feDropShadow dx="24" dy="20" stdDeviation="20" flood-color="#3c2f21" flood-opacity="0.16"/></filter>
        </defs>
        <rect width="1200" height="640" fill="url(#plaster)"/>
        <!-- Architectural recessed arch -->
        <path d="M350,640 L350,255 A250,210 0 0,1 850,255 L850,640 Z" fill="url(#arch)"/>
        <!-- Dramatic angled sunlight shadow -->
        <polygon points="0,0 520,0 920,640 0,640" fill="#ffffff" opacity="0.22"/>
        <polygon points="720,0 1200,0 1200,640 1020,640" fill="#5c4b37" opacity="0.1"/>
        <!-- Travertine console table -->
        <rect x="220" y="480" width="760" height="160" fill="url(#plinth)"/>
        <rect x="220" y="480" width="760" height="12" fill="#f3ece1"/>
        <!-- Sculptural olive branch -->
        <g stroke="#595043" fill="none">
          <path d="M600,320 C585,220 535,145 470,98" stroke-width="4" stroke-linecap="round"/>
          <path d="M585,240 C635,180 695,142 758,118" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M552,185 C530,150 518,120 518,86" stroke-width="2.5" stroke-linecap="round"/>
        </g>
        <g fill="#73795e">
          <ellipse cx="478" cy="105" rx="22" ry="7" transform="rotate(-32 478 105)"/>
          <ellipse cx="510" cy="135" rx="24" ry="7" transform="rotate(24 510 135)"/>
          <ellipse cx="545" cy="175" rx="22" ry="7" transform="rotate(-22 545 175)"/>
          <ellipse cx="642" cy="178" rx="24" ry="7" transform="rotate(-18 642 178)"/>
          <ellipse cx="695" cy="145" rx="26" ry="7" transform="rotate(-28 695 145)"/>
          <ellipse cx="745" cy="124" rx="20" ry="6" transform="rotate(-12 745 124)"/>
          <ellipse cx="662" cy="196" rx="20" ry="6" transform="rotate(25 662 196)"/>
        </g>
        <!-- Hand-thrown ceramic vessel -->
        <g filter="url(#s2)">
          <path d="M558,286 L642,286 L636,332 C698,358 708,448 666,482 L534,482 C492,448 502,358 564,332 Z" fill="url(#vase)"/>
          <ellipse cx="600" cy="286" rx="42" ry="9" fill="#b7a690"/>
          <ellipse cx="600" cy="286" rx="33" ry="6" fill="#7c6c58"/>
        </g>
        <!-- Companion brass candle holder & stone bowl -->
        <g filter="url(#s2)">
          <rect x="756" y="424" width="64" height="58" rx="6" fill="#2c241d"/>
          <rect x="756" y="424" width="64" height="8" rx="3" fill="#9a7b4f"/>
          <path d="M350,458 Q420,458 468,458 C462,478 442,482 409,482 C376,482 356,478 350,458 Z" fill="#c9baa5"/>
        </g>
      </svg>
    `,
  },

  // 3. welcome-luxury-craft (4:3, 800x600) — Artisanal speckled stoneware on linen
  {
    file: 'welcome-luxury-craft.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="lin" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f2ece2"/><stop offset="100%" stop-color="#ded4c5"/>
          </linearGradient>
          <linearGradient id="clay1" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#ebe3d5"/><stop offset="60%" stop-color="#cfc1ad"/><stop offset="100%" stop-color="#a89780"/>
          </linearGradient>
          <linearGradient id="clay2" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#6b5b4d"/><stop offset="60%" stop-color="#4e4036"/><stop offset="100%" stop-color="#332922"/>
          </linearGradient>
          <filter id="s3"><feDropShadow dx="18" dy="22" stdDeviation="16" flood-color="#2c2218" flood-opacity="0.2"/></filter>
        </defs>
        <rect width="800" height="600" fill="url(#lin)"/>
        <!-- Draped linen folds -->
        <path d="M0,360 Q220,310 420,368 T800,340 L800,600 L0,600 Z" fill="#e6ddd0"/>
        <path d="M0,430 Q260,390 500,445 T800,420 L800,600 L0,600 Z" fill="#d9cebe" opacity="0.7"/>
        <!-- Tall stoneware carafe -->
        <g filter="url(#s3)">
          <path d="M235,148 L305,148 L298,215 C362,250 375,375 342,438 L198,438 C165,375 178,250 242,215 Z" fill="url(#clay1)"/>
          <ellipse cx="270" cy="148" rx="35" ry="9" fill="#9a8872"/>
          <path d="M324,250 C384,250 388,358 342,368" fill="none" stroke="#c3b49f" stroke-width="18" stroke-linecap="round"/>
        </g>
        <!-- Matte espresso bowl -->
        <g filter="url(#s3)">
          <path d="M402,350 L648,350 C635,442 586,472 525,472 C464,472 415,442 402,350 Z" fill="url(#clay2)"/>
          <ellipse cx="525" cy="350" rx="123" ry="22" fill="#827060"/>
          <ellipse cx="525" cy="352" rx="112" ry="17" fill="#3a2e26"/>
        </g>
        <!-- Small tea cup -->
        <g filter="url(#s3)">
          <path d="M298,402 L408,402 L398,488 C394,502 312,502 308,488 Z" fill="url(#clay1)"/>
          <ellipse cx="353" cy="402" rx="55" ry="12" fill="#b3a18b"/>
        </g>
      </svg>
    `,
  },

  // 4. welcome-sub-guide1 (3:2, 600x400) — Cappuccino & print magazine flatlay
  {
    file: 'welcome-sub-guide1.jpg',
    width: 600,
    height: 400,
    html: `
      <svg viewBox="0 0 600 400" width="600" height="400" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="wal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#8b5a3c"/><stop offset="50%" stop-color="#6f4329"/><stop offset="100%" stop-color="#52301d"/>
          </linearGradient>
          <filter id="s4"><feDropShadow dx="10" dy="14" stdDeviation="12" flood-color="#1c0f08" flood-opacity="0.34"/></filter>
        </defs>
        <rect width="600" height="400" fill="url(#wal)"/>
        <polygon points="0,0 320,0 500,400 0,400" fill="#fff7ed" opacity="0.1"/>
        <!-- Open magazine spread -->
        <g filter="url(#s4)" transform="rotate(-5 260 215)">
          <rect x="44" y="68" width="350" height="270" rx="4" fill="#faf6f0"/>
          <line x1="219" y1="68" x2="219" y2="338" stroke="#e5ddd0" stroke-width="3"/>
          <rect x="68" y="96" width="128" height="145" rx="3" fill="#c2410c" opacity="0.88"/>
          <circle cx="132" cy="168" r="38" fill="#fed7aa" opacity="0.75"/>
          <rect x="68" y="258" width="110" height="8" rx="3" fill="#292524"/>
          <rect x="68" y="274" width="124" height="5" rx="2" fill="#a8a29e"/>
          <rect x="68" y="286" width="102" height="5" rx="2" fill="#a8a29e"/>
          <rect x="242" y="96" width="128" height="10" rx="3" fill="#292524"/>
          <rect x="242" y="116" width="126" height="5" rx="2" fill="#a8a29e"/>
          <rect x="242" y="128" width="118" height="5" rx="2" fill="#a8a29e"/>
          <rect x="242" y="140" width="122" height="5" rx="2" fill="#a8a29e"/>
          <rect x="242" y="164" width="128" height="135" rx="3" fill="#f3e8dd"/>
          <path d="M242,299 L292,226 L332,262 L370,214 L370,299 Z" fill="#d97706" opacity="0.5"/>
        </g>
        <!-- Terracotta coaster + Cappuccino top-down -->
        <g filter="url(#s4)">
          <circle cx="480" cy="215" r="88" fill="#c2410c"/>
          <circle cx="480" cy="215" r="76" fill="#faf6f0"/>
          <circle cx="480" cy="215" r="62" fill="#854d27"/>
          <path d="M480,174 C498,194 504,218 480,248 C456,218 462,194 480,174 Z" fill="#fef3c7" opacity="0.9"/>
          <path d="M480,188 C490,202 492,216 480,236 C468,216 470,202 480,188 Z" fill="#a16236" opacity="0.5"/>
          <rect x="548" y="205" width="32" height="18" rx="9" fill="#faf6f0"/>
        </g>
      </svg>
    `,
  },

  // 5. welcome-sub-guide2 (3:2, 600x400) — Headphones & leather journal in golden light
  {
    file: 'welcome-sub-guide2.jpg',
    width: 600,
    height: 400,
    html: `
      <svg viewBox="0 0 600 400" width="600" height="400" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg5" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fff7ed"/><stop offset="55%" stop-color="#fed7aa"/><stop offset="100%" stop-color="#fdba74"/>
          </linearGradient>
          <filter id="s5"><feDropShadow dx="10" dy="16" stdDeviation="12" flood-color="#7c2d12" flood-opacity="0.22"/></filter>
        </defs>
        <rect width="600" height="400" fill="url(#bg5)"/>
        <!-- Leather journal -->
        <g filter="url(#s5)" transform="rotate(8 210 215)">
          <rect x="82" y="76" width="215" height="275" rx="12" fill="#7c2d12"/>
          <rect x="102" y="76" width="8" height="275" fill="#9a3412"/>
          <rect x="266" y="76" width="8" height="275" fill="#431407" opacity="0.5"/>
          <rect x="134" y="138" width="112" height="44" rx="4" fill="#9a3412" stroke="#fdba74" stroke-opacity="0.4"/>
        </g>
        <!-- Minimalist sand headphones -->
        <g filter="url(#s5)" transform="translate(320 65)">
          <path d="M40,145 A100,108 0 0,1 240,145" fill="none" stroke="#e7e0d6" stroke-width="24" stroke-linecap="round"/>
          <path d="M48,145 A92,100 0 0,1 232,145" fill="none" stroke="#b5a695" stroke-width="6"/>
          <rect x="18" y="136" width="48" height="106" rx="24" fill="#d6cbbe" stroke="#faf6f0" stroke-width="3"/>
          <rect x="214" y="136" width="48" height="106" rx="24" fill="#d6cbbe" stroke="#faf6f0" stroke-width="3"/>
          <rect x="52" y="148" width="18" height="82" rx="9" fill="#57534e"/>
          <rect x="210" y="148" width="18" height="82" rx="9" fill="#57534e"/>
        </g>
      </svg>
    `,
  },

  // 6. welcome-onboarding-hero (16:9, 1200x540) — Clean teal fintech laptop desk setup
  {
    file: 'welcome-onboarding-hero.jpg',
    width: 1200,
    height: 540,
    html: `
      <svg viewBox="0 0 1200 540" width="1200" height="540" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg6" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#f0fdfa"/><stop offset="55%" stop-color="#ccfbf1"/><stop offset="100%" stop-color="#99f6e4"/>
          </linearGradient>
          <filter id="s6"><feDropShadow dx="0" dy="22" stdDeviation="20" flood-color="#0f3d3e" flood-opacity="0.18"/></filter>
        </defs>
        <rect width="1200" height="540" fill="url(#bg6)"/>
        <circle cx="1020" cy="95" r="190" fill="#14b8a6" opacity="0.16"/>
        <circle cx="150" cy="460" r="170" fill="#0f766e" opacity="0.1"/>
        <!-- Sleek silver laptop -->
        <g filter="url(#s6)">
          <rect x="285" y="72" width="560" height="352" rx="18" fill="#0f172a" stroke="#cbd5e1" stroke-width="8"/>
          <rect x="306" y="94" width="518" height="308" rx="8" fill="#ffffff"/>
          <!-- Clean onboarding checklist UI inside screen -->
          <rect x="306" y="94" width="136" height="308" rx="6" fill="#0f3d3e"/>
          <rect x="326" y="122" width="84" height="12" rx="6" fill="#5eead4"/>
          <rect x="326" y="156" width="96" height="10" rx="5" fill="#ffffff" opacity="0.28"/>
          <rect x="326" y="182" width="78" height="10" rx="5" fill="#ffffff" opacity="0.2"/>
          <rect x="326" y="208" width="90" height="10" rx="5" fill="#ffffff" opacity="0.2"/>
          <rect x="466" y="118" width="180" height="16" rx="6" fill="#0f172a"/>
          <rect x="466" y="144" width="332" height="12" rx="6" fill="#e2e8f0"/>
          <rect x="466" y="144" width="224" height="12" rx="6" fill="#0d9488"/>
          <!-- 3 step cards -->
          <rect x="466" y="178" width="332" height="56" rx="10" fill="#f0fdfa" stroke="#99f6e4"/>
          <circle cx="496" cy="206" r="14" fill="#0d9488"/>
          <path d="M490,206 L495,211 L504,200" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
          <rect x="524" y="196" width="142" height="9" rx="4" fill="#0f172a"/>
          <rect x="524" y="212" width="208" height="7" rx="3" fill="#64748b" opacity="0.5"/>
          <rect x="466" y="246" width="332" height="56" rx="10" fill="#f8fafc" stroke="#e2e8f0"/>
          <circle cx="496" cy="274" r="14" fill="#0d9488"/>
          <path d="M490,274 L495,279 L504,268" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
          <rect x="524" y="264" width="164" height="9" rx="4" fill="#0f172a"/>
          <rect x="524" y="280" width="188" height="7" rx="3" fill="#64748b" opacity="0.5"/>
          <rect x="466" y="314" width="332" height="56" rx="10" fill="#f8fafc" stroke="#e2e8f0"/>
          <circle cx="496" cy="342" r="14" fill="#e2e8f0"/>
          <rect x="524" y="332" width="136" height="9" rx="4" fill="#0f172a"/>
          <rect x="524" y="348" width="212" height="7" rx="3" fill="#64748b" opacity="0.5"/>
          <!-- Laptop base -->
          <path d="M210,424 L920,424 L950,450 C950,458 938,464 920,464 L210,464 C192,464 180,458 180,450 Z" fill="#e2e8f0"/>
          <rect x="515" y="424" width="100" height="10" rx="5" fill="#94a3b8"/>
        </g>
        <!-- Sage-teal ceramic mug -->
        <g filter="url(#s6)">
          <path d="M1035,340 C1070,340 1070,400 1035,400" fill="none" stroke="#0d9488" stroke-width="14"/>
          <rect x="935" y="312" width="102" height="126" rx="14" fill="#0f766e"/>
          <ellipse cx="986" cy="316" rx="51" ry="12" fill="#14b8a6"/>
        </g>
      </svg>
    `,
  },

  // 7. welcome-vip-card (16:9, 1200x560) — Midnight navy & champagne gold embossed metal VIP card
  {
    file: 'welcome-vip-card.jpg',
    width: 1200,
    height: 560,
    html: `
      <svg viewBox="0 0 1200 560" width="1200" height="560" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="bg7" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stop-color="#1e293b"/><stop offset="55%" stop-color="#0b1120"/><stop offset="100%" stop-color="#050810"/>
          </radialGradient>
          <linearGradient id="card7" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#172554"/><stop offset="50%" stop-color="#0b1120"/><stop offset="100%" stop-color="#111c33"/>
          </linearGradient>
          <linearGradient id="gold7" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fef08a"/><stop offset="45%" stop-color="#d4af37"/><stop offset="100%" stop-color="#9a7b4f"/>
          </linearGradient>
          <filter id="s7"><feDropShadow dx="0" dy="28" stdDeviation="28" flood-color="#000000" flood-opacity="0.72"/></filter>
        </defs>
        <rect width="1200" height="560" fill="url(#bg7)"/>
        <!-- Subtle gold radial shimmer -->
        <ellipse cx="600" cy="280" rx="440" ry="200" fill="#d4af37" opacity="0.08"/>
        <g transform="rotate(-5 600 280)" filter="url(#s7)">
          <rect x="275" y="96" width="650" height="368" rx="22" fill="url(#card7)" stroke="url(#gold7)" stroke-width="2.5"/>
          <rect x="297" y="118" width="606" height="324" rx="14" fill="none" stroke="url(#gold7)" stroke-width="1" opacity="0.45"/>
          <!-- Guilloche curves -->
          <path d="M297,360 Q480,250 620,340 T903,280" fill="none" stroke="url(#gold7)" stroke-width="1" opacity="0.22"/>
          <path d="M297,382 Q500,272 640,362 T903,302" fill="none" stroke="url(#gold7)" stroke-width="1" opacity="0.16"/>
          <!-- Metallic EMV chip -->
          <rect x="342" y="218" width="76" height="58" rx="10" fill="url(#gold7)"/>
          <line x1="342" y1="247" x2="418" y2="247" stroke="#0b1120" stroke-width="1.5" opacity="0.4"/>
          <line x1="380" y1="218" x2="380" y2="276" stroke="#0b1120" stroke-width="1.5" opacity="0.4"/>
          <!-- Monogram emblem -->
          <polygon points="835,148 864,177 835,206 806,177" fill="none" stroke="url(#gold7)" stroke-width="2.5"/>
          <polygon points="835,160 852,177 835,194 818,177" fill="url(#gold7)"/>
          <!-- Typography on card -->
          <text x="342" y="176" fill="#d4af37" font-family="Georgia,serif" font-size="22" letter-spacing="7">ATELIER PRIVÉ</text>
          <text x="342" y="362" fill="#e2e8f0" font-family="Courier New,monospace" font-size="18" letter-spacing="5" opacity="0.88">PRIVATE TIER · 0048</text>
          <text x="342" y="396" fill="#94a3b8" font-family="Arial,sans-serif" font-size="13" letter-spacing="4">FOUNDING MEMBER</text>
        </g>
      </svg>
    `,
  },

  // 8. ecom-rec-hero (4:3, 800x600) — Tailored brushed sand wool overshirt
  {
    file: 'ecom-rec-hero.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg8" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f7f4ef"/><stop offset="100%" stop-color="#e8e1d5"/>
          </linearGradient>
          <linearGradient id="wool" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#d8c7b2"/><stop offset="55%" stop-color="#c4af95"/><stop offset="100%" stop-color="#ab957a"/>
          </linearGradient>
          <filter id="s8"><feDropShadow dx="0" dy="20" stdDeviation="16" flood-color="#292524" flood-opacity="0.18"/></filter>
        </defs>
        <rect width="800" height="600" fill="url(#bg8)"/>
        <rect x="0" y="455" width="800" height="145" fill="#dfd7c9"/>
        <!-- Minimalist wool overshirt silhouette -->
        <g filter="url(#s8)">
          <!-- Sleeves -->
          <path d="M270,132 L132,208 L184,415 L254,398 L250,248 Z" fill="#b7a186"/>
          <path d="M530,132 L668,208 L616,415 L546,398 L550,248 Z" fill="#b7a186"/>
          <!-- Torso -->
          <path d="M268,125 L345,102 L455,102 L532,125 L546,488 L254,488 Z" fill="url(#wool)"/>
          <!-- Collar -->
          <polygon points="345,102 400,168 318,162" fill="#e4d6c4"/>
          <polygon points="455,102 400,168 482,162" fill="#e4d6c4"/>
          <polygon points="345,102 455,102 400,152" fill="#8c765d"/>
          <!-- Center placket & horn buttons -->
          <rect x="392" y="160" width="16" height="328" fill="#baa489"/>
          <circle cx="400" cy="200" r="6" fill="#44403c"/>
          <circle cx="400" cy="268" r="6" fill="#44403c"/>
          <circle cx="400" cy="336" r="6" fill="#44403c"/>
          <circle cx="400" cy="404" r="6" fill="#44403c"/>
          <!-- Chest flap pockets -->
          <rect x="292" y="218" width="76" height="82" rx="4" fill="#c9b59c" stroke="#a69076" stroke-width="2"/>
          <path d="M292,218 L368,218 L368,242 L330,254 L292,242 Z" fill="#d9c8b3"/>
          <rect x="432" y="218" width="76" height="82" rx="4" fill="#c9b59c" stroke="#a69076" stroke-width="2"/>
          <path d="M432,218 L508,218 L508,242 L470,254 L432,242 Z" fill="#d9c8b3"/>
        </g>
      </svg>
    `,
  },

  // 9. ecom-rec-1 (1:1, 600x600) — Structured cognac leather tote bag
  {
    file: 'ecom-rec-1.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg9" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#faf8f5"/><stop offset="100%" stop-color="#ebe4d8"/></linearGradient>
          <linearGradient id="cog" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#b45309"/><stop offset="55%" stop-color="#92400e"/><stop offset="100%" stop-color="#6b2d09"/></linearGradient>
          <filter id="s9"><feDropShadow dx="0" dy="22" stdDeviation="16" flood-color="#451a03" flood-opacity="0.24"/></filter>
        </defs>
        <rect width="600" height="600" fill="url(#bg9)"/>
        <rect x="105" y="472" width="390" height="44" rx="4" fill="#e5dccf"/>
        <g filter="url(#s9)">
          <!-- Handles -->
          <path d="M225,212 C225,102 375,102 375,212" fill="none" stroke="#78350f" stroke-width="18" stroke-linecap="round"/>
          <!-- Tote body -->
          <path d="M148,204 L452,204 L424,474 L176,474 Z" rx="12" fill="url(#cog)"/>
          <path d="M168,224 L432,224 L408,454 L192,454 Z" fill="none" stroke="#d97706" stroke-width="1.5" stroke-dasharray="5 5" opacity="0.5"/>
          <!-- Brass clasp -->
          <rect x="282" y="238" width="36" height="44" rx="8" fill="#d4af37"/>
          <rect x="292" y="250" width="16" height="20" rx="4" fill="#78350f"/>
        </g>
      </svg>
    `,
  },

  // 10. ecom-rec-2 (1:1, 600x600) — Minimalist white leather low-top sneakers
  {
    file: 'ecom-rec-2.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg10" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f5f3ee"/><stop offset="100%" stop-color="#e7e2d9"/></linearGradient>
          <filter id="s10"><feDropShadow dx="0" dy="20" stdDeviation="16" flood-color="#18181b" flood-opacity="0.18"/></filter>
        </defs>
        <rect width="600" height="600" fill="url(#bg10)"/>
        <ellipse cx="300" cy="444" rx="208" ry="24" fill="#a8a29e" opacity="0.32"/>
        <!-- Minimalist sneaker side profile -->
        <g filter="url(#s10)" transform="translate(65 180)">
          <!-- Upper body -->
          <path d="M52,188 L72,82 C110,98 158,118 205,72 L308,136 C375,148 438,162 448,204 L42,204 Z" fill="#ffffff" stroke="#e4e4e7" stroke-width="2"/>
          <!-- Suede heel tab -->
          <path d="M58,82 L94,95 L86,144 L48,144 Z" fill="#d6cbbe"/>
          <!-- Side stitching -->
          <path d="M135,126 C188,128 242,146 286,184" fill="none" stroke="#e4e4e7" stroke-width="2.5" stroke-dasharray="4 4"/>
          <!-- Laces -->
          <g stroke="#d4d4d8" stroke-width="6" stroke-linecap="round">
            <line x1="212" y1="90" x2="238" y2="104"/>
            <line x1="234" y1="104" x2="262" y2="118"/>
            <line x1="258" y1="118" x2="286" y2="132"/>
          </g>
          <!-- Cupsole -->
          <rect x="36" y="196" width="420" height="46" rx="20" fill="#f8fafc" stroke="#d4d4d8" stroke-width="2"/>
          <line x1="56" y1="224" x2="436" y2="224" stroke="#e4e4e7" stroke-width="2"/>
        </g>
      </svg>
    `,
  },

  // 11. ecom-cart-item (4:3, 800x600) — Matte-black gooseneck pour-over kettle & carafe
  {
    file: 'ecom-cart-item.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg11" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f7f3ed"/><stop offset="100%" stop-color="#e7ddd0"/></linearGradient>
          <linearGradient id="ket" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#27272a"/><stop offset="45%" stop-color="#18181b"/><stop offset="100%" stop-color="#3f3f46"/></linearGradient>
          <filter id="s11"><feDropShadow dx="12" dy="18" stdDeviation="14" flood-color="#1c1917" flood-opacity="0.24"/></filter>
        </defs>
        <rect width="800" height="600" fill="url(#bg11)"/>
        <rect x="0" y="438" width="800" height="162" fill="#7c4a2d"/>
        <rect x="0" y="438" width="800" height="8" fill="#9a603e"/>
        <!-- Matte-black electric gooseneck kettle -->
        <g filter="url(#s11)">
          <!-- Gooseneck spout -->
          <path d="M236,385 C154,375 152,248 118,225" fill="none" stroke="#18181b" stroke-width="18" stroke-linecap="round"/>
          <!-- Counterbalanced handle -->
          <path d="M402,248 L452,248 C464,248 468,262 462,282 L438,376" fill="none" stroke="#18181b" stroke-width="20" stroke-linecap="round"/>
          <!-- Kettle body -->
          <path d="M242,216 L396,216 L418,415 L220,415 Z" fill="url(#ket)"/>
          <ellipse cx="319" cy="216" rx="77" ry="14" fill="#3f3f46"/>
          <circle cx="319" cy="196" r="14" fill="#92400e"/>
          <!-- Digital base -->
          <rect x="206" y="416" width="228" height="28" rx="6" fill="#09090b"/>
          <circle cx="394" cy="430" r="6" fill="#f59e0b"/>
        </g>
        <!-- Glass carafe + ceramic dripper -->
        <g filter="url(#s11)">
          <path d="M510,275 L670,275 L615,358 L565,358 Z" fill="#ffffff" stroke="#d4d4d8" stroke-width="2"/>
          <line x1="538" y1="275" x2="578" y2="358" stroke="#e4e4e7" stroke-width="2"/>
          <line x1="590" y1="275" x2="590" y2="358" stroke="#e4e4e7" stroke-width="2"/>
          <line x1="642" y1="275" x2="602" y2="358" stroke="#e4e4e7" stroke-width="2"/>
          <path d="M552,358 L628,358 L652,442 L528,442 Z" fill="#ffffff" fill-opacity="0.45" stroke="#ffffff" stroke-width="3"/>
          <path d="M540,398 L640,398 L650,440 L530,440 Z" fill="#451a03" opacity="0.88"/>
        </g>
      </svg>
    `,
  },

  // 12. ecom-launch-hero (16:9, 1200x600) — Sora Pro flagship matte-black headphones on obsidian
  {
    file: 'ecom-launch-hero.jpg',
    width: 1200,
    height: 600,
    html: `
      <svg viewBox="0 0 1200 600" width="1200" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="bg12" cx="50%" cy="46%" r="55%">
            <stop offset="0%" stop-color="#1e1b4b"/><stop offset="48%" stop-color="#0d0d14"/><stop offset="100%" stop-color="#09090b"/>
          </radialGradient>
          <linearGradient id="rim12" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#38bdf8"/><stop offset="50%" stop-color="#6366f1"/><stop offset="100%" stop-color="#27272a"/>
          </linearGradient>
          <linearGradient id="cup12" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#3f3f46"/><stop offset="45%" stop-color="#18181b"/><stop offset="100%" stop-color="#09090b"/>
          </linearGradient>
          <filter id="g12"><feDropShadow dx="0" dy="26" stdDeviation="24" flood-color="#4f46e5" flood-opacity="0.32"/></filter>
        </defs>
        <rect width="1200" height="600" fill="url(#bg12)"/>
        <!-- Subtle acoustic soundwave rings -->
        <circle cx="600" cy="300" r="215" fill="none" stroke="#6366f1" stroke-width="1" opacity="0.22"/>
        <circle cx="600" cy="300" r="275" fill="none" stroke="#38bdf8" stroke-width="1" opacity="0.14"/>
        <circle cx="600" cy="300" r="345" fill="none" stroke="#6366f1" stroke-width="1" opacity="0.08"/>
        <!-- Flagship Headphones -->
        <g filter="url(#g12)">
          <!-- Headband outer rim light -->
          <path d="M402,315 A198,215 0 0,1 798,315" fill="none" stroke="url(#rim12)" stroke-width="34" stroke-linecap="round"/>
          <path d="M406,315 A194,210 0 0,1 794,315" fill="none" stroke="#18181b" stroke-width="26" stroke-linecap="round"/>
          <!-- Brushed aluminum forks -->
          <rect x="394" y="295" width="16" height="82" rx="8" fill="#52525b"/>
          <rect x="790" y="295" width="16" height="82" rx="8" fill="#52525b"/>
          <!-- Left earcup -->
          <rect x="366" y="318" width="96" height="196" rx="48" fill="url(#cup12)" stroke="url(#rim12)" stroke-width="3"/>
          <rect x="444" y="330" width="38" height="172" rx="19" fill="#27272a"/>
          <!-- Right earcup -->
          <rect x="738" y="318" width="96" height="196" rx="48" fill="url(#cup12)" stroke="url(#rim12)" stroke-width="3"/>
          <rect x="718" y="330" width="38" height="172" rx="19" fill="#27272a"/>
          <!-- Specular LED accent -->
          <rect x="410" y="458" width="6" height="22" rx="3" fill="#38bdf8"/>
          <rect x="784" y="458" width="6" height="22" rx="3" fill="#6366f1"/>
        </g>
        <!-- Floor reflection -->
        <ellipse cx="600" cy="548" rx="235" ry="18" fill="#38bdf8" opacity="0.12"/>
      </svg>
    `,
  },

  // 13. ecom-launch-detail (4:3, 800x600) — Macro anodized aluminum acoustic grille
  {
    file: 'ecom-launch-detail.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="m13" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stop-color="#52525b"/><stop offset="50%" stop-color="#27272a"/><stop offset="100%" stop-color="#09090b"/>
          </radialGradient>
          <pattern id="mesh13" width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="8" cy="8" r="2.6" fill="#09090b"/>
          </pattern>
        </defs>
        <rect width="800" height="600" fill="#09090b"/>
        <circle cx="400" cy="300" r="245" fill="url(#m13)" stroke="#38bdf8" stroke-width="3" stroke-opacity="0.5"/>
        <circle cx="400" cy="300" r="205" fill="#18181b" stroke="#52525b" stroke-width="4"/>
        <circle cx="400" cy="300" r="185" fill="url(#mesh13)"/>
        <circle cx="400" cy="300" r="185" fill="none" stroke="#6366f1" stroke-width="2" opacity="0.45"/>
        <circle cx="400" cy="300" r="76" fill="#18181b" stroke="#71717a" stroke-width="2"/>
        <circle cx="400" cy="300" r="26" fill="#38bdf8" opacity="0.22"/>
      </svg>
    `,
  },

  // 14. ecom-order-item (1:1, 600x600) — Amber glass botanical serum bottle on white marble
  {
    file: 'ecom-order-item.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="marb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#ecfdf5"/></linearGradient>
          <linearGradient id="amb" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#b45309"/><stop offset="35%" stop-color="#92400e"/><stop offset="70%" stop-color="#78350f"/><stop offset="100%" stop-color="#451a03"/>
          </linearGradient>
          <filter id="s14"><feDropShadow dx="14" dy="18" stdDeviation="14" flood-color="#064e3b" flood-opacity="0.18"/></filter>
        </defs>
        <rect width="600" height="600" fill="url(#marb)"/>
        <!-- Subtle marble veins -->
        <path d="M0,180 Q180,140 310,230 T600,200" fill="none" stroke="#d1fae5" stroke-width="3"/>
        <path d="M0,450 Q220,410 380,470 T600,440" fill="none" stroke="#a7f3d0" stroke-width="2"/>
        <!-- Fresh eucalyptus sprig -->
        <g opacity="0.9">
          <path d="M125,465 Q175,320 220,175" fill="none" stroke="#065f46" stroke-width="4" stroke-linecap="round"/>
          <ellipse cx="145" cy="365" rx="34" ry="20" transform="rotate(-35 145 365)" fill="#10b981"/>
          <ellipse cx="194" cy="312" rx="32" ry="18" transform="rotate(28 194 312)" fill="#059669"/>
          <ellipse cx="174" cy="248" rx="30" ry="17" transform="rotate(-30 174 248)" fill="#34d399"/>
          <ellipse cx="218" cy="195" rx="26" ry="15" transform="rotate(18 218 195)" fill="#10b981"/>
        </g>
        <!-- Amber glass dropper bottle -->
        <g filter="url(#s14)">
          <rect x="282" y="102" width="36" height="62" rx="18" fill="#111827"/>
          <rect x="266" y="160" width="68" height="32" rx="4" fill="#1f2937"/>
          <path d="M270,192 L330,192 L372,248 L372,472 C372,492 356,506 336,506 L264,506 C244,506 228,492 228,472 L228,248 Z" fill="url(#amb)"/>
          <!-- Gloss reflection -->
          <rect x="246" y="256" width="14" height="218" rx="7" fill="#fef3c7" opacity="0.28"/>
          <!-- Clean minimalist apothecary label -->
          <rect x="234" y="286" width="132" height="154" fill="#fafaf9"/>
          <text x="300" y="330" text-anchor="middle" fill="#064e3b" font-family="Georgia,serif" font-size="16" letter-spacing="3">LUMEN</text>
          <line x1="264" y1="348" x2="336" y2="348" stroke="#a7f3d0" stroke-width="1.5"/>
          <text x="300" y="376" text-anchor="middle" fill="#4b5563" font-family="Arial,sans-serif" font-size="10" letter-spacing="2">RADIANCE</text>
          <text x="300" y="394" text-anchor="middle" fill="#4b5563" font-family="Arial,sans-serif" font-size="10" letter-spacing="2">SERUM · 30ML</text>
        </g>
      </svg>
    `,
  },

  // 15. ecom-followup-hero (4:3, 800x600) — Speckled ceramic tableware on sage linen
  {
    file: 'ecom-followup-hero.jpg',
    width: 800,
    height: 600,
    html: `
      <svg viewBox="0 0 800 600" width="800" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg15" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f5f7f2"/><stop offset="100%" stop-color="#dce4d2"/></linearGradient>
          <filter id="s15"><feDropShadow dx="10" dy="16" stdDeviation="14" flood-color="#1a2e05" flood-opacity="0.16"/></filter>
        </defs>
        <rect width="800" height="600" fill="url(#bg15)"/>
        <!-- Woven sage table runner -->
        <rect x="120" y="0" width="560" height="600" fill="#e4eadb"/>
        <line x1="145" y1="0" x2="145" y2="600" stroke="#c5d2b5" stroke-width="2" stroke-dasharray="6 4"/>
        <line x1="655" y1="0" x2="655" y2="600" stroke="#c5d2b5" stroke-width="2" stroke-dasharray="6 4"/>
        <!-- Stacked ceramic dinner plates top-down -->
        <g filter="url(#s15)">
          <circle cx="345" cy="308" r="172" fill="#f7f4ee" stroke="#d9d1c3" stroke-width="4"/>
          <circle cx="345" cy="308" r="126" fill="#ede7dc"/>
          <circle cx="345" cy="308" r="88" fill="#faf8f3" stroke="#d4cab8" stroke-width="3"/>
          <!-- Speckle dots -->
          <circle cx="290" cy="240" r="2.5" fill="#78716c"/><circle cx="405" cy="260" r="2" fill="#78716c"/>
          <circle cx="315" cy="365" r="2.5" fill="#78716c"/><circle cx="385" cy="340" r="2" fill="#78716c"/>
        </g>
        <!-- Olive wood serving spoon & fork -->
        <g filter="url(#s15)" transform="rotate(12 610 300)">
          <rect x="572" y="138" width="18" height="295" rx="9" fill="#9a6b3f"/>
          <ellipse cx="581" cy="145" rx="34" ry="52" fill="#b07d4b"/>
          <rect x="638" y="168" width="16" height="275" rx="8" fill="#8c5e34"/>
          <ellipse cx="646" cy="175" rx="28" ry="44" fill="#a16e40"/>
        </g>
      </svg>
    `,
  },

  // 16. ecom-followup-pair1 (1:1, 600x600) — Stoneware olive oil cruet
  {
    file: 'ecom-followup-pair1.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg16" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f7f9f4"/><stop offset="100%" stop-color="#e5eadc"/></linearGradient>
          <linearGradient id="cruet" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#f5f1e8"/><stop offset="60%" stop-color="#dcd4c3"/><stop offset="100%" stop-color="#b8ad98"/></linearGradient>
          <filter id="s16"><feDropShadow dx="12" dy="18" stdDeviation="14" flood-color="#1a2e05" flood-opacity="0.16"/></filter>
        </defs>
        <rect width="600" height="600" fill="url(#bg16)"/>
        <g filter="url(#s16)">
          <!-- Oak stopper & spout -->
          <path d="M294,108 L322,72" stroke="#4d7c0f" stroke-width="9" stroke-linecap="round"/>
          <rect x="278" y="114" width="44" height="42" rx="8" fill="#a16e40"/>
          <!-- Stoneware bottle -->
          <path d="M276,156 L324,156 L324,220 C385,250 398,320 390,468 C388,492 365,504 300,504 C235,504 212,492 210,468 C202,320 215,250 276,220 Z" fill="url(#cruet)"/>
          <!-- Sage glazed dip bottom -->
          <path d="M210,398 L390,398 L390,468 C388,492 365,504 300,504 C235,504 212,492 210,468 Z" fill="#65a30d" opacity="0.28"/>
        </g>
      </svg>
    `,
  },

  // 17. ecom-followup-pair2 (1:1, 600x600) — Folded organic sage & cream linen napkins
  {
    file: 'ecom-followup-pair2.jpg',
    width: 600,
    height: 600,
    html: `
      <svg viewBox="0 0 600 600" width="600" height="600" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="bg17" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f7f9f4"/><stop offset="100%" stop-color="#e5eadc"/></linearGradient>
          <filter id="s17"><feDropShadow dx="10" dy="16" stdDeviation="14" flood-color="#1a2e05" flood-opacity="0.16"/></filter>
        </defs>
        <rect width="600" height="600" fill="url(#bg17)"/>
        <g filter="url(#s17)">
          <rect x="128" y="210" width="344" height="236" rx="14" fill="#d8e0cc"/>
          <rect x="138" y="182" width="324" height="218" rx="14" fill="#f5f1e8"/>
          <rect x="148" y="154" width="304" height="202" rx="14" fill="#b7c6a4"/>
          <rect x="158" y="128" width="284" height="184" rx="14" fill="#faf8f3"/>
          <!-- Twine ribbon -->
          <rect x="282" y="128" width="36" height="318" fill="#a16e40" opacity="0.88"/>
          <circle cx="300" cy="220" r="18" fill="#854d27"/>
          <path d="M300,220 C268,186 244,218 286,232" fill="none" stroke="#854d27" stroke-width="6"/>
          <path d="M300,220 C332,186 356,218 314,232" fill="none" stroke="#854d27" stroke-width="6"/>
        </g>
      </svg>
    `,
  },
]
