(() => {
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  const nav = document.getElementById('main-navigation');
  const toggleButton = document.querySelector('.nav-toggle');
  if (nav && toggleButton) {
    const headerAction = document.querySelector('.header-action');
    if (headerAction) {
      const mobileAction = headerAction.cloneNode(true);
      mobileAction.classList.remove('header-action');
      mobileAction.classList.add('nav-contact');
      if (/^\/contact(?:\.html)?\/?$/.test(window.location.pathname)) {
        mobileAction.setAttribute('aria-current', 'page');
      }
      nav.appendChild(mobileAction);
    }

    const setExpanded = (expanded) => {
      toggleButton.setAttribute('aria-expanded', String(expanded));
      toggleButton.setAttribute('aria-label', expanded ? 'Close navigation' : 'Open navigation');
    };
    toggleButton.addEventListener('click', (event) => {
      event.stopPropagation();
      const isOpen = nav.classList.toggle('open');
      setExpanded(isOpen);
      if (isOpen && event.detail === 0) nav.querySelector('a')?.focus();
    });
    nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
      nav.classList.remove('open');
      setExpanded(false);
    }));
    document.addEventListener('click', (event) => {
      if (!nav.classList.contains('open')) return;
      if (nav.contains(event.target) || toggleButton.contains(event.target)) return;
      nav.classList.remove('open');
      setExpanded(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('open')) {
        nav.classList.remove('open');
        setExpanded(false);
        toggleButton.focus();
      }
    });
    window.matchMedia('(min-width: 1121px)').addEventListener('change', (event) => {
      if (!event.matches) return;
      nav.classList.remove('open');
      setExpanded(false);
    });
  }

  const printButton = document.querySelector('[data-print-brief]');
  if (printButton) printButton.addEventListener('click', () => window.print());

  const form = document.getElementById('contact-form');
    if (new URLSearchParams(location.search).get('intent') === 'partner') { const el = document.getElementById('intent'); if (el) el.value = 'Contractor partnership'; }
  const feedback = document.getElementById('form-feedback');
  if (form && feedback) {
    const clearPreparedRequest = () => {
      feedback.replaceChildren();
      feedback.removeAttribute('data-state');
    };
    ['input', 'change', 'reset'].forEach((eventName) => {
      form.addEventListener(eventName, clearPreparedRequest);
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      clearPreparedRequest();
      const requiredIds = ['name', 'email', 'organization', 'facility', 'review-question'];
      const missing = requiredIds.some((id) => !document.getElementById(id)?.value.trim());
      const email = document.getElementById('email')?.value.trim() || '';
      if (missing) {
        feedback.dataset.state = 'error';
        feedback.textContent = 'Please complete the required practical scoping fields.';
        feedback.focus();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        feedback.dataset.state = 'error';
        feedback.textContent = 'Please enter a valid work email address.';
        feedback.focus();
        return;
      }

      const submitButton = form.querySelector('button[type="submit"]');
      const idleLabel = submitButton?.dataset.idleLabel || submitButton?.textContent || 'Prepare Evaluation Request';
      const loadingLabel = submitButton?.dataset.loadingLabel || 'Preparing request...';
      form.setAttribute('aria-busy', 'true');
      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = loadingLabel;
      }

      window.requestAnimationFrame(() => {
        try {
          const value = (id) => document.getElementById(id)?.value.trim() || '';
          const intent = value('intent') || 'Evaluation';
          const body = [`Intent: ${intent}`,
            `Name: ${value('name')}`,
            `Work email: ${email}`,
            `Organization: ${value('organization')}`,
            `System or facility type: ${value('facility')}`,
            `Review question: ${value('review-question')}`,
            value('role') ? `Role: ${value('role')}` : '',
            value('preferred-contact') ? `Preferred contact method: ${value('preferred-contact')}` : '',
          ].filter(Boolean).join('\n\n');
          const emailLink = document.createElement('a');
          emailLink.className = 'button secondary prepared-email-link';
          emailLink.href = `mailto:craig@neraium.com?subject=${encodeURIComponent('Neraium ' + intent)}&body=${encodeURIComponent(body)}`;
          emailLink.textContent = 'Open the prepared email';
          const status = document.createElement('span');
          status.textContent = 'Your email draft is ready. Review it in your email application, then choose send.';
          feedback.dataset.state = 'success';
          feedback.append(status, emailLink);
        } catch {
          feedback.dataset.state = 'error';
          feedback.textContent = 'The request could not be prepared. Please email craig@neraium.com directly.';
        } finally {
          form.removeAttribute('aria-busy');
          if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = idleLabel;
          }
          feedback.focus();
        }
      });
    });
  }
})();

/* Living multi-signal homepage demo: one pump, six signals, plain English. */
(() => {
  const root = document.getElementById('live-demo');
  const canvas = document.getElementById('demo-canvas');
  if (!root || !canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const statusEl = document.getElementById('demo-status');
  const minutesEl = document.getElementById('demo-minutes');
  const announcer = document.getElementById('demo-announcer');
  const breakBtn = document.getElementById('demo-break');
  const replayBtn = document.getElementById('demo-replay');
  const foundEl = root.querySelector('.demo-found');
  const chips = [...root.querySelectorAll('.demo-chip')];
  const steps = [...root.querySelectorAll('.demo-steps li')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  const AMBER = [240, 179, 94];
  const signals = [
    { short: 'Electricity', color: [34, 211, 238], base: 42, unit: 'kW', dec: 1, amp: 0.045, freq: 0.9, phase: 0.4 },
    { short: 'Water moved', color: [56, 189, 248], base: 312, unit: 'gal/min', dec: 0, amp: 0.03, freq: 0.7, phase: 2.1 },
    { short: 'Pressure', color: [45, 212, 191], base: 68, unit: 'psi', dec: 0, amp: 0.025, freq: 1.15, phase: 4.0 },
    { short: 'Temp. difference', color: [110, 231, 183], base: 11.2, unit: '°F', dec: 1, amp: 0.04, freq: 0.5, phase: 1.2 },
    { short: 'Valve position', color: [147, 197, 253], base: 72, unit: '% open', dec: 0, amp: 0.012, freq: 0.35, phase: 5.3 },
    { short: 'Vibration', color: [196, 181, 253], base: 0.08, unit: 'in/s', dec: 2, amp: 0.09, freq: 3.4, phase: 0.9 },
  ];
  const links = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [2, 4]];
  const HISTORY = 260;
  const SHIFT_MS = 2600;
  const FOUND_AFTER_MS = 5200;

  let phase = 'normal'; // normal | shift | found
  let demoTime = 0;
  let shiftStart = null;
  let autoBreakAt = 3000;
  let highlight = null;
  let running = false;
  let inView = false;
  let rafId = null;
  let lastFrame = null;
  let lastSample = -100;
  let shownMinutes = -1;
  const noise = signals.map(() => 0);
  let history = signals.map(() => []);

  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const shiftAmount = (t) => (shiftStart === null ? 0 : smooth((t - shiftStart) / SHIFT_MS));

  function wave(i, t) {
    const s = signals[i];
    const sec = t / 1000;
    return Math.sin(sec * s.freq * 2 + s.phase) * 0.55
      + Math.sin(sec * s.freq * 5.1 + s.phase * 1.7) * 0.3
      + noise[i] * 0.35;
  }
  function sample(i, t, shift) {
    const lift = i === 0 ? shift * 0.95 : 0;
    return wave(i, t) * 0.62 + lift;
  }
  function prefill(withShift) {
    history = signals.map(() => []);
    for (let k = HISTORY - 1; k >= 0; k--) {
      const t = demoTime - k * 42;
      const shift = withShift ? smooth((HISTORY - k - HISTORY * 0.52) / (HISTORY * 0.2)) : 0;
      signals.forEach((_, i) => history[i].push(sample(i, t, shift)));
    }
  }

  function setPhase(next) {
    phase = next;
    root.dataset.phase = next;
    statusEl.textContent = next === 'normal' ? 'Running as usual' : next === 'shift' ? 'Something shifted…' : 'Worth a look';
    const order = ['normal', 'shift', 'found'];
    steps.forEach((li) => {
      const idx = order.indexOf(li.dataset.step);
      const cur = order.indexOf(next);
      li.classList.toggle('is-active', idx === cur);
      li.classList.toggle('is-done', idx < cur);
      if (idx === cur) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    foundEl.setAttribute('aria-hidden', String(next !== 'found'));
    if (next === 'normal') {
      breakBtn.disabled = false;
      breakBtn.textContent = 'Break something';
    } else if (next === 'shift') {
      breakBtn.disabled = true;
      breakBtn.textContent = "Something's off…";
    } else {
      breakBtn.disabled = true;
      breakBtn.textContent = 'Caught it';
      announcer.textContent = 'Neraium caught a change. Same water moved. More electricity used. '
        + `${minutesEl.textContent} and kept happening. Worth a look.`;
    }
  }

  function breakSomething() {
    if (phase !== 'normal') return;
    shiftStart = demoTime;
    shownMinutes = -1;
    setPhase('shift');
    if (reduced.matches) {
      prefill(true);
      setPhase('found');
      draw();
    }
  }
  function reset(autoplay) {
    demoTime = 0;
    lastSample = -100;
    shiftStart = null;
    shownMinutes = -1;
    announcer.textContent = '';
    minutesEl.textContent = 'This started about 42 minutes ago';
    autoBreakAt = autoplay ? 3000 : Infinity;
    prefill(false);
    setPhase('normal');
    draw();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    const w = canvas.getBoundingClientRect().width;
    const h = canvas.getBoundingClientRect().height;
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);
    const labelW = w < 460 ? 86 : 112;
    const valueW = w < 460 ? 76 : 90;
    const x0 = labelW + 8;
    const dotX = w - valueW - 14;
    const top = 22;
    const laneH = (h - top - 8) / signals.length;
    const shift = phase === 'normal' ? 0 : (reduced.matches ? 1 : shiftAmount(demoTime));
    const centers = signals.map((_, i) => top + laneH * (i + 0.5));
    const dotY = signals.map((_, i) => {
      const v = history[i][history[i].length - 1] || 0;
      return centers[i] - v * laneH * 0.34;
    });

    ctx.font = '600 9px Inter, sans-serif';
    ctx.fillStyle = 'rgba(125,149,176,.8)';
    ctx.textAlign = 'left';
    ctx.fillText('A LITTLE WHILE AGO', x0, 12);
    ctx.textAlign = 'right';
    ctx.fillText('NOW', dotX + 4, 12);

    // Lane separators and time grid
    ctx.strokeStyle = 'rgba(29,58,92,.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < signals.length; i++) {
      ctx.beginPath(); ctx.moveTo(x0, top + laneH * i); ctx.lineTo(dotX + 8, top + laneH * i); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(29,58,92,.28)';
    for (let g = 1; g < 5; g++) {
      const gx = x0 + ((dotX - x0) * g) / 5;
      ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, h - 8); ctx.stroke();
    }

    // Electricity "before" level, once it has moved away from it
    if (shift > 0.03) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(AMBER, 0.45 * shift);
      ctx.beginPath(); ctx.moveTo(x0, centers[0]); ctx.lineTo(dotX, centers[0]); ctx.stroke();
      ctx.restore();
      ctx.font = '600 9px Inter, sans-serif';
      ctx.fillStyle = rgba(AMBER, 0.85 * shift);
      ctx.textAlign = 'left';
      ctx.fillText('BEFORE', x0 + 2, centers[0] + laneH * 0.42);
    }

    // Links between signals that move together
    links.forEach(([a, b], li) => {
      const isKey = a === 0 && b === 1;
      const involved = highlight === null || highlight === a || highlight === b;
      const bow = Math.min(64, (dotX - x0) * 0.22);
      const cx = dotX - bow;
      const cy = (dotY[a] + dotY[b]) / 2;
      let color = [34, 211, 238];
      let alpha = involved ? (highlight === null ? 0.34 : 0.85) : 0.06;
      let width = highlight !== null && involved ? 2 : 1.2;
      if (isKey && shift > 0.03) {
        color = mix(color, AMBER, shift);
        alpha = Math.max(alpha, 0.35 + shift * 0.55);
        width += shift * 2.4;
      }
      ctx.strokeStyle = rgba(color, alpha);
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(dotX, dotY[a]);
      ctx.quadraticCurveTo(cx, cy, dotX, dotY[b]);
      ctx.stroke();
      // Pulse travelling along the link
      if (!reduced.matches && involved) {
        const u = ((demoTime / 1600) + li * 0.23) % 1;
        const px = (1 - u) * (1 - u) * dotX + 2 * (1 - u) * u * cx + u * u * dotX;
        const py = (1 - u) * (1 - u) * dotY[a] + 2 * (1 - u) * u * cy + u * u * dotY[b];
        ctx.fillStyle = rgba(color, 0.9);
        ctx.beginPath(); ctx.arc(px, py, isKey && shift > 0.03 ? 3 : 2, 0, Math.PI * 2); ctx.fill();
      }
      if (isKey && phase === 'found') {
        const label = w < 460 ? 'stopped agreeing' : 'these two stopped agreeing';
        ctx.font = '700 10px Inter, sans-serif';
        const tw = ctx.measureText(label).width;
        const lx = Math.max(x0 + 4, cx - tw - 6);
        const ly = cy - 9;
        ctx.fillStyle = 'rgba(4,16,31,.88)';
        ctx.strokeStyle = rgba(AMBER, 0.65);
        ctx.lineWidth = 1;
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(lx - 6, ly - 4, tw + 12, 18, 9); else ctx.rect(lx - 6, ly - 4, tw + 12, 18); ctx.fill(); ctx.stroke();
        ctx.fillStyle = rgba(AMBER, 1);
        ctx.textAlign = 'left';
        ctx.fillText(label, lx, ly + 9);
      }
    });

    // Traces, labels, live dots and values
    signals.forEach((s, i) => {
      const dim = highlight !== null && highlight !== i;
      const color = i === 0 ? mix(s.color, AMBER, shift) : s.color;
      ctx.font = '650 11px Inter, sans-serif';
      ctx.fillStyle = dim ? 'rgba(169,191,214,.4)' : 'rgba(238,246,255,.92)';
      ctx.textAlign = 'left';
      const words = s.short.split(' ');
      if (w < 460 && words.length > 1) {
        ctx.fillText(words[0], 6, centers[i] - 2);
        ctx.fillText(words.slice(1).join(' '), 6, centers[i] + 11);
      } else {
        ctx.fillText(s.short, 6, centers[i] + 4);
      }
      const hist = history[i];
      ctx.strokeStyle = rgba(color, dim ? 0.16 : 0.95);
      ctx.lineWidth = highlight === i ? 3 : 2.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      hist.forEach((v, k) => {
        const x = x0 + ((dotX - x0) * k) / (HISTORY - 1);
        const y = centers[i] - v * laneH * 0.34;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      // Glow + dot
      ctx.fillStyle = rgba(color, dim ? 0.1 : 0.22);
      ctx.beginPath(); ctx.arc(dotX, dotY[i], 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(color, dim ? 0.35 : 1);
      ctx.beginPath(); ctx.arc(dotX, dotY[i], 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(238,246,255,.95)';
      ctx.beginPath(); ctx.arc(dotX, dotY[i], 1.6, 0, Math.PI * 2); ctx.fill();
      if (i === 0 && phase === 'found' && !reduced.matches) {
        const r = 8 + ((demoTime / 900) % 1) * 14;
        ctx.strokeStyle = rgba(AMBER, 0.55 * (1 - ((demoTime / 900) % 1)));
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(dotX, dotY[i], r, 0, Math.PI * 2); ctx.stroke();
      }
      const lift = i === 0 ? shift * 0.18 : 0;
      const value = s.base * (1 + wave(i, demoTime) * s.amp + lift);
      ctx.font = '600 10px "SFMono-Regular", Consolas, monospace';
      ctx.fillStyle = dim ? 'rgba(169,191,214,.4)' : rgba(color, 1);
      ctx.textAlign = 'left';
      ctx.fillText(`${value.toFixed(s.dec)} ${s.unit}`, dotX + 12, centers[i] + 4);
    });

    if (shift > 0.5) {
      ctx.font = '800 11px Inter, sans-serif';
      ctx.fillStyle = rgba(AMBER, Math.min(1, shift));
      ctx.textAlign = 'right';
      ctx.fillText('+18%', dotX - 12, Math.max(top + 10, dotY[0] - 10));
    }
  }

  function tick(now) {
    if (!running) return;
    if (lastFrame === null) lastFrame = now;
    const dt = Math.min(80, now - lastFrame);
    lastFrame = now;
    demoTime += dt;
    if (demoTime - lastSample >= 42) {
      lastSample = demoTime;
      signals.forEach((_, i) => {
        noise[i] = Math.max(-1, Math.min(1, noise[i] + (Math.random() - 0.5) * 0.35));
        history[i].push(sample(i, demoTime, shiftAmount(demoTime)));
        if (history[i].length > HISTORY) history[i].shift();
      });
    }
    if (phase === 'normal' && demoTime >= autoBreakAt) breakSomething();
    if (phase === 'shift' && demoTime - shiftStart >= FOUND_AFTER_MS) setPhase('found');
    if (shiftStart !== null) {
      const mins = Math.min(59, Math.round(6 + ((demoTime - shiftStart) / 1000) * 7));
      if (mins !== shownMinutes) {
        shownMinutes = mins;
        minutesEl.textContent = `This started about ${mins} minutes ago`;
      }
    }
    draw();
    rafId = requestAnimationFrame(tick);
  }
  function start() {
    if (running || reduced.matches) return;
    running = true;
    lastFrame = null;
    rafId = requestAnimationFrame(tick);
  }
  function stop() {
    running = false;
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
  }

  breakBtn.addEventListener('click', breakSomething);
  replayBtn.addEventListener('click', () => {
    reset(!reduced.matches);
    if (inView) start();
  });
  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const idx = Number(chip.dataset.signal);
      highlight = highlight === idx ? null : idx;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(Number(c.dataset.signal) === highlight)));
      draw();
    });
  });

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);

  if (reduced.matches) {
    // Static final state; Replay returns to the start, Break something jumps to the end.
    prefill(true);
    shiftStart = 0;
    setPhase('found');
    announcer.textContent = '';
    resize();
  } else {
    reset(true);
    resize();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        inView = entries[0].isIntersecting;
        if (inView && !document.hidden) start(); else stop();
      }, { threshold: 0.2 }).observe(root);
    } else {
      inView = true;
      start();
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else if (inView) start();
    });
  }
  reduced.addEventListener?.('change', (event) => {
    if (event.matches) { stop(); prefill(phase !== 'normal'); draw(); }
    else if (inView) start();
  });
})();
