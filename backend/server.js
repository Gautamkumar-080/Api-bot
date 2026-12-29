require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { scanWebsite } = require('./services/scanner');
const { generateClientCode } = require('./services/aiGenerator');

const app = express();

// APINIVRO_TOP_CORS_START
app.use((req, res, next) => {
  const origin = req.headers.origin;
  res.setHeader('Access-Control-Allow-Origin', origin || '*');
  res.setHeader('Vary', 'Origin');
  if (origin) res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
// APINIVRO_TOP_CORS_END

const ALLOWED_ORIGINS = [
  'https://api-bot-2bed7.web.app',
  'https://api-bot-2bed7.firebaseapp.com',
  'https://api-bot-o1by.onrender.com',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
];
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

const USERS_FILE = path.join(__dirname, 'users.json');
const FREE_TOKENS = 1;
const AUTH_SECRET = process.env.RAZORPAY_KEY_SECRET || 'apibot_default_secret_key';
const guestScans = new Map();

const PLANS = {
  starter: { name: 'Starter Pack', tokens: 50, amount: 29900 },
  pro: { name: 'Pro Pack', tokens: 200, amount: 79900 }
};

function readUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return {};
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveUsers(data) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2));
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function createAuthToken(email) {
  const payload = Buffer.from(JSON.stringify({ email, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAuthToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  if (sig !== expected) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).email;
  } catch {
    return null;
  }
}

function getAuthEmail(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const email = verifyAuthToken(token);
  const users = readUsers();
  return email && users[email] ? email : null;
}

function requireAuth(req, res, next) {
  const email = getAuthEmail(req);
  if (!email) {
    return res.status(401).json({ error: 'Please login to continue.', needsAuth: true });
  }
  req.userEmail = email;
  next();
}

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

// Public Config (Google Client ID if configured)
app.get('/api/config', (req, res) => {
  res.json({ googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim() });
});

// Signup (Email + Mobile Number + Password)
app.post('/api/auth/signup', (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const phone = (req.body.phone || '').replace(/\D/g, '').slice(-10);
  const password = req.body.password || '';

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (phone.length !== 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const users = readUsers();
  if (users[email]) {
    return res.status(400).json({ error: 'Email already registered. Please login.' });
  }
  const phoneExists = Object.values(users).some(u => u.phone === phone);
  if (phoneExists) {
    return res.status(400).json({ error: 'Mobile number already registered. Please login.' });
  }

  const salt = crypto.createHash('sha256').update(process.env.GEMINI_API_KEY || 'apibot-stable-session-key').digest('hex');
  users[email] = {
    phone,
    salt,
    passwordHash: hashPassword(password, salt),
    tokens: FREE_TOKENS,
    createdAt: new Date().toISOString()
  };
  saveUsers(users);
  const token = createAuthToken(email);
  res.json({ token, email, phone, tokens: FREE_TOKENS });
});

// Login (Email OR Mobile Number + Password)
app.post('/api/auth/login', (req, res) => {
  const identifier = (req.body.identifier || '').trim().toLowerCase();
  const password = req.body.password || '';
  const users = readUsers();

  let matchedEmail = null;
  if (users[identifier]) {
    matchedEmail = identifier;
  } else {
    const cleanPhone = identifier.replace(/\D/g, '').slice(-10);
    matchedEmail = Object.keys(users).find(e => users[e].phone === cleanPhone);
  }

  const user = matchedEmail ? users[matchedEmail] : null;
  if (!user || !user.salt || hashPassword(password, user.salt) !== user.passwordHash) {
    return res.status(401).json({ error: 'Invalid email/mobile number or password.' });
  }

  const token = createAuthToken(matchedEmail);
  res.json({ token, email: matchedEmail, phone: user.phone || '', tokens: user.tokens });
});

// Google Direct Login (Direct Firebase RS256 Verify - No API Key Needed)
app.post('/api/auth/firebase-google', async (req, res) => {
  const { idToken } = req.body;
  if (!idToken) return res.status(400).json({ error: 'Missing Google login token.' });
  try {
    const parts = String(idToken).split('.');
    if (parts.length !== 3) throw new Error('Invalid token');
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (header.alg !== 'RS256' || !header.kid) throw new Error('Invalid header');

    const certRes = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
    const certs = await certRes.json();
    const cert = certs[header.kid];
    if (!cert) throw new Error('Unknown key');

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    if (!verifier.verify(cert, Buffer.from(parts[2], 'base64url'))) {
      return res.status(401).json({ error: 'Invalid Google token signature.' });
    }
    if (!payload.exp || payload.exp * 1000 < Date.now()) {
      return res.status(401).json({ error: 'Login session expired. Try again.' });
    }
    if (!payload.iss || !payload.iss.startsWith('https://securetoken.google.com/')) {
      return res.status(401).json({ error: 'Invalid token issuer.' });
    }
    const email = (payload.email || '').toLowerCase();
    if (!email) return res.status(401).json({ error: 'Email not found in Google account.' });

    const users = readUsers();
    if (!users[email]) {
      users[email] = {
        phone: '',
        googleAuth: true,
        tokens: FREE_TOKENS,
        createdAt: new Date().toISOString()
      };
      saveUsers(users);
    }
    const token = createAuthToken(email);
    res.json({ token, email, phone: users[email].phone || '', tokens: users[email].tokens });
  } catch {
    res.status(400).json({ error: 'Google login failed. Please try again.' });
  }
});

// Current User
app.get('/api/auth/me', requireAuth, (req, res) => {
  const users = readUsers();
  const u = users[req.userEmail];
  res.json({ email: req.userEmail, phone: u.phone || '', tokens: u.tokens });
});

// Create Razorpay Order
app.post('/api/payment/create-order', requireAuth, async (req, res) => {
  const { planId } = req.body;
  const plan = PLANS[planId];
  if (!plan) return res.status(400).json({ error: 'Invalid plan selected.' });

  const users = readUsers();
  const u = users[req.userEmail];

  try {
    const order = await razorpay.orders.create({
      amount: plan.amount,
      currency: 'INR',
      receipt: `rcpt_${Date.now()}`
    });
    res.json({
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      planId,
      planName: plan.name,
      tokens: plan.tokens,
      email: req.userEmail,
      phone: u.phone || ''
    });
  } catch (err) {
    res.status(500).json({ error: 'Payment order failed: ' + err.message });
  }
});

// Verify Razorpay Payment
app.post('/api/payment/verify', requireAuth, (req, res) => {
  const { planId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  const plan = PLANS[planId];
  if (!plan || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing payment verification details.' });
  }

  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (expected !== razorpay_signature) {
    return res.status(400).json({ error: 'Payment verification failed.' });
  }

  const users = readUsers();
  users[req.userEmail].tokens += plan.tokens;
  saveUsers(users);
  res.json({ success: true, tokens: users[req.userEmail].tokens, added: plan.tokens });
});

// Scan Website (1 Free Guest Scan OR Logged-in Token)
app.post('/api/scan', async (req, res) => {
  let { url, language = 'Auto' } = req.body;
  const email = getAuthEmail(req);
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'guest';

  if (!email) {
    const used = guestScans.get(ip) || 0;
    if (used >= 1) {
      return res.status(401).json({
        error: 'Your 1 free guest scan is used. Login or Sign Up to get 3 more free tokens!',
        needsAuth: true
      });
    }
  } else {
    const users = readUsers();
    if (users[email].tokens <= 0) {
      return res.status(402).json({
        error: 'You have 0 scan tokens left. Please buy more tokens to continue.',
        needsUpgrade: true,
        tokens: 0
      });
    }
  }

  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'Please provide a valid URL.' });
  }
  url = url.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;

  try {
    new URL(url);
  } catch {
    return res.status(400).json({ error: 'Invalid URL format. Example: https://pokeapi.co' });
  }

  try {
    const { apis, techStack } = await scanWebsite(url);
    let remainingTokens = null;

    if (!email) {
      guestScans.set(ip, (guestScans.get(ip) || 0) + 1);
    } else {
      const users = readUsers();
      users[email].tokens = Math.max(0, users[email].tokens - 1);
      remainingTokens = users[email].tokens;
      saveUsers(users);
    }

    if (apis.length === 0) {
      return res.json({
        techStack,
        apis: [],
        tokens: remainingTokens,
        guestUsed: !email,
        code: `// Detected Stack: ${techStack.join(', ')}\n// No public JSON API calls were detected during page load.\n// Tip: Try scanning https://pokeapi.co or https://reqres.in`
      });
    }

    const code = await generateClientCode(apis, language, techStack);
    res.json({ techStack, apis, code, tokens: remainingTokens, guestUsed: !email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log(`ApiNivro Live Server running at http://localhost:${PORT}`));
