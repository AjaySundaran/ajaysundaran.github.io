gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

// ============================================
// CANVAS SETUP
// ============================================
const canvas = document.getElementById("canvas");
const ctx    = canvas.getContext("2d");

function resizeCanvas() {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

// ============================================
// FRAME & PAGE SETTINGS
// ============================================
const framesPerPage = 240;
const totalPages    = 9;
const images        = [];
const playhead      = { frame: 0 };

for (let p = 1; p <= totalPages; p++) {
  for (let i = 0; i < framesPerPage; i++) {
    const img = new Image();
    img.src = `assets/page${p}_images/frame_${String(i + 1).padStart(4, "0")}.avif`;
    images.push(img);
  }
}

const totalFrames = images.length;

function drawImage(img) {
  if (!img) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
}

images[0].onload = () => {
  drawImage(images[0]);
  
  // 1. Hide other pages but ensure they don't block clicks
  gsap.set(".page2-content, .page3-content, .page4-content, .page5-content, .page6-content, .page7-content, .page8-content, .page9-content", { 
    opacity: 0, 
    y: 120, 
    pointerEvents: 'none' 
  });

  // 2. Animate Page 1 in
  gsap.to(".page1-content", { 
    opacity: 1, 
    y: 0, 
    duration: 1.5, 
    ease: "power3.out",
    onStart: () => {
      // 3. FORCE INTERACTION ON
      const el = document.querySelector(".page1-content");
      if (el) {
        el.style.pointerEvents = "auto";
        el.style.visibility = "visible";
        // Activate children specifically
        el.querySelectorAll('*').forEach(ch => ch.style.pointerEvents = 'auto');
      }
      activateSection(".page1-content");
    }
  });
};

// ============================================
// SECTION DEFINITIONS
// ============================================
const SECTIONS = [
  { contentSel: '.page4-content', areaId: 'projectsScrollArea', frameStart: 720,  frameEnd: 820,  btnUp: null,           btnDown: null,            fadeId: null,           hintId: null,           step: 160 },
  { contentSel: '.page5-content', areaId: 'expTimeline',         frameStart: 960,  frameEnd: 1060, btnUp: 'expScrollUp',  btnDown: 'expScrollDown', fadeId: 'expScrollFade', hintId: 'expScrollHint', step: 180 },
  { contentSel: '.page6-content', areaId: 'eduTimeline',         frameStart: 1200, frameEnd: 1300, btnUp: 'eduScrollUp',  btnDown: 'eduScrollDown', fadeId: 'eduScrollFade', hintId: 'eduScrollHint', step: 180 },
  { contentSel: '.page7-content', areaId: 'certScrollArea',      frameStart: 1440, frameEnd: 1540, btnUp: 'certScrollUp', btnDown: 'certScrollDown',fadeId: 'certScrollFade',hintId: 'certScrollHint',step: 160 },
  { contentSel: '.page8-content', areaId: 'achScrollArea',       frameStart: 1680, frameEnd: 1780, btnUp: 'achScrollUp',  btnDown: 'achScrollDown', fadeId: 'achScrollFade', hintId: 'achScrollHint', step: 160 },
];

// Non-scrollable sections (no inner scroll area)
const SIMPLE_SECTIONS = [
  { contentSel: '.page1-content', frameStart: 0,    frameEnd: 100  },
  { contentSel: '.page2-content', frameStart: 240,  frameEnd: 340  },
  { contentSel: '.page3-content', frameStart: 480,  frameEnd: 580  },
  { contentSel: '.page9-content', frameStart: 1920, frameEnd: 2160 },
];


// ============================================
// POINTER-EVENTS MANAGEMENT
// ============================================
const _sectionCache = new Map();

function _getCache(sel) {
  if (_sectionCache.has(sel)) return _sectionCache.get(sel);
  const el = document.querySelector(sel);
  if (!el) return null;
  const entry = { el, panel: el.closest('.panel'), children: Array.from(el.querySelectorAll('*')), active: null };
  _sectionCache.set(sel, entry);
  return entry;
}

function activateSection(sel) {
  const c = _getCache(sel);
  if (!c || c.active === true) return;
  c.active = true;
  if (c.panel) c.panel.style.zIndex = '6';
  c.el.style.pointerEvents = 'auto';
  c.children.forEach(ch => { 
    ch.style.pointerEvents = 'auto';
    // Ensure anchor tags always open links properly
    if (ch.tagName === 'A' && ch.href && ch.href !== '#') {
      ch.style.pointerEvents = 'auto';
      ch.style.cursor = 'pointer';
    }
  });
}

function deactivateSection(sel) {
  const c = _getCache(sel);
  if (!c || c.active === false) return;
  c.active = false;
  if (c.panel) c.panel.style.zIndex = '5';
  c.el.style.pointerEvents = 'none';
  c.children.forEach(ch => { ch.style.pointerEvents = 'none'; });
}


// ============================================
// SECTION LOCK SYSTEM (REVISED)
// Instead of snapping window.scrollY (which causes lag/jitter with
// GSAP scrub), we ONLY intercept wheel/touch events when the cursor
// is geometrically over an active inner scroll area.
// The global scroll listener and window.scrollTo snap are removed.
// pageLocked is kept as a lightweight flag so wheel/touch handlers
// know whether to consume the event — no DOM side-effects.
// ============================================
let pageLocked    = false;
let activeSection = null;

let isProgrammaticScrolling = false; // New flag


function lockPage(section) {
  // If a button was clicked, do not engage the lock system
  if (isProgrammaticScrolling) return; 
  
  if (pageLocked && activeSection === section) return;
  pageLocked    = true;
  activeSection = section;
}

function unlockPage() {
  pageLocked    = false;
  activeSection = null;
}

// ── NO global scroll listener / window.scrollTo snap ──
// (Removed: was the root cause of lag. GSAP scrub + forced
//  window.scrollTo on every rAF frame created a feedback loop.)


// ============================================
// INNER SCROLL STATE (per section)
// ============================================
const scrollState = {};

SECTIONS.forEach(sec => {
  scrollState[sec.areaId] = {
    target: 0,
    raf:    null,
    hintDismissed: false,
  };
});

function getArea(sec) { return document.getElementById(sec.areaId); }

function tick(sec) {
  const s    = scrollState[sec.areaId];
  const area = getArea(sec);
  if (!area) { s.raf = null; return; }

  const diff = s.target - area.scrollTop;
  if (Math.abs(diff) < 0.8) {
    area.scrollTop = s.target;
    s.raf = null;
  } else {
    area.scrollTop += diff * 0.28;
    s.raf = requestAnimationFrame(() => tick(sec));
  }
  updateIndicators(sec);
  checkUnlock(sec);
}

function scrollInnerBy(sec, delta) {
  const area = getArea(sec);
  if (!area) return;
  const s   = scrollState[sec.areaId];
  const max = area.scrollHeight - area.clientHeight;
  s.target  = Math.max(0, Math.min(max, s.target + delta));
  if (!s.raf) s.raf = requestAnimationFrame(() => tick(sec));
}

function checkUnlock(sec) {
  const area = getArea(sec);
  if (!area) return;
  const s       = scrollState[sec.areaId];
  const max     = area.scrollHeight - area.clientHeight;
  const atBottom = s.target >= max - 6;
  if (atBottom && pageLocked && activeSection === sec) {
    unlockPage();
  }
}

function updateIndicators(sec) {
  const area = getArea(sec);
  if (!area) return;
  const s       = scrollState[sec.areaId];
  const atTop   = area.scrollTop <= 4;
  const atBottom= area.scrollTop + area.clientHeight >= area.scrollHeight - 8;

  const fadeEl  = sec.fadeId ? document.getElementById(sec.fadeId) : null;
  const hintEl  = sec.hintId ? document.getElementById(sec.hintId) : null;
  const btnUpEl = sec.btnUp  ? document.getElementById(sec.btnUp)  : null;
  const btnDnEl = sec.btnDown? document.getElementById(sec.btnDown): null;

  if (fadeEl) fadeEl.classList.toggle('hidden', atBottom);
  if (hintEl && !atTop && !s.hintDismissed) {
    s.hintDismissed = true;
    hintEl.classList.add('hidden');
  }
  if (btnUpEl) btnUpEl.style.opacity = atTop    ? '0.35' : '1';
  if (btnDnEl) btnDnEl.style.opacity = atBottom ? '0.35' : '1';
}


// ============================================
// SECTION VISIBILITY TOGGLE
// ============================================
const activeSections = new Set();

function toggleSection(sec, inWindow) {
  const el = document.querySelector(sec.contentSel);
  if (!el) return;

  if (inWindow) {
    if (!activeSections.has(sec.areaId)) {
      activeSections.add(sec.areaId);

      const s    = scrollState[sec.areaId];
      const area = getArea(sec);
      if (area) {
        area.scrollTop = 0;
        s.target       = 0;
        s.hintDismissed= false;
        updateIndicators(sec);
      }

      // Lock only as a flag — no window.scrollTo side-effect
      lockPage(sec);

      gsap.to(el, {
        opacity: 1, y: 0, duration: 0.8, ease: "power2.out", overwrite: "auto",
        onStart:    () => { activateSection(sec.contentSel); el.style.visibility = 'visible'; },
        onComplete: () => { activateSection(sec.contentSel); },
      });
    }
  } else {
    if (activeSections.has(sec.areaId)) {
      activeSections.delete(sec.areaId);
      if (activeSection === sec) unlockPage();

      const exitY = playhead.frame > sec.frameEnd ? -150 : 150;
      gsap.to(el, {
        opacity: 0, y: exitY, duration: 0.5, overwrite: "auto",
        onStart: () => { deactivateSection(sec.contentSel); },
      });
    }
  }
}

function toggleSimple(sec) {
  const el = document.querySelector(sec.contentSel);
  if (!el) return;
  const inWindow = playhead.frame >= sec.frameStart && playhead.frame <= sec.frameEnd;
  if (inWindow) {
    gsap.to(el, { opacity: 1, y: 0, duration: 0.8, ease: "power2.out", overwrite: "auto",
      onStart: () => { activateSection(sec.contentSel); el.style.visibility = 'visible'; } });
  } else {
    const exitY = playhead.frame > sec.frameEnd ? -150 : 150;
    gsap.to(el, { opacity: 0, y: exitY, duration: 0.5, overwrite: "auto",
      onStart: () => { deactivateSection(sec.contentSel); } });
  }
}


// ============================================
// NAVIGATION ACTIVE STATE
// ============================================
function updateActiveNavLink(idx) {
  document.querySelectorAll('.nav-link').forEach((link, i) => {
    link.classList.toggle('active', i === idx);
  });
}


// ============================================
// MAIN SCROLL TIMELINE (GSAP scrub)
// ============================================
gsap.to(playhead, {
  frame: totalFrames - 1,
  snap:  "frame",
  ease:  "none",
  scrollTrigger: {
    trigger: ".scroll-container",
    start:   "top top",
    end:     "bottom bottom",
    scrub:   0.5,
  },
  onUpdate: () => {
    drawImage(images[playhead.frame]);

    SECTIONS.forEach(sec => {
      const inWindow = playhead.frame >= sec.frameStart && playhead.frame <= sec.frameEnd;
      toggleSection(sec, inWindow);
    });

    SIMPLE_SECTIONS.forEach(toggleSimple);

// Active Link Highlight Logic (100 frame duration / 140 frame gap)
const f = playhead.frame;

if      (f < 240)  updateActiveNavLink(0); // Page 1: 0-100 (Mid-gap at 170)
else if (f < 480)  updateActiveNavLink(1); // Page 2: 240-340 (Mid-gap at 410)
else if (f < 720)  updateActiveNavLink(2); // Page 3: 480-580 (Mid-gap at 650)
else if (f < 960)  updateActiveNavLink(3); // Page 4: 720-820 (Mid-gap at 890)
else if (f < 1200) updateActiveNavLink(4); // Page 5: 960-1060 (Mid-gap at 1130)
else if (f < 1440) updateActiveNavLink(5); // Page 6: 1200-1300 (Mid-gap at 1370)
else if (f < 1610) updateActiveNavLink(6); // Page 7: 1440-1540 (Mid-gap at 1610)
else if (f < 1900) updateActiveNavLink(7); // Page 8: 1680-1780 (Mid-gap at 1850)
else               updateActiveNavLink(8); // Page 9: 1920-2020

  },
});


// ============================================
// WHEEL EVENT — inner scroll takes priority
//
// KEY FIX: We use e.preventDefault() to block page scroll ONLY when
// the cursor is inside an active inner area AND there is still inner
// content to scroll. When the inner area is at top/bottom we let the
// event through so the page scrolls normally — zero snap-back, zero lag.
// ============================================
function ptInRect(x, y, el) {
  const r = el.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

window.addEventListener('wheel', (e) => {
  for (const sec of SECTIONS) {
    if (!activeSections.has(sec.areaId)) continue;

    const area = getArea(sec);
    if (!area) continue;
    if (!ptInRect(e.clientX, e.clientY, area)) continue;

    const s   = scrollState[sec.areaId];
    const max = area.scrollHeight - area.clientHeight;

    // At bottom scrolling down → release to page
    if (e.deltaY > 0 && s.target >= max - 6) {
      unlockPage();
      return;
    }

    // At top scrolling up → release to page
    if (e.deltaY < 0 && s.target <= 4) {
      unlockPage();
      return;
    }

    // Still has inner content to scroll — consume event
    e.preventDefault();
    e.stopPropagation();
    scrollInnerBy(sec, e.deltaY);

    if (!pageLocked) lockPage(sec);
    return;
  }
  // Cursor not over any active inner area — normal page scroll
}, { passive: false, capture: true });


// ============================================
// TOUCH SUPPORT
// ============================================
let _touchY   = 0;
let _touchSec = null;

window.addEventListener('touchstart', (e) => {
  const t = e.touches[0];
  _touchSec = null;
  for (const sec of SECTIONS) {
    if (!activeSections.has(sec.areaId)) continue;
    const area = getArea(sec);
    if (area && ptInRect(t.clientX, t.clientY, area)) {
      _touchSec = sec;
      _touchY   = t.clientY;
      break;
    }
  }
}, { passive: true });

window.addEventListener('touchmove', (e) => {
  if (!_touchSec) return;
  const t     = e.touches[0];
  const delta = _touchY - t.clientY;
  _touchY     = t.clientY;

  const s   = scrollState[_touchSec.areaId];
  const area= getArea(_touchSec);
  if (!area) return;
  const max = area.scrollHeight - area.clientHeight;

  if ((delta > 0 && s.target >= max - 6) || (delta < 0 && s.target <= 4)) {
    unlockPage(); return;
  }
  e.preventDefault();
  scrollInnerBy(_touchSec, delta);
  if (!pageLocked) lockPage(_touchSec);
}, { passive: false });


// ============================================
// BUTTON CLICKS (Scroll Up / Scroll Down)
// ============================================
SECTIONS.forEach(sec => {
  const btnUp = sec.btnUp  ? document.getElementById(sec.btnUp)  : null;
  const btnDn = sec.btnDown? document.getElementById(sec.btnDown): null;

  if (btnUp) btnUp.addEventListener('click', () => scrollInnerBy(sec, -sec.step));
  if (btnDn) btnDn.addEventListener('click', () => scrollInnerBy(sec, +sec.step));

  const area = getArea(sec);
  if (area) {
    area.addEventListener('scroll', () => {
      scrollState[sec.areaId].target = area.scrollTop;
      updateIndicators(sec);
      checkUnlock(sec);
    });
  }
});


// ============================================
// NAVIGATION CLICKS
// ============================================
document.querySelectorAll('.nav-link').forEach((link, index) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    unlockPage();
    // These numbers represent the 'Visibility Start' for each page
    const targetFrames = [0, 230, 470, 710, 950, 1190, 1430, 1670, 1910];
    const totalH = document.querySelector(".scroll-container").scrollHeight;
    
    gsap.to(window, { 
      scrollTo: (targetFrames[index] / totalFrames) * totalH, 
      duration: 1.5, 
      ease: "power2.inOut" 
    });
  });
});
// ============================================
// PROJECT FILTER TABS
// ============================================
document.querySelectorAll('.filter-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const filter = tab.dataset.filter;
    document.querySelectorAll('.project-card').forEach(card => {
      card.classList.toggle('hidden', filter !== 'all' && card.dataset.category !== filter);
    });
  });
});


// ============================================
// CERTIFICATE FILTER TABS
// ============================================
document.querySelectorAll('.cert-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.cert-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const filter = tab.dataset.certFilter;
    document.querySelectorAll('.cert-card').forEach(card => {
      card.classList.toggle('hidden', filter !== 'all' && card.dataset.certCategory !== filter);
    });
    const area = document.getElementById('certScrollArea');
    if (area) { area.scrollTop = 0; scrollState['certScrollArea'].target = 0; }
  });
});



// ============================================

// ============================================


function setupDashboard() {
  const dashButtons = document.querySelectorAll('.dashboard-buttons button');
  
  dashButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      
      // 1. Break existing locks and set the scrolling flag
      unlockPage(); 
      isProgrammaticScrolling = true; 

      const text = btn.innerText.toLowerCase();
      const totalH = document.querySelector(".scroll-container").scrollHeight;
      
      // Define targets based on your SECTIONS reference
      let targetFrame = 0;
      if (text.includes("projects")) {
        targetFrame = 710; // Matches SECTIONS[0].frameStart
      } else if (text.includes("contact")) {
        targetFrame = 1910; // Page 9 frameStart
      } else if (text.includes("resume")) {
        handleResumeDownload(); // Separate function for cleanliness
        isProgrammaticScrolling = false;
        return;
      }

      // 2. Animate to the target
      gsap.to(window, { 
        scrollTo: (targetFrame / totalFrames) * totalH, 
        duration: 1.8, 
        ease: "power2.inOut",
        onComplete: () => {
          // 3. Re-enable the lock system only after reaching destination
          isProgrammaticScrolling = false;
        }
      });
    });
  });
}

function handleResumeDownload() {
  const link = document.createElement('a');
  link.href = "assets/AjaySundaran_Aerospace_Engineer.pdf"; 
  link.download = 'AjaySundaran_Aerospace_Engineer.pdf';
  link.click();
}

// Call this function
setupDashboard();



// ============================================
// NAV BAR RESUME BUTTON
// ============================================
const navResumeBtn = document.querySelector('.resume-btn-top');

if (navResumeBtn) {
  navResumeBtn.addEventListener('click', (e) => {
    e.preventDefault(); // Stop the "#" from jumping the page
    
    // Optional: add a slight hover effect or log for debugging
    console.log("Nav Resume Download Triggered");

    // Create the download link
    const link = document.createElement('a');
    link.href = 'assets/AjaySundaran_Aerospace_Engineer.pdf'; // Ensure this matches your file location
    link.download = 'Ajay_Sundaran_Aerospace_Engineer.pdf';
    
    // Append to body, click, and remove
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });
}



const contactForm = document.getElementById('contactForm');
// (already in your code, just ensure the id matches "contactForm" as set in the HTML above)
if (contactForm) {
  contactForm.reset();
}

/* ============================================================
   PROJECT DETAIL PANEL — Slide-in Logic
   ============================================================ */
(function () {
  const overlay  = document.getElementById('projectDetailOverlay');
  const panel    = document.getElementById('projectDetailPanel');
  const backBtn  = document.getElementById('pdpBackBtn');
  const scrollBody = document.getElementById('pdpScrollBody');

  // Slideshow state
  let currentSlide = 0;
  let slideImages  = [];

  /* ── Open panel ── */
  function openPanel(card) {
    // Read data attributes
    const title    = card.dataset.title    || '';
    const tagline  = card.dataset.tagline  || '';
    const date     = card.dataset.date     || '';
    const type     = card.dataset.type     || '';
    const duration = card.dataset.duration || '';
    const catLabel = card.dataset.categoryLabel || '';
    const tools    = card.dataset.tools    || '';
    const focus    = card.dataset.focus    || '';
    const role     = card.dataset.role     || '';
    const overview = card.dataset.overview || '';
    slideImages    = JSON.parse(card.dataset.images || '[]');
    const skills   = JSON.parse(card.dataset.skills || '[]');

    // ── Title / tagline
    document.getElementById('pdpTitle').textContent   = title;
    document.getElementById('pdpTagline').textContent = tagline;

    // ── Meta row
    const metaRow = document.getElementById('pdpMetaRow');
    metaRow.innerHTML = `
      <div class="pdp-meta-item">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        ${date}
      </div>
      <div class="pdp-meta-item">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
        ${type}
      </div>
      <div class="pdp-meta-item">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        ${duration}
      </div>
    `;

    // ── Details grid
    const detailsData = [
      { icon: categoryIcon(), label: 'Category', value: catLabel },
      { icon: toolsIcon(),    label: 'Tools Used', value: tools  },
      { icon: focusIcon(),    label: 'Focus Area',  value: focus  },
      { icon: roleIcon(),     label: 'Role',        value: role   },
    ];
    const dGrid = document.getElementById('pdpDetailsGrid');
    dGrid.innerHTML = detailsData.map(d => `
      <div class="pdp-detail-row">
        <span class="pdp-detail-icon">${d.icon}</span>
        <span class="pdp-detail-label">${d.label}</span>
        <span class="pdp-detail-colon">:</span>
        <span class="pdp-detail-value">${d.value}</span>
      </div>
    `).join('');

    // ── Overview paragraphs
    const overviewEl = document.getElementById('pdpOverviewText');
    overviewEl.innerHTML = overview.split('\n\n').filter(Boolean).map(p =>
      `<p>${p.trim()}</p>`
    ).join('');

    // ── Skills
    const sGrid = document.getElementById('pdpSkillsGrid');
    sGrid.innerHTML = skills.map(s => `
      <div class="pdp-skill-card">
        <div class="pdp-skill-icon">${s.icon}</div>
        <div class="pdp-skill-info">
          <span class="pdp-skill-name">${s.name}</span>
          <span class="pdp-skill-tool">${s.tool}</span>
        </div>
      </div>
    `).join('');

    // ── Slideshow
    buildSlideshow();

    // ── Activate
    scrollBody.scrollTop = 0;
    overlay.classList.add('pdp-active');
    panel.classList.add('pdp-active');

    // Freeze the GSAP scroll-driven timeline so background doesn't react
    ScrollTrigger.getAll().forEach(st => st.disable(false));

    // Block wheel & touch from reaching the page entirely
    window.addEventListener('wheel',      blockScroll, { passive: false, capture: true });
    window.addEventListener('touchmove',  blockScroll, { passive: false, capture: true });

    document.body.style.overflow = 'hidden';
  }

  /* ── Close panel ── */
  function closePanel() {
    overlay.classList.remove('pdp-active');
    panel.classList.remove('pdp-active');

    // Re-enable GSAP scroll timeline
    ScrollTrigger.getAll().forEach(st => st.enable(false));

    // Remove scroll blockers
    window.removeEventListener('wheel',     blockScroll, { capture: true });
    window.removeEventListener('touchmove', blockScroll, { capture: true });

    document.body.style.overflow = '';
  }

  /* ── Blocks all wheel/touch scroll from reaching the page ── */
  function blockScroll(e) {
    // Allow scrolling inside the panel itself
    if (e.target.closest('#projectDetailPanel')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  /* ── Build slideshow ── */
  function buildSlideshow() {
    currentSlide = 0;
    const track = document.getElementById('pdpSlidesTrack');
    const dots  = document.getElementById('pdpSlideDots');
    const ss    = document.getElementById('pdpSlideshow');

    track.innerHTML = slideImages.map(src =>
      `<div class="pdp-slide"><img src="${src}" alt="Project image" loading="lazy"></div>`
    ).join('');

    dots.innerHTML = slideImages.map((_, i) =>
      `<div class="pdp-dot${i === 0 ? ' active' : ''}" data-index="${i}"></div>`
    ).join('');

    ss.classList.toggle('single-slide', slideImages.length <= 1);
    updateSlidePosition(0, false);

    // Dot click
    dots.querySelectorAll('.pdp-dot').forEach(dot => {
      dot.addEventListener('click', () => goToSlide(parseInt(dot.dataset.index)));
    });
  }

  function updateSlidePosition(idx, animate = true) {
    const track = document.getElementById('pdpSlidesTrack');
    track.style.transition = animate ? 'transform 0.5s cubic-bezier(0.4,0,0.2,1)' : 'none';
    track.style.transform  = `translateX(-${idx * 100}%)`;

    document.querySelectorAll('.pdp-dot').forEach((d, i) => {
      d.classList.toggle('active', i === idx);
    });
    currentSlide = idx;
  }

  function goToSlide(idx) {
    const total = slideImages.length;
    if (total === 0) return;
    const next = (idx + total) % total;
    updateSlidePosition(next);
  }

  document.getElementById('pdpArrowPrev').addEventListener('click', () => goToSlide(currentSlide - 1));
  document.getElementById('pdpArrowNext').addEventListener('click', () => goToSlide(currentSlide + 1));

  /* ── Icon helpers (inline SVG) ── */
  function categoryIcon() { return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>`; }
  function toolsIcon()    { return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>`; }
  function focusIcon()    { return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>`; }
  function roleIcon()     { return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`; }

  /* ── Event listeners ── */
  backBtn.addEventListener('click', closePanel);
  overlay.addEventListener('click', closePanel);

  // Keyboard ESC
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && panel.classList.contains('pdp-active')) closePanel();
  });

  // Delegate click on all "View Details" buttons
  document.addEventListener('click', e => {
    const btn = e.target.closest('.view-details-btn');
    if (!btn) return;
    e.preventDefault();
    const card = btn.closest('.project-card');
    if (card) openPanel(card);
  });
})();
