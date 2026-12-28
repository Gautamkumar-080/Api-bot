const { GoogleGenAI } = require('@google/genai');

async function generateClientCode(apis, language, techStack) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const langInstruction = language === 'Auto'
    ? `The target website uses: ${techStack.join(', ')}. Automatically pick the best matching programming language for this API client (e.g., TypeScript/JavaScript for JS stacks, Python for data/Python stacks, PHP for PHP stacks). Mention the auto-selected language clearly in the first comment line.`
    : `Write the API client strictly in ${language}.`;

  const prompt = `You are a senior backend engineer. Based on these captured JSON API endpoints from a website, write a clean, production-ready API client.
${langInstruction}
Include proper error handling, typed structures (where supported), and concise comments. Return ONLY raw code—no markdown backticks or extra text.

Detected Website Tech Stack: ${techStack.join(', ')}
Captured APIs:
${JSON.stringify(apis, null, 2)}`;

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: prompt,
  });

  return response.text.replace(/^```[\w]*\n?/, '').replace(/\n?```$/, '').trim();
}

module.exports = { generateClientCode };

