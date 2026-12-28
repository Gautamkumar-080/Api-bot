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

function setupGoogleButton() {
  if (!googleClientId || !window.google || !window.google.accounts || !window.google.accounts.id) {
    return false;
  }
  google.accounts.id.initialize({
    client_id: googleClientId,
    callback: handleGoogleCredential
  });
  const realBtn = document.getElementById('g_id_signin_real');
  if (realBtn) {
    realBtn.innerHTML = '';
    google.accounts.id.renderButton(realBtn, {
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width: 320
    });
    realBtn.style.display = 'flex';
    realBtn.style.justifyContent = 'center';
    realBtn.classList.remove('hidden');
    customGoogleBtn.classList.add('hidden');
  }
  return true;
}

async function initApp() {
  try {
    const cfgRes = await fetch('/api/config');
    const cfg = await cfgRes.json();
    googleClientId = (cfg.googleClientId || '').trim();
    if (googleClientId && !setupGoogleButton()) {
      let tries = 0;
      const timer = setInterval(() => {
        tries++;
        if (setupGoogleButton() || tries >= 25) clearInterval(timer);
      }, 300);
    }
  } catch {}

  if (!authToken) return updateAuthUI(false);
  try {
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    if (!res.ok) return updateAuthUI(false);
    const data = await res.json();
    updateAuthUI(true, data.email, data.tokens);
  } catch {
    updateAuthUI(false);
  }
}
initApp();

async function handleGoogleCredential(response) {
  authError.classList.add('hidden');
  try {
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: response.credential })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Google login failed.');
    authToken = data.token;
    localStorage.setItem('apibot_token', authToken);
    updateAuthUI(true, data.email, data.tokens);
    authModal.classList.add('hidden');
  } catch (err) {
    authError.textContent = err.message;
    authError.classList.remove('hidden');
  }
}

customGoogleBtn.addEventListener('click', () => {
  if (setupGoogleButton()) return;
  authError.textContent = googleClientId
    ? 'Google Sign-In is still loading. Wait a moment and refresh the page.'
    : 'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID in Render Environment.';
  authError.classList.remove('hidden');
});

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
    const res = await fetch(endpoint, {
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
      const res = await fetch('/api/payment/create-order', {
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
          const vRes = await fetch('/api/payment/verify', {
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
    const res = await fetch('/api/scan', {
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
      endpointsList.innerHTML = '<div class="empty-state"><div class="empty-icon">🔍</div><p>No public JSON APIs detected</p><span>Try pokeapi.co or reqres.in</span></div>';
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
