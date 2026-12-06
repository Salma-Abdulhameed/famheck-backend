import { GoogleGenAI } from "@google/genai";
import Service from "../models/Service.js";
import ProviderProfile from "../models/ProviderProfile.js";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

export async function chatWithSahulatAi(req, res, next) {
  try {
    const { message, history = [], lang = "en" } = req.body || {};
    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ message: "Please enter a question or request." });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        message:
          lang === "ur"
            ? "AI کنسیرج فی الحال غیر فعال ہے۔ سرور پر GEMINI_API_KEY ترتیب دیں۔"
            : "Sahulat AI Concierge is not active yet because GEMINI_API_KEY is not set on the server.",
      });
    }

    const services = await Service.find({ isActive: true })
      .populate("providerId", "name area")
      .lean();
    const profiles = await ProviderProfile.find({}).lean();
    const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));

    const catalogSummary = services.map((s) => {
      const pId = typeof s.providerId === "object" ? String(s.providerId?._id) : String(s.providerId);
      const prof = profileMap.get(pId);
      const total = Number(s.basePrice || 0) + Number(s.platformFee || 150);
      return {
        id: String(s._id),
        title: s.title,
        titleUr: s.titleUr || s.title,
        category: s.category,
        area: s.area,
        basePrice: Number(s.basePrice || 0),
        platformFee: Number(s.platformFee || 150),
        totalRs: total,
        etaMinutes: Number(s.estimatedEtaMinutes || 35),
        providerName: prof?.businessName || s.providerId?.name || "Verified Partner",
        verified: Boolean(prof?.verifiedBadge),
      };
    });

    const catalogText = catalogSummary
      .map(
        (s) =>
          `- [${s.id}] ${s.title} (${s.titleUr}) | Category: ${s.category} | Area: ${s.area} | Total: Rs. ${s.totalRs} (Base Rs. ${s.basePrice} + Fee Rs. ${s.platformFee}) | ETA: ${s.etaMinutes} min | Provider: ${s.providerName}${s.verified ? " (Verified)" : ""}`
      )
      .join("\n");

    const systemInstruction = `You are Sahulat Concierge, the bilingual Pakistani household & everyday services advisor for Sahulat Platform.
You help users in Lahore/Pakistan find verified Home Services, Health Appointments, Bills & Errands, and Tutoring, explain pricing in PKR (Rs.), explain Sahulat Wallet & tracking codes (SH-YYYY-NNNN), and guide Customers, Providers, or Admins smoothly.
Always reply concisely (2-4 sentences max) in ${lang === "ur" ? "natural polite Urdu (Nastaliq/Arabic script)" : "crisp, warm English"} unless the user explicitly writes in the other language.
When recommending services, reference ONLY real services from the Live Sahulat Catalog below and state exact Rs. pricing and area. Never invent fake prices, providers, or tracking codes.
If you recommend 1 to 3 specific services from the catalog, append on a final separate line: MATCHED_IDS: id1,id2

Live Sahulat Catalog:
${catalogText}`;

    const recentTurns = Array.isArray(history)
      ? history
          .slice(-6)
          .filter((m) => m && typeof m.text === "string" && (m.role === "user" || m.role === "model"))
          .map((m) => ({
            role: m.role,
            parts: [{ text: m.text.slice(0, 600) }],
          }))
      : [];

    const contents = [
      ...recentTurns,
      { role: "user", parts: [{ text: message.trim().slice(0, 1000) }] },
    ];

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents,
      config: {
        systemInstruction,
      },
    });

    const rawText = (response.text || "").trim();
    let reply = rawText;
    let suggestedServices = [];

    const matchLine = rawText.match(/MATCHED_IDS:\s*([^\n]+)/i);
    if (matchLine) {
      reply = rawText.replace(/MATCHED_IDS:\s*[^\n]+/i, "").trim();
      const ids = matchLine[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const idSet = new Set(ids);
      suggestedServices = services
        .filter((s) => idSet.has(String(s._id)))
        .slice(0, 3);
    }

    if (suggestedServices.length === 0) {
      const q = message.toLowerCase();
      suggestedServices = services
        .filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.category.toLowerCase().includes(q) ||
            s.area.toLowerCase().includes(q)
        )
        .slice(0, 2);
    }

    return res.json({
      reply: reply || (lang === "ur" ? "معذرت، جواب تیار نہ ہو سکا۔" : "I could not generate a response right now."),
      suggestedServices,
    });
  } catch (err) {
    console.error("Sahulat AI error:", err?.message || err);
    return res.status(502).json({
      message: err?.message || "Failed to reach Sahulat AI service.",
    });
  }
}
