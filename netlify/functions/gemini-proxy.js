exports.handler = async (event) => {
  const origin = event.headers.origin || event.headers.Origin || "*";
  const host = (event.headers.host || event.headers.Host || "").toLowerCase();
  const sourceUrl = (
    event.headers.origin ||
    event.headers.Origin ||
    event.headers.referer ||
    event.headers.Referer ||
    host
  ).toLowerCase();

  const isAllowed =
    sourceUrl.includes("netlify.app") ||
    sourceUrl.includes("localhost") ||
    sourceUrl.includes("127.0.0.1");

  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: "Método no permitido. Usa POST." }),
    };
  }

  if (!isAllowed) {
    return {
      statusCode: 403,
      headers,
      body: JSON.stringify({
        error: `Dominio no autorizado (${sourceUrl || "sin origen"}).`,
      }),
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: "Falta configurar GEMINI_API_KEY en Netlify." }),
    };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const prompt =
      body.prompt ||
      body.question ||
      body.text ||
      (typeof body === "string" ? body : "");
    const imageBase64 = body.imageBase64 || body.image || null;
    const mimeType = body.mimeType || "image/jpeg";

    if (!prompt && !imageBase64) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: "Debes enviar un prompt o una imagen." }),
      };
    }

    const parts = [];
    if (prompt) parts.push({ text: prompt });
    if (imageBase64) {
      parts.push({
        inlineData: {
          mimeType,
          data: imageBase64,
        },
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048,
          },
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return {
        statusCode: response.status,
        headers,
        body: JSON.stringify({
          error: data.error?.message || "Error al consultar la API de Gemini.",
        }),
      };
    }

    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("") || "";

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ text, response: text, answer: text, raw: data }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: `Error interno del servidor: ${err.message}` }),
    };
  }
};
