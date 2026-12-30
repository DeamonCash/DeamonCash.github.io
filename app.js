(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  /* ---------- Theme ---------- */
  $('.theme-toggle')?.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('portfolio-theme', next); } catch {}
  });

  /* ---------- Top bar + active section ---------- */
  const bar = $('#topbar');
  const links = $$('.nav a');
  const sections = links.map(a => $(a.getAttribute('href')));
  const onScroll = () => {
    bar.classList.toggle('scrolled', scrollY > 24);
    const y = innerHeight * 0.4;
    let current = -1;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top < y) current = i; });
    links.forEach((a, i) => a.classList.toggle('active', i === current));
    updateTimeline();
  };

  /* ---------- Experience: soft light that follows the scroll, down to the last role ---------- */
  const rail = $('#exp-rail');
  const glow = rail?.querySelector('.timeline-glow');
  const roles = rail ? [...rail.querySelectorAll('.role')] : [];
  const timelines = rail ? [...rail.querySelectorAll('.timeline')] : [];
  function updateTimeline() {
    if (!rail || !roles.length) return;
    const box = rail.getBoundingClientRect();
    const mid = r => r.top + r.height / 2 - box.top;
    const dots = roles.map(r => r.querySelector('.role-dot').getBoundingClientRect());
    const first = dots[0], lastDot = dots[dots.length - 1];
    const x = first.left + first.width / 2 - box.left;
    const top = mid(first), end = mid(lastDot);
    rail.style.setProperty('--rail-x', x + 'px');
    rail.style.setProperty('--rail-top', top + 'px');
    // one line segment per company: cut between companies; a single-role company gets a line coming up from below
    timelines.forEach(tl => {
      const tb = tl.getBoundingClientRect();
      const ds = [...tl.querySelectorAll('.role-dot')].map(d => d.getBoundingClientRect());
      const t0 = ds[0].top + ds[0].height / 2 - tb.top;
      const t1 = ds[ds.length - 1].top + ds[ds.length - 1].height / 2 - tb.top;
      tl.style.setProperty('--seg-x', (ds[0].left + ds[0].width / 2 - tb.left) + 'px');
      tl.style.setProperty('--seg-top', t0 + 'px');
      tl.style.setProperty('--seg-h', ds.length > 1 ? (t1 - t0) + 'px' : '0px');
    });
    // the gap between companies, relative to the glow's top
    const firstTl = timelines[0];
    const fd = firstTl ? [...firstTl.querySelectorAll('.role-dot')].pop().getBoundingClientRect() : lastDot;
    const gapStart = mid(fd) - top, gapEnd = end - top;
    glow.style.setProperty('--gs', gapStart + 'px');
    glow.style.setProperty('--ge', gapEnd + 'px');
    const target = innerHeight * 0.55 - box.top;
    const h = Math.max(0, Math.min(end - top, target - top));
    glow.style.setProperty('--glow', h + 'px');
    roles.forEach((r, i) => r.classList.toggle('lit', mid(dots[i]) <= top + h + 1));
    rail.classList.toggle('in-gap', h > gapStart + 6 && h < gapEnd - 6);
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  /* ---------- Reveal on scroll ---------- */
  const reveals = $$('.reveal');
  if (reduced || !('IntersectionObserver' in window)) {
    reveals.forEach(el => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver(entries => {
      let i = 0;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.style.setProperty('--d', (i++ * 0.08) + 's');
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });
    reveals.forEach(el => io.observe(el));
  }

  /* ---------- Count-up stats ---------- */
  if (!reduced) {
    const co = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target, end = +el.dataset.count, t0 = performance.now(), dur = 1200;
        const tick = now => {
          const p = Math.min(1, (now - t0) / dur), k = 1 - Math.pow(1 - p, 4);
          el.textContent = Math.round(end * k);
          if (p < 1) requestAnimationFrame(tick);
        };
        el.textContent = '0';
        requestAnimationFrame(tick);
        co.unobserve(el);
      }
    }, { threshold: 0.6 });
    $$('[data-count]').forEach(c => co.observe(c));
  }

  /* ---------- Hero parallax ---------- */
  const stage = $('#orbit-stage');
  if (stage && !reduced && matchMedia('(pointer: fine)').matches) {
    addEventListener('pointermove', e => {
      stage.style.setProperty('--mx', ((e.clientX / innerWidth - 0.5) * 14).toFixed(1) + 'px');
      stage.style.setProperty('--my', ((e.clientY / innerHeight - 0.5) * 10).toFixed(1) + 'px');
    }, { passive: true });
  }

  /* ---------- Optional hero loop: inactive until data-enabled="true" ---------- */
  const loop = $('#hero-loop');
  const saveData = navigator.connection && navigator.connection.saveData;
  if (loop && stage && loop.dataset.enabled === 'true' && !reduced && !saveData) {
    fetch(loop.dataset.src, { method: 'HEAD' }).then(r => {
      if (!r.ok) return;
      if (+r.headers.get('content-length') > 8 * 1024 * 1024) { console.warn('hero-loop.mp4 is over 8 MB, skipped'); return; }
      loop.src = loop.dataset.src;
      loop.addEventListener('canplay', () => {
        stage.dataset.loop = loop.dataset.mode || 'background';
        loop.classList.add('ready');
        loop.play().catch(() => {});
      }, { once: true });
      loop.load();
      new IntersectionObserver(([e]) => { e.isIntersecting ? loop.play().catch(() => {}) : loop.pause(); }).observe(loop);
    }).catch(() => {});
  }

  /* ---------- Tools marquee: hover right → scrolls right, faster near the edge ---------- */
  const marquee = $('#marquee'), track = $('#marquee-track');
  if (marquee && track) {
    const items = [...track.children];
    for (let k = 0; k < 2; k++) items.forEach(n => { const c = n.cloneNode(true); c.setAttribute('aria-hidden', 'true'); track.appendChild(c); });
    const base = -28;              // px/s when idle (drifts left)
    let v = base, target = base, x = 0, last = performance.now(), width = 0, dragging = false, dragX = 0;
    const measure = () => { width = track.scrollWidth / 3; };
    measure(); addEventListener('resize', measure);
    marquee.addEventListener('pointermove', e => {
      const r = marquee.getBoundingClientRect();
      const t = ((e.clientX - r.left) / r.width) * 2 - 1;          // -1 … 1
      const dead = 0.12;
      const s = Math.abs(t) < dead ? 0 : Math.sign(t) * ((Math.abs(t) - dead) / (1 - dead));
      target = s === 0 ? 0 : Math.sign(s) * (40 + Math.pow(Math.abs(s), 1.6) * 900);
      if (dragging) { x += e.clientX - dragX; dragX = e.clientX; }
    });
    marquee.addEventListener('pointerleave', () => { target = base; dragging = false; });
    marquee.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { dragging = true; dragX = e.clientX; target = 0; } });
    addEventListener('pointerup', () => { if (dragging) { dragging = false; target = base; } });
    const loop = now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      v += (target - v) * Math.min(1, dt * 4);
      if (!reduced) x += v * dt;
      if (width) { x = ((x % width) + width) % width - width; }
      track.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /* ---------- NOVA: demo video first, then screen ---------- */
  const novaBtns = $$('[data-nova]');
  const video = $('.nova-video');
  const views = { video: $('.nova-video-view'), shot: $('.nova-shot-view') };
  function showNova(which, play) {
    novaBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nova === which)));
    views.video.hidden = which !== 'video';
    views.shot.hidden = which !== 'shot';
    if (which === 'video' && play) video.play().catch(() => {});
    if (which !== 'video') video.pause();
  }
  novaBtns.forEach(b => b.addEventListener('click', () => showNova(b.dataset.nova, true)));
  $('[data-nova-play]')?.addEventListener('click', () => { showNova('video', true); video.currentTime = 0; video.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); });
  if (video && !reduced) {
    new IntersectionObserver(([e]) => {
      if (views.video.hidden) return;
      if (e.isIntersecting) video.play().catch(() => {}); else video.pause();
    }, { threshold: 0.5 }).observe(video);
  }
  video?.addEventListener('click', () => { video.paused ? video.play() : video.pause(); });

  /* ---------- Modals: credentials + academic projects ---------- */
  const modal = $('#credential-modal'), modalBody = $('#modal-body'), modalTitle = $('#modal-title');
  const wireLang = scope => scope.querySelectorAll('[data-lang]').forEach(box => {
    const btns = box.querySelectorAll('[data-pane]');
    btns.forEach(b => b.addEventListener('click', () => {
      btns.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      box.querySelectorAll('[data-pane-id]').forEach(p => p.hidden = p.dataset.paneId !== b.dataset.pane);
    }));
  });
  const openTpl = (id, title) => {
    const tpl = document.getElementById(id);
    if (!tpl || !modal.showModal) return;
    modalBody.replaceChildren(tpl.content.cloneNode(true));
    modalTitle.textContent = title;
    wireLang(modalBody);
    modal.showModal();
    modal.scrollTop = 0;
  };
  $$('[data-credential]').forEach(b => b.addEventListener('click', () => openTpl('tpl-' + b.dataset.credential, 'Credential')));
  $$('[data-project]').forEach(b => b.addEventListener('click', () => openTpl('proj-' + b.dataset.project, 'Academic project')));
  const resumeModal = $('#resume-modal');
  ['#resume-open', '#resume-thumb'].forEach(id => $(id)?.addEventListener('click', () => resumeModal.showModal()));
  $$('.modal').forEach(m => {
    m.querySelector('.modal-close').addEventListener('click', () => m.close());
    m.addEventListener('click', e => { if (e.target === m) m.close(); });
  });

  /* ---------- Education cards grow to show details ---------- */
  const eduCards = $$('.edu-card');
  const setOpen = (card, open) => {
    card.classList.toggle('open', open);
    const t = card.querySelector('.g-toggle');
    t.setAttribute('aria-expanded', String(open));
    t.querySelector('span').textContent = open ? 'Close' : 'Details';
  };
  eduCards.forEach(card => {
    card.addEventListener('click', e => {
      if (e.target.closest('[data-credential], a')) return;
      const open = e.target.closest('.g-toggle') ? !card.classList.contains('open') : true;
      eduCards.forEach(c => setOpen(c, c === card && open));
      if (open && matchMedia('(max-width: 1080px)').matches) setTimeout(() => card.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', inline: 'start', block: 'nearest' }), 60);
    });
  });

  /* ---------- Certificates slider ---------- */
  const slider = $('#cert-slider');
  if (slider) {
    const btns = $$('.slide-btn');
    const sync = () => {
      const max = slider.scrollWidth - slider.clientWidth - 2;
      btns[0].disabled = slider.scrollLeft <= 2;
      btns[1].disabled = slider.scrollLeft >= max;
      slider.classList.toggle('at-end', slider.scrollLeft >= max);
    };
    btns.forEach(b => b.addEventListener('click', () => {
      const card = slider.querySelector('.g-card');
      const step = card ? card.getBoundingClientRect().width + 12 : 260;
      slider.scrollBy({ left: +b.dataset.slide * step * 2, behavior: reduced ? 'auto' : 'smooth' });
    }));
    slider.addEventListener('scroll', sync, { passive: true });
    addEventListener('resize', sync);
    sync();
  }

  /* ---------- Anime episode: load YouTube only on click ---------- */
  const animeMedia = $('#anime-media');
  const playAnime = () => {
    if (!animeMedia || animeMedia.querySelector('iframe')) return;
    const f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/QELtkW82TlY?autoplay=1&rel=0';
    f.title = 'In My Place, Episode 1 — Think Carefully';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    animeMedia.replaceChildren(f);
  };
  $('#anime-play')?.addEventListener('click', playAnime);
  $('[data-anime-play]')?.addEventListener('click', () => { playAnime(); animeMedia.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); });

  /* ---------- Copy email ---------- */
  $$('[data-copy]').forEach(btn => btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(btn.dataset.copy); btn.textContent = 'Copied ✓'; }
    catch { btn.textContent = 'Select & copy'; }
    setTimeout(() => btn.textContent = 'Copy', 1800);
  }));

  /* ---------- Wake the free Render server early so “Drive it live” is ready ---------- */
  const wake = () => fetch('https://rover-lab-deamoncash.onrender.com/api/health', { mode: 'no-cors', cache: 'no-store' }).catch(() => {});
  ('requestIdleCallback' in window ? requestIdleCallback : f => setTimeout(f, 1500))(wake);

  /* ---------- Rover Lab generative visual ---------- */
  const cv = $('#lab-canvas');
  if (cv) {
    const ctx = cv.getContext('2d');
    const W = cv.width = 1100, H = cv.height = 880;
    const rocks = Array.from({ length: 46 }, (_, i) => ({ x: (i * 977) % W, y: 380 + ((i * 613) % 480), r: 4 + (i * 37) % 14 }));
    const goal = { x: W * 0.78, y: H * 0.42 };
    let t = 260, visible = false;
    const draw = () => {
      const dark = root.dataset.theme === 'dark';
      const ink = dark ? 'rgba(241,237,228,' : 'rgba(40,28,18,';
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 15; k++) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 16) {
          const y = 250 + k * 44 + Math.sin(x / 160 + k * .7) * 18 + Math.sin(x / 61 + k) * 6;
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = ink + (0.06 + k * 0.008) + ')';
        ctx.stroke();
      }
      rocks.forEach(r => { ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.fillStyle = ink + '.12)'; ctx.fill(); });
      const pulse = (Math.sin(t / 18) + 1) / 2;
      ctx.beginPath(); ctx.ellipse(goal.x, goal.y + 30, 46 + pulse * 18, 14 + pulse * 6, 0, 0, 7);
      ctx.strokeStyle = `rgba(230,120,30,${0.8 - pulse * 0.5})`; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(goal.x, goal.y, 10, 0, 7); ctx.fillStyle = '#e6781e'; ctx.fill();
      const p = (t % 600) / 600;
      const path = s => ({ x: 120 + s * (goal.x - 160), y: 720 - s * (720 - goal.y - 30) + Math.sin(s * 9) * 40 * (1 - s) });
      ctx.setLineDash([3, 9]); ctx.beginPath();
      for (let s = 0; s <= p; s += 0.01) { const q = path(s); s ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }
      ctx.strokeStyle = dark ? 'rgba(125,143,255,.9)' : 'rgba(35,64,255,.85)'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
      const r = path(p), r2 = path(Math.min(1, p + 0.01));
      const a = Math.atan2(r2.y - r.y, r2.x - r.x);
      for (let i = -2; i <= 2; i++) {
        const ang = a + i * 0.22, len = 190 + Math.sin(t / 9 + i) * 20;
        ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + Math.cos(ang) * len, r.y + Math.sin(ang) * len);
        ctx.strokeStyle = 'rgba(40,190,230,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.beginPath(); ctx.arc(r.x + Math.cos(ang) * len, r.y + Math.sin(ang) * len, 4, 0, 7); ctx.fillStyle = 'rgba(40,190,230,.9)'; ctx.fill();
      }
      ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(a);
      ctx.fillStyle = dark ? '#f1ede4' : '#1d1a17';
      ctx.beginPath(); ctx.roundRect(-30, -20, 60, 40, 9); ctx.fill();
      ctx.fillStyle = '#e6781e'; ctx.fillRect(18, -14, 6, 28);
      ctx.restore();
      ctx.font = '500 22px "Geist Mono", monospace'; ctx.fillStyle = ink + '.6)';
      ctx.fillText('EPISODE ' + (1 + Math.floor(t / 600)).toString().padStart(3, '0'), 40, H - 44);
      ctx.fillText('REWARD ' + (p * 0.92 + 0.05).toFixed(2), 300, H - 44);
      if (!reduced) t++;
      if (visible && !reduced) requestAnimationFrame(draw);
    };
    new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was) requestAnimationFrame(draw); }).observe(cv);
    draw();
  }
})();
