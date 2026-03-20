// ═══════════════════════════════════════════════════════════════
//  Smart Kisan Pro — API Service
//
//  🤖 AI (Chat + Vision) → Google Gemini 1.5 Flash (FREE)
//  🌤️ Weather            → Open-Meteo (FREE, no key)
//  💰 Mandi Prices       → data.gov.in Agmarknet
//
//  Gemini Free Limits:
//    • 15 requests/minute
//    • 1,500 requests/day
//    • No credit card needed
//    • Get key: aistudio.google.com/app/apikey
// ═══════════════════════════════════════════════════════════════

// ── Runtime Gemini key (localStorage or config) ───────────────
let _geminiKey = localStorage.getItem('kisan_gemini_key') || CONFIG.GEMINI_KEY || '';

function isValidGeminiKey(k) {
  return typeof k === 'string' && k.startsWith('AIzaSy') && k.length > 20;
}

// ── WMO Weather Code → Emoji + Description ───────────────────
const WMO = {
  0:  ['☀️',  'Clear sky'],
  1:  ['🌤️', 'Mainly clear'],
  2:  ['⛅',  'Partly cloudy'],
  3:  ['☁️',  'Overcast'],
  45: ['🌫️', 'Foggy'],
  48: ['🌫️', 'Icy fog'],
  51: ['🌦️', 'Light drizzle'],
  53: ['🌦️', 'Drizzle'],
  55: ['🌧️', 'Heavy drizzle'],
  61: ['🌧️', 'Light rain'],
  63: ['🌧️', 'Rain'],
  65: ['🌧️', 'Heavy rain'],
  71: ['🌨️', 'Light snow'],
  73: ['❄️',  'Snow'],
  75: ['❄️',  'Heavy snow'],
  80: ['🌦️', 'Showers'],
  81: ['🌧️', 'Rain showers'],
  82: ['⛈️',  'Violent showers'],
  95: ['⛈️',  'Thunderstorm'],
  96: ['⛈️',  'Thunderstorm + hail'],
  99: ['⛈️',  'Heavy thunderstorm'],
};
const wmo = code => WMO[code] || ['🌡️', 'Unknown'];

function dayLabel(dateStr, i) {
  if (i === 0) return 'Today';
  if (i === 1) return 'Tomorrow';
  return new Date(dateStr).toLocaleDateString('en-IN', { weekday:'short', day:'numeric', month:'short' });
}

// ════════════════════════════════════════════════════════════════
const API = {

  // ── 🤖 GEMINI CHAT ───────────────────────────────────────────
  async chat(messages) {
    const key = _geminiKey;

    // No valid key → instant demo reply
    if (!isValidGeminiKey(key)) {
      await new Promise(r => setTimeout(r, 600));
      const lastUser = messages.filter(m => m.role === 'user').pop();
      return API.demoChatReply(lastUser?.content || '');
    }

    // Convert chat history to Gemini format
    // Gemini uses 'user' and 'model' (not 'assistant')
    const geminiHistory = messages
      .filter(m => !m.isLoading)
      .slice(-12)
      .map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

    // Gemini requires history to start with 'user' and alternate properly
    // Extract the last user message as the actual query
    const lastMsg = geminiHistory.pop();
    const history = geminiHistory;

    const systemPrompt = `You are Smart Kisan AI — an expert agriculture assistant for Indian farmers.
RULES:
- Respond in the SAME language the user uses (Hindi → Hindi, English → English, Hinglish → Hinglish)
- Give practical advice with real product names available in India
- Use **bold** for important terms, bullet points (•) for lists
- Keep answers focused — max 150 words
- For crop diseases: always give chemical + organic solution
- For schemes: mention eligibility and benefit amount`;

    const url = `${CONFIG.GEMINI_BASE}/${CONFIG.GEMINI_MODEL}:generateContent?key=${key}`;

    // Inject system prompt as first user+model exchange (avoids systemInstruction compatibility issues)
    const contents = [
      { role: 'user',  parts: [{ text: systemPrompt }] },
      { role: 'model', parts: [{ text: 'Understood! I am Smart Kisan AI, ready to help Indian farmers in Hindi or English.' }] },
      ...history,
      { role: 'user',  parts: [{ text: lastMsg?.parts[0]?.text || '' }] },
    ];

    const body = {
      contents,
      generationConfig: { temperature: 0.7, maxOutputTokens: 700, topP: 0.9 },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (res.status === 400) {
      const e = await res.json().catch(() => ({}));
      const msg = e?.error?.message || '';
      if (msg.includes('API_KEY') || msg.includes('key not valid') || msg.includes('API key')) throw new Error('invalid_key');
      if (msg.includes('not found') || msg.includes('not supported')) throw new Error(`Model error: ${msg}. Try refreshing.`);
      throw new Error(msg || 'Bad request to Gemini API');
    }
    if (res.status === 403) throw new Error('invalid_key');
    if (res.status === 429) {
      // Auto-retry once after 4 seconds
      await new Promise(r => setTimeout(r, 4000));
      const retryRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (retryRes.ok) {
        const retryData = await retryRes.json();
        const retryText = retryData?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (retryText) return retryText.trim();
      }
      // Retry also failed → silent demo fallback (no error message shown)
      const last = messages.filter(m => m.role === 'user').pop();
      return API.demoChatReply(last?.content || '');
    }
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e?.error?.message || `Gemini error ${res.status}`);
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty response from Gemini');
    return text.trim();
  },

  // ── 🔬 GEMINI VISION — Disease Detection ─────────────────────
  async analyzeDisease(b64, mime) {
    return API._geminiVision(b64, mime,
`You are an expert plant pathologist. Analyze this crop/plant image and provide:

1. 🌱 **Plant Identified** — crop or plant name
2. 🦠 **Disease / Problem** — specific name, or "Healthy" if no issue found
3. ⚠️ **Severity** — None / Mild / Moderate / Severe
4. 📋 **Symptoms Observed** — what you see in the photo
5. 💊 **Treatment**
   - Chemical: specific Indian product name + dosage
   - Organic: natural alternative
6. 🛡️ **Prevention** — 2–3 practical steps
7. 🕐 **Urgency** — how quickly farmer should act

If this is not a plant image, say clearly.
Be specific. Use product names sold in India.`);
  },

  // ── 🧪 GEMINI VISION — Fertilizer Scanner ────────────────────
  async analyzeFertilizer(b64, mime) {
    return API._geminiVision(b64, mime,
`Identify this fertilizer bag/packet image and provide:

**Fertilizer Name** — product name
**Type** — N / P / K / NPK Complex / Micronutrient / Organic
**NPK Composition** — percentages (e.g., 46-0-0)
**Active Ingredients** — main chemicals
**Recommended Crops** — best suited crops (list 5)
**Dosage** — per hectare or per acre
**Application Method** — how and when to apply
**Special Notes** — important tips for Indian farmers

If not a fertilizer image, say so clearly.`);
  },

  // ── Internal: Gemini Vision API call ─────────────────────────
  async _geminiVision(b64, mime, prompt) {
    const key = _geminiKey;
    if (!isValidGeminiKey(key)) throw new Error('invalid_key');

    const url = `${CONFIG.GEMINI_BASE}/${CONFIG.GEMINI_VISION_MODEL}:generateContent?key=${key}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { inline_data: { mime_type: mime, data: b64 } },
            { text: prompt }
          ]
        }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 900 },
      }),
    });

    if (res.status === 403 || res.status === 400) throw new Error('invalid_key');
    if (res.status === 429) throw new Error('Rate limit — wait 1 minute and try again');
    if (!res.ok) { const e = await res.json().catch(()=>({})); throw new Error(e?.error?.message || `Gemini ${res.status}`); }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('No response from Gemini Vision');
    return text.trim();
  },

  // ── 🌤️ WEATHER — Open-Meteo (FREE, no key needed) ─────────────
  async weather() {
    // 1. GPS
    const pos = await new Promise((resolve, reject) => {
      if (!navigator.geolocation)
        return reject(new Error('GPS not supported. Please use Chrome or Firefox.'));
      navigator.geolocation.getCurrentPosition(resolve, e => {
        const msgs = {
          1: 'Location permission denied. Click the 🔒 icon in your address bar → allow location access.',
          2: 'GPS unavailable. Please enable location services in device settings.',
          3: 'GPS timed out. Make sure location is enabled and try again.',
        };
        reject(new Error(msgs[e.code] || 'Could not get location.'));
      }, { timeout: 15000, maximumAge: 60000 });
    });

    const { latitude: lat, longitude: lon } = pos.coords;

    // 2. City name via Nominatim (free, no key)
    let city = `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`;
    try {
      const gr = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=en`,
        { headers: { 'User-Agent': 'SmartKisanPro/1.0' } }
      );
      if (gr.ok) {
        const gd = await gr.json();
        const a  = gd.address || {};
        const base = a.city || a.town || a.village || a.suburb || a.county || 'My Location';
        city = a.state ? `${base}, ${a.state}` : base;
      }
    } catch (_) {}

    // 3. Open-Meteo forecast (FREE — no API key!)
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,` +
        `weather_code,surface_pressure,wind_speed_10m,visibility` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,` +
        `precipitation_probability_max,relative_humidity_2m_max` +
      `&wind_speed_unit=kmh&timezone=auto&forecast_days=6`;

    const wr = await fetch(url);
    if (!wr.ok) throw new Error(`Weather service error ${wr.status}. Check internet.`);
    const wd = await wr.json();

    const cur   = wd.current || {};
    const daily = wd.daily   || {};
    const [emoji, desc] = wmo(cur.weather_code);

    const weather = {
      city,
      emoji, description: desc,
      conditionCode: cur.weather_code || 0,
      temp:      Math.round(cur.temperature_2m       ?? 0),
      feelsLike: Math.round(cur.apparent_temperature ?? 0),
      minTemp:   Math.round((daily.temperature_2m_min?.[0]) ?? 0),
      maxTemp:   Math.round((daily.temperature_2m_max?.[0]) ?? 0),
      humidity:  Math.round(cur.relative_humidity_2m ?? 0),
      windSpeed: Math.round(cur.wind_speed_10m       ?? 0),
      pressure:  Math.round(cur.surface_pressure     ?? 1013),
      visibility: Math.round((cur.visibility ?? 10000) / 100) / 10,  // number in km
      lat, lon,
    };

    const forecast = (daily.time || []).slice(1, 6).map((date, i) => {
      const [fe, fd] = wmo(daily.weather_code?.[i + 1]);
      return {
        date:    dayLabel(date, i + 1),
        emoji:   fe, desc: fd,
        min:     Math.round(daily.temperature_2m_min?.[i + 1]             ?? 0),
        max:     Math.round(daily.temperature_2m_max?.[i + 1]             ?? 0),
        humidity:Math.round(daily.relative_humidity_2m_max?.[i + 1]       ?? 0),
        rain:    Math.round(daily.precipitation_probability_max?.[i + 1]  ?? 0),
      };
    });

    return { weather, forecast };
  },

  // ── 💰 MANDI PRICES — data.gov.in ────────────────────────────
  async mandi(query = '') {
    if (CONFIG.USE_DEMO_MANDI) {
      const q = query.toLowerCase();
      return q ? DEMO.mandi.filter(p => p.commodity.toLowerCase().includes(q)) : DEMO.mandi;
    }
    const params = new URLSearchParams({
      'api-key': CONFIG.MANDI_KEY, format: 'json', limit: '100', offset: '0',
    });
    if (query) params.set('filters[commodity]', query);

    const res = await fetch(`${CONFIG.MANDI_URL}?${params}`);
    if (res.status === 403) {
      return DEMO.mandi.filter(p => !query || p.commodity.toLowerCase().includes(query.toLowerCase()));
    }
    if (!res.ok) throw new Error(`Mandi API ${res.status}`);

    const data    = await res.json();
    const records = data.records || data.data || [];
    if (!records.length)
      return DEMO.mandi.filter(p => !query || p.commodity.toLowerCase().includes(query.toLowerCase()));

    return records.map(r => ({
      commodity: r.commodity    || r.Commodity    || '',
      variety:   r.variety      || r.Variety      || '-',
      market:    r.market       || r.Market       || '',
      district:  r.district     || r.District     || '',
      state:     r.state        || r.State        || '',
      date:      r.arrival_date || r.Arrival_Date || '',
      min:  parseFloat(r.min_price    || r['Min Price']   || 0),
      max:  parseFloat(r.max_price    || r['Max Price']   || 0),
      modal:parseFloat(r.modal_price  || r['Modal Price'] || 0),
    }));
  },

  // ── Demo chat replies (used when no key / rate limited) ──────
  demoChatReply(msg) {
    const m = msg.toLowerCase();
    const R = DEMO.chatReplies;
    if (!msg.trim()) return R.default;
    if (m.match(/wheat|गेहूं|gehu/))                      return R.wheat;
    if (m.match(/rice|paddy|dhaan|धान/))                  return R.rice;
    if (m.match(/disease|rog|रोग|pest|keet|कीट/))        return R.disease;
    if (m.match(/fertil|urea|dap|mop|khad|खाद|उर्वरक/)) return R.fertilizer;
    if (m.match(/scheme|yojana|kisan|योजना|किसान/))      return R.scheme;
    if (m.match(/mandi|price|bhav|भाव|rate/))            return R.mandi;
    if (m.match(/organic|jaivik|जैविक/))                 return R.organic;
    if (m.match(/weather|mausam|rain|मौसम|बारिश/))       return R.weather;
    if (m.match(/cotton|kapas|कपास/))
      return '🌿 **Cotton (कपास):**\n\n• Season: Kharif (May–Jun sowing)\n• Varieties: Bt Cotton hybrids\n• Fertilizer: N:180, P:80, K:60 kg/ha\n\n**Pests:**\n• Pink Bollworm → Emamectin Benzoate\n• Whitefly → Triazophos\n• Mealy Bug → Profenophos\n\n**MSP:** ₹7,121/quintal';
    if (m.match(/hello|hi|namaste|नमस्ते|helo|hey/))
      return '🌾 **Namaste Kisan Ji!**\n\nAsk me about:\n• **wheat / rice / cotton** — crop guides\n• **disease** — diagnosis + treatment\n• **fertilizer** — NPK recommendations\n• **scheme** — PM-KISAN, PMFBY, KCC\n• **mandi** — market prices\n• **organic** — organic farming\n\nType in Hindi or English! 😊';
    return R.default;
  },

  // ── Key management ────────────────────────────────────────────
  setKey(key) {
    _geminiKey = key.trim();
    if (_geminiKey) localStorage.setItem('kisan_gemini_key', _geminiKey);
    else localStorage.removeItem('kisan_gemini_key');
  },
  getKey()      { return _geminiKey; },
  hasValidKey() { return isValidGeminiKey(_geminiKey); },
};
