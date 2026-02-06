
export enum EnhancementQuality {
  Q_2K = '2K (Fast)',
  Q_4K = '4K (Sharp)',
  Q_8K = '8K ULTRA HDR'
}

export enum EnhancementMode {
  UPSCALE_ONLY = 'Upscale Only',
  ENHANCE_RESTORE = 'Enhance & Restore'
}

export enum IDPhotoSize {
  SIZE_2x3 = '2x3 cm',
  SIZE_3x4 = '3x4 cm',
  SIZE_4x6 = '4x6 cm',
  SIZE_35x45 = '3.5x4.5 cm (Passport)',
  SIZE_5x5 = '5x5 cm (Visa)'
}

export enum IDPhotoBackground {
  WHITE = 'White',
  BLUE = 'Blue',
  RED = 'Red',
  BLACK = 'Black',
  GRAY = 'Gray'
}

export enum IDPhotoOutfit {
  NONE = 'none',
  // Male Options
  MALE_SUIT_TIE = 'male_suit_tie',        // Vest nam + áo sơ mi + Cà vạt
  MALE_SUIT = 'male_suit',                // Vest nam (Generic)
  MALE_SHIRT_TIE = 'male_shirt_tie',      // Áo sơ mi nam + Cà vạt
  MALE_SHIRT = 'male_shirt',              // Áo sơ mi nam (No tie)
  POLO_BLACK = 'polo_black',
  
  // Female Options
  FEMALE_SUIT_SHIRT = 'female_suit_shirt', // Vest nữ + áo sơ mi
  FEMALE_SUIT = 'female_suit',             // Vest nữ (Generic)
  FEMALE_SHIRT_TIE = 'female_shirt_tie',   // Áo sơ mi nữ + Cà vạt
  FEMALE_SHIRT = 'female_shirt',           // Áo sơ mi nữ (No tie)
  
  // Others
  POLO_WHITE = 'polo_white',
  TSHIRT_WHITE = 'tshirt_white',
  VN_STUDENT = 'vn_student'
}

export enum AppTab {
  ENHANCE = 'enhance',
  ID_PHOTO = 'id_photo',
  RESTORE = 'restore'
}

export enum RestorationModel {
  GEMINI_2_5 = 'gemini-2.5-flash-image',
  GEMINI_3_PRO = 'gemini-3-pro-image-preview'
}

export interface EditorSettings {
  quality: EnhancementQuality;
  mode: EnhancementMode;
  retouchLevel: number; // 0-100
  sharpenLevel: number; // 0-100
  upscaleLevel: number; // 0-100
  hyperRealism: boolean;
  colorize: boolean;
  makeup: boolean;
}

export interface IDPhotoSettings {
  size: IDPhotoSize;
  backgroundColor: IDPhotoBackground;
  outfit: IDPhotoOutfit;
  quality: EnhancementQuality;
  skinSmoothing: number; // 0-100
  removeBlemishes: boolean; // Acne, moles, etc.
  fixLighting: boolean;
}

export interface RestorationSettings {
  model: RestorationModel;
  upscaleFactor: number; // 1, 2, 4
  scratchReduction: number; // 0-100
  denoiseLevel: number; // 0-100
  colorRestoration: boolean; // Colorize B&W or fix faded colors
  faceRestoration: boolean; // Specific AI model focus on faces
  sharpenArtifacts: boolean; // Fix blur
  quality: EnhancementQuality;
}

export interface ImageState {
  originalUrl: string | null;
  processedUrl: string | null;
  isProcessing: boolean;
  error: string | null;
}