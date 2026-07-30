// services/groq.js
// Wraps calls to Groq's OpenAI-compatible Chat Completions API.

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

const DEPTH_PROMPTS = {
  simple:
    "Explain the following text like I'm a complete beginner, in 2-3 short sentences, no jargon. Output ONLY the final explanation itself — no drafts, no options, no headers, no meta-commentary, no markdown formatting.",
  default:
    "Explain the following text clearly and concisely in plain English, in 2-4 sentences. Output ONLY the final explanation itself — no drafts, no options, no headers, no meta-commentary, no markdown formatting.",
  deep:
    "Explain the following text in depth, including relevant technical context, in a short paragraph. Output ONLY the final explanation itself — no drafts, no options, no headers, no meta-commentary, no markdown formatting."
};

async function getExplanation(text, depth = "default") {
  const systemPrompt = DEPTH_PROMPTS[depth] || DEPTH_PROMPTS.default;

  const body = {
    model: GROQ_MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: text }
    ],
    temperature: 0.4,
    max_tokens: 400
  };

  const response = await fetch(GROQ_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Groq API error (${response.status}): ${errText}`);
  }

  const data = await response.json();

  const explanation = data?.choices?.[0]?.message?.content?.trim();

  if (!explanation) {
    console.error("Groq returned no usable text:", JSON.stringify(data));
    return "Sorry, I couldn't generate an explanation for that.";
  }

  return explanation;
}

module.exports = { getExplanation };