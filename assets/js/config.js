// ═══════════════════════════════════════════════════════════════
//  Smart Kisan Pro — API Configuration
// ═══════════════════════════════════════════════════════════════
const CONFIG = {
  // ── 🤖 Google Gemini API (FREE — replaces OpenAI)
  //  Get free key in 30 seconds: https://aistudio.google.com/app/apikey
  //  Free limits: 1500 requests/day, 15/min — no credit card needed
  GEMINI_KEY: 'YOUR_GEMINI_API_KEY_HERE',
  GEMINI_BASE: 'https://generativelanguage.googleapis.com/v1beta/models',
  GEMINI_MODEL: 'gemini-2.0-flash',         // ✅ latest free model
  GEMINI_VISION_MODEL: 'gemini-2.0-flash',  // ✅ vision built-in

  // ── data.gov.in (Mandi Bhav - Agmarknet Crop Prices)
  MANDI_KEY: '579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b',
  MANDI_URL: 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070',

  // ── Demo mode fallback
  USE_DEMO_MANDI: false,
};
