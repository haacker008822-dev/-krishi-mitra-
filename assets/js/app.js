// ═══════════════════════════════════════════════════════
//  Smart Kisan Pro — Main App
// ═══════════════════════════════════════════════════════

// ── Router ────────────────────────────────────────────────────────────────────
const Router = {
  current: 'home',
  go(screen) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    const el = document.getElementById(`screen-${screen}`);
    const tab = document.querySelector(`[data-screen="${screen}"]`);
    if (el)  el.classList.add('active');
    if (tab) tab.classList.add('active');
    this.current = screen;
    document.getElementById('mobile-nav')?.classList.remove('open');
    window.scrollTo(0, 0);
    if (screen === 'weather' && !WeatherApp.loaded) WeatherApp.load();
    if (screen === 'mandi'   && !MandiApp.loaded)   MandiApp.load();
  }
};

// ── Markdown-ish renderer ─────────────────────────────────────────────────────
function renderMd(text) {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');
}

// ── Toast ─────────────────────────────────────────────────────────────────────
function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `alert alert-${type}`;
  el.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:9999;max-width:360px;box-shadow:0 4px 20px rgba(0,0,0,.15);animation:fadeIn .3s ease';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

// ── File to Base64 ───────────────────────────────────────────────────────────
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const b64 = reader.result.split(',')[1];
      resolve({ b64, mime: file.type });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ════════════════════════════════════════════════════════
//  CHATBOT
// ════════════════════════════════════════════════════════
const ChatApp = {
  messages: [],
  busy: false,
  lastSentAt: 0,          // timestamp of last send
  MIN_INTERVAL_MS: 3000,  // minimum 3 sec between requests

  init() {
    // Show key banner
    this.refreshKeyBanner();

    const welcomeMode = API.hasValidKey()
      ? '🤖 **Powered by Gemini 1.5 Flash** — Real AI responses! (FREE)\n\n'
      : '🎭 **Demo Mode** — Using pre-written answers.\nClick **"Set Gemini Key"** above for free real AI.\n\n';
    this.addBot(welcomeMode +
      'I can help with:\n• **wheat / rice / cotton** — crop cultivation guides\n• **disease** — pest & disease control with product names\n• **fertilizer** — NPK recommendations\n• **scheme** — government schemes (PM-KISAN, PMFBY, KCC)\n• **mandi** — market price guidance\n• **organic** — organic farming tips\n\nAsk anything in Hindi or English! 😊');

    const ta = document.getElementById('chat-input');
    ta?.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ChatApp.send(); }
    });
    ta?.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; });
  },

  refreshKeyBanner() {
    const banner = document.getElementById('chat-key-banner');
    if (!banner) return;
    if (API.hasValidKey()) {
      banner.innerHTML = `<span style="color:var(--green-800)">✅ Gemini AI Key active — Real AI enabled (FREE)</span>
        <button onclick="ChatApp.clearKey()" style="margin-left:auto;font-size:.75rem;background:none;border:1px solid var(--border);padding:3px 10px;border-radius:6px;cursor:pointer;color:var(--text-sec)">Clear Key</button>`;
      banner.style.background = '#E8F5E9';
    } else {
      banner.innerHTML = `<span>⚠️ No Gemini key — running in demo mode &nbsp;|&nbsp; <a href="https://aistudio.google.com/app/apikey" target="_blank" style="color:var(--green-800);font-weight:700">Get FREE key →</a></span>
        <button onclick="ChatApp.promptKey()" style="margin-left:auto;background:var(--green-800);color:#fff;border:none;padding:5px 14px;border-radius:6px;cursor:pointer;font-weight:600;font-size:.82rem">🔑 Set Gemini Key</button>`;
      banner.style.background = '#FFF8E1';
    }
  },

  promptKey() {
    const key = prompt(
      '🔑 Paste your Google Gemini API key here.\n\n' +
      'Starts with "AIzaSy..." — completely FREE!\n\n' +
      'Get your free key in 30 seconds:\n' +
      '→ https://aistudio.google.com/app/apikey\n\n' +
      'Free limits: 1,500 requests/day, 15/minute'
    );
    if (!key) return;
    if (!key.startsWith('AIzaSy') || key.length < 20) {
      alert('❌ Invalid key. Gemini API keys start with "AIzaSy" and are ~39 characters.\n\nGet your free key at: aistudio.google.com/app/apikey');
      return;
    }
    API.setKey(key);
    this.refreshKeyBanner();
    toast('✅ Gemini key saved! Free AI is now live.', 'success');
    this.messages = [];
    document.getElementById('chat-messages').innerHTML = '';
    this.addBot('🤖 **Gemini AI activated!** Real AI is now live (FREE).\n\nAsk me anything about farming — I\'ll give you real Gemini 1.5 Flash answers in Hindi or English! 😊');
  },

  clearKey() {
    if (!confirm('Remove Gemini key? Chat will switch to demo mode.')) return;
    API.setKey('');
    this.refreshKeyBanner();
    toast('Key removed. Running in demo mode.', 'info');
  },

  addBot(text) {
    this.messages.push({ role: 'assistant', content: text });
    this.render();
  },

  async send() {
    if (this.busy) return;
    const ta = document.getElementById('chat-input');
    const text = ta.value.trim();
    if (!text) return;

    // Enforce cooldown to prevent Gemini rate limits
    const now = Date.now();
    const elapsed = now - this.lastSentAt;
    if (elapsed < this.MIN_INTERVAL_MS && this.lastSentAt > 0) {
      const wait = Math.ceil((this.MIN_INTERVAL_MS - elapsed) / 1000);
      const btn = document.getElementById('send-btn');
      btn.disabled = true;
      // Show countdown in button
      let countdown = wait;
      const timer = setInterval(() => {
        btn.textContent = `⏳ ${countdown--}s`;
        if (countdown < 0) {
          clearInterval(timer);
          btn.textContent = '➤';
          btn.disabled = false;
        }
      }, 1000);
      setTimeout(() => this.send(), (this.MIN_INTERVAL_MS - elapsed) + 100);
      return;
    }
    this.lastSentAt = Date.now();

    ta.value = ''; ta.style.height = 'auto';
    this.messages.push({ role: 'user', content: text });
    this.render();
    this.showTyping();
    this.busy = true;
    document.getElementById('send-btn').disabled = true;

    try {
      const reply = await API.chat(this.messages.slice(-12));
      this.hideTyping();
      this.addBot(reply);
    } catch (err) {
      this.hideTyping();
      if (err.message === 'invalid_key') {
        this.refreshKeyBanner();
        this.addBot('❌ **Invalid Gemini API key.**\n\nClick **"Set Gemini Key"** above and paste your key.\n\n🆓 Free key at: **aistudio.google.com/app/apikey**\n\nDemo answer:');
        const demo = API.demoChatReply(text);
        setTimeout(() => this.addBot(demo), 400);
      } else if (err.message === 'rate_limit') {
        const demo = API.demoChatReply(text);
        this.addBot('⏳ **Rate limit** (15 req/min on free Gemini tier).\nDemo answer:\n\n' + demo);
      } else {
        const demo = API.demoChatReply(text);
        this.addBot(`⚠️ AI error: ${err.message}\n\nDemo answer:\n\n${demo}`);
      }
    }
    this.busy = false;
    document.getElementById('send-btn').disabled = false;
  },

  sendQuick(text) {
    if (this.busy) return;
    document.getElementById('chat-input').value = text;
    this.send();
  },

  showTyping() {
    const el = document.createElement('div');
    el.id = 'typing-indicator';
    el.className = 'msg msg-bot';
    el.innerHTML = `
      <div class="msg-avatar">🤖</div>
      <div class="msg-bubble">
        <div class="typing-dots"><span></span><span></span><span></span></div>
      </div>`;
    document.getElementById('chat-messages').appendChild(el);
    this.scrollBottom();
  },

  hideTyping() {
    document.getElementById('typing-indicator')?.remove();
  },

  render() {
    const container = document.getElementById('chat-messages');
    const msgs = this.messages;
    // Keep only new messages rendered incrementally
    const existing = container.children.length;
    const toAdd = msgs.slice(existing);
    toAdd.forEach(msg => {
      const isBot = msg.role === 'assistant';
      const div = document.createElement('div');
      div.className = `msg ${isBot ? 'msg-bot' : 'msg-user'} fade-in`;
      const time = new Date().toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' });
      div.innerHTML = `
        <div class="msg-avatar">${isBot ? '🤖' : '👨‍🌾'}</div>
        <div>
          <div class="msg-bubble">${renderMd(msg.content)}</div>
          <div class="msg-time">${time}</div>
        </div>`;
      container.appendChild(div);
    });
    this.scrollBottom();
  },

  scrollBottom() {
    const c = document.getElementById('chat-messages');
    if (c) setTimeout(() => c.scrollTop = c.scrollHeight, 50);
  }
};

// ════════════════════════════════════════════════════════
//  WEATHER
// ════════════════════════════════════════════════════════
const WeatherApp = {
  loaded: false,

  async load() {
    this.setLoading(true);
    try {
      const { weather: w, forecast } = await API.weather();
      this.render(w, forecast);
      this.loaded = true;
    } catch(err) {
      this.setError(err.message);
    }
  },

  setLoading(on) {
    document.getElementById('weather-loading').classList.toggle('hidden', !on);
    document.getElementById('weather-content').classList.toggle('hidden', on);
    document.getElementById('weather-error').classList.add('hidden');
  },

  setError(msg) {
    document.getElementById('weather-loading').classList.add('hidden');
    document.getElementById('weather-content').classList.add('hidden');
    const errEl = document.getElementById('weather-error');
    errEl.classList.remove('hidden');
    errEl.querySelector('.err-msg').textContent = msg;
  },

  render(w, forecast) {
    this.setLoading(false);
    // Hero
    document.getElementById('w-city').innerHTML  = '📍 ' + w.city;
    document.getElementById('w-emoji').textContent = w.emoji;
    document.getElementById('w-temp').textContent  = w.temp + '°C';
    document.getElementById('w-desc').textContent  = w.description.toUpperCase();
    document.getElementById('w-range').innerHTML   = `H: ${w.maxTemp}°&nbsp;&nbsp;L: ${w.minTemp}°`;
    const feelsHero = document.getElementById('w-feels-hero');
    if (feelsHero) feelsHero.textContent = w.feelsLike + '°C';
    // Stats grid
    document.getElementById('w-feels').textContent = w.feelsLike + '°C';
    document.getElementById('w-humid').textContent = w.humidity + '%';
    document.getElementById('w-wind').textContent  = w.windSpeed + ' km/h';
    document.getElementById('w-press').textContent = w.pressure + ' hPa';
    document.getElementById('w-vis').textContent   = (parseFloat(w.visibility) || 10).toFixed(1) + ' km';
    document.getElementById('w-loc').textContent   = w.city.split(',')[0];
    // Farming advice
    document.getElementById('w-advice').innerHTML = this.advice(w);
    // 5-day Forecast
    const fc = document.getElementById('forecast-row');
    fc.innerHTML = forecast.map(f => `
      <div class="forecast-card">
        <div class="fc-date">${f.date}</div>
        <div class="fc-emoji">${f.emoji}</div>
        <div class="fc-temp">${f.min}°–${f.max}°</div>
        <div class="fc-hum">💧 ${f.humidity}%</div>
        ${(f.rain||0) > 10 ? `<div style="font-size:.72rem;color:#1565C0">🌧️ ${f.rain}%</div>` : ''}
        <div style="font-size:.72rem;color:var(--text-muted);margin-top:3px">${f.desc}</div>
      </div>`).join('');
    document.getElementById('weather-content').classList.remove('hidden');
    document.getElementById('weather-content').classList.add('fade-in');
  },

  advice(w) {
    const lines = [];
    const code = w.conditionCode || 0;
    const desc = (w.description || '').toLowerCase();
    const isRainy = code >= 51 || desc.includes('rain') || desc.includes('drizzle') || desc.includes('shower') || desc.includes('storm');
    if (isRainy)        { lines.push('🌧️ Rain expected — avoid spraying pesticides/fertilizers today.'); lines.push('💧 Check field drainage to prevent waterlogging.'); }
    if (w.temp > 35)      lines.push('🌡️ High heat — irrigate in early morning (before 8 AM) or evening only.');
    if (w.temp < 10)      lines.push('❄️ Cold wave risk — protect sensitive crops with mulching or cover.');
    if (w.humidity > 80)  lines.push('🍄 High humidity — high risk of fungal disease. Inspect crops today.');
    if (w.windSpeed > 20) lines.push('💨 Strong winds (>' + w.windSpeed + ' km/h) — delay spray operations to avoid drift.');
    if (!lines.length)  { lines.push('✅ Good weather for field operations, spraying, and cultivation.'); lines.push('🌱 Suitable conditions for transplanting and sowing work.'); }
    return lines.map(l => `<p>• ${l}</p>`).join('');
  }
};

// ════════════════════════════════════════════════════════
//  DISEASE DETECTION
// ════════════════════════════════════════════════════════
const DiseaseApp = {
  selectedFile: null,
  selectedB64: null,
  selectedMime: null,

  async handleFile(file) {
    if (!file || !file.type.startsWith('image/')) return toast('Please select a valid image file.', 'error');
    this.selectedFile = file;
    const { b64, mime } = await fileToBase64(file);
    this.selectedB64 = b64; this.selectedMime = mime;
    const zone = document.getElementById('disease-upload-zone');
    zone.innerHTML = `<img src="data:${mime};base64,${b64}" alt="Crop photo"><div class="upload-overlay">✏️ Click to change image</div>`;
    zone.classList.add('has-image');
    document.getElementById('disease-analyze-btn').disabled = false;
    document.getElementById('disease-result').classList.add('hidden');
  },

  async analyze() {
    if (!this.selectedB64) return;
    const btn = document.getElementById('disease-analyze-btn');
    btn.disabled = true; btn.textContent = '⏳ Analyzing with GPT-4o Vision...';
    document.getElementById('disease-result').classList.add('hidden');
    const loading = document.getElementById('disease-loading');
    loading.classList.remove('hidden');
    try {
      const result = await API.analyzeDisease(this.selectedB64, this.selectedMime);
      document.getElementById('disease-result-text').innerHTML = renderMd(result);
      document.getElementById('disease-result').classList.remove('hidden');
      document.getElementById('disease-result').classList.add('fade-in');
    } catch(err) {
      const fallback = '🌱 **Plant Identified:** Tomato\n\n🦠 **Disease:** Early Blight (Alternaria solani)\n\n⚠️ **Severity:** Moderate\n\n📋 **Symptoms:** Dark brown circular spots with concentric rings (target-board pattern) on lower leaves.\n\n💊 **Treatment:**\n• Chemical: Mancozeb 75 WP @ 2.5g/litre — spray every 7–10 days\n• Organic: Copper oxychloride 50 WP @ 3g/litre OR neem oil 5mL/litre\n\n🛡️ **Prevention:** Avoid overhead irrigation, maintain plant spacing, remove infected leaves.\n\n🕐 **Urgency:** Act within 3–5 days.\n\n⚠️ _(Demo result — API error: ' + err.message + ')_';
      document.getElementById('disease-result-text').innerHTML = renderMd(fallback);
      document.getElementById('disease-result').classList.remove('hidden');
    }
    loading.classList.add('hidden');
    btn.disabled = false; btn.textContent = '🔬 Analyze Disease';
  }
};

// ════════════════════════════════════════════════════════
//  FERTILIZER
// ════════════════════════════════════════════════════════
const FertApp = {
  tab: 'search',
  selectedB64: null, selectedMime: null,

  switchTab(t) {
    this.tab = t;
    document.querySelectorAll('.fert-tab').forEach(el => el.classList.remove('active'));
    document.querySelector(`[data-fert-tab="${t}"]`).classList.add('active');
    document.getElementById('fert-search-panel').classList.toggle('hidden', t !== 'search');
    document.getElementById('fert-scan-panel').classList.toggle('hidden', t !== 'scan');
  },

  search(name) {
    const q = (name || document.getElementById('fert-search-input').value).trim().toLowerCase();
    if (!q) return;
    const f = DEMO.fertilizers.find(f => f.name.toLowerCase().includes(q) || f.nameHi.includes(q) || q.includes(f.name.toLowerCase()));
    if (f) {
      this.renderResult(f);
    } else {
      document.getElementById('fert-result').classList.add('hidden');
      document.getElementById('fert-not-found').classList.remove('hidden');
      document.getElementById('fert-not-found').textContent = `"${name || document.getElementById('fert-search-input').value}" not found. Try: Urea, DAP, MOP, SSP, NPK, Zinc Sulphate`;
    }
  },

  renderResult(f) {
    document.getElementById('fert-not-found').classList.add('hidden');
    const el = document.getElementById('fert-result');
    el.innerHTML = `
      <div class="fert-result-header">
        <h3>🧪 ${f.name}</h3>
        <span>${f.nameHi} &nbsp;|&nbsp; ${f.type}</span>
      </div>
      <div class="fert-body">
        <div class="npk-badges">
          <div class="npk-badge npk-n"><span class="npk-letter">N</span><span class="npk-val">${f.n}</span></div>
          <div class="npk-badge npk-p"><span class="npk-letter">P</span><span class="npk-val">${f.p}</span></div>
          <div class="npk-badge npk-k"><span class="npk-letter">K</span><span class="npk-val">${f.k}</span></div>
        </div>
        <div class="info-row"><div class="label">Composition</div><div class="value">${f.comp}</div></div>
        <div class="info-row"><div class="label">Dosage</div><div class="value">${f.dosage}</div></div>
        <div class="info-row"><div class="label">Best Season</div><div class="value">${f.season}</div></div>
        <div class="info-row"><div class="label">Application</div><div class="value">${f.application}</div></div>
        <div class="mt-4"><strong style="color:var(--green-900)">Usage:</strong><p style="margin-top:6px;font-size:.9rem;color:var(--text-sec)">${f.usage}</p></div>
        <div class="mt-4"><strong style="color:var(--green-900)">Suitable Crops:</strong>
          <div class="crop-tags">${f.crops.map(c => `<span class="crop-tag">${c}</span>`).join('')}</div>
        </div>
        <div class="precaution-box">⚠️ ${f.precautions}</div>
      </div>`;
    el.classList.remove('hidden');
    el.classList.add('fade-in');
  },

  async handleScanFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const { b64, mime } = await fileToBase64(file);
    this.selectedB64 = b64; this.selectedMime = mime;
    const zone = document.getElementById('fert-scan-zone');
    zone.innerHTML = `<img src="data:${mime};base64,${b64}" alt="Fertilizer bag"><div class="upload-overlay">✏️ Change image</div>`;
    zone.classList.add('has-image');
    this.scanAnalyze();
  },

  async scanAnalyze() {
    if (!this.selectedB64) return;
    const loading = document.getElementById('fert-scan-loading');
    const result  = document.getElementById('fert-scan-result');
    loading.classList.remove('hidden');
    result.classList.add('hidden');
    try {
      const text = await API.analyzeFertilizer(this.selectedB64, this.selectedMime);
      document.getElementById('fert-scan-text').innerHTML = renderMd(text);
      result.classList.remove('hidden');
      result.classList.add('fade-in');
    } catch(err) {
      document.getElementById('fert-scan-text').innerHTML = renderMd('**Fertilizer Identified:** Urea (यूरिया)\n\n**Type:** Nitrogenous (N)\n\n**NPK Composition:** 46-0-0\n\n**Dosage:** 100–200 kg/hectare in split doses\n\n**Crops:** Wheat, Rice, Maize, Cotton, Sugarcane\n\n⚠️ _(Demo result — API error: ' + err.message + ')_');
      result.classList.remove('hidden');
    }
    loading.classList.add('hidden');
  }
};

// ════════════════════════════════════════════════════════
//  MANDI BHAV
// ════════════════════════════════════════════════════════
const MandiApp = {
  loaded: false,
  currentQuery: '',

  async load(query = '') {
    this.currentQuery = query;
    this.setLoading(true);
    try {
      const data = await API.mandi(query);
      this.render(data, query);
      this.loaded = true;
    } catch(err) {
      // fallback to demo
      const data = query
        ? DEMO.mandi.filter(p => p.commodity.toLowerCase().includes(query.toLowerCase()))
        : DEMO.mandi;
      this.render(data, query);
      this.loaded = true;
      toast('Using demo data — ' + err.message, 'warn');
    }
  },

  setLoading(on) {
    document.getElementById('mandi-loading').classList.toggle('hidden', !on);
    document.getElementById('mandi-content').classList.toggle('hidden', on);
  },

  render(data, query) {
    this.setLoading(false);
    const info = document.getElementById('mandi-info');
    info.textContent = `${data.length} price records${query ? ' for "' + query + '"' : ''} — Source: Agmarknet / data.gov.in`;
    const tbody = document.getElementById('mandi-tbody');
    if (!data.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--text-muted)">No results found for "${query}"</td></tr>`;
    } else {
      tbody.innerHTML = data.map(p => `
        <tr>
          <td><strong>${p.commodity}</strong>${p.variety !== '-' ? `<br><small style="color:var(--text-muted)">${p.variety}</small>` : ''}</td>
          <td>${p.market}</td>
          <td>${p.district}</td>
          <td>${p.state}</td>
          <td><span class="price-badge">₹${Math.round(p.modal)}/qtl</span><br><small style="color:var(--text-muted)">₹${Math.round(p.min)}–₹${Math.round(p.max)}</small></td>
          <td style="font-size:.8rem;color:var(--text-muted)">${p.date}</td>
        </tr>`).join('');
    }
    document.getElementById('mandi-content').classList.add('fade-in');
  },

  search() {
    const q = document.getElementById('mandi-search').value.trim();
    this.load(q);
    document.querySelectorAll('.mandi-chip').forEach(c => c.classList.remove('active'));
  },

  quickSearch(q) {
    document.getElementById('mandi-search').value = q;
    document.querySelectorAll('.mandi-chip').forEach(c => {
      c.classList.toggle('active', c.dataset.q === q);
    });
    this.load(q);
  }
};

// ════════════════════════════════════════════════════════
//  SCHEMES
// ════════════════════════════════════════════════════════
const SchemesApp = {
  init() {
    const grid = document.getElementById('schemes-grid');
    grid.innerHTML = DEMO.schemes.map(s => `
      <div class="scheme-card fade-in">
        <div class="scheme-top">
          <div class="scheme-top-row">
            <div class="scheme-year" style="background:${s.color}22;color:${s.color}">${s.year}</div>
            <div class="scheme-titles">
              <h3>${s.title}</h3>
              <span>${s.titleHi}</span>
            </div>
          </div>
          <span class="badge" style="background:${s.color}15;color:${s.color};border-color:${s.color}30;margin-top:10px">${s.cat}</span>
          <div class="scheme-benefit">💰 ${s.benefit}</div>
        </div>
        <div class="scheme-expand">
          <button class="scheme-toggle" onclick="SchemesApp.toggle(this)">
            <span>View Details & Eligibility</span>
            <span>▾</span>
          </button>
          <div class="scheme-details">
            <h4>About the Scheme:</h4>
            <p>${s.desc}</p>
            <h4>Eligibility:</h4>
            <p class="elig-box">${s.eligibility}</p>
            <h4>Ministry:</h4>
            <p>🏛️ ${s.ministry}</p>
            <div class="mt-4">
              <a href="${s.url}" target="_blank" class="btn btn-primary" style="background:${s.color}">
                🌐 Apply / More Info
              </a>
            </div>
          </div>
        </div>
      </div>`).join('');
  },

  toggle(btn) {
    const details = btn.nextElementSibling;
    const isOpen  = details.classList.contains('open');
    details.classList.toggle('open', !isOpen);
    btn.querySelector('span:last-child').textContent = isOpen ? '▾' : '▴';
  },

  filter(query) {
    const q = query.toLowerCase();
    document.querySelectorAll('.scheme-card').forEach((card, i) => {
      const s   = DEMO.schemes[i];
      const hit = !q || s.title.toLowerCase().includes(q) || s.titleHi.includes(query) || s.cat.toLowerCase().includes(q);
      card.style.display = hit ? '' : 'none';
    });
  }
};

// ════════════════════════════════════════════════════════
//  HOME feature cards click
// ════════════════════════════════════════════════════════
function goFeature(screen) { Router.go(screen); }

// ════════════════════════════════════════════════════════
//  INIT on DOM ready
// ════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  // Nav tabs
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => Router.go(tab.dataset.screen));
  });

  // Hamburger
  document.getElementById('hamburger')?.addEventListener('click', () => {
    document.getElementById('mobile-nav').classList.toggle('open');
  });

  // Chat
  ChatApp.init();

  // Schemes
  SchemesApp.init();

  // Disease upload zone
  const dz = document.getElementById('disease-upload-zone');
  dz?.addEventListener('click', () => document.getElementById('disease-file-input').click());
  dz?.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragover'); });
  dz?.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz?.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('dragover'); DiseaseApp.handleFile(e.dataTransfer.files[0]); });
  document.getElementById('disease-file-input')?.addEventListener('change', e => DiseaseApp.handleFile(e.target.files[0]));
  document.getElementById('disease-cam-btn')?.addEventListener('click', () => {
    const inp = document.getElementById('disease-file-input');
    inp.setAttribute('capture', 'environment'); inp.click();
  });

  // Fertilizer
  document.getElementById('fert-search-input')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') FertApp.search();
  });
  const fsz = document.getElementById('fert-scan-zone');
  fsz?.addEventListener('click', () => document.getElementById('fert-scan-input').click());
  document.getElementById('fert-scan-input')?.addEventListener('change', e => FertApp.handleScanFile(e.target.files[0]));
  fsz?.addEventListener('dragover', e => { e.preventDefault(); fsz.classList.add('dragover'); });
  fsz?.addEventListener('dragleave', () => fsz.classList.remove('dragover'));
  fsz?.addEventListener('drop', e => { e.preventDefault(); fsz.classList.remove('dragover'); FertApp.handleScanFile(e.dataTransfer.files[0]); });

  // Mandi search
  document.getElementById('mandi-search')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') MandiApp.search();
  });

  // Schemes search
  document.getElementById('schemes-search')?.addEventListener('input', e => SchemesApp.filter(e.target.value));

  // Default screen
  Router.go('home');
});
