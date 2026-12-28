export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({ ok: true, app: "MotionZ Pro", message: "API is running", aiConfigured: Boolean(env.GEMINI_API_KEY) });
    }

    if (url.pathname === "/api/generate-script" && request.method === "POST") {
      if (!env.GEMINI_API_KEY) {
        return json({
          error: "AI is not configured yet. Add GEMINI_API_KEY as a Worker secret."
        }, 503);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON body." }, 400);
      }

      const prompt = String(body.prompt || "").trim();
      if (!prompt) return json({ error: "Please provide a script or topic." }, 400);
      if (prompt.length > 12000) return json({ error: "Text is too long." }, 413);

      // Use a currently supported Gemini model by default. You can override it with a GEMINI_MODEL variable.
      const model = env.GEMINI_MODEL || "gemini-3.8-flash";
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{
                text: "You are a video pre-production assistant. Turn the user's text into a concise storyboard. Return valid JSON only with keys: title (string), scenes (array of objects with narration, visual, durationSeconds). Use the same language as the user. Do not claim to render a video."
              }]
            },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.7, maxOutputTokens: 4096 }
          })
        });

        const data = await response.json();
        if (!response.ok) {
          return json({ error: data?.error?.message || "Gemini request failed." }, response.status);
        }

        const raw = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
        let result;
        try {
          result = JSON.parse(raw);
        } catch {
          result = { title: "Generated storyboard", raw };
        }
        return json({ ok: true, result });
      } catch {
        return json({ error: "Could not reach the AI service. Please try again." }, 502);
      }
    }

    return env.ASSETS.fetch(request);
  }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
