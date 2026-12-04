import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-3.5-flash-lite";

const json = (status, headers, payload) =>
  new Response(payload === undefined ? null : JSON.stringify(payload), {
    status,
    headers,
  });

export default async (req) => {
  const origin = req.headers.get("origin") || "*";
  const host = (req.headers.get("host") || "").toLowerCase();
  const sourceUrl = (
    req.headers.get("origin") ||
    req.headers.get("referer") ||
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

  if (req.method === "OPTIONS") {
    return json(204, headers);
  }

  if (req.method !== "POST") {
    return json(405, headers, { error: "Método no permitido. Usa POST." });
  }

  if (!isAllowed) {
    return json(403, headers, {
      error: "Dominio no autorizado para usar Tortuga Meta.",
    });
  }

  try {
    const raw = await req.text();
    const body = JSON.parse(raw || "{}");

    let contents = body.contents;
    if (!contents) {
      const prompt =
        body.prompt ||
        body.question ||
        body.text ||
        (typeof body === "string" ? body : "");
      const imageBase64 = body.imageBase64 || body.image || null;
      const mimeType = body.mimeType || "image/jpeg";

      if (!prompt && !imageBase64) {
        return json(400, headers, {
          error: "Debes enviar contents, prompt o una imagen.",
        });
      }

      const parts = [];
      if (prompt) parts.push({ text: prompt });
      if (imageBase64) {
        parts.push({ inlineData: { mimeType, data: imageBase64 } });
      }
      contents = [{ role: "user", parts }];
    }

    const ai = new GoogleGenAI({});

    let data;
    try {
      data = await ai.models.generateContent({
        model: MODEL,
        contents,
        config: body.generationConfig || {
          temperature: 0.7,
          maxOutputTokens: 2048,
        },
      });
    } catch (apiErr) {
      const status =
        typeof apiErr?.status === "number" && apiErr.status >= 400
          ? apiErr.status
          : 502;
      return json(status, headers, {
        error: apiErr?.message || "Error al consultar la API de Gemini.",
      });
    }

    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("") || "";

    return json(200, headers, {
      candidates: data.candidates,
      promptFeedback: data.promptFeedback,
      usageMetadata: data.usageMetadata,
      modelVersion: data.modelVersion,
      responseId: data.responseId,
      text,
      response: text,
      answer: text,
    });
  } catch (err) {
    return json(500, headers, {
      error: `Error interno del servidor: ${err.message}`,
    });
  }
};
