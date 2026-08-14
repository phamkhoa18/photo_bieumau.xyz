import { GoogleGenAI, Modality } from "@google/genai";
import { EditorSettings, EnhancementMode, IDPhotoSettings, IDPhotoSize, IDPhotoBackground, IDPhotoOutfit, RestorationSettings, EnhancementQuality, RestorationModel } from "../types";

// Helper to convert base64 to strict base64 string without data prefix
const cleanBase64 = (dataUrl: string): string => {
  return dataUrl.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, "");
};

const getMimeType = (dataUrl: string): string => {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,/);
  return match ? match[1] : 'image/jpeg';
};

const getApiKey = () => {
  const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("API Key is missing. Please check your environment configuration.");
  }
  return apiKey;
};

const extractImageFromResponse = (response: any): string => {
  if (response.candidates && response.candidates[0]?.content?.parts) {
    for (const part of response.candidates[0].content.parts) {
      if (part.inlineData && part.inlineData.data) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }

    const textPart = response.candidates[0].content.parts.find((p: any) => p.text);
    if (textPart?.text) {
      console.warn("Gemini returned text instead of image:", textPart.text);
      throw new Error(`Gemini phản hồi dạng text: ${textPart.text.substring(0, 100)}...`);
    }
  }

  if (response.promptFeedback?.blockReason) {
    throw new Error(`Yêu cầu bị chặn bởi chính sách an toàn AI: ${response.promptFeedback.blockReason}`);
  }

  throw new Error("Không nhận được dữ liệu ảnh từ Gemini.");
};

export const enhanceImageWithGemini = async (
  imageBase64: string,
  settings: EditorSettings
): Promise<string> => {
  const apiKey = getApiKey();
  const ai = new GoogleGenAI({ apiKey });
  
  // Use Gemini 3 Pro for 8K/High quality, otherwise Flash for speed
  const isPro = settings.quality === EnhancementQuality.Q_8K;
  const model = isPro ? 'gemini-3-pro-image-preview' : 'gemini-2.5-flash-image';

  let prompt = "Edit this image to improve its quality significantly.";
  
  if (settings.mode === EnhancementMode.ENHANCE_RESTORE) {
    prompt += " Restore facial details, fix artifacts, and improve lighting.";
    if (settings.hyperRealism) prompt += " Maintain realistic skin texture (hyper-realism).";
    if (settings.makeup) prompt += " Apply very subtle, natural enhancement to facial features.";
    if (settings.colorize) prompt += " Ensure colors are vibrant and corrected.";
  } else {
    prompt += " Focus strictly on upscaling and sharpening the image details without altering facial features.";
  }

  prompt += ` The target quality should perceive as ${settings.quality}.`;
  prompt += ` Sharpening intensity: ${settings.sharpenLevel}%.`;
  prompt += " Return the processed image in high resolution.";

  try {
    const mimeType = getMimeType(imageBase64);
    const cleanData = cleanBase64(imageBase64);

    const config: any = {
      responseModalities: [Modality.IMAGE],
    };
    if (isPro) {
      config.imageConfig = { imageSize: '4K' };
    }

    const response = await ai.models.generateContent({
      model: model,
      contents: {
        parts: [
          { inlineData: { data: cleanData, mimeType: mimeType } },
          { text: prompt },
        ],
      },
      config: config
    });

    return extractImageFromResponse(response);
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    throw new Error(error.message || "Failed to process image with AI");
  }
};

export const generateIDPhotoWithGemini = async (
  imageBase64: string,
  settings: IDPhotoSettings
): Promise<string> => {
  const apiKey = getApiKey();
  const ai = new GoogleGenAI({ apiKey });

  // Map background enum to visual description
  const bgMap: Record<IDPhotoBackground, string> = {
    [IDPhotoBackground.WHITE]: "pure white (#FFFFFF)",
    [IDPhotoBackground.BLUE]: "standard ID photo blue (#2196F3)",
    [IDPhotoBackground.RED]: "standard ID photo red (#D32F2F)",
    [IDPhotoBackground.BLACK]: "solid black",
    [IDPhotoBackground.GRAY]: "professional gray"
  };

  // Map outfit enum to prompt description
  const outfitMap: Record<IDPhotoOutfit, string> = {
    [IDPhotoOutfit.NONE]: "",
    
    // Male Options
    [IDPhotoOutfit.MALE_SUIT_TIE]: "wearing a formal dark business suit (vest) with a white dress shirt and a professional necktie.",
    [IDPhotoOutfit.MALE_SUIT]: "wearing a formal dark business suit with a clean white shirt (no tie or optional tie).",
    [IDPhotoOutfit.MALE_SHIRT_TIE]: "wearing a white button-down dress shirt with a professional necktie (no jacket).",
    [IDPhotoOutfit.MALE_SHIRT]: "wearing a crisp, clean white button-down dress shirt (collared shirt). Professional and neat.",
    
    // Female Options
    [IDPhotoOutfit.FEMALE_SUIT_SHIRT]: "wearing a formal black women's business blazer (vest) over a clean white button-up shirt.",
    [IDPhotoOutfit.FEMALE_SUIT]: "wearing a formal black women's business suit blazer over a simple white blouse.",
    [IDPhotoOutfit.FEMALE_SHIRT_TIE]: "wearing a formal white shirt with a professional necktie or neat bow tie appropriate for women (bank/airline style).",
    [IDPhotoOutfit.FEMALE_SHIRT]: "wearing a clean white formal blouse or collared shirt. Professional office look.",
    
    // Casual / Other
    [IDPhotoOutfit.POLO_WHITE]: "wearing a clean, plain white polo shirt. Casual but neat.",
    [IDPhotoOutfit.POLO_BLACK]: "wearing a clean, plain black polo shirt. Casual but neat.",
    [IDPhotoOutfit.TSHIRT_WHITE]: "wearing a simple, high-quality plain white t-shirt.",
    [IDPhotoOutfit.VN_STUDENT]: "wearing a standard Vietnamese high school student uniform: a clean white button-up shirt with a simple name tag or school badge on the chest if visible."
  };

  // Determine standard aspect ratio for API config
  let apiAspectRatio = "3:4";
  if (settings.size === IDPhotoSize.SIZE_5x5) {
    apiAspectRatio = "1:1";
  }

  // Detailed size description for the prompt
  const sizeMap: Record<IDPhotoSize, string> = {
    [IDPhotoSize.SIZE_2x3]: "vertical ID photo (2cm x 3cm ratio)",
    [IDPhotoSize.SIZE_3x4]: "standard vertical ID photo (3cm x 4cm ratio)",
    [IDPhotoSize.SIZE_4x6]: "large vertical ID photo (4cm x 6cm ratio)",
    [IDPhotoSize.SIZE_35x45]: "passport photo (3.5cm x 4.5cm ratio)",
    [IDPhotoSize.SIZE_5x5]: "square visa photo (5cm x 5cm ratio)"
  };

  let prompt = "Strictly transform this image into a professional official ID/Passport photo. ";
  prompt += `1. CROP & COMPOSITION: Crop the image to a ${apiAspectRatio === '3:4' ? 'Vertical Portrait' : 'Square'} format. `;
  prompt += "The face must be perfectly CENTERED and facing forward. ";
  prompt += "The head (from top of hair to chin) must occupy 70% to 80% of the vertical height. ";
  prompt += "Include the shoulders. Both ears should be visible if possible. Eyes must be level. ";
  
  prompt += `2. BACKGROUND: Remove the original background completely. Replace with a clean, flat ${bgMap[settings.backgroundColor]} background. No shadows on the background. `;
  
  // Outfit replacement instruction
  if (settings.outfit !== IDPhotoOutfit.NONE) {
    prompt += `3. OUTFIT CHANGE: Replace the person's current clothing with them ${outfitMap[settings.outfit]}. `;
    prompt += "CRITICAL: The new outfit must look photorealistic and fit the person's body type and neck naturally. Do not alter the head, face, or neck skin tone. Blend the collar area perfectly.";
  } else {
    prompt += "3. OUTFIT: Keep the original clothing, but tidy it up if necessary. ";
  }

  // Retouching instructions
  prompt += "4. ENHANCEMENT: ";
  if (settings.removeBlemishes) prompt += "Remove acne, moles, spots, and scratches from the face. ";
  prompt += `Smooth skin texture naturally (Intensity: ${settings.skinSmoothing}%). `;
  if (settings.fixLighting) prompt += "Fix lighting to be even and soft (studio lighting), removing harsh shadows on the face. ";
  
  prompt += `5. OUTPUT: High resolution, sharp focus. Intended for printing at ${sizeMap[settings.size]}.`;

  try {
    const mimeType = getMimeType(imageBase64);
    const cleanData = cleanBase64(imageBase64);

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          { inlineData: { data: cleanData, mimeType: mimeType } },
          { text: prompt },
        ],
      },
      config: {
        responseModalities: [Modality.IMAGE],
        imageConfig: {
          aspectRatio: apiAspectRatio as any // Force the model to output the correct shape
        }
      }
    });

    return extractImageFromResponse(response);
  } catch (error: any) {
    console.error("Gemini ID Photo API Error:", error);
    throw new Error(error.message || "Failed to create ID photo");
  }
};

export const restoreImageWithGemini = async (
  imageBase64: string,
  settings: RestorationSettings
): Promise<string> => {
  const apiKey = getApiKey();
  const ai = new GoogleGenAI({ apiKey });

  // Use selected model from settings
  const model = settings.model || RestorationModel.GEMINI_3_PRO;

  // IMPROVED PROMPT ENGINEERING FOR RESTORATION
  let prompt = "You are a world-class expert in Photo Restoration, Digital Archiving, and Image Reconstruction. ";
  prompt += "Your task is to restore the provided image to a pristine, ultra-high-definition condition. ";
  prompt += "The user specifically requests: RECONSTRUCT HAIR, OUTFIT, SKIN (FACE & BODY), ARMS, and SHARPEN THE ENTIRE IMAGE. ";
  prompt += "You must intelligently hallucinate missing high-frequency details (texture, strands, fabric weave) where the original is blurry, while strictly preserving identity.";
  
  prompt += "\n\n### DETAILED RESTORATION INSTRUCTIONS:";
  
  prompt += `\n1. PHYSICAL DAMAGE REPAIR: Aggressively identify and remove all scratches, cracks, tears, dust spots, water stains, and fold marks. Fill in missing information with context-aware textures. (Intensity: ${settings.scratchReduction}%).`;
  
  prompt += `\n2. GLOBAL SHARPENING & DEBLUR: Remove heavy grain, sensor noise, and compression artifacts. Apply advanced deconvolution to sharpen the ENTIRE image, including background, body, and objects. Eliminate all blurriness to achieve a crisp modern look.`;
  
  if (settings.faceRestoration) {
    prompt += "\n3. SKIN RECONSTRUCTION (FACE, ARMS, BODY): ";
    prompt += "Recover facial features with extreme fidelity. Eliminate the 'waxy' or 'plastic' AI look. ";
    prompt += "Generate realistic skin texture (pores, fine lines, natural imperfections) on the FACE, NECK, ARMS, and HANDS. ";
    prompt += "Ensure skin tone is consistent and natural across the entire body. ";
    prompt += "Ensure eyes are sharp, symmetrical, and have life-like reflections. ";
    prompt += "Do NOT change the person's identity or facial structure.";
  }

  prompt += "\n4. HAIR & OUTFIT RECONSTRUCTION (CRITICAL): ";
  prompt += "HAIR: Transform blurry or matted hair into defined, individual strands. Restore volume, flow, and shine. Fix hairline details to look natural and sharp. ";
  prompt += "CLOTHING: Sharpen and reconstruct clothing textures. Distinguish materials (e.g., the weave of cotton, the sheen of silk, the roughness of wool, leather). ";
  prompt += "Repair damaged patterns on shirts/suits. Reconstruct collars, buttons, folds, and seams that are faded or blurry. Make the fabric look crisp and new.";

  if (settings.colorRestoration) {
    prompt += "\n5. COLORIZATION: The image may be Black & White, Sepia, or severely faded. Colorize it with historically accurate, natural, and vibrant colors. ";
    prompt += "Ensure skin tones are realistic for the subject's ethnicity. Distinguish between clothing materials (e.g., denim vs silk).";
  } else {
    prompt += "\n5. COLOR CORRECTION: Retain the original B&W/Sepia tone but massively improve dynamic range. Fix exposure, correct contrast, and remove yellow aging stains/discoloration.";
  }

  // Upscale Instruction
  if (settings.upscaleFactor > 1) {
    prompt += `\n6. SUPER RESOLUTION: Upscale the image resolution by ${settings.upscaleFactor}x. Generate realistic high-frequency details to support the new resolution.`;
  }

  if (settings.sharpenArtifacts) {
     prompt += "\n7. ARTIFACT REMOVAL: Clean up any blur or haloing around edges. Ensure outlines of the body and hair are sharp against the background.";
  }

  prompt += `\n\n### OUTPUT QUALITY: Return a Photorealistic, 4K High-Definition image. The result must look like it was taken with a modern high-end camera, not like a digital painting.`;

  try {
    const mimeType = getMimeType(imageBase64);
    const cleanData = cleanBase64(imageBase64);
    
    const config: any = {
      responseModalities: [Modality.IMAGE],
    };
    
    if (model === RestorationModel.GEMINI_3_PRO) {
        config.imageConfig = { imageSize: '4K' };
    }

    const response = await ai.models.generateContent({
      model: model,
      contents: {
        parts: [
          { inlineData: { data: cleanData, mimeType: mimeType } },
          { text: prompt },
        ],
      },
      config: config
    });

    return extractImageFromResponse(response);
  } catch (error: any) {
    console.error("Gemini Restoration API Error:", error);
    throw new Error(error.message || "Failed to restore photo");
  }
};

