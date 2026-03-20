# 🌾 Smart Kisan Pro

**AI-Powered Agriculture Website for Indian Farmers**

[![Live Demo](https://img.shields.io/badge/🌐_Live_Demo-GitHub_Pages-2E7D32?style=for-the-badge)](https://YOUR_USERNAME.github.io/smart-kisan-pro)
[![OpenAI](https://img.shields.io/badge/OpenAI-GPT--4o-412991?style=flat-square&logo=openai)](https://openai.com)
[![Google](https://img.shields.io/badge/Google-Weather_API-4285F4?style=flat-square&logo=google)](https://developers.google.com/maps/documentation/weather)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

---

## ✨ Features

| Feature | Technology | Status |
|---------|-----------|--------|
| 🤖 AI Chatbot (Hindi + English) | OpenAI GPT-4o-mini | ✅ Live |
| 🌤️ Live Weather + Forecast | Google Weather API + GPS | ✅ Live |
| 🔬 Crop Disease Detection | OpenAI GPT-4o Vision | ✅ Live |
| 🧪 Fertilizer Scanner (Name + Image) | Local DB + GPT-4o Vision | ✅ Live |
| 💰 Mandi Bhav (Crop Prices) | data.gov.in Agmarknet | ✅ Live |
| 🏛️ Government Schemes (8 schemes) | Real official data | ✅ Live |

---

## 🚀 Deploy to GitHub Pages (5 minutes)

### Step 1 — Fork or upload this repo

```bash
git clone https://github.com/YOUR_USERNAME/smart-kisan-pro.git
cd smart-kisan-pro
```

### Step 2 — Add your API keys

Edit `assets/js/config.js`:

```js
const CONFIG = {
  OPENAI_KEY: 'sk-your-openai-key',
  GOOGLE_WEATHER_KEY: 'AIzaSy-your-google-key',
  MANDI_KEY: 'your-data-gov-in-key',
};
```

### Step 3 — Push to GitHub

```bash
git add .
git commit -m "Add API keys"
git push origin main
```

### Step 4 — Enable GitHub Pages

1. Go to your repo on GitHub
2. Click **Settings** → **Pages**
3. Source: **Deploy from branch** → **main** → **/ (root)**
4. Click **Save**
5. Your site will be live at: `https://YOUR_USERNAME.github.io/REPO_NAME`

---

## 🔑 Getting API Keys

| API | URL | Cost |
|-----|-----|------|
| OpenAI | https://platform.openai.com/api-keys | ~₹0.04/message |
| Google Weather | https://console.cloud.google.com → Enable "Weather API" | Pay-per-use |
| data.gov.in | https://data.gov.in/user/register | **FREE** |

---

## 📁 Project Structure

```
smart-kisan-pro/
├── index.html              ← Main SPA (single file)
├── assets/
│   ├── css/
│   │   └── style.css       ← All styles
│   └── js/
│       ├── config.js       ← 🔑 API keys go here
│       ├── data.js         ← Demo data & fertilizer DB
│       ├── api.js          ← All API calls
│       └── app.js          ← App logic & UI
└── README.md
```

---

## 🛠️ Tech Stack

- **Pure HTML + CSS + JavaScript** — no frameworks, no build step
- **Playfair Display** + **DM Sans** — Google Fonts
- **OpenAI API** — GPT-4o-mini (chat) + GPT-4o (vision)
- **Google Weather API** — real-time weather + 5-day forecast
- **Nominatim** — free GPS reverse geocoding
- **Agmarknet API** — live Indian crop market prices

---

## 📸 Screenshots

> Home → Chatbot → Weather → Disease Detection → Mandi Bhav → Schemes

---

## 🤝 Contributing

PRs welcome! Areas for improvement:
- Add more fertilizers to the database
- Hindi UI translation
- PWA (offline support)
- More crop varieties

---

## 📄 License

MIT License — free to use, modify and distribute.

---

**Made with ❤️ for Indian Farmers — किसानों के लिए बनाया गया**
