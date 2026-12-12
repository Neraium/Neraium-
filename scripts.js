(() => {
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  document.documentElement.classList.add('js');
  const header = document.querySelector('.site-header');
  const nav = document.getElementById('main-navigation');
  const toggleButton = document.querySelector('.nav-toggle');
  if (nav && toggleButton) {
    const mobileViewport = window.matchMedia('(max-width: 1120px)');
    const background = document.querySelectorAll('main, footer, .skip-link');
    const setExpanded = (expanded) => {
      nav.classList.toggle('open', expanded);
      toggleButton.setAttribute('aria-expanded', String(expanded));
      toggleButton.setAttribute('aria-label', expanded ? 'Close navigation' : 'Open navigation');
      document.body.classList.toggle('navigation-open', expanded);
      document.documentElement.classList.toggle('navigation-open', expanded);
      background.forEach(element => { element.inert = expanded; });
    };
    toggleButton.addEventListener('click', (event) => {
      const expanded = toggleButton.getAttribute('aria-expanded') !== 'true';
      setExpanded(expanded);
      if (expanded && event.detail === 0) nav.querySelector('a')?.focus({ preventScroll: true });
    });
    nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setExpanded(false)));
    document.addEventListener('click', (event) => {
      if (nav.classList.contains('open') && !header.contains(event.target)) setExpanded(false);
    });
    document.addEventListener('keydown', (event) => {
      if (!nav.classList.contains('open')) return;
      if (event.key === 'Escape') { setExpanded(false); toggleButton.focus({ preventScroll: true }); }
      if (event.key === 'Tab') {
        const focusable = [...header.querySelectorAll('a, button')].filter(element => element.getClientRects().length);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus({ preventScroll: true }); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus({ preventScroll: true }); }
      }
    });
    mobileViewport.addEventListener('change', () => setExpanded(false));
  }

  const map = document.querySelector('[data-system-map]');
  if (map) {
    const canvas = map.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const controls = [...map.querySelectorAll('[data-system]')];
    const title = map.querySelector('[data-map-title]');
    const description = map.querySelector('[data-map-copy]');
    const systems = {
      power: {
        title: 'Higher demand at comparable load',
        copy: 'When electrical demand rises at comparable equipment load, investigate where additional power is being drawn.',
        focus: ['power', 'flow'],
      },
      flow: {
        title: 'More power for the same flow',
        copy: 'When power rises at comparable flow and load, engineers can investigate the pump and the equipment it serves.',
        focus: ['power', 'flow', 'cooling'],
      },
      cooling: {
        title: 'Less cooling at comparable flow',
        copy: 'If temperature difference shrinks while flow holds steady, engineers can investigate heat transfer and the equipment served by the loop.',
        focus: ['flow', 'cooling', 'production'],
      },
      production: {
        title: 'Cooling behavior shifts with production',
        copy: 'If cooling demand rises at comparable production throughput, engineers can investigate whether the process or its supporting utilities have changed.',
        focus: ['cooling', 'production'],
      },
    };

    // Project a shared floor plane. All equipment, routes and motion use the same coordinates.
    const project = ([x, y, z = 0]) => [329 + (x - y) * .79, 45 + (x + y) * .39 - z];
    const equipment = {
      power: { x: 88, y: 105, label: 'Power supply', caption: [85, 39], leader: [88, 106, 56] },
      flow: { x: 248, y: 92, label: 'Pump & flow', caption: [460, 36], leader: [253, 92, 53] },
      cooling: { x: 317, y: 227, label: 'Cooling loop', caption: [454, 285], leader: [355, 211, 56] },
      production: { x: 178, y: 313, label: 'Production', caption: [55, 299], leader: [140, 313, 48] },
    };
    const routes = [
      { ends: ['power', 'flow'], color: '#a9c3e6', points: [[107,105,5],[193,105,5],[193,92,5],[217,92,5]] },
      { ends: ['flow', 'cooling'], color: '#91c9ee', points: [[270,97,5],[330,97,5],[330,194,5]] },
      { ends: ['cooling', 'production'], color: '#9ebfbd', points: [[306,247,5],[306,315,5],[215,315,5]] },
    ];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = 'flow';
    let visible = true;
    let frame = 0;
    let motionStart;

    const path = (points, color, width = 1) => {
      ctx.beginPath();
      points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    const polygon = (points, fill, stroke) => {
      const projected = points.map(project);
      ctx.beginPath();
      projected.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    const box = (x, y, w, d, h, activeNode, selected, z = 0) => {
      const stroke = selected ? '#d6f990' : activeNode ? '#9fb8ca' : '#637993';
      polygon([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]], activeNode ? '#293d50' : '#1c2c44', stroke);
      polygon([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]], activeNode ? '#354e62' : '#23374e', stroke);
      polygon([[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]], selected ? '#718957' : '#415d73', stroke);
    };
    const drawEquipment = (key, node) => {
      const { x, y } = node;
      const linked = systems[active].focus.includes(key);
      const selected = key === active;
      const baseStroke = selected ? '#b3d67a' : '#465e77';
      polygon([[x-46,y-40],[x+47,y-40],[x+47,y+40],[x-46,y+40]], selected ? '#283949' : '#18273c', baseStroke);
      if (key === 'power') {
        box(x-28,y-22,22,45,51,linked,selected);
        box(x-2,y-21,18,44,39,linked,selected);
        for (let row = 0; row < 3; row++) {
          path([[x-24,y+23,18+row*8],[x-11,y+23,18+row*8]].map(project), '#aec5d2');
        }
      }
      if (key === 'flow') {
        box(x-32,y-17,59,33,8,linked,selected);
        box(x-22,y-9,34,20,23,linked,selected,8);
        box(x-4,y-14,22,29,33,linked,selected,8);
        path([[x-30,y,18],[x-13,y,18],[x-13,y-15,18]].map(project), '#c9e3f0', 2);
      }
      if (key === 'cooling') {
        box(x-29,y-22,59,44,42,linked,selected);
        for (let row = 0; row < 4; row++) {
          path([[x-22,y+22,9+row*7],[x+22,y+22,9+row*7]].map(project), '#9db9d2');
        }
        polygon([[x-19,y-12,42],[x+17,y-12,42],[x+17,y+10,42],[x-19,y+10,42]], '#1f3249', '#9db9d2');
      }
      if (key === 'production') {
        box(x-33,y-19,65,39,8,linked,selected);
        box(x-25,y-15,16,30,29,linked,selected,8);
        box(x+9,y-15,16,30,23,linked,selected,8);
        path([[x-11,y+8,12],[x+13,y+8,12]].map(project), '#c9e3f0', 3);
      }
    };
    const pulse = (points, progress) => {
      const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
      let distance = progress * lengths.reduce((sum, length) => sum + length, 0);
      const segment = lengths.findIndex(length => {
        if (distance <= length) return true;
        distance -= length;
        return false;
      });
      if (segment < 0) return;
      const [x, y] = points[segment];
      const [nextX, nextY] = points[segment + 1];
      const ratio = distance / lengths[segment];
      ctx.beginPath();
      ctx.arc(x + (nextX - x) * ratio, y + (nextY - y) * ratio, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#e9ffb8';
      ctx.fill();
    };
    const draw = (time = 0) => {
      ctx.clearRect(0, 0, 660, 438);
      for (let line = 0; line <= 420; line += 20) {
        path([[0,line],[420,line]].map(project), '#20324c', .7);
        path([[line,0],[line,420]].map(project), '#20324c', .7);
      }
      polygon([[35,32],[397,32],[397,389],[35,389]], '#15253a', '#526983');
      for (let line = 55; line <= 380; line += 24) {
        path([[35,line],[397,line]].map(project), '#2b4059', .7);
        path([[line,32],[line,389]].map(project), '#2b4059', .7);
      }
      routes.forEach((route, index) => {
        const enabled = route.ends.every(key => systems[active].focus.includes(key));
        const points = route.points.map(project);
        path(points, '#081222', 8);
        path(points, enabled ? '#c6ee83' : route.color, enabled ? 3.8 : 1.7);
        if (enabled && !reducedMotion.matches) pulse(points, ((time / 3300) + index * .22) % 1);
      });
      Object.entries(equipment).forEach(([key,node]) => drawEquipment(key,node));
      Object.entries(equipment).forEach(([key,node]) => {
        const { label, caption, leader } = node;
        const [left, top] = caption;
        const [x, y] = project(leader);
        const selected = key === active;
        const color = selected ? '#d6f990' : '#c3d3e7';
        ctx.font = '700 20px Manrope, Arial, sans-serif';
        const width = ctx.measureText(label).width + 25;
        const edge = x < left ? left : left + width;
        path([[x,y],[edge+(x < left ? -14 : 14),top+19],[edge,top+19]], color, 1.1);
        ctx.fillStyle = '#101e32';
        ctx.fillRect(left, top, width, 38);
        ctx.strokeStyle = selected ? '#b3d67a' : '#566e89';
        ctx.strokeRect(left, top, width, 38);
        ctx.fillStyle = color;
        ctx.fillText(label, left + 12, top + 26);
      });
    };
    const animate = time => {
      motionStart ??= time;
      const elapsed = time - motionStart;
      draw(elapsed);
      if (elapsed < 4000) frame = requestAnimationFrame(animate);
    };
    const updateMotion = () => {
      cancelAnimationFrame(frame);
      motionStart = undefined;
      if (!ctx) return;
      draw();
      if (visible && !document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(animate);
    };
    for (const button of controls) {
      button.addEventListener('click', () => {
        active = button.dataset.system;
        controls.forEach(control => control.setAttribute('aria-pressed', String(control === button)));
        title.textContent = systems[active].title;
        description.textContent = systems[active].copy;
        updateMotion();
      });
    }
    if (ctx) {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = 660 * ratio;
      canvas.height = 438 * ratio;
      ctx.scale(ratio, ratio);
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting;
          updateMotion();
        }).observe(canvas);
      }
      reducedMotion.addEventListener('change', updateMotion);
      document.addEventListener('visibilitychange', updateMotion);
      updateMotion();
      document.fonts.ready.then(() => { if (reducedMotion.matches) draw(); });
    }
  }

  const form = document.getElementById('contact-form');
  const feedback = document.getElementById('form-feedback');
  if (!form || !feedback) return;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Checking availability…';
  document.getElementById('intake-description').textContent = 'Checking online submission availability.';
  let online = false;
  let token = '';
  let widget;
  const showStatus = (state, message) => {
    feedback.replaceChildren();
    feedback.dataset.state = state;
    feedback.textContent = message;
    feedback.focus();
  };
  const useEmailDraft = () => {
    online = false;
    button.textContent = 'Prepare email draft';
    document.getElementById('intake-description').textContent = 'You can prepare an email draft with your details and send it from your email app.';
    document.getElementById('contact-challenge').hidden = true;
    document.getElementById('form-transparency').firstChild.textContent = 'Review the draft before sending. See our ';
  };
  form.addEventListener('input', () => {
    // An edited inquiry must never open an outdated prepared draft.
    if (feedback.dataset.state === 'ready') {
      feedback.replaceChildren();
      delete feedback.dataset.state;
    }
  });
  const tiers = { essential: 'Essential', professional: 'Professional', advanced: 'Advanced', enterprise: 'Enterprise' };
  const query = new URLSearchParams(window.location.search);
  const industry = query.get('industry');
  const industryLabels = { 'water-wastewater': 'Municipal water / wastewater', hospitality: 'Hospitality / resorts infrastructure', infrastructure: 'Broader infrastructure' };
  if (Object.hasOwn(industryLabels, industry)) document.getElementById('facility').value = industryLabels[industry];
  const tier = query.get('tier');
  if (Object.hasOwn(tiers, tier)) {
    document.getElementById('tier-field').hidden = false;
    document.getElementById('tier').value = tiers[tier];
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  fetch('/api/contact-config', { signal: controller.signal, cache: 'no-store' })
    .then(async (response) => response.ok ? response.json() : { enabled: false })
    .then((config) => {
      if (config.enabled !== true || typeof config.siteKey !== 'string' || !config.siteKey.trim()) {
        document.getElementById('intake-description').textContent = 'Online submission is currently unavailable. Prepare an email draft with your details, then send it from your email app.';
        return;
      }
      online = true;
      button.textContent = 'Send inquiry';
      document.getElementById('intake-description').textContent = 'Send a business inquiry directly to Neraium.';
      document.getElementById('form-transparency').firstChild.textContent = 'Your inquiry is processed through Cloudflare and sent to Neraium by email. See our ';
      const challenge = document.getElementById('contact-challenge');
      challenge.hidden = false;
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.onload = () => {
        try {
          widget = window.turnstile.render(challenge, {
            sitekey: config.siteKey, action: 'evaluation', theme: 'light', size: challenge.clientWidth < 300 ? 'compact' : 'flexible',
            callback: (value) => { token = value; },
            'expired-callback': () => { token = ''; },
            'timeout-callback': () => { token = ''; },
            'error-callback': () => { token = ''; useEmailDraft(); showStatus('error', 'Security verification is unavailable. You can prepare an email draft.'); },
          });
        } catch {
          useEmailDraft();
          showStatus('error', 'Security verification could not start. Please reload or email craig@neraium.com.');
        }
      };
      script.onerror = () => {
        useEmailDraft();
        showStatus('error', 'Security verification could not load. Please email craig@neraium.com.');
      };
      document.head.appendChild(script);
    }).catch(() => {
      document.getElementById('intake-description').textContent = 'Online submission could not be checked. You can prepare an email draft instead.';
    })
    .finally(() => {
      clearTimeout(timeout);
      if (!online) button.textContent = 'Prepare email draft';
      button.disabled = false;
    });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.getAttribute('aria-busy') === 'true') return;
    if (!form.reportValidity()) return;
    const value = (id) => document.getElementById(id)?.value.trim() || '';
    const data = Object.fromEntries(['name', 'email', 'organization', 'role', 'facility'].map(key => [key, value(key)]));
    const system = value('system');
    if (![...Object.values(data), system].every(Boolean)) {
      showStatus('error', 'Please complete the required fields.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      showStatus('error', 'Please enter a valid work email address.');
      return;
    }
    if (value('website')) {
      showStatus('error', 'The request could not be accepted. Please email Neraium directly.');
      return;
    }
    const details = [
      ['Service or system of interest', system],
      ['Available signals', value('signals')],
      ['Data source', value('source')],
      ['Pricing tier', value('tier')],
    ].filter(([,field]) => field).map(([label,field]) => `${label}: ${field}`);
    // Keep the deployed Worker contract and its 600-character free-text limit.
    data['review-question'] = details.join('\n');
    if (!online) {
      const body = [
        `Name: ${data.name}`,
        `Work email: ${data.email}`,
        `Organization: ${data.organization}`,
        `Role: ${data.role}`,
        `Industry and facility type: ${data.facility}`,
        ...details,
      ].join('\r\n');
      showStatus('ready', 'Your email draft is ready. Your details have not been sent. Open the draft in your email app, review it, and send it when ready.');
      const draft = document.createElement('a');
      draft.className = 'button secondary prepared-email-link';
      draft.textContent = 'Open email draft';
      draft.href = `mailto:craig@neraium.com?subject=${encodeURIComponent('Neraium Partner Inquiry')}&body=${encodeURIComponent(body)}`;
      feedback.appendChild(draft);
      return;
    }
    if (online && !token) { showStatus('error', 'Please complete the security verification before sending.'); return; }
    form.setAttribute('aria-busy', 'true');
    button.disabled = true;
    button.textContent = 'Sending request…';
    const diagnosticId = crypto.randomUUID();
    let transportDiagnosticReported = false;
    try {
      let response;
      try {
        response = await fetch('/api/contact', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Contact-Diagnostic-Id': diagnosticId },
          body: JSON.stringify({ ...data, website: '', token }), signal: AbortSignal.timeout(25000),
        });
      } catch (error) {
        console.warn(JSON.stringify({ event: 'contact_frontend_diagnostic', diagnosticId, stage: 'request_transport', category: error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network_error' }));
        transportDiagnosticReported = true;
        throw error;
      }
      let result;
      try { result = await response.json(); }
      catch {
        console.warn(JSON.stringify({ event: 'contact_frontend_diagnostic', diagnosticId: response.headers.get('X-Contact-Diagnostic-Id') || diagnosticId, stage: 'response_decode', category: 'invalid_json', responseStatus: response.status }));
        const error = new Error('The delivery response could not be read. Please check with Neraium before retrying.');
        error.publicMessage = true;
        throw error;
      }
      if (!response.ok || result.accepted !== true) {
        console.warn(JSON.stringify({ event: 'contact_frontend_diagnostic', diagnosticId: response.headers.get('X-Contact-Diagnostic-Id') || diagnosticId, stage: response.ok ? 'acceptance_contract' : 'server_response', category: response.ok ? 'acceptance_not_confirmed' : 'http_error', responseStatus: response.status }));
        const messages = { 400: 'Please check the fields and complete a new security verification.', 429: 'Too many requests. Please wait a minute before trying again.', 503: 'Online submission is unavailable. Please email craig@neraium.com.' };
        const error = new Error(messages[response.status] || 'Submission could not be confirmed. Please email craig@neraium.com.');
        error.publicMessage = true;
        throw error;
      }
      console.info(JSON.stringify({ event: 'contact_frontend_diagnostic', diagnosticId: response.headers.get('X-Contact-Diagnostic-Id') || diagnosticId, stage: 'acceptance_contract', category: 'accepted_for_delivery', responseStatus: response.status }));
      showStatus('success', 'Your request was accepted for email delivery. Watch your inbox for a follow-up about fit and next steps.');
      form.reset();
      if (Object.hasOwn(tiers, tier)) document.getElementById('tier').value = tiers[tier];
    } catch (error) {
      if (!error.publicMessage && !transportDiagnosticReported) {
        console.warn(JSON.stringify({ event: 'contact_frontend_diagnostic', diagnosticId, stage: 'request_transport', category: error.name === 'TimeoutError' || error.name === 'AbortError' ? 'timeout' : 'network_error' }));
      }
      const message = error.name === 'TimeoutError' || error.name === 'AbortError' ? 'Delivery could not be confirmed. Please email craig@neraium.com before retrying.' : 'Submission could not be confirmed. Please retry or email craig@neraium.com.';
      // Only display a known server response; never interpolate arbitrary HTML.
      useEmailDraft();
      showStatus('error', `${error.publicMessage ? error.message : message} Your details are preserved. You can prepare an email draft. If delivery is uncertain, check with Neraium before sending again.`);
    } finally {
      token = '';
      form.removeAttribute('aria-busy');
      button.disabled = false;
      button.textContent = online ? 'Send inquiry' : 'Prepare email draft';
      if (online && window.turnstile && widget !== undefined) {
        try { window.turnstile.reset(widget); } catch {
          useEmailDraft();
          if (feedback.dataset.state !== 'success') showStatus('error', 'Security verification could not be restarted. Your details are preserved. Please reload or email craig@neraium.com.');
        }
      }
    }
  });
})();
