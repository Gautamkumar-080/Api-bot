const API_BASE = (location.hostname.endsWith('web.app') || location.hostname.endsWith('firebaseapp.com')) ? 'https://api-bot-o1by.onrender.com' : '';
﻿const scanBtn = document.getElementById('scanBtn');
const copyBtn = document.getElementById('copyBtn');
const downloadBtn = document.getElementById('downloadBtn');
const urlInput = document.getElementById('urlInput');
const langSelect = document.getElementById('langSelect');
const loaderOverlay = document.getElementById('loaderOverlay');
const loaderTitle = document.getElementById('loaderTitle');
const loaderStep = document.getElementById('loaderStep');
const radarAnim = document.getElementById('radarAnim');
const scanLaser = document.getElementById('scanLaser');
const progressFill = document.getElementById('progressFill');
const stopScanBtn = document.getElementById('stopScanBtn');
const continueScanBtn = document.getElementById('continueScanBtn');
const liveDot = document.getElementById('liveDot');
const techBar = document.getElementById('techBar');
const techBadges = document.getElementById('techBadges');
const endpointsList = document.getElementById('endpointsList');
const apiCount = document.getElementById('apiCount');
const codeOutput = document.getElementById('codeOutput');

const guestBadge = document.getElementById('guestBadge');
const tokenBadge = document.getElementById('tokenBadge');
const tokenCount = document.getElementById('tokenCount');
const userEmailDisplay = document.getElementById('userEmailDisplay');
const openUpgradeBtn = document.getElementById('openUpgradeBtn');
const openAuthBtn = document.getElementById('openAuthBtn');
const logoutBtn = document.getElementById('logoutBtn');

const pricingModal = document.getElementById('pricingModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const authModal = document.getElementById('authModal');
const closeAuthBtn = document.getElementById('closeAuthBtn');
const authForm = document.getElementById('authForm');
const authTitle = document.getElementById('authTitle');
const authSub = document.getElementById('authSub');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const authError = document.getElementById('authError');
const tabLogin = document.getElementById('tabLogin');
const tabSignup = document.getElementById('tabSignup');
const identifierGroup = document.getElementById('identifierGroup');
const emailGroup = document.getElementById('emailGroup');
const phoneGroup = document.getElementById('phoneGroup');
const authIdentifier = document.getElementById('authIdentifier');
const authEmail = document.getElementById('authEmail');
const authPhone = document.getElementById('authPhone');
const authPassword = document.getElementById('authPassword');
const togglePassBtn = document.getElementById('togglePassBtn');
const customGoogleBtn = document.getElementById('customGoogleBtn');

let authToken = localStorage.getItem('apibot_token') || null;
let currentEmail = null;
let isSignupMode = false;
let currentAbortController = null;
let stepTimer = null;
let googleClientId = '';

const loadingSteps = [
  'Launching headless browser...',
  'Detecting website tech stack and framework...',
  'Capturing background JSON API traffic...',
  'Generating clean API client code with AI...'
];

const extMap = {
  JavaScript: 'js', TypeScript: 'ts', Python: 'py', PHP: 'php',
  Java: 'java', Go: 'go', 'C#': 'cs', 'C++': 'cpp', Ruby: 'rb',
  Rust: 'rs', Swift: 'swift', Kotlin: 'kt', Dart: 'dart', cURL: 'sh', Auto: 'txt'
};

function updateAuthUI(loggedIn, email = '', tokens = 0) {
  if (loggedIn) {
    currentEmail = email;
    userEmailDisplay.textContent = email;
    tokenCount.textContent = tokens;
    guestBadge.classList.add('hidden');
    userEmailDisplay.classList.remove('hidden');
    tokenBadge.classList.remove('hidden');
    openUpgradeBtn.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
    openAuthBtn.classList.add('hidden');
  } else {
    currentEmail = null;
    authToken = null;
    localStorage.removeItem('apibot_token');
    guestBadge.classList.remove('hidden');
    userEmailDisplay.classList.add('hidden');
    tokenBadge.classList.add('hidden');
    openUpgradeBtn.classList.add('hidden');
    logoutBtn.classList.add('hidden');
    openAuthBtn.classList.remove('hidden');
  }
}

/* APIBOT_PERSIST_AUTH_START */
let manualLogout = false;
let fbSyncPromise = null;

function saveUserCache(email, tokens) {
  if (!email) return;
  try {
    localStorage.setItem('apibot_user', JSON.stringify({ email: email, tokens: tokens }));
  } catch {}
}

function readUserCache() {
  try {
    const raw = localStorage.getItem('apibot_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearUserCache() {
  try {
    localStorage.removeItem('apibot_user');
    localStorage.removeItem('apibot_token');
  } catch {}
  authToken = '';
}

let fbAuthReady = Promise.resolve(null);
if (window.firebase && firebase.apps && firebase.apps.length) {
  fbAuthReady = new Promise((resolve) => {
    let settled = false;
    const unsub = firebase.auth().onAuthStateChanged((u) => {
      if (!settled) {
        settled = true;
        unsub();
        resolve(u || null);
      }
    });
    setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(firebase.auth().currentUser || null);
      }
    }, 2500);
  });
}

async function syncFirebaseToBackend(fbUser, retryCount) {
  if (!fbUser || manualLogout) return false;
  if (fbSyncPromise) return fbSyncPromise;
  const attempt = retryCount || 0;

  fbSyncPromise = (async () => {
    try {
      const idToken = await fbUser.getIdToken(attempt > 0);
      const res = await fetch(API_BASE + '/api/auth/firebase-google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: idToken })
      });
      if (!res.ok) {
        if (res.status >= 500 && attempt < 2) {
          setTimeout(() => syncFirebaseToBackend(fbUser, attempt + 1), 4000);
        }
        return false;
      }
      const data = await res.json();
      if (manualLogout) return false;
      authToken = data.token;
      localStorage.setItem('apibot_token', authToken);
      saveUserCache(data.email, data.tokens);
      updateAuthUI(true, data.email, data.tokens);
      return true;
    } catch {
      if (attempt < 2) {
        setTimeout(() => syncFirebaseToBackend(fbUser, attempt + 1), 4000);
      }
      return false;
    } finally {
      fbSyncPromise = null;
    }
  })();

  return fbSyncPromise;
}

async function verifySessionWithServer(retryCount) {
  const attempt = retryCount || 0;
  const cached = readUserCache();
  if (!authToken) return false;

  try {
    const res = await fetch(API_BASE + '/api/auth/me', {
      headers: { Authorization: 'Bearer ' + authToken }
    });
    if (res.ok) {
      const data = await res.json();
      saveUserCache(data.email, data.tokens);
      updateAuthUI(true, data.email, data.tokens);
      return true;
    }
    if (res.status === 401 || res.status === 403) {
      const fbUser = await fbAuthReady;
      if (fbUser && !manualLogout) {
        return await syncFirebaseToBackend(fbUser, 0);
      }
      clearUserCache();
      updateAuthUI(false);
      return false;
    }
    if (attempt < 3) {
      setTimeout(() => verifySessionWithServer(attempt + 1), 4000);
    }
    return Boolean(cached);
  } catch {
    if (attempt < 3) {
      setTimeout(() => verifySessionWithServer(attempt + 1), 4000);
    }
    return Boolean(cached);
  }
}

async function initApp() {
  fetch(API_BASE + '/api/health').catch(() => {});

  const cached = readUserCache();
  if (authToken && cached && cached.email) {
    updateAuthUI(true, cached.email, cached.tokens);
  } else if (!authToken) {
    updateAuthUI(false);
  }

  if (window.firebase && firebase.apps && firebase.apps.length) {
    firebase.auth().onAuthStateChanged(async (fbUser) => {
      if (!fbUser || manualLogout) return;
      if (!authToken) {
        const localCached = readUserCache();
        if (localCached && localCached.email) {
          updateAuthUI(true, localCached.email, localCached.tokens);
        } else if (fbUser.email) {
          updateAuthUI(true, fbUser.email, 3);
        }
        await syncFirebaseToBackend(fbUser, 0);
      }
    });
  }

  if (authToken) {
    await verifySessionWithServer(0);
  }
}
initApp();

document.addEventListener('click', (e) => {
  const btn = e.target && e.target.closest ? e.target.closest('button') : null;
  if (btn && /^Logout$/i.test((btn.textContent || '').trim())) {
    manualLogout = true;
    clearUserCache();
    if (window.firebase && firebase.apps && firebase.apps.length) {
      firebase.auth().signOut().catch(() => {});
    }
  }
}, true);

customGoogleBtn.addEventListener('click', async () => {
  authError.classList.add('hidden');
  manualLogout = false;
  if (!window.firebase || !firebase.apps || !firebase.apps.length) {
    authError.textContent = 'Google Login ke liye apna Firebase (.web.app) link kholein.';
    authError.classList.remove('hidden');
    return;
  }
  customGoogleBtn.disabled = true;
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await firebase.auth().signInWithPopup(provider);
    const idToken = await result.user.getIdToken();

    const res = await fetch(API_BASE + '/api/auth/firebase-google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: idToken })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Google login failed.');

    authToken = data.token;
    localStorage.setItem('apibot_token', authToken);
    saveUserCache(data.email, data.tokens);
    updateAuthUI(true, data.email, data.tokens);
    authModal.classList.add('hidden');
  } catch (err) {
    if (err.code !== 'auth/popup-closed-by-user') {
      authError.textContent = err.message || 'Google login failed.';
      authError.classList.remove('hidden');
    }
  } finally {
    customGoogleBtn.disabled = false;
  }
});
/* APIBOT_PERSIST_AUTH_END */

function setAuthMode(signup) {
  isSignupMode = signup;
  authError.classList.add('hidden');
  if (signup) {
    tabSignup.classList.add('active');
    tabLogin.classList.remove('active');
    authTitle.textContent = 'Create Account';
    authSub.textContent = 'Get 3 free scan tokens instantly upon signup.';
    authSubmitBtn.textContent = 'Create Account (3 Free Tokens) →';
    identifierGroup.classList.add('hidden');
    authIdentifier.required = false;
    emailGroup.classList.remove('hidden');
    phoneGroup.classList.remove('hidden');
    authEmail.required = true;
    authPhone.required = true;
  } else {
    tabLogin.classList.add('active');
    tabSignup.classList.remove('active');
    authTitle.textContent = 'Welcome Back';
    authSub.textContent = 'Sign in with your email or mobile number.';
    authSubmitBtn.textContent = 'Sign In →';
    identifierGroup.classList.remove('hidden');
    authIdentifier.required = true;
    emailGroup.classList.add('hidden');
    phoneGroup.classList.add('hidden');
    authEmail.required = false;
    authPhone.required = false;
  }
}

tabLogin.addEventListener('click', () => setAuthMode(false));
tabSignup.addEventListener('click', () => setAuthMode(true));

togglePassBtn.addEventListener('click', () => {
  authPassword.type = authPassword.type === 'password' ? 'text' : 'password';
});

openAuthBtn.addEventListener('click', () => {
  setAuthMode(false);
  authModal.classList.remove('hidden');
});
closeAuthBtn.addEventListener('click', () => authModal.classList.add('hidden'));
openUpgradeBtn.addEventListener('click', () => {
  if (!authToken) return authModal.classList.remove('hidden');
  pricingModal.classList.remove('hidden');
});
closeModalBtn.addEventListener('click', () => pricingModal.classList.add('hidden'));
logoutBtn.addEventListener('click', () => updateAuthUI(false));

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authError.classList.add('hidden');
  const password = authPassword.value;
  const endpoint = isSignupMode ? '/api/auth/signup' : '/api/auth/login';
  const payload = isSignupMode
    ? { email: authEmail.value.trim(), phone: authPhone.value.trim(), password }
    : { identifier: authIdentifier.value.trim(), password };

  authSubmitBtn.disabled = true;
  try {
    const res = await fetch(API_BASE + endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Authentication failed');

    authToken = data.token;
    localStorage.setItem('apibot_token', authToken);
    updateAuthUI(true, data.email, data.tokens);
    authModal.classList.add('hidden');
    authForm.reset();
  } catch (err) {
    authError.textContent = err.message;
    authError.classList.remove('hidden');
  } finally {
    authSubmitBtn.disabled = false;
  }
});

document.querySelectorAll('.buy-plan-btn').forEach(btn => {
  btn.addEventListener('click', async () => {
    if (!authToken) {
      pricingModal.classList.add('hidden');
      return authModal.classList.remove('hidden');
    }
    const planId = btn.dataset.plan;
    btn.disabled = true;
    try {
      const res = await fetch(API_BASE + '/api/payment/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ planId })
      });
      const order = await res.json();
      if (order.error) throw new Error(order.error);

      const rzp = new Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'API Bot',
        description: `${order.planName} (${order.tokens} Tokens)`,
        order_id: order.orderId,
        prefill: { email: order.email, contact: order.phone || '' },
        handler: async function (response) {
          const vRes = await fetch(API_BASE + '/api/payment/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`
            },
            body: JSON.stringify({
              planId,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature
            })
          });
          const vData = await vRes.json();
          if (vData.success) {
            tokenCount.textContent = vData.tokens;
            pricingModal.classList.add('hidden');
            alert(`Payment Successful! ${vData.added} tokens added to ${currentEmail}.`);
          } else {
            alert('Verification failed: ' + (vData.error || 'Unknown error'));
          }
        },
        theme: { color: '#38bdf8' }
      });
      rzp.open();
    } catch (err) {
      alert('Payment Error: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });
});

document.querySelectorAll('.chip').forEach(btn => {
  btn.addEventListener('click', () => {
    urlInput.value = btn.dataset.url;
    startScan();
  });
});

async function startScan() {
  const url = urlInput.value.trim();
  if (!url) return alert('Please enter a valid website URL first.');

  if (currentAbortController) currentAbortController.abort();
  currentAbortController = new AbortController();

  scanBtn.disabled = true;
  loaderOverlay.classList.remove('hidden');
  radarAnim.classList.remove('paused');
  scanLaser.classList.remove('paused');
  progressFill.classList.remove('paused');
  stopScanBtn.classList.remove('hidden');
  continueScanBtn.classList.add('hidden');
  liveDot.classList.add('scanning');
  loaderTitle.textContent = 'Scanning Target Website...';
  techBar.classList.add('hidden');
  endpointsList.innerHTML = '<div class="empty-state"><div class="empty-icon">⚡</div><p>Intercepting network calls...</p></div>';
  apiCount.textContent = '0';

  let stepIndex = 0;
  loaderStep.textContent = loadingSteps[0];
  clearInterval(stepTimer);
  stepTimer = setInterval(() => {
    stepIndex = (stepIndex + 1) % loadingSteps.length;
    loaderStep.textContent = loadingSteps[stepIndex];
  }, 3000);

  const headers = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  try {
    const res = await fetch(API_BASE + '/api/scan', {
      method: 'POST',
      signal: currentAbortController.signal,
      headers,
      body: JSON.stringify({ url, language: langSelect.value })
    });
    const data = await res.json();

    if (res.status === 401 || data.needsAuth) {
      setAuthMode(true);
      authError.textContent = data.error;
      authError.classList.remove('hidden');
      authModal.classList.remove('hidden');
      throw new Error(data.error);
    }
    if (res.status === 402 || data.needsUpgrade) {
      tokenCount.textContent = '0';
      pricingModal.classList.remove('hidden');
      throw new Error(data.error);
    }
    if (data.error) throw new Error(data.error);

    if (typeof data.tokens === 'number') tokenCount.textContent = data.tokens;
    if (data.guestUsed) guestBadge.textContent = '🔒 Guest Scan Used — Login for 3 Free Tokens';

    techBadges.innerHTML = (data.techStack || [])
      .map(t => `<span class="tech-pill">${t}</span>`)
      .join('');
    techBar.classList.remove('hidden');

    apiCount.textContent = data.apis.length;
    if (data.apis.length === 0) {
      endpointsList.innerHTML = '<div class="empty-state"><div class="empty-icon">🔍</div><p>No public JSON APIs detected</p><span>Enter any website URL to scan</span></div>';
    } else {
      endpointsList.innerHTML = data.apis.map(api => `
        <div class="endpoint-item">
          <div class="ep-top">
            <span class="method ${api.method}">${api.method}</span>
            <div class="ep-meta">
              <span class="status-code">${api.status}</span>
              <button type="button" class="copy-ep-btn" data-copy="${api.url}">Copy</button>
            </div>
          </div>
          <div class="ep-url">${api.url}</div>
        </div>
      `).join('');

      document.querySelectorAll('.copy-ep-btn').forEach(b => {
        b.addEventListener('click', () => {
          navigator.clipboard.writeText(b.dataset.copy);
          b.textContent = 'Copied!';
          setTimeout(() => (b.textContent = 'Copy'), 1400);
        });
      });
    }

    codeOutput.textContent = data.code;
    loaderOverlay.classList.add('hidden');
  } catch (err) {
    if (err.name === 'AbortError') {
      loaderTitle.textContent = 'Scan Paused / Stopped';
      loaderStep.textContent = 'Click Continue Scan to resume scanning this URL.';
      radarAnim.classList.add('paused');
      scanLaser.classList.add('paused');
      progressFill.classList.add('paused');
      stopScanBtn.classList.add('hidden');
      continueScanBtn.classList.remove('hidden');
    } else {
      loaderOverlay.classList.add('hidden');
      codeOutput.textContent = '// Error: ' + err.message;
      endpointsList.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><p>Scan failed</p></div>';
    }
  } finally {
    clearInterval(stepTimer);
    liveDot.classList.remove('scanning');
    scanBtn.disabled = false;
  }
}

scanBtn.addEventListener('click', startScan);
stopScanBtn.addEventListener('click', () => { if (currentAbortController) currentAbortController.abort(); });
continueScanBtn.addEventListener('click', () => startScan());

copyBtn.addEventListener('click', () => {
  navigator.clipboard.writeText(codeOutput.textContent);
  copyBtn.textContent = 'Copied!';
  setTimeout(() => (copyBtn.textContent = 'Copy'), 1800);
});

downloadBtn.addEventListener('click', () => {
  const ext = extMap[langSelect.value] || 'txt';
  const blob = new Blob([codeOutput.textContent], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `api-client.${ext}`;
  a.click();
});

/* APIBOT_PRO_TIMER_JS_START */
(function () {
  var TARGET_SEC = 10.0;
  var RADIUS = 48;
  var CIRC = 2 * Math.PI * RADIUS;
  var active = false;
  var wasStopped = false;
  var startTime = 0;
  var tickId = null;
  var toastId = null;

  function injectStyles() {
    if (document.getElementById('apibot-pro-timer-css')) return;
    var style = document.createElement('style');
    style.id = 'apibot-pro-timer-css';
    style.textContent =
      '.apibot-timer-wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;margin:4px auto 16px;user-select:none;}' +
      '.apibot-ring-box{position:relative;width:118px;height:118px;display:flex;align-items:center;justify-content:center;}' +
      '.apibot-radar-ring{position:absolute;inset:-4px;border-radius:50%;border:1.5px dashed rgba(56,189,248,0.4);animation:apibotSpin 9s linear infinite;pointer-events:none;}' +
      '.apibot-ring-glow{position:absolute;inset:10px;border-radius:50%;background:radial-gradient(circle,rgba(56,189,248,0.2) 0%,rgba(129,140,248,0.06) 55%,transparent 75%);animation:apibotPulse 1.8s ease-in-out infinite;pointer-events:none;}' +
      '.apibot-svg{width:118px;height:118px;transform:rotate(-90deg);overflow:visible;}' +
      '.apibot-ring-bg{fill:none;stroke:rgba(148,163,184,0.18);stroke-width:6;}' +
      '.apibot-ring-fg{fill:none;stroke:url(#apibotTimerGrad);stroke-width:6;stroke-linecap:round;filter:drop-shadow(0 0 8px rgba(56,189,248,0.7));transition:stroke-dashoffset 0.08s linear;}' +
      '.apibot-ring-box.overtime .apibot-ring-fg{filter:drop-shadow(0 0 12px rgba(192,132,252,0.9));animation:apibotPulse 1.2s ease-in-out infinite;}' +
      '.apibot-ring-center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;}' +
      '.apibot-time-val{font-size:1.5rem;font-weight:700;letter-spacing:-0.02em;color:#f8fafc;font-variant-numeric:tabular-nums;line-height:1.1;text-shadow:0 0 14px rgba(56,189,248,0.5);}' +
      '.apibot-time-lbl{margin-top:4px;display:inline-flex;align-items:center;gap:5px;font-size:0.62rem;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#7dd3fc;}' +
      '.apibot-live-dot{width:6px;height:6px;border-radius:50%;background:#38bdf8;box-shadow:0 0 8px #38bdf8;animation:apibotBlink 1s ease-in-out infinite;}' +
      '.apibot-timer-chips{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;}' +
      '.apibot-chip{padding:5px 12px;border-radius:999px;font-size:0.76rem;font-weight:500;font-variant-numeric:tabular-nums;color:#cbd5e1;background:rgba(15,23,42,0.78);border:1px solid rgba(148,163,184,0.22);backdrop-filter:blur(8px);}' +
      '.apibot-chip strong{color:#38bdf8;font-weight:600;}' +
      '.apibot-done-toast{position:fixed;right:22px;bottom:22px;z-index:9999;display:inline-flex;align-items:center;gap:9px;padding:10px 16px;border-radius:12px;font-size:0.85rem;font-weight:600;color:#e2e8f0;background:rgba(15,23,42,0.92);border:1px solid rgba(56,189,248,0.45);box-shadow:0 12px 32px rgba(0,0,0,0.45),0 0 18px rgba(56,189,248,0.25);backdrop-filter:blur(12px);animation:apibotPopIn 0.35s cubic-bezier(0.22,1,0.36,1) forwards;}' +
      '.apibot-done-dot{width:8px;height:8px;border-radius:50%;background:#34d399;box-shadow:0 0 10px #34d399;}' +
      '@keyframes apibotSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}' +
      '@keyframes apibotPulse{0%,100%{transform:scale(0.96);opacity:0.75}50%{transform:scale(1.04);opacity:1}}' +
      '@keyframes apibotBlink{0%,100%{opacity:1}50%{opacity:0.25}}' +
      '@keyframes apibotPopIn{from{opacity:0;transform:translateY(14px) scale(0.96)}to{opacity:1;transform:translateY(0) scale(1)}}';
    document.head.appendChild(style);
  }

  function isVisible(el) {
    if (!el) return false;
    var rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    var st = window.getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden' && parseFloat(st.opacity) > 0;
  }

  function findScanTitle() {
    var nodes = document.querySelectorAll('h1,h2,h3,h4,p,div,span');
    var match = null;
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var txt = (n.textContent || '').trim();
      if (/^Scanning Target Website/i.test(txt) && txt.length < 40) {
        match = n;
      }
    }
    return match;
  }

  function ensureWidget(titleEl) {
    injectStyles();
    var wrap = document.getElementById('apibot-pro-timer');
    if (wrap) return wrap;

    var prev = titleEl.previousElementSibling;
    if (prev && !(prev.textContent || '').trim() && prev.tagName !== 'BUTTON' && prev.tagName !== 'INPUT') {
      prev.style.display = 'none';
    }

    wrap = document.createElement('div');
    wrap.id = 'apibot-pro-timer';
    wrap.className = 'apibot-timer-wrap';
    wrap.innerHTML =
      '<div class="apibot-ring-box" id="apibot-ring-box">' +
        '<div class="apibot-radar-ring"></div>' +
        '<div class="apibot-ring-glow"></div>' +
        '<svg class="apibot-svg" viewBox="0 0 118 118">' +
          '<defs>' +
            '<linearGradient id="apibotTimerGrad" x1="0%" y1="0%" x2="100%" y2="100%">' +
              '<stop offset="0%" stop-color="#38bdf8"></stop>' +
              '<stop offset="50%" stop-color="#818cf8"></stop>' +
              '<stop offset="100%" stop-color="#c084fc"></stop>' +
            '</linearGradient>' +
          '</defs>' +
          '<circle class="apibot-ring-bg" cx="59" cy="59" r="' + RADIUS + '"></circle>' +
          '<circle class="apibot-ring-fg" id="apibot-ring-fg" cx="59" cy="59" r="' + RADIUS + '" stroke-dasharray="' + CIRC + '" stroke-dashoffset="0"></circle>' +
        '</svg>' +
        '<div class="apibot-ring-center">' +
          '<div class="apibot-time-val" id="apibot-time-val">10.0s</div>' +
          '<div class="apibot-time-lbl"><span class="apibot-live-dot"></span><span id="apibot-time-lbl">COUNTDOWN</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="apibot-timer-chips">' +
        '<span class="apibot-chip">Elapsed: <strong id="apibot-elapsed">0.0s</strong></span>' +
        '<span class="apibot-chip" id="apibot-left-chip">Est. Left: <strong id="apibot-left">10.0s</strong></span>' +
      '</div>';

    titleEl.parentElement.insertBefore(wrap, titleEl);
    return wrap;
  }

  function showDoneToast(sec) {
    var old = document.getElementById('apibot-done-toast');
    if (old) old.remove();
    if (toastId) clearTimeout(toastId);

    var toast = document.createElement('div');
    toast.id = 'apibot-done-toast';
    toast.className = 'apibot-done-toast';
    toast.innerHTML = '<span class="apibot-done-dot"></span><span>Scan completed in <strong style="color:#38bdf8">' + sec.toFixed(1) + 's</strong></span>';
    document.body.appendChild(toast);

    toastId = setTimeout(function () {
      if (toast && toast.parentElement) toast.remove();
    }, 8000);
  }

  function startTimer(titleEl) {
    if (active) return;
    active = true;
    wasStopped = false;
    startTime = performance.now();
    ensureWidget(titleEl);

    var oldToast = document.getElementById('apibot-done-toast');
    if (oldToast) oldToast.remove();

    var ringBox = document.getElementById('apibot-ring-box');
    var ringFg = document.getElementById('apibot-ring-fg');
    var valEl = document.getElementById('apibot-time-val');
    var lblEl = document.getElementById('apibot-time-lbl');
    var elapsedEl = document.getElementById('apibot-elapsed');
    var leftChip = document.getElementById('apibot-left-chip');

    function updateFrame() {
      var elapsed = (performance.now() - startTime) / 1000;
      var remaining = Math.max(0, TARGET_SEC - elapsed);
      if (elapsedEl) elapsedEl.textContent = elapsed.toFixed(1) + 's';

      if (elapsed <= TARGET_SEC) {
        if (ringBox) ringBox.classList.remove('overtime');
        if (valEl) valEl.textContent = remaining.toFixed(1) + 's';
        if (lblEl) lblEl.textContent = 'COUNTDOWN';
        if (leftChip) leftChip.innerHTML = 'Est. Left: <strong>' + remaining.toFixed(1) + 's</strong>';
        if (ringFg) ringFg.style.strokeDashoffset = String(CIRC * (elapsed / TARGET_SEC));
      } else {
        if (ringBox) ringBox.classList.add('overtime');
        if (valEl) valEl.textContent = elapsed.toFixed(1) + 's';
        if (lblEl) lblEl.textContent = 'FINALIZING';
        if (leftChip) leftChip.innerHTML = 'Status: <strong>Almost done...</strong>';
        if (ringFg) ringFg.style.strokeDashoffset = String(CIRC * 0.18);
      }
    }

    updateFrame();
    if (tickId) clearInterval(tickId);
    tickId = setInterval(updateFrame, 60);
  }

  function stopTimer() {
    if (!active) return;
    active = false;
    if (tickId) {
      clearInterval(tickId);
      tickId = null;
    }
    var totalSec = (performance.now() - startTime) / 1000;
    var bodyText = document.body.innerText || '';
    var failed = /Scan failed|Failed to fetch/i.test(bodyText);
    if (!wasStopped && !failed && totalSec >= 0.4) {
      showDoneToast(totalSec);
    }
  }

  function syncState() {
    var titleEl = findScanTitle();
    if (!titleEl) return;
    if (isVisible(titleEl)) {
      startTimer(titleEl);
    } else {
      stopTimer();
    }
  }

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (btn && /Stop Scan/i.test(btn.textContent || '')) {
      wasStopped = true;
    }
    setTimeout(syncState, 40);
  }, true);

  setInterval(syncState, 150);
  syncState();
})();
/* APIBOT_PRO_TIMER_JS_END */

/* APIBOT_UI_UPGRADE_START */
(function () {
  function injectPremiumStyles() {
    if (document.getElementById('apibot-premium-ui-css')) return;
    var st = document.createElement('style');
    st.id = 'apibot-premium-ui-css';
    st.textContent =
      '.apibot-pro-modal{' +
        'position:relative !important;' +
        'background:linear-gradient(160deg,rgba(15,23,42,0.97) 0%,rgba(8,12,28,0.99) 100%) !important;' +
        'border:1px solid rgba(99,102,241,0.32) !important;' +
        'border-radius:24px !important;' +
        'box-shadow:0 28px 80px rgba(0,0,0,0.72),0 0 0 1px rgba(56,189,248,0.12),0 0 50px rgba(56,189,248,0.12) !important;' +
        'backdrop-filter:blur(22px) !important;' +
        'overflow:hidden !important;' +
        'padding:34px 30px 32px !important;' +
        'max-width:740px !important;' +
        'width:92% !important;' +
        'animation:apibotModalIn 0.28s cubic-bezier(0.22,1,0.36,1) !important;' +
      '}' +
      '.apibot-pro-modal::before{' +
        'content:"";position:absolute;top:0;left:0;right:0;height:3px;' +
        'background:linear-gradient(90deg,#38bdf8,#818cf8,#c084fc,#38bdf8);' +
        'background-size:220% 100%;animation:apibotGradFlow 4s linear infinite;' +
      '}' +
      '.apibot-pro-modal::after{' +
        'content:"";position:absolute;top:-110px;left:50%;transform:translateX(-50%);' +
        'width:360px;height:200px;border-radius:50%;pointer-events:none;' +
        'background:radial-gradient(circle,rgba(56,189,248,0.18) 0%,rgba(129,140,248,0.08) 50%,transparent 72%);' +
      '}' +
      '.apibot-store-pill{' +
        'display:inline-flex;align-items:center;gap:6px;margin:0 auto 12px;' +
        'padding:5px 14px;border-radius:999px;font-size:0.7rem;font-weight:700;' +
        'letter-spacing:0.12em;text-transform:uppercase;color:#7dd3fc;' +
        'background:rgba(56,189,248,0.1);border:1px solid rgba(56,189,248,0.28);' +
      '}' +
      '.apibot-pro-grid{' +
        'display:grid !important;grid-template-columns:repeat(2,minmax(0,1fr)) !important;' +
        'gap:18px !important;position:relative;z-index:1;' +
      '}' +
      '@media(max-width:640px){.apibot-pro-grid{grid-template-columns:1fr !important;}}' +
      '.apibot-plan-card{' +
        'position:relative !important;border-radius:18px !important;padding:24px 22px !important;' +
        'background:linear-gradient(180deg,rgba(22,31,56,0.78) 0%,rgba(13,19,38,0.92) 100%) !important;' +
        'border:1px solid rgba(148,163,184,0.18) !important;' +
        'transition:transform 0.25s ease,border-color 0.25s ease,box-shadow 0.25s ease !important;' +
        'display:flex !important;flex-direction:column !important;justify-content:space-between !important;' +
      '}' +
      '.apibot-plan-card:hover{' +
        'transform:translateY(-4px) !important;border-color:rgba(56,189,248,0.45) !important;' +
        'box-shadow:0 16px 36px rgba(0,0,0,0.42),0 0 24px rgba(56,189,248,0.12) !important;' +
      '}' +
      '.apibot-plan-pro{' +
        'background:linear-gradient(165deg,rgba(26,38,76,0.92) 0%,rgba(16,22,48,0.96) 100%) !important;' +
        'border:1.5px solid rgba(56,189,248,0.65) !important;' +
        'box-shadow:0 14px 40px rgba(56,189,248,0.14),inset 0 1px 0 rgba(255,255,255,0.08) !important;' +
      '}' +
      '.apibot-plan-pro:hover{' +
        'border-color:#7dd3fc !important;' +
        'box-shadow:0 20px 48px rgba(99,102,241,0.28),0 0 32px rgba(56,189,248,0.22) !important;' +
      '}' +
      '.apibot-plan-card button{' +
        'position:relative !important;overflow:hidden !important;border-radius:12px !important;' +
        'padding:13px 18px !important;font-weight:700 !important;letter-spacing:0.01em !important;' +
        'transition:transform 0.2s ease,box-shadow 0.2s ease,filter 0.2s ease !important;' +
      '}' +
      '.apibot-plan-card button:hover{transform:translateY(-1px) !important;filter:brightness(1.08) !important;}' +
      '.apibot-plan-pro button{' +
        'background:linear-gradient(90deg,#06b6d4 0%,#3b82f6 50%,#8b5cf6 100%) !important;' +
        'box-shadow:0 8px 24px rgba(59,130,246,0.4) !important;' +
      '}' +
      '.apibot-plan-pro button::after{' +
        'content:"";position:absolute;top:0;left:-80%;width:55%;height:100%;' +
        'background:linear-gradient(120deg,transparent,rgba(255,255,255,0.28),transparent);' +
        'animation:apibotBtnShine 3.2s ease-in-out infinite;' +
      '}' +
      '@keyframes apibotModalIn{from{opacity:0;transform:scale(0.95) translateY(10px)}to{opacity:1;transform:scale(1) translateY(0)}}' +
      '@keyframes apibotGradFlow{0%{background-position:0% 50%}100%{background-position:220% 50%}}' +
      '@keyframes apibotBtnShine{0%,65%{left:-80%}100%{left:140%}}';
    document.head.appendChild(st);
  }

  function findLeafByRegex(root, rx) {
    var nodes = (root || document).querySelectorAll('h1,h2,h3,h4,p,div,span,small,button,a');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.children.length === 0 && rx.test((n.textContent || '').trim())) return n;
    }
    return null;
  }

  function removeExampleSites() {
    var poke = findLeafByRegex(document, /^pokeapi\.co$/i);
    if (poke) {
      var row = poke;
      while (row.parentElement && !row.parentElement.querySelector('input')) {
        if ((row.parentElement.textContent || '').length > 180) break;
        row = row.parentElement;
      }
      if (!row.querySelector('input')) row.remove();
    }

    var tryLbl = findLeafByRegex(document, /^Try examples:?$/i);
    if (tryLbl && tryLbl.parentElement && !tryLbl.parentElement.querySelector('input')) {
      tryLbl.parentElement.remove();
    }

    var allLeaf = document.querySelectorAll('p,div,span,small');
    for (var i = 0; i < allLeaf.length; i++) {
      var t = (allLeaf[i].textContent || '').trim();
      if (allLeaf[i].children.length === 0 && /Try pokeapi\.co/i.test(t)) {
        allLeaf[i].remove();
      }
    }

    var urlInput = document.querySelector('input[type="url"], input[type="text"]');
    if (urlInput && /pokeapi|reqres|coingecko/i.test(urlInput.placeholder || '')) {
      urlInput.placeholder = 'https://your-target-website.com';
    }
  }

  function cleanupUnwantedCopy(root) {
    if (!root) return;
    var oldBars = root.querySelectorAll('.apibot-trust-bar, .apibot-rate-chip');
    for (var j = 0; j < oldBars.length; j++) {
      oldBars[j].remove();
    }
    var leaves = root.querySelectorAll('p,div,span,small');
    for (var i = 0; i < leaves.length; i++) {
      var el = leaves[i];
      if (el.children.length > 0) continue;
      var txt = (el.textContent || '').trim();
      if (/Razorpay|Wallets|Tokens Never Expire|per scan/i.test(txt)) {
        el.remove();
      } else if (/UPI,\s*Cards|NetBanking/i.test(txt)) {
        el.textContent = 'Each scan uses 1 token. Instant activation on your account.';
      }
    }
  }

  function upgradePaymentModal() {
    injectPremiumStyles();
    var titleEl = findLeafByRegex(document, /Upgrade Your Scan Tokens/i);
    var starterEl = findLeafByRegex(document, /^Starter Pack$/i);
    var proEl = findLeafByRegex(document, /^Pro Pack$/i);
    if (!titleEl || !starterEl || !proEl) return;

    var starterCard = starterEl;
    while (starterCard.parentElement && !starterCard.parentElement.contains(proEl)) {
      starterCard = starterCard.parentElement;
    }
    var proCard = proEl;
    while (proCard.parentElement && !proCard.parentElement.contains(starterEl)) {
      proCard = proCard.parentElement;
    }
    var grid = starterCard.parentElement;
    if (!grid) return;

    var modalBox = grid;
    while (modalBox && !modalBox.contains(titleEl)) {
      modalBox = modalBox.parentElement;
    }
    if (!modalBox) return;

    cleanupUnwantedCopy(modalBox);

    if (modalBox.dataset.apibotUpgraded === '1') return;
    modalBox.dataset.apibotUpgraded = '1';

    modalBox.classList.add('apibot-pro-modal');
    grid.classList.add('apibot-pro-grid');
    starterCard.classList.add('apibot-plan-card');
    proCard.classList.add('apibot-plan-card', 'apibot-plan-pro');

    if (!modalBox.querySelector('.apibot-store-pill')) {
      var pillWrap = document.createElement('div');
      pillWrap.style.textAlign = 'center';
      pillWrap.innerHTML = '<span class="apibot-store-pill">&#9889; Token Store</span>';
      titleEl.parentElement.insertBefore(pillWrap, titleEl);
    }
  }

  function applyAll() {
    removeExampleSites();
    upgradePaymentModal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyAll);
  } else {
    applyAll();
  }
  setTimeout(applyAll, 300);

  var obs = new MutationObserver(removeExampleSites);
  if (document.body) {
    obs.observe(document.body, { childList: true, subtree: true });
  }
})();
/* APIBOT_UI_UPGRADE_END */

/* APIBOT_CACHE_HOOK_START */
try {
  if (typeof updateAuthUI === 'function') {
    const _origUpdateAuthUI = updateAuthUI;
    updateAuthUI = function (isLoggedIn, email, tokens) {
      if (isLoggedIn && email) {
        saveUserCache(email, tokens);
      }
      return _origUpdateAuthUI(isLoggedIn, email, tokens);
    };
  }
} catch {}
/* APIBOT_CACHE_HOOK_END */

/* APIBOT_LOGIN_ANIM_START */
(function () {
  var authIntentAt = 0;
  var prevLoggedIn = Boolean(localStorage.getItem('apibot_token'));

  function ensureLoginAnimCss() {
    if (document.getElementById('apibot-login-anim-css')) return;
    var st = document.createElement('style');
    st.id = 'apibot-login-anim-css';
    st.textContent =
      '.apibot-welcome-ov{position:fixed;inset:0;z-index:2147483640;display:flex;align-items:center;justify-content:center;background:rgba(5,8,20,0.72);backdrop-filter:blur(12px);opacity:0;animation:apibotWlcFadeIn 0.28s ease forwards;}' +
      '.apibot-welcome-ov.leaving{opacity:0;transition:opacity 0.35s ease;pointer-events:none;}' +
      '.apibot-welcome-card{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;padding:34px 42px;border-radius:24px;background:linear-gradient(160deg,rgba(17,24,48,0.96),rgba(8,12,26,0.98));border:1px solid rgba(56,189,248,0.45);box-shadow:0 24px 70px rgba(0,0,0,0.65),0 0 40px rgba(56,189,248,0.22);transform:scale(0.86);animation:apibotWlcPop 0.45s cubic-bezier(0.16,1,0.3,1) forwards;}' +
      '.apibot-wlc-ring{position:relative;width:78px;height:78px;margin-bottom:16px;display:flex;align-items:center;justify-content:center;}' +
      '.apibot-wlc-wave{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(52,211,153,0.6);animation:apibotWlcWave 1.1s ease-out infinite;}' +
      '.apibot-wlc-circle{width:70px;height:70px;border-radius:50%;background:linear-gradient(135deg,rgba(56,189,248,0.2),rgba(52,211,153,0.2));border:2px solid #34d399;display:flex;align-items:center;justify-content:center;box-shadow:0 0 26px rgba(52,211,153,0.45);}' +
      '.apibot-wlc-check{stroke:#34d399;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:42;stroke-dashoffset:42;animation:apibotDrawCheck 0.45s ease 0.18s forwards;}' +
      '.apibot-wlc-title{font-family:system-ui,-apple-system,sans-serif;font-size:1.45rem;font-weight:800;color:#f8fafc;margin:0 0 6px;letter-spacing:-0.02em;}' +
      '.apibot-wlc-email{font-family:system-ui,-apple-system,sans-serif;font-size:0.88rem;color:#7dd3fc;margin:0;max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
      '@keyframes apibotWlcFadeIn{from{opacity:0}to{opacity:1}}' +
      '@keyframes apibotWlcPop{from{transform:scale(0.84) translateY(14px);opacity:0}to{transform:scale(1) translateY(0);opacity:1}}' +
      '@keyframes apibotWlcWave{0%{transform:scale(0.9);opacity:0.85}100%{transform:scale(1.55);opacity:0}}' +
      '@keyframes apibotDrawCheck{to{stroke-dashoffset:0}}';
    document.head.appendChild(st);
  }

  function playLoginWelcome(email) {
    ensureLoginAnimCss();
    var old = document.getElementById('apibot-welcome-ov');
    if (old) old.remove();

    var ov = document.createElement('div');
    ov.id = 'apibot-welcome-ov';
    ov.className = 'apibot-welcome-ov';
    ov.innerHTML =
      '<div class="apibot-welcome-card">' +
        '<div class="apibot-wlc-ring">' +
          '<div class="apibot-wlc-wave"></div>' +
          '<div class="apibot-wlc-circle">' +
            '<svg width="34" height="34" viewBox="0 0 24 24" fill="none">' +
              '<path class="apibot-wlc-check" d="M5 13l4 4L19 7"></path>' +
            '</svg>' +
          '</div>' +
        '</div>' +
        '<div class="apibot-wlc-title">Welcome to API Bot</div>' +
        '<div class="apibot-wlc-email" id="apibot-wlc-email"></div>' +
      '</div>';
    document.body.appendChild(ov);
    var emEl = document.getElementById('apibot-wlc-email');
    if (emEl) emEl.textContent = email || '';

    setTimeout(function () {
      ov.classList.add('leaving');
      setTimeout(function () {
        if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
      }, 380);
    }, 1350);
  }

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn) return;
    var txt = (btn.textContent || '').trim();
    if (/Continue with Google|Sign In|Create Account/i.test(txt)) {
      authIntentAt = Date.now();
    }
    if (/^Logout$/i.test(txt)) {
      prevLoggedIn = false;
    }
  }, true);

  document.addEventListener('submit', function () {
    authIntentAt = Date.now();
  }, true);

  try {
    if (typeof updateAuthUI === 'function') {
      var _prevUpdateAuthUI = updateAuthUI;
      updateAuthUI = function (isLoggedIn, email, tokens) {
        var res = _prevUpdateAuthUI(isLoggedIn, email, tokens);
        if (isLoggedIn && !prevLoggedIn && (Date.now() - authIntentAt) < 25000) {
          authIntentAt = 0;
          playLoginWelcome(email);
        }
        prevLoggedIn = Boolean(isLoggedIn);
        return res;
      };
    }
  } catch {}
})();
/* APIBOT_LOGIN_ANIM_END */
