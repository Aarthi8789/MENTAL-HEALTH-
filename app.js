/* ============================================================
   MINDSHIELD – Core JavaScript
   NLP Sentiment Analysis + Crisis Detection + Mood Tracking
   ============================================================ */

'use strict';

// ── CRISIS KEYWORDS ────────────────────────────────────────
const CRISIS_KEYWORDS = [
  'hopeless','hopelessness','suicidal','suicide','want to die','end my life',
  'kill myself','no reason to live','give up on life','can\'t go on',
  'worthless','self harm','hurt myself','cutting','overdose','not worth living',
  'disappear forever','nobody cares','want to disappear'
];

// ── NEGATIVE PATTERNS ──────────────────────────────────────
const NEGATIVE_WORDS = [
  'sad','depressed','anxious','stressed','overwhelmed','lonely','tired','exhausted',
  'worried','hopeless','angry','frustrated','scared','afraid','nervous','panic',
  'fail','failure','struggling','stuck','lost','empty','numb','broken',
  'hate','crying','upset','helpless','powerless','miserable','terrible'
];

// ── POSITIVE PATTERNS ──────────────────────────────────────
const POSITIVE_WORDS = [
  'happy','good','great','excellent','wonderful','amazing','fantastic','joy',
  'excited','motivated','hopeful','grateful','thankful','confident','proud',
  'calm','relaxed','peaceful','energetic','optimistic','inspired','love',
  'better','improving','progress','achieved','success','accomplished','smile'
];

// ── NLP SENTIMENT ENGINE ────────────────────────────────────
function analyzeSentiment(text) {
  if (!text || !text.trim()) return null;

  const lower = text.toLowerCase();
  const words  = lower.split(/\W+/).filter(Boolean);

  // Crisis detection (highest priority)
  const crisisFound = CRISIS_KEYWORDS.filter(kw => lower.includes(kw));
  if (crisisFound.length > 0) {
    return { risk: 'high', score: 0, label: 'Crisis Detected', crisisKeywords: crisisFound, positiveCount: 0, negativeCount: crisisFound.length };
  }

  let posCount = 0, negCount = 0;
  words.forEach(w => {
    if (POSITIVE_WORDS.includes(w)) posCount++;
    if (NEGATIVE_WORDS.includes(w)) negCount++;
  });

  const total = posCount + negCount || 1;
  const score = Math.round((posCount / total) * 100);

  let risk, label;
  if (score >= 60)      { risk = 'low';    label = 'Positive';  }
  else if (score >= 35) { risk = 'medium'; label = 'Neutral';   }
  else                  { risk = 'high';   label = 'Negative';  }

  return { risk, score, label, positiveCount: posCount, negativeCount: negCount, crisisKeywords: [] };
}

function getRiskEmoji(risk) {
  return { low: '🟢', medium: '🟡', high: '🔴' }[risk] || '⚪';
}

function getRiskLabel(risk) {
  return { low: 'Low Risk', medium: 'Medium Risk', high: 'High Risk' }[risk] || 'Unknown';
}

// ── LOCAL STORAGE HELPERS ───────────────────────────────────
const Storage = {
  get(key, fallback = null) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch { return fallback; }
  },
  set(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  },
  push(key, item, limit = 30) {
    const arr = this.get(key, []);
    arr.unshift(item);
    if (arr.length > limit) arr.splice(limit);
    this.set(key, arr);
  }
};

// ── USER DATA ───────────────────────────────────────────────
const User = {
  getProfile() { return Storage.get('ms_user', null); },
  setProfile(data) { Storage.set('ms_user', data); },
  isLoggedIn() { return !!this.getProfile(); },
  logout() { localStorage.removeItem('ms_user'); },
  getMoods() { return Storage.get('ms_moods', []); },
  addMood(entry) { Storage.push('ms_moods', entry); },
  getStreak() {
    const moods = this.getMoods();
    if (!moods.length) return 0;
    const today = new Date().toDateString();
    let streak = 0;
    const seen = new Set();
    moods.forEach(m => seen.add(new Date(m.date).toDateString()));
    for (let i = 0; i < 30; i++) {
      const d = new Date(); d.setDate(d.getDate() - i);
      if (seen.has(d.toDateString())) streak++;
      else if (i > 0) break;
    }
    return streak;
  }
};

// ── TOAST ───────────────────────────────────────────────────
function showToast(msg, icon = '✨') {
  let el = document.getElementById('globalToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'globalToast';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), 3500);
}

// ── NAV MOBILE ──────────────────────────────────────────────
function initNav() {
  const toggle = document.getElementById('navToggle');
  const links  = document.getElementById('navLinks');
  if (toggle && links) {
    toggle.addEventListener('click', () => links.classList.toggle('open'));
    links.querySelectorAll('a').forEach(a => a.addEventListener('click', () => links.classList.remove('open')));
  }

  // Highlight active nav link
  const path = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach(a => {
    if (a.getAttribute('href') === path) a.classList.add('active');
  });

  // Update nav for logged-in user
  const user = User.getProfile();
  const loginLink = document.getElementById('navLoginLink');
  const dashLink  = document.getElementById('navDashLink');
  if (loginLink && dashLink) {
    if (user) {
      loginLink.style.display = 'none';
      dashLink.style.display  = 'inline-flex';
      dashLink.textContent = `👤 ${user.name.split(' ')[0]}`;
    } else {
      dashLink.style.display  = 'none';
    }
  }
}

// ── MOOD CHART (canvas sparkline) ───────────────────────────
function drawMoodChart(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const moods = User.getMoods().slice(0, 14).reverse();
  if (moods.length < 2) {
    ctx.fillStyle = 'rgba(255,255,255,.15)';
    ctx.font = '13px Nunito';
    ctx.fillText('Log more moods to see chart', 20, canvas.height / 2);
    return;
  }

  const W = canvas.width, H = canvas.height;
  const scores = moods.map(m => m.score ?? 50);
  const min = 0, max = 100;
  const pts = scores.map((s, i) => ({
    x: (i / (scores.length - 1)) * (W - 40) + 20,
    y: H - 20 - ((s - min) / (max - min)) * (H - 40)
  }));

  ctx.clearRect(0, 0, W, H);

  // Gradient fill
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(124,95,247,0.35)');
  grad.addColorStop(1, 'rgba(124,95,247,0)');
  ctx.beginPath();
  ctx.moveTo(pts[0].x, H - 20);
  pts.forEach(p => ctx.lineTo(p.x, p.y));
  ctx.lineTo(pts[pts.length - 1].x, H - 20);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  pts.forEach(p => ctx.lineTo(p.x, p.y));
  ctx.strokeStyle = '#7c5ff7';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Dots
  pts.forEach(p => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#7c5ff7';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
}

// ── COPING TIPS ─────────────────────────────────────────────
const COPING_TIPS = {
  low: [
    { icon:'🏃', title:'Stay Active', desc:'Keep up your physical activity — it maintains your positive mood.' },
    { icon:'📓', title:'Gratitude Journal', desc:'Write 3 things you\'re grateful for today.' },
    { icon:'🤝', title:'Help Someone', desc:'Reach out to a peer who might need support.' },
  ],
  medium: [
    { icon:'🧘', title:'Box Breathing', desc:'Inhale 4s → Hold 4s → Exhale 4s → Hold 4s. Repeat 4×.' },
    { icon:'🚶', title:'Take a Walk', desc:'Even 10 minutes outdoors reduces cortisol significantly.' },
    { icon:'💬', title:'Talk It Out', desc:'Share how you feel with a trusted friend or counselor.' },
    { icon:'📵', title:'Digital Detox', desc:'Put your phone away for 30 minutes and recharge.' },
  ],
  high: [
    { icon:'📞', title:'iCall Helpline', desc:'Call 9152987821 — free, confidential counseling for students.' },
    { icon:'💙', title:'iYouth Helpline', desc:'Vandrevala Foundation: 1860-2662-345 (24/7).' },
    { icon:'🏥', title:'Visit Campus Counselor', desc:'Book an appointment with your student wellness center today.' },
    { icon:'🌱', title:'Crisis Text Line', desc:'Text HOME to 741741 for immediate support.' },
  ]
};

function renderCopingTips(risk, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const tips = COPING_TIPS[risk] || COPING_TIPS.medium;
  container.innerHTML = tips.map(t => `
    <div class="card" style="display:flex;gap:14px;align-items:flex-start;">
      <div style="font-size:1.6rem;flex-shrink:0;margin-top:2px">${t.icon}</div>
      <div>
        <div style="font-weight:800;color:var(--white);margin-bottom:4px">${t.title}</div>
        <div style="font-size:.88rem;color:var(--muted);line-height:1.5">${t.desc}</div>
      </div>
    </div>`).join('');
}

// ── PEER MESSAGES (mock data) ────────────────────────────────
const PEER_MESSAGES = [
  { id:1, anon:'🦁 Brave Lion',    text:'Exam week is brutal but we got this! Remember to take breaks 💪', time:'2h ago',  likes:12 },
  { id:2, anon:'🌙 Night Star',    text:'Anyone else feeling overwhelmed by assignments? It helps to just do one small thing at a time.', time:'4h ago',  likes:8 },
  { id:3, anon:'🌿 Green Leaf',    text:'Went for a walk today instead of doom-scrolling. 10/10 recommend for mental reset.', time:'6h ago',  likes:23 },
  { id:4, anon:'🔥 Phoenix',       text:'Failed my midterm but I\'m choosing to learn from it, not let it define me. Progress not perfection.', time:'8h ago',  likes:31 },
  { id:5, anon:'🎵 Melody',        text:'Music therapy is real — put on your favorite album and just breathe.', time:'1d ago',  likes:17 },
  { id:6, anon:'🌊 Ocean Waves',   text:'Had a panic attack before my presentation. Got through it. If I can do it, you can too.', time:'1d ago',  likes:45 },
];

function renderPeerMessages(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const stored = Storage.get('ms_peer_posts', []);
  const all = [...stored, ...PEER_MESSAGES];
  container.innerHTML = all.map(m => `
    <div class="card" style="margin-bottom:14px" data-id="${m.id}">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <span style="font-weight:800;color:var(--accent)">${m.anon}</span>
        <span style="font-size:.75rem;color:var(--muted)">${m.time}</span>
      </div>
      <p style="font-size:.92rem;color:var(--offwhite);line-height:1.6;margin-bottom:12px">${m.text}</p>
      <div style="display:flex;gap:12px">
        <button onclick="likePeerPost(${m.id},this)" style="background:none;border:1px solid var(--border);color:var(--muted);padding:4px 12px;border-radius:99px;font-size:.8rem;font-weight:700;transition:all .2s" onmouseover="this.style.borderColor='var(--accent)'" onmouseout="this.style.borderColor='var(--border)'">
          💜 ${m.likes}
        </button>
        <span style="font-size:.78rem;color:var(--muted);display:flex;align-items:center">Anonymous · Safe Space</span>
      </div>
    </div>`).join('');
}

function likePeerPost(id, btn) {
  const num = parseInt(btn.textContent.replace('💜 ','').trim()) + 1;
  btn.innerHTML = `💜 ${num}`;
  btn.style.borderColor = 'var(--accent)';
  btn.style.color = 'var(--accent)';
  showToast('Sending love 💜', '💜');
}

// ── INIT ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initNav();
  // Fade-in animation on page load
  document.querySelectorAll('.fade-in-on-load').forEach((el, i) => {
    el.style.animationDelay = `${i * 0.08}s`;
    el.classList.add('fade-in');
  });
});
