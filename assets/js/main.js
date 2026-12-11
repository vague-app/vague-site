// Vague — site vitrine. Aucun cookie, aucun traceur, aucune requête externe.
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js');

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ——— En-tête : bordure quand on fait défiler ——— */
  var header = document.querySelector('.site-header');
  if (header) {
    var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ——— Apparitions au scroll ——— */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reducedMotion.matches) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { observer.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('visible'); });
  }

  /* ——— Année du pied de page ——— */
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* ——— Anneau de respiration ——— */
  var breath = document.querySelector('[data-breath]');
  if (!breath) return;

  var PHASES = {
    inhale: { label: 'Inspirez', hint: 'Par le nez', color: '#7FB2FF', disc: '#121C2E' },
    hold: { label: 'Retenez', hint: "Gardez l'air", color: '#F0B860', disc: '#261E12' },
    exhale: { label: 'Expirez', hint: 'Lentement, par la bouche', color: '#6ED3B2', disc: '#10241E' }
  };
  var ORDER = ['inhale', 'hold', 'exhale'];

  var wrap = breath.querySelector('.ring-wrap');
  var progress = breath.querySelector('.ring-progress');
  var disc = breath.querySelector('.ring-disc');
  var segments = {};
  ORDER.forEach(function (kind) { segments[kind] = breath.querySelector('.ring-segment[data-kind="' + kind + '"]'); });
  var phaseEl = breath.querySelector('.ring-phase');
  var countEl = breath.querySelector('.ring-count');
  var hintEl = breath.querySelector('.ring-hint');
  var live = breath.querySelector('[data-live]');
  var playBtn = breath.querySelector('[data-play]');
  var playLabel = playBtn.querySelector('span');
  var presetBtns = breath.querySelectorAll('[data-preset]');

  var DISC_MIN = 38;
  var DISC_MAX = 66;
  var GAP = 1.2; // écart entre les segments, en centièmes de tour

  var durations = { inhale: 4, hold: 4, exhale: 6 };
  var cycle = 14;
  var t = 0;
  var running = false;
  var last = 0;
  var frame = 0;
  var lastPhase = '';
  var lastCount = -1;
  var announce = false; // les lecteurs d'écran ne sont informés qu'après une action de l'utilisateur

  function layoutSegments() {
    cycle = durations.inhale + durations.hold + durations.exhale;
    var start = 0;
    ORDER.forEach(function (kind) {
      var share = (durations[kind] / cycle) * 100;
      var seg = segments[kind];
      seg.setAttribute('stroke-dasharray', Math.max(share - GAP, 0.1) + ' ' + (100 - share + GAP));
      seg.setAttribute('stroke-dashoffset', String(-(start + GAP / 2)));
      start += share;
    });
  }

  function ease(u) { return 0.5 - 0.5 * Math.cos(Math.PI * u); }

  function phaseAt(time) {
    var c = time % cycle;
    var start = 0;
    for (var i = 0; i < ORDER.length; i++) {
      var kind = ORDER[i];
      if (c < start + durations[kind] || i === ORDER.length - 1) {
        return { kind: kind, elapsed: c - start, duration: durations[kind], c: c };
      }
      start += durations[kind];
    }
  }

  function render() {
    var p = phaseAt(t);
    var style = PHASES[p.kind];
    var u = Math.min(1, p.elapsed / p.duration);
    var lung = p.kind === 'inhale' ? ease(u) : p.kind === 'hold' ? 1 : 1 - ease(u);
    if (reducedMotion.matches) lung = p.kind === 'exhale' ? 0.35 : 0.85;

    progress.setAttribute('stroke-dasharray', ((p.c / cycle) * 100).toFixed(3) + ' 100');
    disc.setAttribute('r', (DISC_MIN + (DISC_MAX - DISC_MIN) * lung).toFixed(2));
    wrap.style.setProperty('--lung', (0.55 + 0.45 * lung).toFixed(3));

    if (p.kind !== lastPhase) {
      lastPhase = p.kind;
      breath.style.setProperty('--phase-color', style.color);
      progress.setAttribute('stroke', style.color);
      disc.setAttribute('fill', style.disc);
      phaseEl.textContent = style.label;
      hintEl.textContent = style.hint;
      ORDER.forEach(function (kind) { segments[kind].style.opacity = kind === p.kind ? '0.55' : '0.22'; });
      if (announce && live) live.textContent = style.label + ', ' + p.duration + ' secondes. ' + style.hint + '.';
    }
    var count = Math.max(1, Math.ceil(p.duration - p.elapsed));
    if (count !== lastCount) {
      lastCount = count;
      countEl.textContent = String(count);
    }
  }

  function tick(now) {
    if (!running) return;
    var dt = (now - last) / 1000;
    last = now;
    // Après une mise en arrière-plan, on reprend là où on s'était arrêté.
    if (dt > 0 && dt < 0.25) t += dt;
    render();
    frame = requestAnimationFrame(tick);
  }

  function setRunning(next) {
    running = next;
    playBtn.setAttribute('aria-pressed', String(next));
    playLabel.textContent = next ? 'Pause' : 'Reprendre';
    playBtn.querySelector('.icon-play').style.display = next ? 'none' : '';
    playBtn.querySelector('.icon-pause').style.display = next ? '' : 'none';
    if (next) {
      last = performance.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame);
    }
  }

  playBtn.addEventListener('click', function () {
    announce = true;
    lastPhase = '';
    setRunning(!running);
    render();
  });

  presetBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var values = btn.getAttribute('data-preset').split(',').map(Number);
      durations = { inhale: values[0], hold: values[1], exhale: values[2] };
      presetBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      announce = true;
      t = 0;
      lastPhase = '';
      lastCount = -1;
      layoutSegments();
      render();
      if (!running) setRunning(true);
    });
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && running) {
      cancelAnimationFrame(frame);
    } else if (!document.hidden && running) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  });

  layoutSegments();
  render();
  // La démonstration démarre seule, sauf si l'utilisateur préfère réduire les animations.
  if (!reducedMotion.matches) {
    setRunning(true);
  } else {
    playLabel.textContent = 'Essayer';
  }
})();
