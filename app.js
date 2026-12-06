(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Theme ---------- */
  const themeBtn = document.querySelector('.theme-toggle');
  themeBtn?.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('portfolio-theme', next); } catch {}
  });

  /* ---------- Top bar + active section ---------- */
  const bar = document.getElementById('topbar');
  const onScroll = () => bar.classList.toggle('scrolled', scrollY > 24);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const links = [...document.querySelectorAll('.nav a')];
  const sections = links.map(a => document.querySelector(a.getAttribute('href')));
  const spy = () => {
    const y = innerHeight * 0.4;
    let current = null;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top < y) current = i; });
    links.forEach((a, i) => a.classList.toggle('active', i === current));
  };
  addEventListener('scroll', spy, { passive: true });
  spy();

  /* ---------- Reveal on scroll (staggered) ---------- */
  const reveals = document.querySelectorAll('.reveal');
  if (reduced || !('IntersectionObserver' in window)) {
    reveals.forEach(el => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      let i = 0;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.style.setProperty('--d', (i++ * 0.08) + 's');
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(el => io.observe(el));
  }

  /* ---------- Count-up stats ---------- */
  const counters = document.querySelectorAll('[data-count]');
  if (!reduced) {
    const co = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target, end = +el.dataset.count, t0 = performance.now(), dur = 1400;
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
    counters.forEach(c => co.observe(c));
  }

  /* ---------- Hero parallax ---------- */
  const stage = document.getElementById('orbit-stage');
  if (stage && !reduced && matchMedia('(pointer: fine)').matches) {
    addEventListener('pointermove', e => {
      const x = (e.clientX / innerWidth - 0.5) * 14;
      const y = (e.clientY / innerHeight - 0.5) * 10;
      stage.style.setProperty('--mx', x.toFixed(1) + 'px');
      stage.style.setProperty('--my', y.toFixed(1) + 'px');
    }, { passive: true });
  }

  /* ---------- NOVA preview toggle ---------- */
  const novaBtns = document.querySelectorAll('[data-nova]');
  const shot = document.querySelector('.nova-shot');
  const video = document.querySelector('.nova-video');
  novaBtns.forEach(btn => btn.addEventListener('click', () => {
    const v = btn.dataset.nova === 'video';
    novaBtns.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    shot.hidden = v; video.hidden = !v;
    if (v) { video.play().catch(() => {}); } else { video.pause(); }
  }));

  /* ---------- Modals ---------- */
  const modal = document.getElementById('credential-modal');
  const modalBody = document.getElementById('modal-body');
  const modalTitle = document.getElementById('modal-title');
  const wireLang = scope => scope.querySelectorAll('[data-lang]').forEach(box => {
    const btns = box.querySelectorAll('[data-pane]');
    btns.forEach(b => b.addEventListener('click', () => {
      btns.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      box.querySelectorAll('[data-pane-id]').forEach(p => p.hidden = p.dataset.paneId !== b.dataset.pane);
    }));
  });
  document.querySelectorAll('[data-credential]').forEach(btn => btn.addEventListener('click', () => {
    const tpl = document.getElementById('tpl-' + btn.dataset.credential);
    if (!tpl || !modal.showModal) return;
    modalBody.replaceChildren(tpl.content.cloneNode(true));
    modalTitle.textContent = 'Credential';
    wireLang(modalBody);
    modal.showModal();
  }));
  const resumeModal = document.getElementById('resume-modal');
  ['resume-open', 'resume-thumb'].forEach(id => document.getElementById(id)?.addEventListener('click', () => resumeModal.showModal()));
  document.querySelectorAll('.modal').forEach(m => {
    m.querySelector('.modal-close').addEventListener('click', () => m.close());
    m.addEventListener('click', e => { if (e.target === m) m.close(); });
  });

  /* ---------- Copy email ---------- */
  document.querySelectorAll('[data-copy]').forEach(btn => btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(btn.dataset.copy); btn.textContent = 'Copied ✓'; }
    catch { btn.textContent = 'Select & copy'; }
    setTimeout(() => btn.textContent = 'Copy', 1800);
  }));

  /* ---------- Wake the free Render server early so “Drive it live” is ready ---------- */
  const wake = () => fetch('https://rover-lab-deamoncash.onrender.com/api/health', { mode: 'no-cors', cache: 'no-store' }).catch(() => {});
  ('requestIdleCallback' in window ? requestIdleCallback : f => setTimeout(f, 1500))(wake);

  /* ---------- Rover Lab generative visual ---------- */
  const cv = document.getElementById('lab-canvas');
  if (cv) {
    const ctx = cv.getContext('2d');
    const W = cv.width = 1100, H = cv.height = 880;
    const rocks = Array.from({ length: 46 }, (_, i) => ({ x: (i * 977) % W, y: 380 + ((i * 613) % 480), r: 4 + (i * 37) % 14 }));
    const goal = { x: W * 0.78, y: H * 0.42 };
    let t = 0, visible = false;
    const draw = () => {
      const dark = root.dataset.theme === 'dark';
      const ink = dark ? 'rgba(241,237,228,' : 'rgba(40,28,18,';
      ctx.clearRect(0, 0, W, H);
      // contour lines (terrain)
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
      // rocks
      rocks.forEach(r => { ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.fillStyle = ink + '.12)'; ctx.fill(); });
      // goal
      const pulse = (Math.sin(t / 18) + 1) / 2;
      ctx.beginPath(); ctx.ellipse(goal.x, goal.y + 30, 46 + pulse * 18, 14 + pulse * 6, 0, 0, 7);
      ctx.strokeStyle = `rgba(230,120,30,${0.8 - pulse * 0.5})`; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(goal.x, goal.y, 10, 0, 7); ctx.fillStyle = '#e6781e'; ctx.fill();
      // rover path (learned trajectory)
      const p = (t % 600) / 600;
      const path = s => ({ x: 120 + s * (goal.x - 160), y: 720 - s * (720 - goal.y - 30) + Math.sin(s * 9) * 40 * (1 - s) });
      ctx.setLineDash([3, 9]); ctx.beginPath();
      for (let s = 0; s <= p; s += 0.01) { const q = path(s); s ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }
      ctx.strokeStyle = dark ? 'rgba(125,143,255,.9)' : 'rgba(35,64,255,.85)'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
      const r = path(p), r2 = path(Math.min(1, p + 0.01));
      const a = Math.atan2(r2.y - r.y, r2.x - r.x);
      // sensor rays
      for (let i = -2; i <= 2; i++) {
        const ang = a + i * 0.22, len = 190 + Math.sin(t / 9 + i) * 20;
        ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + Math.cos(ang) * len, r.y + Math.sin(ang) * len);
        ctx.strokeStyle = 'rgba(40,190,230,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.beginPath(); ctx.arc(r.x + Math.cos(ang) * len, r.y + Math.sin(ang) * len, 4, 0, 7); ctx.fillStyle = 'rgba(40,190,230,.9)'; ctx.fill();
      }
      // rover body
      ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(a);
      ctx.fillStyle = dark ? '#f1ede4' : '#1d1a17';
      ctx.beginPath(); ctx.roundRect(-30, -20, 60, 40, 9); ctx.fill();
      ctx.fillStyle = '#e6781e'; ctx.fillRect(18, -14, 6, 28);
      ctx.restore();
      // HUD
      ctx.font = '500 22px "Geist Mono", monospace'; ctx.fillStyle = ink + '.6)';
      ctx.fillText('EPISODE ' + (1 + Math.floor(t / 600)).toString().padStart(3, '0'), 40, H - 44);
      ctx.fillText('REWARD ' + (p * 0.92 + 0.05).toFixed(2), 300, H - 44);
      if (!reduced) t++;
      if (visible && !reduced) requestAnimationFrame(draw);
    };
    new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was) requestAnimationFrame(draw); }).observe(cv);
    t = 260; draw();
  }
})();
