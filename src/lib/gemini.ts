import { GoogleGenAI, Type, Modality } from "@google/genai";
import { SongProject, SongSegment } from "../types";

// Lazy initialization for GoogleGenAI
let genAIInstance: GoogleGenAI | null = null;

function getGenAI() {
  if (genAIInstance) return genAIInstance;
  
  const apiKey = typeof process !== 'undefined' ? process.env.GEMINI_API_KEY : undefined;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY eksik. Lütfen Ayarlar (Settings) menüsünden API anahtarınızı ekleyin.");
  }
  
  genAIInstance = new GoogleGenAI({ apiKey });
  return genAIInstance;
}

export async function generateSongStructure(theme: string, style: string, camera: string): Promise<{ title: string; segments: SongSegment[] }> {
  try {
    const ai = getGenAI();
    const response = await ai.models.generateContent({ 
      model: "gemini-3-flash-preview",
      contents: `Tema: "${theme}". Stil: "${style}". Kamera Bakış Açısı: "${camera}". 
      Modern ve sanatsal bir şarkı yapısı oluştur (4-6 bölüm arası olsun, temanın derinliğine göre ayarla). 
      Her bölümün sözleri Türkçe olsun. Her bölüm için ${style} tarzında, ${camera} açısını kullanan, MUHTEŞEM 8K ÇÖZÜNÜRLÜKTE, sinematik bir görsel istem (visual prompt) hazırla (İngilizce). 
      ÖNEMLİ: Karakterlerin aktif olarak hareket ettiğini (dancing, singing, running, fighting, dancing under rain, etc.) ve ortamdaki nesnelerin dinamik hareketini (flowing water, flying debris, pulsing lights) vurgula. Unreal Engine 5, Octane Render kalitesinde, hareket halindeki bir sahne gibi betimle.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            segments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  lyrics: { type: Type.STRING },
                  visualPrompt: { type: Type.STRING }
                },
                required: ["lyrics", "visualPrompt"]
              }
            }
          },
          required: ["title", "segments"]
        }
      }
    });

    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Error generating song:", error);
    throw new Error(error instanceof Error ? error.message : "Şarkı bestelenirken bir hata oluştu.");
  }
}

export async function generateVisualForSegment(prompt: string, style: string, aspectRatio: string): Promise<string> {
  try {
    const ai = getGenAI();
    const finalPrompt = `${prompt}. Style: ${style}, high-end cinematography, masterclass lighting, 8k, extremely detailed character features. Aspect ratio: ${aspectRatio}.`;
    
    const response = await ai.models.generateContent({ 
      model: "gemini-2.5-flash-image",
      contents: finalPrompt,
      config: {
        imageConfig: { 
          aspectRatio: aspectRatio as any // "16:9" or "9:16"
        }
      }
    });

    const imagePart = response.candidates?.[0]?.content?.parts.find(p => p.inlineData);
    if (imagePart?.inlineData) {
      return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
    }

    return `https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?auto=format&fit=crop&q=80&w=1200&h=675&style=${style}`;
    
  } catch (error) {
    console.error("Visual generation error:", error);
    return `https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&q=80&w=1200&h=675&seed=${Math.random()}`;
  }
}

export async function generateMusic(title: string, lyrics: string, style: string): Promise<{ audioUrl: string }> {
  try {
    const ai = getGenAI();
    const response = await ai.models.generateContent({
      model: "lyria-3-clip-preview",
      contents: `Create a professional ${style} track for: ${title}. Lyrics for mood: ${lyrics.substring(0, 500)}`,
      config: {
        responseModalities: [Modality.AUDIO],
      },
    });

    const part = response.candidates?.[0]?.content?.parts.find(p => p.inlineData);
    if (part?.inlineData) {
      const audioBase64 = part.inlineData.data;
      const binary = atob(audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: part.inlineData.mimeType });
      return { audioUrl: URL.createObjectURL(blob) };
    }
    
    throw new Error("Müzik üretilemedi.");
  } catch (error) {
    console.error("Music core error:", error);
    return { audioUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3" };
  }
}
