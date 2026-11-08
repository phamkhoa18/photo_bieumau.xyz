import { EditorSettings, EnhancementMode, IDPhotoSettings, IDPhotoSize, IDPhotoBackground, IDPhotoOutfit, RestorationSettings, EnhancementQuality, RestorationModel } from "../types";
import { getAuthToken, clearAuthToken } from "./authService";

const DEFAULT_API_ENDPOINT = "/api/images/edits";
const DEFAULT_OPENAI_MODEL_FAST = "gpt-image-2.6-flare";
const DEFAULT_OPENAI_MODEL_PRO = "gpt-image-2.6-sunburst";

// Helper to convert base64 to strict base64 string without data prefix
const cleanBase64 = (dataUrl: string): string => {
  return dataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
};

const getMimeType = (dataUrl: string): string => {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
  if (!match) return "image/png";
  const mime = match[1].toLowerCase();
  if (mime === "image/jpg") return "image/jpeg";
  if (mime === "image/png" || mime === "image/jpeg" || mime === "image/webp") {
    return mime;
  }
  return "image/png";
};

const getExtensionFromMime = (mimeType: string): string => {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  return "png";
};

const base64ToBlob = async (imageBase64: string): Promise<{ blob: Blob; filename: string }> => {
  const match = imageBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
  const rawMime = match ? match[1].toLowerCase() : "image/png";
  const normalizedMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;

  // OpenAI /v1/images/edits directly supports png, jpeg, and webp
  if (normalizedMime === "image/png" || normalizedMime === "image/jpeg" || normalizedMime === "image/webp") {
    const rawBase64 = cleanBase64(imageBase64);
    const byteCharacters = atob(rawBase64);
    const byteNumbers = new Uint8Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const blob = new Blob([byteNumbers], { type: normalizedMime });
    const ext = getExtensionFromMime(normalizedMime);
    return { blob, filename: `input.${ext}` };
  }

  // Fallback for other browser-supported image formats (e.g. avif, bmp, gif): re-encode as PNG via canvas
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Không thể khởi tạo canvas xử lý ảnh."));
        return;
      }
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("Không thể chuyển đổi định dạng ảnh sang PNG."));
          return;
        }
        resolve({ blob, filename: "input.png" });
      }, "image/png");
    };
    img.onerror = () => reject(new Error("Không thể đọc dữ liệu ảnh đầu vào."));
    img.src = imageBase64;
  });
};

const getFastModel = (): string => {
  return process.env.OPENAI_MODEL_FAST || DEFAULT_OPENAI_MODEL_FAST;
};

const getProModel = (): string => {
  return process.env.OPENAI_MODEL_PRO || DEFAULT_OPENAI_MODEL_PRO;
};

const mapQualityToOpenAI = (quality: EnhancementQuality): "low" | "medium" | "high" => {
  switch (quality) {
    case EnhancementQuality.Q_2K:
      return "low";
    case EnhancementQuality.Q_8K:
      return "high";
    case EnhancementQuality.Q_4K:
    default:
      return "medium";
  }
};

interface OpenAiImageEditOptions {
  model: string;
  imageBase64: string;
  prompt: string;
  quality?: "low" | "medium" | "high" | "auto";
  size?: string;
  inputFidelity?: "high" | "low";
}

const supportsInputFidelityParam = (model: string): boolean => {
  // Only gpt-image-1 and gpt-image-1.5 accept the explicit input_fidelity parameter.
  // gpt-image-2 / 2.5 / 2.6 natively preserve high input fidelity and reject this parameter.
  return /^gpt-image-1(\.5)?$/i.test(model.trim());
};

const callOpenAiImageEdit = async ({
  model,
  imageBase64,
  prompt,
  quality = "medium",
  size = "auto",
  inputFidelity = "high",
}: OpenAiImageEditOptions): Promise<string> => {
  const token = getAuthToken();
  if (!token) {
    window.dispatchEvent(new Event("auth:unauthorized"));
    throw new Error("Vui lòng đăng nhập để sử dụng tính năng xử lý ảnh.");
  }

  const { blob, filename } = await base64ToBlob(imageBase64);

  const formData = new FormData();
  formData.append("model", model);
  formData.append("image", blob, filename);
  formData.append("prompt", prompt);
  formData.append("quality", quality);
  formData.append("size", size);
  if (supportsInputFidelityParam(model)) {
    formData.append("input_fidelity", inputFidelity);
  }

  const response = await fetch(DEFAULT_API_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const data = await response.json().catch(() => null);

  if (response.status === 401) {
    clearAuthToken();
    window.dispatchEvent(new Event("auth:unauthorized"));
    throw new Error(data?.error?.message || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  }

  if (!response.ok) {
    const errMsg =
      data?.error?.message ||
      data?.message ||
      `HTTP ${response.status}: ${response.statusText}`;
    throw new Error(`OpenAI API Error: ${errMsg}`);
  }

  const first = data?.data?.[0];
  if (first?.b64_json) {
    return `data:image/png;base64,${first.b64_json}`;
  }
  if (first?.url) {
    return first.url;
  }

  throw new Error("Không nhận được dữ liệu ảnh từ OpenAI API.");
};

export const enhanceImageWithGemini = async (
  imageBase64: string,
  settings: EditorSettings
): Promise<string> => {
  const isPro = settings.quality === EnhancementQuality.Q_8K;
  const model = isPro ? getProModel() : getFastModel();
  const quality = mapQualityToOpenAI(settings.quality);

  let prompt = "Enhance this photo to studio-grade high definition while strictly preserving the subject's exact facial identity, expression, and composition.";

  if (settings.mode === EnhancementMode.ENHANCE_RESTORE) {
    prompt += " Restore facial details, remove compression artifacts and noise, and balance lighting naturally.";
    if (settings.hyperRealism) prompt += " Maintain realistic natural skin texture and pores (hyper-realism, no plastic look).";
    if (settings.makeup) prompt += " Apply very subtle, natural retouching to facial features.";
    if (settings.colorize) prompt += " Ensure colors are vibrant, accurate, and well-balanced.";
  } else {
    prompt += " Focus strictly on upscaling and sharpening the image details without altering facial features or colors.";
  }

  prompt += ` Retouch intensity: ${settings.retouchLevel}%. Sharpening intensity: ${settings.sharpenLevel}%.`;

  try {
    return await callOpenAiImageEdit({
      model,
      imageBase64,
      prompt,
      quality,
      size: "auto",
      inputFidelity: "high",
    });
  } catch (error: any) {
    console.error("OpenAI Enhance Error:", error);
    throw new Error(error.message || "Failed to process image with OpenAI");
  }
};

export const generateIDPhotoWithGemini = async (
  imageBase64: string,
  settings: IDPhotoSettings
): Promise<string> => {
  const model = getFastModel();
  const quality = mapQualityToOpenAI(settings.quality);

  // Map background enum to visual description
  const bgMap: Record<IDPhotoBackground, string> = {
    [IDPhotoBackground.WHITE]: "pure solid white (#FFFFFF)",
    [IDPhotoBackground.BLUE]: "standard official ID photo blue (#2196F3)",
    [IDPhotoBackground.RED]: "standard official ID photo red (#D32F2F)",
    [IDPhotoBackground.BLACK]: "solid black (#000000)",
    [IDPhotoBackground.GRAY]: "professional studio neutral gray"
  };

  // Map outfit enum to prompt description
  const outfitMap: Record<IDPhotoOutfit, string> = {
    [IDPhotoOutfit.NONE]: "",

    // Male Options
    [IDPhotoOutfit.MALE_SUIT_TIE]: "wearing a formal dark business suit (vest) with a white dress shirt and a professional necktie.",
    [IDPhotoOutfit.MALE_SUIT]: "wearing a formal dark business suit with a clean white shirt (no tie).",
    [IDPhotoOutfit.MALE_SHIRT_TIE]: "wearing a white button-down dress shirt with a professional necktie (no jacket).",
    [IDPhotoOutfit.MALE_SHIRT]: "wearing a crisp, clean white button-down collared dress shirt. Professional and neat.",

    // Female Options
    [IDPhotoOutfit.FEMALE_SUIT_SHIRT]: "wearing a formal black women's business blazer (vest) over a clean white button-up shirt.",
    [IDPhotoOutfit.FEMALE_SUIT]: "wearing a formal black women's business suit blazer over a simple white blouse.",
    [IDPhotoOutfit.FEMALE_SHIRT_TIE]: "wearing a formal white shirt with a neat tie appropriate for women.",
    [IDPhotoOutfit.FEMALE_SHIRT]: "wearing a clean white formal collared blouse/shirt. Professional office look.",

    // Casual / Other
    [IDPhotoOutfit.POLO_WHITE]: "wearing a clean, plain white collared polo shirt.",
    [IDPhotoOutfit.POLO_BLACK]: "wearing a clean, plain black collared polo shirt.",
    [IDPhotoOutfit.TSHIRT_WHITE]: "wearing a simple, high-quality plain white crew-neck t-shirt.",
    [IDPhotoOutfit.VN_STUDENT]: "wearing a standard Vietnamese high school student uniform: a clean white button-up collared shirt."
  };

  const isSquare = settings.size === IDPhotoSize.SIZE_5x5;
  const openAiSize = isSquare ? "1024x1024" : "1024x1536";
  const apiAspectRatio = isSquare ? "1:1" : "3:4";

  const sizeMap: Record<IDPhotoSize, string> = {
    [IDPhotoSize.SIZE_2x3]: "vertical ID photo (2cm x 3cm ratio)",
    [IDPhotoSize.SIZE_3x4]: "standard vertical ID photo (3cm x 4cm ratio)",
    [IDPhotoSize.SIZE_4x6]: "large vertical ID photo (4cm x 6cm ratio)",
    [IDPhotoSize.SIZE_35x45]: "passport photo (3.5cm x 4.5cm ratio)",
    [IDPhotoSize.SIZE_5x5]: "square visa photo (5cm x 5cm ratio)"
  };

  let prompt = "Transform this portrait into a professional official biometric ID/Passport photo while strictly preserving the person's exact facial identity and features. ";
  prompt += `1. CROP & COMPOSITION: Frame as a ${isSquare ? "Square" : "Vertical Portrait"} (${apiAspectRatio}) suitable for ${sizeMap[settings.size]}. `;
  prompt += "The face must be centered, upright, and facing directly forward. ";
  prompt += "The head (from top of hair to chin) should occupy 70% to 80% of the vertical frame, including even shoulders and visible ears. ";

  prompt += `2. BACKGROUND: Completely replace the background with a clean, flat, uniform ${bgMap[settings.backgroundColor]} background with zero shadows or gradients. `;

  if (settings.outfit !== IDPhotoOutfit.NONE) {
    prompt += `3. OUTFIT CHANGE: Replace the current clothing so the person is ${outfitMap[settings.outfit]} `;
    prompt += "CRITICAL: The new outfit must look photorealistic, symmetrical, and fit the person's neck and shoulders naturally without altering face or skin tone. ";
  } else {
    prompt += "3. OUTFIT: Keep the original clothing neat and clean. ";
  }

  prompt += "4. RETOUCHING: ";
  if (settings.removeBlemishes) prompt += "Remove temporary blemishes, acne, and spots while keeping key facial identity intact. ";
  prompt += `Smooth skin texture naturally (Intensity: ${settings.skinSmoothing}%). `;
  if (settings.fixLighting) prompt += "Balance lighting to soft, even studio illumination on both sides of the face, removing harsh shadows or glare.";

  try {
    return await callOpenAiImageEdit({
      model,
      imageBase64,
      prompt,
      quality,
      size: openAiSize,
      inputFidelity: "high",
    });
  } catch (error: any) {
    console.error("OpenAI ID Photo API Error:", error);
    throw new Error(error.message || "Failed to create ID photo with OpenAI");
  }
};

export const restoreImageWithGemini = async (
  imageBase64: string,
  settings: RestorationSettings
): Promise<string> => {
  const model = settings.model || RestorationModel.OPENAI_PRO;
  const quality = settings.model === RestorationModel.OPENAI_PRO
    ? "high"
    : mapQualityToOpenAI(settings.quality);

  let prompt = "You are a world-class expert in Photo Restoration and Digital Archiving. ";
  prompt += "Restore this old or damaged photograph to a pristine, ultra-sharp modern studio photograph while strictly preserving the exact facial identity and structure of every person in the photo.";

  prompt += `\n1. PHYSICAL DAMAGE REPAIR: Completely remove all scratches, creases, tears, dust spots, stains, and fold marks (Intensity: ${settings.scratchReduction}%). Reconstruct missing areas seamlessly.`;
  prompt += `\n2. DENOISE & DEBLUR: Eliminate film grain, noise (Intensity: ${settings.denoiseLevel}%), and blurriness. Sharpen the entire image including background and edges.`;

  if (settings.faceRestoration) {
    prompt += "\n3. FACE & SKIN RECONSTRUCTION: Recover crisp facial features, natural eyes, and realistic skin texture on the face, neck, and hands without a plastic or waxy AI look. Preserve 100% of the subject's likeness.";
  }

  prompt += "\n4. HAIR & CLOTHING DETAILS: Reconstruct individual hair strands, natural hairline, and crisp fabric textures (collars, buttons, folds, weave).";

  if (settings.colorRestoration) {
    prompt += "\n5. COLORIZATION: If the photo is black-and-white, sepia, or faded, colorize it with natural, historically accurate, lifelike skin tones and vibrant clothing/background colors.";
  } else {
    prompt += "\n5. TONE CORRECTION: Keep original monochrome/sepia character if applicable, but restore full dynamic range, contrast, and remove yellowing.";
  }

  if (settings.upscaleFactor > 1) {
    prompt += `\n6. DETAIL ENHANCEMENT: Enhance fine micro-details equivalent to a ${settings.upscaleFactor}x super-resolution upscale.`;
  }

  if (settings.sharpenArtifacts) {
    prompt += "\n7. ARTIFACT REMOVAL: Clean up haloing and compression artifacts around subject outlines.";
  }

  try {
    return await callOpenAiImageEdit({
      model,
      imageBase64,
      prompt,
      quality,
      size: "auto",
      inputFidelity: "high",
    });
  } catch (error: any) {
    console.error("OpenAI Restoration API Error:", error);
    throw new Error(error.message || "Failed to restore photo with OpenAI");
  }
};
