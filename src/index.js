const DEFAULT_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.5-flash"
];

const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({
        ok: true,
        app: "MotionZ Pro",
        message: "API is running",
        aiConfigured: Boolean(env.GEMINI_API_KEY),
        modelConfigured: Boolean(env.GEMINI_MODEL),
        endpoint: "/api/generate-script"
      });
    }

    if (url.pathname === "/api/generate-script" && request.method === "POST") {
      return handleGenerateScript(request, env);
    }

    // Do not let the SPA fallback hide missing API routes.
    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, error: "API route not found." }, 404);
    }

    return env.ASSETS.fetch(request);
  }
};

async function handleGenerateScript(request, env) {
  if (!env.GEMINI_API_KEY) {
    return json({
      ok: false,
      code: "AI_NOT_CONFIGURED",
      error: "AI সেটআপ করা হয়নি। Cloudflare Worker Secret-এ GEMINI_API_KEY যোগ করুন।"
    }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON body." }, 400);
  }

  const prompt = String(body.prompt || "").trim();
  if (!prompt) return json({ ok: false, error: "Please provide a script or topic." }, 400);
  if (prompt.length > 12000) return json({ ok: false, error: "Text is too long. Maximum 12,000 characters." }, 413);

  const primary = String(env.GEMINI_MODEL || DEFAULT_MODELS[0]).trim();
  const models = [...new Set([primary, ...DEFAULT_MODELS].filter(Boolean))];
  const failures = [];

  for (const model of models) {
    // Retry temporary capacity/rate-limit failures once before trying the next model.
    for (let attempt = 0; attempt < 2; attempt++) {
      let response;
      let data;
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{
                text: "You are MotionZ Pro, a professional video pre-production assistant. Convert the user's idea or script into a useful, detailed video storyboard. Return valid JSON only with this exact shape: {\"title\": string, \"scenes\": [{\"narration\": string, \"visual\": string, \"durationSeconds\": number}]}. Create 4 to 8 scenes when appropriate. Keep each visual direction specific and filmable. Use the same language as the user. Do not claim to render or export a video."
              }]
            },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              maxOutputTokens: 4096
            }
          }),
          signal: AbortSignal.timeout(30000)
        });

        data = await response.json().catch(() => ({}));
      } catch (error) {
        failures.push({ model, status: 0, message: error?.name === "TimeoutError" ? "Request timed out" : "Network request failed" });
        if (attempt === 0) {
          await wait(700);
          continue;
        }
        break;
      }

      if (response.ok) {
        const raw = data?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("") || "";
        const parsed = parseModelJson(raw);
        if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
          return json({ ok: false, code: "INVALID_AI_RESPONSE", error: "AI উত্তর দিয়েছে, কিন্তু Scene তালিকাটি সঠিক JSON নয়। আবার চেষ্টা করুন।" }, 502);
        }

        const scenes = parsed.scenes.slice(0, 20).map((scene, index) => ({
          narration: String(scene?.narration || scene?.voiceover || scene?.script || "").slice(0, 3000),
          visual: String(scene?.visual || scene?.visualDirection || scene?.description || "").slice(0, 3000),
          durationSeconds: clampNumber(scene?.durationSeconds ?? scene?.duration, 5, 1, 120),
          id: index + 1
        }));

        return json({ ok: true, model, result: { title: String(parsed.title || "Generated storyboard"), scenes } });
      }

      const message = data?.error?.message || `Gemini returned HTTP ${response.status}`;
      failures.push({ model, status: response.status, message: message.slice(0, 300) });

      const modelUnavailable = response.status === 404;
      const retryable = RETRYABLE_STATUSES.has(response.status);
      if (attempt === 0 && retryable) {
        await wait(response.status === 429 ? 1200 : 800);
        continue;
      }
      if (modelUnavailable || retryable) break;

      // Invalid key, permission, or request errors should be shown directly instead of hidden by fallback.
      return json({
        ok: false,
        code: response.status === 401 || response.status === 403 ? "API_KEY_OR_PERMISSION" : "GEMINI_REQUEST_FAILED",
        error: friendlyGeminiError(response.status, message)
      }, response.status >= 400 && response.status < 600 ? response.status : 502);
    }
  }

  const last = failures[failures.length - 1];
  const allCapacityErrors = failures.length && failures.every(item => RETRYABLE_STATUSES.has(item.status));
  return json({
    ok: false,
    code: allCapacityErrors ? "GEMINI_BUSY" : "NO_WORKING_MODEL",
    error: allCapacityErrors
      ? "Google Gemini সার্ভারে এখন অতিরিক্ত চাপ রয়েছে। কয়েক মিনিট পরে আবার চেষ্টা করুন। বিকল্প মডেলগুলোও চেষ্টা করা হয়েছে।"
      : "কোনো Gemini মডেল দিয়ে অনুরোধ সম্পন্ন হয়নি। Cloudflare Secret, API access এবং model availability পরীক্ষা করুন।",
    attemptedModels: models,
    lastStatus: last?.status || null
  }, allCapacityErrors ? 503 : 502);
}

function parseModelJson(raw) {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch {}
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  try { return JSON.parse(cleaned); } catch { return null; }
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

function friendlyGeminiError(status, message) {
  if (status === 401 || status === 403) return "Gemini API Key সঠিক কি না এবং API access চালু আছে কি না পরীক্ষা করুন। API Key কাউকে পাঠাবেন না।";
  if (status === 429) return "Gemini API-এর ব্যবহারসীমা সাময়িকভাবে পূর্ণ হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।";
  if (status === 503 || status === 500 || status === 502 || status === 504) return "Gemini সার্ভার সাময়িকভাবে ব্যস্ত। আবার চেষ্টা করুন।";
  if (status === 404) return "নির্বাচিত Gemini মডেলটি পাওয়া যায়নি। বিকল্প মডেল চেষ্টা করা হচ্ছে।";
  return `Gemini API Error (${status}): ${message}`;
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
