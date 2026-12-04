const ALLOWED_ORIGINS = [
  "https://sparkling-rugelach-c0a44a.netlify.app",
  "http://localhost:8888",
  "http://localhost:3000"
];

export async function handler(event) {
  const origin = event.headers.origin || event.headers.Origin || "";
  const isAllowed = ALLOWED_ORIGINS.includes(origin);

  const corsHeaders = {
    "Access-Control-Allow-Origin": isAllowed ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin"
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders, body: "" };
  }

  if (!isAllowed) {
    return {
      statusCode: 403,
      headers: corsHeaders,
      body: JSON.stringify({ error: "Dominio no autorizado para usar Tortuga Meta." })
    };
  }

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: corsHeaders, body: "Method Not Allowed" };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: "Falta configurar GEMINI_API_KEY en Netlify." })
    };
  }

  try {
    const payload = JSON.parse(event.body || "{}");
    const model = payload.model || "gemini-2.5-flash";

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: payload.contents,
          generationConfig: payload.generationConfig
        })
      }
    );

    const data = await response.json();
    return {
      statusCode: response.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      body: JSON.stringify(data)
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: "Error en el servidor proxy", detail: err.message })
    };
  }
}