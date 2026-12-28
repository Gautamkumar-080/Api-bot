const API_BASE = (location.hostname.endsWith('web.app') || location.hostname.endsWith('firebaseapp.com')) ? 'https://api-bot-o1by.onrender.com' : '';
const scanBtn = document.getElementById('scanBtn');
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

let authToken = localStorage.getItem('apinivro_token') || null;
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
    localStorage.removeItem('apinivro_token');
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
    localStorage.setItem('apinivro_user', JSON.stringify({ email: email, tokens: tokens }));
  } catch {}
}

function readUserCache() {
  try {
    const raw = localStorage.getItem('apinivro_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearUserCache() {
  try {
    localStorage.removeItem('apinivro_user');
    localStorage.removeItem('apinivro_token');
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
      localStorage.setItem('apinivro_token', authToken);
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
          updateAuthUI(true, fbUser.email, 1);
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
    localStorage.setItem('apinivro_token', authToken);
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
    authSub.textContent = 'Get 1 free scan token instantly upon signup.';
    authSubmitBtn.textContent = 'Create Account (1 free token) →';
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
    localStorage.setItem('apinivro_token', authToken);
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
        name: 'ApiNivro',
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
    if (data.guestUsed) guestBadge.textContent = '🔒 Guest Scan Used — Login for 1 free token';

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
  var prevLoggedIn = Boolean(localStorage.getItem('apinivro_token'));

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
        '<div class="apibot-wlc-title">Welcome to ApiNivro</div>' +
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

/* APIBOT_PROFILE_SUITE_START */
(function () {
  var state = {
    loggedIn: false,
    email: '',
    tokens: 0,
    name: '',
    photoURL: '',
    provider: 'Account'
  };
  var menuOpen = false;
  var activeModalTab = 'profile';
  var toastTimer = null;

  function injectProfileCss() {
    if (document.getElementById('apibot-profile-suite-css')) return;
    var st = document.createElement('style');
    st.id = 'apibot-profile-suite-css';
    st.textContent =
      '.apibot-prof-btn{display:inline-flex;align-items:center;gap:9px;padding:5px 12px 5px 6px;border-radius:999px;background:rgba(15,23,42,0.88);border:1px solid rgba(56,189,248,0.34);color:#f8fafc;cursor:pointer;font-family:inherit;font-size:0.84rem;font-weight:600;transition:all 0.2s ease;box-shadow:0 6px 20px rgba(0,0,0,0.3);}' +
      '.apibot-prof-btn:hover{border-color:#38bdf8;background:rgba(22,33,62,0.95);transform:translateY(-1px);box-shadow:0 8px 24px rgba(56,189,248,0.2);}' +
      '.apibot-prof-av{width:30px;height:30px;border-radius:50%;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#06b6d4,#6366f1,#a855f7);color:#fff;font-size:0.78rem;font-weight:800;flex-shrink:0;border:1.5px solid rgba(255,255,255,0.22);}' +
      '.apibot-prof-av img{width:100%;height:100%;object-fit:cover;display:block;}' +
      '.apibot-prof-name{max-width:115px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
      '.apibot-prof-chev{font-size:0.65rem;color:#94a3b8;transition:transform 0.2s ease;}' +
      '.apibot-prof-btn.open .apibot-prof-chev{transform:rotate(180deg);color:#38bdf8;}' +
      '.apibot-prof-menu{position:fixed;z-index:2147483000;width:295px;border-radius:18px;padding:14px;background:linear-gradient(165deg,rgba(15,23,42,0.98),rgba(8,12,26,0.99));border:1px solid rgba(99,102,241,0.35);box-shadow:0 24px 64px rgba(0,0,0,0.72),0 0 32px rgba(56,189,248,0.14);backdrop-filter:blur(18px);color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;display:none;animation:apibotDropIn 0.18s cubic-bezier(0.16,1,0.3,1);}' +
      '.apibot-prof-menu.open{display:block;}' +
      '.apibot-pm-head{display:flex;align-items:center;gap:12px;padding:4px 4px 12px;border-bottom:1px solid rgba(148,163,184,0.14);}' +
      '.apibot-pm-av{width:46px;height:46px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#06b6d4,#6366f1,#a855f7);color:#fff;font-size:1.05rem;font-weight:800;flex-shrink:0;border:2px solid rgba(56,189,248,0.45);}' +
      '.apibot-pm-av img{width:100%;height:100%;object-fit:cover;display:block;}' +
      '.apibot-pm-info{min-width:0;flex:1;}' +
      '.apibot-pm-name{font-size:0.95rem;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.apibot-pm-email{font-size:0.75rem;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;}' +
      '.apibot-pm-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0;}' +
      '.apibot-pm-stat{padding:9px 10px;border-radius:12px;background:rgba(30,41,59,0.62);border:1px solid rgba(148,163,184,0.14);text-align:center;}' +
      '.apibot-pm-stat-v{font-size:1.02rem;font-weight:800;color:#38bdf8;}' +
      '.apibot-pm-stat-l{font-size:0.68rem;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;margin-top:2px;}' +
      '.apibot-pm-list{display:flex;flex-direction:column;gap:4px;}' +
      '.apibot-pm-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border-radius:10px;border:none;background:transparent;color:#e2e8f0;font-size:0.84rem;font-weight:500;cursor:pointer;text-align:left;transition:background 0.16s ease,color 0.16s ease;}' +
      '.apibot-pm-item:hover{background:rgba(56,189,248,0.12);color:#fff;}' +
      '.apibot-pm-item.danger{color:#fca5a5;margin-top:4px;border-top:1px solid rgba(148,163,184,0.14);border-radius:0 0 10px 10px;padding-top:11px;}' +
      '.apibot-pm-item.danger:hover{background:rgba(239,68,68,0.14);color:#fecaca;}' +
      '.apibot-pm-badge{font-size:0.7rem;padding:2px 7px;border-radius:999px;background:rgba(56,189,248,0.16);color:#7dd3fc;font-weight:700;}' +
      '.apibot-acct-ov{position:fixed;inset:0;z-index:2147483100;background:rgba(4,7,18,0.78);backdrop-filter:blur(10px);display:none;align-items:center;justify-content:center;padding:16px;}' +
      '.apibot-acct-ov.open{display:flex;}' +
      '.apibot-acct-box{width:100%;max-width:560px;max-height:86vh;display:flex;flex-direction:column;border-radius:22px;overflow:hidden;background:linear-gradient(165deg,rgba(15,23,42,0.98),rgba(8,12,26,0.99));border:1px solid rgba(99,102,241,0.36);box-shadow:0 28px 80px rgba(0,0,0,0.75);color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;animation:apibotDropIn 0.22s cubic-bezier(0.16,1,0.3,1);}' +
      '.apibot-acct-top{display:flex;align-items:center;justify-content:space-between;padding:18px 22px;border-bottom:1px solid rgba(148,163,184,0.14);}' +
      '.apibot-acct-tabs{display:flex;gap:8px;}' +
      '.apibot-acct-tab{padding:7px 14px;border-radius:10px;border:1px solid rgba(148,163,184,0.2);background:transparent;color:#94a3b8;font-size:0.82rem;font-weight:600;cursor:pointer;transition:all 0.16s ease;}' +
      '.apibot-acct-tab.active{background:linear-gradient(90deg,rgba(6,182,212,0.22),rgba(99,102,241,0.24));border-color:#38bdf8;color:#f8fafc;}' +
      '.apibot-acct-close{width:32px;height:32px;border-radius:8px;border:none;background:rgba(148,163,184,0.12);color:#cbd5e1;font-size:1.1rem;cursor:pointer;}' +
      '.apibot-acct-close:hover{background:rgba(239,68,68,0.22);color:#fff;}' +
      '.apibot-acct-body{padding:20px 22px;overflow-y:auto;}' +
      '.apibot-field-lbl{display:block;font-size:0.76rem;color:#94a3b8;margin:0 0 6px;font-weight:600;}' +
      '.apibot-field-in{width:100%;box-sizing:border-box;padding:11px 13px;border-radius:11px;border:1px solid rgba(148,163,184,0.22);background:rgba(15,23,42,0.85);color:#f8fafc;font-size:0.88rem;outline:none;margin-bottom:14px;}' +
      '.apibot-field-in:focus{border-color:#38bdf8;}' +
      '.apibot-field-in[readonly]{opacity:0.7;cursor:not-allowed;}' +
      '.apibot-primary-btn{padding:10px 18px;border-radius:11px;border:none;background:linear-gradient(90deg,#06b6d4,#3b82f6,#8b5cf6);color:#fff;font-size:0.85rem;font-weight:700;cursor:pointer;}' +
      '.apibot-primary-btn:hover{filter:brightness(1.08);}' +
      '.apibot-hist-item{padding:13px 14px;border-radius:14px;background:rgba(30,41,59,0.52);border:1px solid rgba(148,163,184,0.16);margin-bottom:10px;}' +
      '.apibot-hist-url{font-size:0.88rem;font-weight:700;color:#f8fafc;word-break:break-all;}' +
      '.apibot-hist-meta{font-size:0.74rem;color:#94a3b8;margin:4px 0 10px;}' +
      '.apibot-hist-acts{display:flex;gap:8px;flex-wrap:wrap;}' +
      '.apibot-mini-btn{padding:6px 11px;border-radius:8px;border:1px solid rgba(56,189,248,0.34);background:rgba(56,189,248,0.12);color:#7dd3fc;font-size:0.76rem;font-weight:600;cursor:pointer;}' +
      '.apibot-mini-btn:hover{background:rgba(56,189,248,0.24);color:#fff;}' +
      '.apibot-mini-btn.del{border-color:rgba(248,113,113,0.32);background:rgba(239,68,68,0.1);color:#fca5a5;}' +
      '.apibot-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483200;padding:10px 18px;border-radius:12px;background:rgba(15,23,42,0.95);border:1px solid rgba(56,189,248,0.45);color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;font-size:0.84rem;font-weight:600;box-shadow:0 14px 36px rgba(0,0,0,0.55);animation:apibotDropIn 0.2s ease;}' +
      '@media(max-width:600px){.apibot-prof-name{display:none;}}' +
      '@keyframes apibotDropIn{from{opacity:0;transform:translateY(8px) scale(0.97)}to{opacity:1;transform:translateY(0) scale(1)}}';
    document.head.appendChild(st);
  }

  function showToast(msg) {
    var old = document.getElementById('apibot-suite-toast');
    if (old) old.remove();
    if (toastTimer) clearTimeout(toastTimer);
    var t = document.createElement('div');
    t.id = 'apibot-suite-toast';
    t.className = 'apibot-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    toastTimer = setTimeout(function () {
      if (t && t.parentNode) t.parentNode.removeChild(t);
    }, 2600);
  }

  function getHistoryKey() {
    var em = (state.email || 'guest').toLowerCase();
    return 'apibot_scan_hist_' + em;
  }

  function readHistory() {
    try {
      var raw = localStorage.getItem(getHistoryKey());
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveHistory(arr) {
    try {
      localStorage.setItem(getHistoryKey(), JSON.stringify(arr.slice(0, 20)));
    } catch (e) {}
  }

  function readProfileMeta(email) {
    try {
      var raw = localStorage.getItem('apibot_prof_meta_' + (email || '').toLowerCase());
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function writeProfileMeta(email, patch) {
    if (!email) return;
    var cur = readProfileMeta(email);
    var next = {
      name: patch.name !== undefined ? patch.name : (cur.name || ''),
      photoURL: patch.photoURL !== undefined ? patch.photoURL : (cur.photoURL || ''),
      provider: patch.provider !== undefined ? patch.provider : (cur.provider || 'Account')
    };
    try {
      localStorage.setItem('apibot_prof_meta_' + email.toLowerCase(), JSON.stringify(next));
    } catch (e) {}
    return next;
  }

  function getFirebaseUser() {
    try {
      if (window.firebase && firebase.apps && firebase.apps.length) {
        return firebase.auth().currentUser || null;
      }
    } catch (e) {}
    return null;
  }

  function deriveDisplayName(email) {
    if (!email) return 'User';
    var base = String(email).split('@')[0] || 'User';
    return base.replace(/[._-]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function getInitials(name, email) {
    var src = (name || email || 'U').trim();
    var parts = src.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return src.slice(0, 2).toUpperCase();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderAvatarHtml(cls) {
    if (state.photoURL) {
      return '<span class="' + cls + '"><img src="' + escapeHtml(state.photoURL) + '" alt="Profile" referrerpolicy="no-referrer" onerror="this.parentNode.textContent=\'' + escapeHtml(getInitials(state.name, state.email)) + '\'"></span>';
    }
    return '<span class="' + cls + '">' + escapeHtml(getInitials(state.name, state.email)) + '</span>';
  }

  function findHeaderButtons() {
    var btns = document.querySelectorAll('button');
    var logoutBtn = null;
    var buyBtn = null;
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (b.closest && (b.closest('#apibot-profile-menu') || b.closest('#apibot-acct-ov'))) continue;
      var txt = (b.textContent || '').trim();
      if (/^Logout$/i.test(txt)) logoutBtn = b;
      if (/^Buy Tokens$/i.test(txt)) buyBtn = b;
    }
    return { logoutBtn: logoutBtn, buyBtn: buyBtn };
  }

  function readStateFromDOM() {
    var cached = null;
    try {
      cached = JSON.parse(localStorage.getItem('apinivro_user') || 'null');
    } catch (e) {}
    var hasTok = Boolean(localStorage.getItem('apinivro_token'));
    var fbUser = getFirebaseUser();

    if (cached && cached.email && hasTok) {
      state.loggedIn = true;
      state.email = cached.email;
      if (cached.tokens !== undefined) state.tokens = cached.tokens;
    }

    var els = document.querySelectorAll('header span, nav span, header div, nav div, button');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest && (el.closest('#apibot-profile-menu') || el.closest('#apibot-acct-ov'))) continue;
      var txt = (el.textContent || '').trim();
      var m = txt.match(/(\d+)\s*Tokens?/i);
      if (m && txt.length < 24) {
        state.tokens = parseInt(m[1], 10);
      }
    }

    if (fbUser && fbUser.email && state.loggedIn) {
      var meta = readProfileMeta(state.email);
      writeProfileMeta(state.email, {
        name: meta.name || fbUser.displayName || deriveDisplayName(state.email),
        photoURL: fbUser.photoURL || meta.photoURL || '',
        provider: 'Google Account'
      });
    }

    if (state.email) {
      var savedMeta = readProfileMeta(state.email);
      state.name = savedMeta.name || (fbUser && fbUser.displayName) || deriveDisplayName(state.email);
      state.photoURL = savedMeta.photoURL || (fbUser && fbUser.photoURL) || '';
      state.provider = savedMeta.provider || (fbUser ? 'Google Account' : 'Verified Account');
    }
  }

  function updateEmptyStateCopy() {
    var nodes = document.querySelectorAll('p, div, span');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.children.length > 0) continue;
      var txt = (n.textContent || '').trim();
      if (state.loggedIn && /Test 1 free scan without login/i.test(txt)) {
        n.textContent = 'Paste any website URL above and click Scan Website to inspect live APIs.';
      } else if (!state.loggedIn && /Paste any website URL above and click Scan Website/i.test(txt)) {
        n.textContent = 'Test 1 free scan without login, or sign up for 1 free token.';
      }
    }
  }

  function syncNavbarProfile() {
    injectProfileCss();
    readStateFromDOM();
    updateEmptyStateCopy();

    var refs = findHeaderButtons();
    var logoutBtn = refs.logoutBtn;
    var container = logoutBtn ? logoutBtn.parentElement : null;

    var existingBtn = document.getElementById('apibot-prof-btn');

    if (!state.loggedIn || !container) {
      if (existingBtn) existingBtn.style.display = 'none';
      closeMenu();
      return;
    }

    // Purana raw email text aur alag Logout button ko cleanly hide karein (delete nahi)
    logoutBtn.style.display = 'none';
    var siblings = container.children;
    for (var i = 0; i < siblings.length; i++) {
      var child = siblings[i];
      if (child === existingBtn || child === logoutBtn || child === refs.buyBtn) continue;
      var t = (child.textContent || '').trim();
      if ((t.indexOf('@') !== -1 || (state.email && t.indexOf(state.email.slice(0, 8)) !== -1)) && !/Tokens?/i.test(t)) {
        child.style.display = 'none';
      }
    }

    if (!existingBtn) {
      existingBtn = document.createElement('button');
      existingBtn.id = 'apibot-prof-btn';
      existingBtn.type = 'button';
      existingBtn.className = 'apibot-prof-btn';
      existingBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleMenu();
      });
      container.appendChild(existingBtn);
    }

    existingBtn.style.display = 'inline-flex';
    existingBtn.innerHTML =
      renderAvatarHtml('apibot-prof-av') +
      '<span class="apibot-prof-name">' + escapeHtml(state.name) + '</span>' +
      '<span class="apibot-prof-chev">&#9662;</span>';
  }

  function ensureDropdown() {
    var menu = document.getElementById('apibot-profile-menu');
    if (menu) return menu;
    menu = document.createElement('div');
    menu.id = 'apibot-profile-menu';
    menu.className = 'apibot-prof-menu';
    document.body.appendChild(menu);
    return menu;
  }

  function renderDropdown() {
    var menu = ensureDropdown();
    var hist = readHistory();
    menu.innerHTML =
      '<div class="apibot-pm-head">' +
        renderAvatarHtml('apibot-pm-av') +
        '<div class="apibot-pm-info">' +
          '<div class="apibot-pm-name">' + escapeHtml(state.name) + '</div>' +
          '<div class="apibot-pm-email">' + escapeHtml(state.email) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="apibot-pm-stats">' +
        '<div class="apibot-pm-stat"><div class="apibot-pm-stat-v">' + escapeHtml(state.tokens) + '</div><div class="apibot-pm-stat-l">Tokens Left</div></div>' +
        '<div class="apibot-pm-stat"><div class="apibot-pm-stat-v">' + hist.length + '</div><div class="apibot-pm-stat-l">Saved Scans</div></div>' +
      '</div>' +
      '<div class="apibot-pm-list">' +
        '<button type="button" class="apibot-pm-item" data-act="profile"><span>My Profile &amp; Settings</span><span class="apibot-pm-badge">Edit</span></button>' +
        '<button type="button" class="apibot-pm-item" data-act="history"><span>Saved Scan History</span><span class="apibot-pm-badge">' + hist.length + '</span></button>' +
        '<button type="button" class="apibot-pm-item" data-act="tokens"><span>Buy More Tokens</span></button>' +
        '<button type="button" class="apibot-pm-item danger" data-act="logout"><span>Logout</span></button>' +
      '</div>';

    var items = menu.querySelectorAll('.apibot-pm-item');
    for (var i = 0; i < items.length; i++) {
      items[i].addEventListener('click', function () {
        var act = this.getAttribute('data-act');
        closeMenu();
        if (act === 'profile') openAccountModal('profile');
        if (act === 'history') openAccountModal('history');
        if (act === 'tokens') {
          var refs = findHeaderButtons();
          if (refs.buyBtn) refs.buyBtn.click();
        }
        if (act === 'logout') {
          var refs2 = findHeaderButtons();
          if (refs2.logoutBtn) refs2.logoutBtn.click();
        }
      });
    }
  }

  function positionDropdown() {
    var btn = document.getElementById('apibot-prof-btn');
    var menu = document.getElementById('apibot-profile-menu');
    if (!btn || !menu) return;
    var r = btn.getBoundingClientRect();
    menu.style.top = (r.bottom + 10) + 'px';
    menu.style.right = Math.max(12, window.innerWidth - r.right) + 'px';
  }

  function toggleMenu() {
    var btn = document.getElementById('apibot-prof-btn');
    var menu = ensureDropdown();
    if (menuOpen) {
      closeMenu();
    } else {
      renderDropdown();
      positionDropdown();
      menu.classList.add('open');
      if (btn) btn.classList.add('open');
      menuOpen = true;
    }
  }

  function closeMenu() {
    var btn = document.getElementById('apibot-prof-btn');
    var menu = document.getElementById('apibot-profile-menu');
    if (menu) menu.classList.remove('open');
    if (btn) btn.classList.remove('open');
    menuOpen = false;
  }

  function ensureAccountModal() {
    var ov = document.getElementById('apibot-acct-ov');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'apibot-acct-ov';
    ov.className = 'apibot-acct-ov';
    ov.innerHTML =
      '<div class="apibot-acct-box">' +
        '<div class="apibot-acct-top">' +
          '<div class="apibot-acct-tabs">' +
            '<button type="button" class="apibot-acct-tab" data-tab="profile">My Profile</button>' +
            '<button type="button" class="apibot-acct-tab" data-tab="history">Scan History</button>' +
          '</div>' +
          '<button type="button" class="apibot-acct-close" id="apibot-acct-close">&times;</button>' +
        '</div>' +
        '<div class="apibot-acct-body" id="apibot-acct-body"></div>' +
      '</div>';
    document.body.appendChild(ov);

    ov.addEventListener('click', function (e) {
      if (e.target === ov) ov.classList.remove('open');
    });
    document.getElementById('apibot-acct-close').addEventListener('click', function () {
      ov.classList.remove('open');
    });
    var tabs = ov.querySelectorAll('.apibot-acct-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        activeModalTab = this.getAttribute('data-tab');
        renderAccountModalBody();
      });
    }
    return ov;
  }

  function restoreSavedScan(item) {
    var ov = document.getElementById('apibot-acct-ov');
    if (ov) ov.classList.remove('open');

    var urlInput = document.querySelector('input[type="url"], input[type="text"]');
    if (urlInput && item.url) urlInput.value = item.url;

    var codeBox = document.querySelector('pre code, pre, #codeOutput, #generatedCode, textarea');
    if (codeBox && item.code) {
      if (codeBox.tagName === 'TEXTAREA') codeBox.value = item.code;
      else codeBox.textContent = item.code;
    }
    showToast('Saved scan restored (0 tokens used)');
  }

  function renderAccountModalBody() {
    var ov = ensureAccountModal();
    var tabs = ov.querySelectorAll('.apibot-acct-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === activeModalTab);
    }
    var body = document.getElementById('apibot-acct-body');
    if (!body) return;

    if (activeModalTab === 'profile') {
      body.innerHTML =
        '<div style="display:flex;align-items:center;gap:14px;margin-bottom:18px;">' +
          renderAvatarHtml('apibot-pm-av') +
          '<div><div style="font-size:1.05rem;font-weight:700;color:#f8fafc;">' + escapeHtml(state.name) + '</div>' +
          '<div style="font-size:0.78rem;color:#38bdf8;margin-top:2px;">' + escapeHtml(state.provider) + ' &bull; ' + escapeHtml(state.tokens) + ' Tokens Available</div></div>' +
        '</div>' +
        '<label class="apibot-field-lbl" for="apibot-edit-name">Display Name</label>' +
        '<input id="apibot-edit-name" class="apibot-field-in" type="text" value="' + escapeHtml(state.name) + '" placeholder="Your name" />' +
        '<label class="apibot-field-lbl">Email / Account ID</label>' +
        '<input class="apibot-field-in" type="text" value="' + escapeHtml(state.email) + '" readonly />' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:4px;">' +
          '<button type="button" class="apibot-primary-btn" id="apibot-save-prof">Save Profile</button>' +
          '<button type="button" class="apibot-mini-btn" id="apibot-copy-email">Copy Email</button>' +
        '</div>';

      document.getElementById('apibot-save-prof').addEventListener('click', function () {
        var newName = (document.getElementById('apibot-edit-name').value || '').trim();
        if (!newName) return showToast('Name cannot be empty');
        state.name = newName;
        writeProfileMeta(state.email, { name: newName });
        var fbU = getFirebaseUser();
        if (fbU && fbU.updateProfile) {
          fbU.updateProfile({ displayName: newName }).catch(function () {});
        }
        syncNavbarProfile();
        renderAccountModalBody();
        showToast('Profile updated');
      });

      document.getElementById('apibot-copy-email').addEventListener('click', function () {
        if (navigator.clipboard && state.email) {
          navigator.clipboard.writeText(state.email).then(function () {
            showToast('Email copied');
          }).catch(function () {});
        }
      });
    } else {
      var hist = readHistory();
      if (!hist.length) {
        body.innerHTML = '<div style="text-align:center;padding:30px 10px;color:#94a3b8;font-size:0.88rem;">No scans saved yet. Your completed scans will automatically appear here so you can reuse them anytime without spending tokens again.</div>';
        return;
      }
      var htmlOut = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
        '<span style="font-size:0.8rem;color:#94a3b8;">' + hist.length + ' saved scan(s)</span>' +
        '<button type="button" class="apibot-mini-btn del" id="apibot-clear-hist">Clear All</button></div>';

      for (var h = 0; h < hist.length; h++) {
        var it = hist[h];
        htmlOut +=
          '<div class="apibot-hist-item">' +
            '<div class="apibot-hist-url">' + escapeHtml(it.url) + '</div>' +
            '<div class="apibot-hist-meta">' + escapeHtml(it.time) + ' &bull; ' + (it.apiCount || 0) + ' APIs' + (it.stack ? ' &bull; ' + escapeHtml(it.stack) : '') + '</div>' +
            '<div class="apibot-hist-acts">' +
              '<button type="button" class="apibot-mini-btn" data-hact="load" data-idx="' + h + '">Load Code</button>' +
              '<button type="button" class="apibot-mini-btn" data-hact="copy" data-idx="' + h + '">Copy Code</button>' +
              '<button type="button" class="apibot-mini-btn del" data-hact="del" data-idx="' + h + '">Delete</button>' +
            '</div>' +
          '</div>';
      }
      body.innerHTML = htmlOut;

      var clrBtn = document.getElementById('apibot-clear-hist');
      if (clrBtn) {
        clrBtn.addEventListener('click', function () {
          saveHistory([]);
          renderAccountModalBody();
          showToast('Scan history cleared');
        });
      }

      var hBtns = body.querySelectorAll('[data-hact]');
      for (var k = 0; k < hBtns.length; k++) {
        hBtns[k].addEventListener('click', function () {
          var act = this.getAttribute('data-hact');
          var idx = parseInt(this.getAttribute('data-idx'), 10);
          var list = readHistory();
          var item = list[idx];
          if (!item) return;
          if (act === 'load') restoreSavedScan(item);
          if (act === 'copy' && navigator.clipboard) {
            navigator.clipboard.writeText(item.code || '').then(function () {
              showToast('Saved code copied');
            }).catch(function () {});
          }
          if (act === 'del') {
            list.splice(idx, 1);
            saveHistory(list);
            renderAccountModalBody();
            showToast('Removed from history');
          }
        });
      }
    }
  }

  function openAccountModal(tab) {
    activeModalTab = tab || 'profile';
    var ov = ensureAccountModal();
    renderAccountModalBody();
    ov.classList.add('open');
  }

  // Smart URL auto-https + Enter key scan + Copy feedback
  function setupSmartHelpers() {
    var urlInput = document.querySelector('input[type="url"], input[type="text"]');
    if (urlInput && !urlInput.dataset.apibotSmart) {
      urlInput.dataset.apibotSmart = '1';
      function normalizeUrl() {
        var v = (urlInput.value || '').trim();
        if (v && !/^https?:\/\//i.test(v) && /^[a-z0-9-]+\.[a-z]{2,}/i.test(v)) {
          urlInput.value = 'https://' + v;
        }
      }
      urlInput.addEventListener('blur', normalizeUrl);
      urlInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          normalizeUrl();
          var btns = document.querySelectorAll('button');
          for (var i = 0; i < btns.length; i++) {
            if (/Scan Website/i.test((btns[i].textContent || '').trim()) && !btns[i].disabled) {
              btns[i].click();
              break;
            }
          }
        }
      });
    }

    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!btn) return;
      var txt = (btn.textContent || '').trim();
      if (/Scan Website/i.test(txt)) {
        var inp = document.querySelector('input[type="url"], input[type="text"]');
        if (inp) {
          var v = (inp.value || '').trim();
          if (v && !/^https?:\/\//i.test(v) && /^[a-z0-9-]+\.[a-z]{2,}/i.test(v)) {
            inp.value = 'https://' + v;
          }
        }
      }
      if (/^Copy$/i.test(txt)) {
        setTimeout(function () { showToast('Code copied to clipboard'); }, 60);
      }
    }, true);
  }

  // Auto-save scan results to Profile History (non-blocking clone)
  if (!window._apibotFetchHooked && typeof window.fetch === 'function') {
    window._apibotFetchHooked = true;
    var origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      var reqUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      var reqBody = init && typeof init.body === 'string' ? init.body : '';
      return origFetch(input, init).then(function (res) {
        try {
          if (res.ok && reqUrl.indexOf('/api/scan') !== -1) {
            var targetUrl = '';
            try { targetUrl = (JSON.parse(reqBody || '{}').url || '').trim(); } catch (e) {}
            res.clone().json().then(function (data) {
              var code = data.clientCode || data.generatedCode || data.code || '';
              if (!code && !targetUrl) return;
              var apis = data.apis || data.endpoints || data.detectedApis || [];
              var stackArr = data.techStack || data.stack || [];
              var stackStr = Array.isArray(stackArr) ? stackArr.join(', ') : String(stackArr || '');
              var list = readHistory();
              list.unshift({
                url: targetUrl || data.url || 'Website Scan',
                apiCount: Array.isArray(apis) ? apis.length : 0,
                stack: stackStr,
                code: code,
                time: new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
              });
              saveHistory(list);
            }).catch(function () {});
          }
        } catch (e) {}
        return res;
      });
    };
  }

  // Hook into updateAuthUI + Firebase auth state
  try {
    if (typeof updateAuthUI === 'function') {
      var _oldUpdate = updateAuthUI;
      updateAuthUI = function (isLoggedIn, email, tokens) {
        state.loggedIn = Boolean(isLoggedIn);
        if (isLoggedIn) {
          if (email) state.email = email;
          if (tokens !== undefined) state.tokens = tokens;
        } else {
          state.email = '';
          state.name = '';
          state.photoURL = '';
        }
        var out = _oldUpdate(isLoggedIn, email, tokens);
        setTimeout(syncNavbarProfile, 20);
        return out;
      };
    }
  } catch (e) {}

  if (window.firebase && firebase.apps && firebase.apps.length) {
    firebase.auth().onAuthStateChanged(function (u) {
      if (u && u.email) {
        var meta = readProfileMeta(u.email);
        writeProfileMeta(u.email, {
          name: meta.name || u.displayName || deriveDisplayName(u.email),
          photoURL: u.photoURL || meta.photoURL || '',
          provider: 'Google Account'
        });
        setTimeout(syncNavbarProfile, 50);
      }
    });
  }

  document.addEventListener('click', function (e) {
    if (!menuOpen) return;
    var menu = document.getElementById('apibot-profile-menu');
    var btn = document.getElementById('apibot-prof-btn');
    if (menu && !menu.contains(e.target) && btn && !btn.contains(e.target)) {
      closeMenu();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeMenu();
      var ov = document.getElementById('apibot-acct-ov');
      if (ov) ov.classList.remove('open');
    }
  });

  window.addEventListener('resize', function () {
    if (menuOpen) positionDropdown();
  });

  setupSmartHelpers();
  syncNavbarProfile();
  setTimeout(syncNavbarProfile, 400);
  setTimeout(syncNavbarProfile, 1200);
})();
/* APIBOT_PROFILE_SUITE_END */

/* APIBOT_LIVE_UI_START */
(function () {
  if (document.getElementById('apibot-clean-anim-css')) return;
  var st = document.createElement('style');
  st.id = 'apibot-clean-anim-css';
  st.textContent =
    /* 1. हीरो टाइटल (ApiNivro) लाइव कलर फ्लो + नियोन ग्लो */
    'h1, .hero h1 { animation: apibotTitleGlow 3.2s ease-in-out infinite alternate; }' +
    'h1 span, .hero h1 span {' +
      'background: linear-gradient(90deg, #38bdf8, #818cf8, #c084fc, #f472b6, #38bdf8) !important;' +
      'background-size: 300% auto !important;' +
      '-webkit-background-clip: text !important;' +
      'background-clip: text !important;' +
      'color: transparent !important;' +
      'animation: apibotColorFlow 4s linear infinite !important;' +
    '}' +

    /* 2. ऊपर का बैज (AI-POWERED REVERSE ENGINEERING) ग्लो पल्स */
    '.apibot-badge-anim {' +
      'border-color: rgba(56, 189, 248, 0.55) !important;' +
      'box-shadow: 0 0 18px rgba(56, 189, 248, 0.25) !important;' +
      'animation: apibotBadgePulse 2.8s ease-in-out infinite !important;' +
    '}' +

    /* 3. सबटाइटल टेक्स्ट हल्का कलर शिमर */
    '.apibot-sub-anim {' +
      'background: linear-gradient(90deg, #94a3b8, #e2e8f0, #7dd3fc, #94a3b8);' +
      'background-size: 250% auto;' +
      '-webkit-background-clip: text;' +
      'background-clip: text;' +
      'color: transparent !important;' +
      'animation: apibotColorFlow 6s linear infinite;' +
    '}' +

    /* 4. Scan Website बटन लाइव ग्रेडिएंट + शाइन स्वीप */
    '.apibot-scan-btn-anim {' +
      'position: relative; overflow: hidden;' +
      'background: linear-gradient(90deg, #06b6d4, #3b82f6, #8b5cf6, #06b6d4) !important;' +
      'background-size: 250% auto !important;' +
      'animation: apibotColorFlow 4s linear infinite !important;' +
      'box-shadow: 0 6px 24px rgba(56, 189, 248, 0.35) !important;' +
      'transition: transform 0.2s ease, box-shadow 0.2s ease !important;' +
    '}' +
    '.apibot-scan-btn-anim:hover {' +
      'transform: translateY(-2px) !important;' +
      'box-shadow: 0 10px 30px rgba(99, 102, 241, 0.5) !important;' +
    '}' +
    '.apibot-scan-btn-anim::after {' +
      'content: ""; position: absolute; top: 0; left: -80%; width: 50%; height: 100%;' +
      'background: linear-gradient(120deg, transparent, rgba(255,255,255,0.32), transparent);' +
      'animation: apibotShine 3s ease-in-out infinite;' +
      'pointer-events: none;' +
    '}' +

    /* 5. सर्च बॉक्स व कार्ड्स पर स्मूद कलर बॉर्डर ग्लो */
    '.apibot-glow-card { transition: border-color 0.25s ease, box-shadow 0.25s ease !important; }' +
    '.apibot-glow-card:hover, .apibot-glow-card:focus-within {' +
      'border-color: rgba(56, 189, 248, 0.55) !important;' +
      'box-shadow: 0 0 28px rgba(56, 189, 248, 0.16) !important;' +
    '}' +

    '@keyframes apibotColorFlow { 0% { background-position: 0% 50%; } 100% { background-position: 300% 50%; } }' +
    '@keyframes apibotTitleGlow { from { filter: drop-shadow(0 0 8px rgba(56,189,248,0.18)); } to { filter: drop-shadow(0 0 22px rgba(129,140,248,0.45)); } }' +
    '@keyframes apibotBadgePulse { 0%,100% { box-shadow: 0 0 12px rgba(56,189,248,0.2); } 50% { box-shadow: 0 0 24px rgba(129,140,248,0.45); } }' +
    '@keyframes apibotShine { 0%,60% { left: -80%; } 100% { left: 140%; } }';
  document.head.appendChild(st);

  function applyCleanAnims() {
    var all = document.querySelectorAll('span, div, p, button');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var txt = (el.textContent || '').trim();
      if (el.children.length === 0 && /AI-POWERED REVERSE ENGINEERING/i.test(txt)) {
        el.classList.add('apibot-badge-anim');
      }
      if (el.tagName === 'P' && /Turn any website into a ready-to-use API client/i.test(txt)) {
        el.classList.add('apibot-sub-anim');
      }
      if (el.tagName === 'BUTTON' && /^Scan Website$/i.test(txt)) {
        el.classList.add('apibot-scan-btn-anim');
      }
    }

    var inp = document.querySelector('input[type="url"], input[type="text"]');
    if (inp && inp.parentElement) {
      inp.parentElement.classList.add('apibot-glow-card');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyCleanAnims);
  } else {
    applyCleanAnims();
  }
  setTimeout(applyCleanAnims, 250);
})();
/* APIBOT_LIVE_UI_END */

/* APIBOT_BOX_ANIM_START */
(function () {
  function injectBoxAnimCss() {
    if (document.getElementById('apibot-box-anim-css')) return;
    var st = document.createElement('style');
    st.id = 'apibot-box-anim-css';
    st.textContent =
      /* दोनों बॉक्स के टॉप बॉर्डर पर चलती नियोन लाइट बीम */
      '.apibot-panel-beam { position: relative !important; overflow: hidden !important; }' +
      '.apibot-panel-beam::before {' +
        'content: ""; position: absolute; top: 0; left: -40%; width: 40%; height: 2px; z-index: 3; pointer-events: none;' +
        'background: linear-gradient(90deg, transparent, #38bdf8, #818cf8, #c084fc, transparent);' +
        'box-shadow: 0 0 12px rgba(56, 189, 248, 0.75);' +
        'animation: apibotTopBeam 4.5s ease-in-out infinite;' +
      '}' +

      /* 1. छतरी (सैटेलाइट डिश) लाइव रडार और सिग्नल वेव एनिमेशन */
      '.apibot-dish-stage {' +
        'position: relative !important; overflow: visible !important;' +
        'box-shadow: 0 0 26px rgba(56, 189, 248, 0.28), inset 0 0 18px rgba(56, 189, 248, 0.16) !important;' +
        'border: 1.5px solid rgba(56, 189, 248, 0.55) !important;' +
        'animation: apibotDishFloat 3s ease-in-out infinite !important;' +
      '}' +
      '.apibot-dish-sweep {' +
        'position: absolute; inset: -3px; border-radius: 50%; pointer-events: none; z-index: 1;' +
        'background: conic-gradient(from 0deg, rgba(56, 189, 248, 0.55) 0deg, rgba(129, 140, 248, 0.18) 55deg, transparent 90deg);' +
        '-webkit-mask-image: radial-gradient(circle, transparent 54%, #000 56%);' +
        'mask-image: radial-gradient(circle, transparent 54%, #000 56%);' +
        'animation: apibotRadarSpin 2.4s linear infinite;' +
      '}' +
      '.apibot-dish-ring {' +
        'position: absolute; inset: -2px; border-radius: 50%; pointer-events: none;' +
        'border: 1.5px solid rgba(56, 189, 248, 0.55);' +
        'animation: apibotSonarPulse 2.7s cubic-bezier(0.16, 1, 0.3, 1) infinite;' +
      '}' +
      '.apibot-dish-ring.r2 { animation-delay: 0.9s; border-color: rgba(129, 140, 248, 0.5); }' +
      '.apibot-dish-ring.r3 { animation-delay: 1.8s; border-color: rgba(192, 132, 252, 0.45); }' +
      '.apibot-dish-orbit {' +
        'position: absolute; inset: -14px; border-radius: 50%; pointer-events: none;' +
        'border: 1px dashed rgba(56, 189, 248, 0.28);' +
        'animation: apibotRadarSpin 10s linear infinite reverse;' +
      '}' +

      /* 2. सेकंड बॉक्स (Generated API Client) यूनिक लाइव टर्मिनल एनिमेशन */
      '.apibot-code-idle {' +
        'position: absolute; z-index: 2; pointer-events: none; overflow: hidden;' +
        'display: flex; flex-direction: column; justify-content: space-between;' +
        'padding: 18px 20px; box-sizing: border-box;' +
        'background: radial-gradient(circle at 80% 20%, rgba(56, 189, 248, 0.07), transparent 55%),' +
                    'radial-gradient(circle at 20% 85%, rgba(139, 92, 246, 0.08), transparent 55%);' +
      '}' +
      '.apibot-code-grid {' +
        'position: absolute; inset: 0; pointer-events: none; opacity: 0.22;' +
        'background-image: linear-gradient(rgba(56, 189, 248, 0.08) 1px, transparent 1px),' +
                          'linear-gradient(90deg, rgba(129, 140, 248, 0.08) 1px, transparent 1px);' +
        'background-size: 32px 32px;' +
      '}' +
      '.apibot-code-scanline {' +
        'position: absolute; left: 0; right: 0; height: 54px; top: -60px; pointer-events: none;' +
        'background: linear-gradient(180deg, transparent, rgba(56, 189, 248, 0.14), rgba(192, 132, 252, 0.06), transparent);' +
        'animation: apibotScanSweep 4.2s ease-in-out infinite;' +
      '}' +
      '.apibot-term-wrap { position: relative; z-index: 2; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.84rem; line-height: 1.75; }' +
      '.apibot-term-dots { display: flex; align-items: center; gap: 7px; margin-bottom: 14px; }' +
      '.apibot-td { width: 9px; height: 9px; border-radius: 50%; }' +
      '.apibot-td.red { background: #f87171; opacity: 0.75; }' +
      '.apibot-td.ylw { background: #fbbf24; opacity: 0.75; }' +
      '.apibot-td.grn { background: #34d399; box-shadow: 0 0 8px #34d399; }' +
      '.apibot-term-tag { margin-left: 8px; font-size: 0.7rem; letter-spacing: 0.08em; text-transform: uppercase; color: #7dd3fc; opacity: 0.85; }' +
      '.apibot-code-lines { min-height: 148px; color: #cbd5e1; white-space: pre-wrap; }' +
      '.apibot-cursor { display: inline-block; width: 8px; height: 15px; margin-left: 3px; vertical-align: -2px; background: #38bdf8; box-shadow: 0 0 10px #38bdf8; animation: apibotBlinkCur 0.85s steps(1) infinite; }' +
      '.apibot-kw { color: #c084fc; }' +
      '.apibot-fn { color: #38bdf8; }' +
      '.apibot-str { color: #34d399; }' +
      '.apibot-cm { color: #64748b; }' +
      '.apibot-term-foot {' +
        'position: relative; z-index: 2; display: flex; align-items: center; justify-content: space-between;' +
        'padding-top: 12px; border-top: 1px solid rgba(148, 163, 184, 0.12);' +
        'font-family: system-ui, -apple-system, sans-serif; font-size: 0.74rem; color: #94a3b8;' +
      '}' +
      '.apibot-eq { display: inline-flex; align-items: flex-end; gap: 3px; height: 16px; }' +
      '.apibot-eq span { width: 3px; border-radius: 99px; background: linear-gradient(180deg, #38bdf8, #818cf8); animation: apibotEqBar 1.1s ease-in-out infinite; }' +
      '.apibot-eq span:nth-child(1) { height: 6px; animation-delay: 0s; }' +
      '.apibot-eq span:nth-child(2) { height: 14px; animation-delay: 0.18s; }' +
      '.apibot-eq span:nth-child(3) { height: 10px; animation-delay: 0.36s; }' +
      '.apibot-eq span:nth-child(4) { height: 16px; animation-delay: 0.54s; }' +
      '.apibot-eq span:nth-child(5) { height: 8px; animation-delay: 0.72s; }' +

      '@keyframes apibotTopBeam { 0% { left: -45%; opacity: 0; } 20% { opacity: 1; } 80% { opacity: 1; } 100% { left: 105%; opacity: 0; } }' +
      '@keyframes apibotDishFloat { 0%, 100% { transform: translateY(0px) rotate(-3deg); } 50% { transform: translateY(-7px) rotate(4deg); } }' +
      '@keyframes apibotRadarSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }' +
      '@keyframes apibotSonarPulse { 0% { transform: scale(0.95); opacity: 0.85; } 100% { transform: scale(2.25); opacity: 0; } }' +
      '@keyframes apibotScanSweep { 0% { top: -60px; opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { top: 105%; opacity: 0; } }' +
      '@keyframes apibotBlinkCur { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }' +
      '@keyframes apibotEqBar { 0%, 100% { transform: scaleY(0.35); opacity: 0.6; } 50% { transform: scaleY(1); opacity: 1; } }';
    document.head.appendChild(st);
  }

  function animateSatelliteDish() {
    var nodes = document.querySelectorAll('h2,h3,h4,p,div,span');
    var readyEl = null;
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].children.length === 0 && /Ready to intercept APIs/i.test((nodes[i].textContent || '').trim())) {
        readyEl = nodes[i];
        break;
      }
    }
    if (!readyEl) return;

    // Detected APIs कार्ड पर टॉप लाइट बीम
    var leftCard = readyEl.closest ? readyEl.closest('[class*="card"], [class*="panel"], section, div') : null;
    var walk = readyEl.parentElement;
    while (walk && walk.parentElement) {
      if (walk.offsetHeight > 220 && walk.offsetWidth > 180) {
        leftCard = walk;
        break;
      }
      walk = walk.parentElement;
    }
    if (leftCard) leftCard.classList.add('apibot-panel-beam');

    // छतरी वाला सर्कल ढूँढकर उसपर रडार एनिमेशन लगाएं
    var dishBox = readyEl.previousElementSibling;
    if (!dishBox || dishBox.dataset.apibotDishReady === '1') return;
    dishBox.dataset.apibotDishReady = '1';
    dishBox.classList.add('apibot-dish-stage');

    var layers =
      '<span class="apibot-dish-orbit"></span>' +
      '<span class="apibot-dish-ring r1"></span>' +
      '<span class="apibot-dish-ring r2"></span>' +
      '<span class="apibot-dish-ring r3"></span>' +
      '<span class="apibot-dish-sweep"></span>';
    dishBox.insertAdjacentHTML('beforeend', layers);
  }

  function animateCodeBox() {
    var codeEl = document.querySelector('pre code') || document.querySelector('pre');
    if (!codeEl) return;
    var preEl = codeEl.tagName === 'PRE' ? codeEl : (codeEl.parentElement || codeEl);
    var card = preEl.parentElement;
    if (!card) return;

    card.classList.add('apibot-panel-beam');
    if (window.getComputedStyle(card).position === 'static') {
      card.style.position = 'relative';
    }

    var idle = document.getElementById('apibot-code-idle');
    if (!idle) {
      idle = document.createElement('div');
      idle.id = 'apibot-code-idle';
      idle.className = 'apibot-code-idle';
      idle.innerHTML =
        '<div class="apibot-code-grid"></div>' +
        '<div class="apibot-code-scanline"></div>' +
        '<div class="apibot-term-wrap">' +
          '<div class="apibot-term-dots">' +
            '<span class="apibot-td red"></span>' +
            '<span class="apibot-td ylw"></span>' +
            '<span class="apibot-td grn"></span>' +
            '<span class="apibot-term-tag">AI Client Engine &bull; Standby</span>' +
          '</div>' +
          '<div class="apibot-code-lines" id="apibot-live-typer"></div>' +
        '</div>' +
        '<div class="apibot-term-foot">' +
          '<span>Ready to generate clean API client code</span>' +
          '<span class="apibot-eq"><span></span><span></span><span></span><span></span><span></span></span>' +
        '</div>';
      card.appendChild(idle);
    }

    function positionIdle() {
      if (!idle || !preEl) return;
      idle.style.top = preEl.offsetTop + 'px';
      idle.style.left = preEl.offsetLeft + 'px';
      idle.style.width = preEl.offsetWidth + 'px';
      idle.style.height = Math.max(preEl.offsetHeight, 260) + 'px';
    }

    function syncVisibility() {
      var txt = (codeEl.textContent || '').trim();
      var isPlaceholder = !txt || /Your generated API client code will appear here/i.test(txt);
      if (isPlaceholder) {
        positionIdle();
        idle.style.display = 'flex';
        preEl.style.opacity = '0';
      } else {
        idle.style.display = 'none';
        preEl.style.opacity = '1';
      }
    }

    syncVisibility();
    window.addEventListener('resize', positionIdle);

    if (!codeEl.dataset.apibotObs) {
      codeEl.dataset.apibotObs = '1';
      var mo = new MutationObserver(syncVisibility);
      mo.observe(codeEl, { childList: true, subtree: true, characterData: true });
    }

    // लाइव टाइपिंग एनिमेशन लूप
    if (!window._apibotTyperRunning) {
      window._apibotTyperRunning = true;
      var snippets = [
        [
          { c: 'cm', t: '// 1. Intercepting live JSON endpoints...' },
          { c: 'kw', t: 'const ' }, { c: '', t: 'client = ' }, { c: 'kw', t: 'await ' }, { c: 'fn', t: 'ApiNivro.scan' }, { c: '', t: '(' }, { c: 'str', t: '"https://target-site.com"' }, { c: '', t: ');' },
          { c: 'cm', t: '// 2. Auto-detecting headers, auth & payload...' },
          { c: 'kw', t: 'const ' }, { c: '', t: 'data = ' }, { c: 'kw', t: 'await ' }, { c: 'fn', t: 'client.fetchEndpoints' }, { c: '', t: '();' },
          { c: 'fn', t: 'console.log' }, { c: '', t: '(' }, { c: 'str', t: '"Ready-to-use API client generated"' }, { c: '', t: ', data);' }
        ],
        [
          { c: 'cm', t: '// Generated Python / JS / cURL Client' },
          { c: 'kw', t: 'export async function ' }, { c: 'fn', t: 'getLiveFeed' }, { c: '', t: '() {' },
          { c: 'kw', t: '  const ' }, { c: '', t: 'res = ' }, { c: 'kw', t: 'await ' }, { c: 'fn', t: 'fetch' }, { c: '', t: '(' }, { c: 'str', t: '"/api/v2/stream"' }, { c: '', t: ');' },
          { c: 'kw', t: '  return await ' }, { c: '', t: 'res.' }, { c: 'fn', t: 'json' }, { c: '', t: '();' },
          { c: '', t: '}' }
        ]
      ];

      var sIdx = 0;
      var charPos = 0;

      function flattenTokens(arr) {
        var out = [];
        for (var i = 0; i < arr.length; i++) {
          var tok = arr[i];
          var isComment = tok.c === 'cm';
          for (var j = 0; j < tok.t.length; j++) {
            out.push({ c: tok.c, ch: tok.t[j] });
          }
          if (isComment || tok.t.slice(-1) === ';' || tok.t.slice(-1) === '{' || tok.t === '}') {
            out.push({ c: '', ch: '\n' });
          }
        }
        return out;
      }

      var flat = flattenTokens(snippets[0]);

      function tickType() {
        var box = document.getElementById('apibot-live-typer');
        var idleEl = document.getElementById('apibot-code-idle');
        if (!box || !idleEl || idleEl.style.display === 'none') {
          setTimeout(tickType, 600);
          return;
        }
        if (charPos <= flat.length) {
          var htmlStr = '';
          for (var k = 0; k < charPos; k++) {
            var item = flat[k];
            if (item.ch === '\n') {
              htmlStr += '<br>';
            } else {
              var safe = item.ch === '<' ? '&lt;' : (item.ch === '>' ? '&gt;' : item.ch);
              htmlStr += item.c ? ('<span class="apibot-' + item.c + '">' + safe + '</span>') : safe;
            }
          }
          box.innerHTML = htmlStr + '<span class="apibot-cursor"></span>';
          charPos++;
          setTimeout(tickType, 32);
        } else {
          setTimeout(function () {
            sIdx = (sIdx + 1) % snippets.length;
            flat = flattenTokens(snippets[sIdx]);
            charPos = 0;
            tickType();
          }, 2200);
        }
      }
      tickType();
    }
  }

  function bootBoxAnims() {
    injectBoxAnimCss();
    animateSatelliteDish();
    animateCodeBox();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootBoxAnims);
  } else {
    bootBoxAnims();
  }
  setTimeout(bootBoxAnims, 300);
})();
/* APIBOT_BOX_ANIM_END */
