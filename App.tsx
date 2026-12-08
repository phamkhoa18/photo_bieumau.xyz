import React, { useState, useRef, useEffect } from 'react';
import { 
  Upload, 
  ImagePlus,
  Download, 
  RefreshCw, 
  Sparkles, 
  AlertCircle,
  Trash2,
  User,
  Palette,
  Crop,
  RotateCcw,
  Eraser,
  Zap,
  Cpu,
  Scaling,
  Shirt,
  Circle,
  ImageIcon,
  Sun,
  Layers,
  BadgeCheck,
  Settings2,
  X,
  LogOut,
  ShieldCheck
} from 'lucide-react';
import { 
  EditorSettings, 
  EnhancementQuality, 
  EnhancementMode, 
  ImageState,
  AppTab,
  IDPhotoSettings,
  IDPhotoSize,
  IDPhotoBackground,
  IDPhotoOutfit,
  RestorationSettings,
  RestorationModel
} from './types';
import { enhanceImageWithGemini, generateIDPhotoWithGemini, restoreImageWithGemini } from './services/geminiService';
import { AuthUser, canManageAuthenticators, checkAuthSession, clearAuthToken } from './services/authService';
import { AuthScreen } from './components/AuthScreen';
import { AuthManagerModal } from './components/AuthManagerModal';
import { Slider } from './components/Slider';
import logoImg from './assets/logo_drto.png';

const DEFAULT_ENHANCE_SETTINGS: EditorSettings = {
  quality: EnhancementQuality.Q_4K,
  mode: EnhancementMode.ENHANCE_RESTORE,
  retouchLevel: 50,
  sharpenLevel: 30,
  upscaleLevel: 25,
  hyperRealism: true,
  colorize: true,
  makeup: false,
};

const DEFAULT_ID_SETTINGS: IDPhotoSettings = {
  size: IDPhotoSize.SIZE_3x4,
  backgroundColor: IDPhotoBackground.WHITE,
  outfit: IDPhotoOutfit.NONE,
  quality: EnhancementQuality.Q_4K,
  skinSmoothing: 60,
  removeBlemishes: true,
  fixLighting: true,
};

const DEFAULT_RESTORE_SETTINGS: RestorationSettings = {
  model: RestorationModel.OPENAI_PRO,
  upscaleFactor: 1,
  scratchReduction: 80,
  denoiseLevel: 50,
  colorRestoration: true,
  faceRestoration: true,
  sharpenArtifacts: true,
  quality: EnhancementQuality.Q_4K
};

const App: React.FC = () => {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [authManagerOpen, setAuthManagerOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<AppTab>(AppTab.ENHANCE);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false); // Mobile: slide-out drawer
  const [enhanceSettings, setEnhanceSettings] = useState<EditorSettings>(DEFAULT_ENHANCE_SETTINGS);
  const [idSettings, setIdSettings] = useState<IDPhotoSettings>(DEFAULT_ID_SETTINGS);
  const [restoreSettings, setRestoreSettings] = useState<RestorationSettings>(DEFAULT_RESTORE_SETTINGS);
  
  const [imgState, setImgState] = useState<ImageState>({
    originalUrl: null,
    processedUrl: null,
    isProcessing: false,
    error: null,
  });
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let mounted = true;
    checkAuthSession().then((user) => {
      if (mounted) {
        setAuthUser(user);
        setAuthChecking(false);
      }
    });

    const handleUnauthorized = () => {
      setAuthManagerOpen(false);
      setAuthUser(null);
    };
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => {
      mounted = false;
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
    };
  }, []);

  const handleLogout = () => {
    clearAuthToken();
    setAuthManagerOpen(false);
    setAuthUser(null);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) processFile(file);
  };

  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setImgState(prev => ({ ...prev, error: 'Vui lòng tải lên file ảnh hợp lệ.' }));
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      setImgState({
        originalUrl: e.target?.result as string,
        processedUrl: null,
        isProcessing: false,
        error: null,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  };

  const handleProcess = async () => {
    if (!imgState.originalUrl) return;
    setImgState(prev => ({ ...prev, isProcessing: true, error: null }));
    try {
      let result;
      if (activeTab === AppTab.ENHANCE) result = await enhanceImageWithGemini(imgState.originalUrl, enhanceSettings);
      else if (activeTab === AppTab.ID_PHOTO) result = await generateIDPhotoWithGemini(imgState.originalUrl, idSettings);
      else if (activeTab === AppTab.RESTORE) result = await restoreImageWithGemini(imgState.originalUrl, restoreSettings);
      
      setImgState(prev => ({ ...prev, processedUrl: result!, isProcessing: false }));
    } catch (err: any) {
      setImgState(prev => ({
        ...prev,
        isProcessing: false,
        error: err.message || "Xử lý ảnh thất bại."
      }));
    }
  };

  const handleDownload = () => {
    if (imgState.processedUrl) {
      const link = document.createElement('a');
      link.href = imgState.processedUrl;
      let prefix = 'Enhanced';
      if (activeTab === AppTab.ID_PHOTO) prefix = 'ID_Photo';
      if (activeTab === AppTab.RESTORE) prefix = 'Restored';
      link.download = `TT_HoChieu_VN_${prefix}_${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const resetImage = () => {
    setImgState({ originalUrl: null, processedUrl: null, isProcessing: false, error: null });
  };

  const getBgColorCss = (bg: IDPhotoBackground) => {
    switch(bg) {
      case IDPhotoBackground.WHITE: return 'bg-white border-[rgba(0,0,0,0.15)]';
      case IDPhotoBackground.BLUE: return 'bg-[#0071e3] border-[#0071e3]';
      case IDPhotoBackground.RED: return 'bg-[#ff3b30] border-[#ff3b30]';
      case IDPhotoBackground.BLACK: return 'bg-[#1d1d1f] border-[#1d1d1f]';
      case IDPhotoBackground.GRAY: return 'bg-[#86868b] border-[#86868b]';
      default: return 'bg-white';
    }
  };

  const getProcessingText = () => {
    switch(activeTab) {
      case AppTab.ID_PHOTO: return 'Đang xóa nền, thay trang phục & định dạng với OpenAI...';
      case AppTab.RESTORE: return `Đang khôi phục với ${restoreSettings.model === RestorationModel.OPENAI_PRO ? 'GPT Image 2.6 Sunburst (Pro)' : 'GPT Image 2.6 Flare (Fast)'}...`;
      default: return enhanceSettings.quality === EnhancementQuality.Q_8K 
        ? 'Đang nâng cấp với GPT Image 2.6 Sunburst (Pro)...' 
        : 'Đang nâng cấp với GPT Image 2.6 Flare (OpenAI)...';
    }
  };

  const getOutfitLabel = (outfit: IDPhotoOutfit) => {
    switch(outfit) {
      case IDPhotoOutfit.NONE: return 'Giữ Nguyên';
      case IDPhotoOutfit.MALE_SUIT_TIE: return 'Vest Nam + Áo sơ mi + Cà vạt';
      case IDPhotoOutfit.MALE_SUIT: return 'Vest Nam (Đen)';
      case IDPhotoOutfit.MALE_SHIRT_TIE: return 'Áo sơ mi Nam + Cà vạt';
      case IDPhotoOutfit.MALE_SHIRT: return 'Áo sơ mi Nam';
      case IDPhotoOutfit.FEMALE_SUIT_SHIRT: return 'Vest Nữ + Áo sơ mi';
      case IDPhotoOutfit.FEMALE_SUIT: return 'Vest Nữ (Đen)';
      case IDPhotoOutfit.FEMALE_SHIRT_TIE: return 'Áo sơ mi Nữ + Cà vạt';
      case IDPhotoOutfit.FEMALE_SHIRT: return 'Áo sơ mi Nữ';
      case IDPhotoOutfit.POLO_WHITE: return 'Polo Trắng';
      case IDPhotoOutfit.POLO_BLACK: return 'Polo Đen';
      case IDPhotoOutfit.TSHIRT_WHITE: return 'Thun Trắng';
      case IDPhotoOutfit.VN_STUDENT: return 'Đồng phục HS';
      default: return outfit;
    }
  };

  const renderSettingsContent = () => (
    <>
      {activeTab === AppTab.ENHANCE && (
        <>
          <h2 className="text-[15px] font-semibold text-[#1d1d1f] mb-5 flex items-center gap-2">
            <ImagePlus className="w-4 h-4 text-[#0071e3]" strokeWidth={1.5} />
            Cài đặt nâng cấp
          </h2>
          <div className="mb-6 space-y-2">
            <label className="block text-[12px] font-medium text-[#6e6e73] uppercase tracking-wider">Chất lượng đầu ra</label>
            <div className="grid grid-cols-1 gap-2">
              {Object.values(EnhancementQuality).map((q) => (
                <button key={q} onClick={() => setEnhanceSettings(s => ({ ...s, quality: q }))}
                  className={`px-4 py-3 rounded-xl text-left text-[14px] font-medium transition-all border ${enhanceSettings.quality === q ? 'bg-[#e8f4fd] border-[#0071e3] text-[#0071e3]' : 'bg-[#f5f5f7] border-transparent text-[#6e6e73] hover:bg-[#ebebed]'}`}>
                  <div className="flex justify-between items-center">
                    <span>{q}</span>
                    {q.includes('8K') && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#0071e3] text-white flex items-center gap-0.5"><Zap className="w-2.5 h-2.5" strokeWidth={1.5} /> PRO</span>}
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className="mb-6">
            <label className="block text-[12px] font-medium text-[#6e6e73] mb-2 uppercase tracking-wider">Chế độ xử lý</label>
            <div className="flex p-1 rounded-xl bg-[#f5f5f7]">
              {Object.values(EnhancementMode).map((m) => (
                <button key={m} onClick={() => setEnhanceSettings(s => ({ ...s, mode: m }))}
                  className={`flex-1 py-2 text-[13px] font-medium rounded-lg transition-all ${enhanceSettings.mode === m ? 'bg-white text-[#1d1d1f] shadow-sm' : 'text-[#6e6e73] hover:text-[#1d1d1f]'}`}>{m}</button>
              ))}
            </div>
          </div>
          <div className="space-y-0 mb-6">
            <Slider label="Chỉnh sửa khuôn mặt" value={enhanceSettings.retouchLevel} onChange={(v) => setEnhanceSettings(s => ({...s, retouchLevel: v}))} />
            <Slider label="Độ sắc nét" value={enhanceSettings.sharpenLevel} max={200} onChange={(v) => setEnhanceSettings(s => ({...s, sharpenLevel: v}))} />
            <Slider label="Upscale AI" value={enhanceSettings.upscaleLevel} onChange={(v) => setEnhanceSettings(s => ({...s, upscaleLevel: v}))} />
          </div>
          <div className="h-px bg-[rgba(0,0,0,0.08)] my-5" />
          <div className="space-y-3">
            <label className="block text-[12px] font-medium text-[#6e6e73] uppercase tracking-wider">Tùy chọn nâng cao</label>
            <label className="flex items-center gap-3 cursor-pointer py-1">
              <input type="checkbox" checked={enhanceSettings.hyperRealism} onChange={(e) => setEnhanceSettings(s => ({...s, hyperRealism: e.target.checked}))} />
              <span className="text-[14px] text-[#1d1d1f]">Hyper-Realism Texture</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer py-1">
              <input type="checkbox" checked={enhanceSettings.colorize} onChange={(e) => setEnhanceSettings(s => ({...s, colorize: e.target.checked}))} />
              <span className="text-[14px] text-[#1d1d1f]">Color Correction</span>
            </label>
          </div>
        </>
      )}
      {activeTab === AppTab.ID_PHOTO && (
        <>
          <h2 className="text-[15px] font-semibold text-[#1d1d1f] mb-5 flex items-center gap-2">
            <User className="w-4 h-4 text-[#0071e3]" strokeWidth={1.5} />
            Cấu hình ảnh thẻ
          </h2>
          <div className="mb-6">
            <label className="block text-[12px] font-medium text-[#6e6e73] mb-2 flex items-center gap-1 uppercase tracking-wider"><Crop className="w-3.5 h-3.5" strokeWidth={1.5} /> Kích thước</label>
            <div className="grid grid-cols-2 gap-2">
              {Object.values(IDPhotoSize).map((size) => (
                <button key={size} onClick={() => setIdSettings(s => ({ ...s, size }))}
                  className={`px-3 py-2.5 text-[13px] font-medium rounded-xl border transition-all ${idSettings.size === size ? 'bg-[#e8f4fd] border-[#0071e3] text-[#0071e3]' : 'bg-[#f5f5f7] border-transparent text-[#6e6e73] hover:bg-[#ebebed]'}`}>{size}</button>
              ))}
            </div>
          </div>
          <div className="mb-6">
            <label className="block text-[12px] font-medium text-[#6e6e73] mb-2 flex items-center gap-1 uppercase tracking-wider"><Palette className="w-3.5 h-3.5" strokeWidth={1.5} /> Màu nền</label>
            <div className="flex gap-3 p-3 rounded-xl bg-[#f5f5f7] justify-around flex-wrap">
              {Object.values(IDPhotoBackground).map((bg) => (
                <button key={bg} onClick={() => setIdSettings(s => ({ ...s, backgroundColor: bg }))}
                  className={`w-10 h-10 sm:w-9 sm:h-9 rounded-full border-2 shadow-sm transition-all hover:scale-110 active:scale-95 min-w-[40px] min-h-[40px] ${getBgColorCss(bg)} ${idSettings.backgroundColor === bg ? 'ring-2 ring-[#0071e3] ring-offset-2 scale-110' : ''}`} title={bg} />
              ))}
            </div>
          </div>
          <div className="mb-6">
            <label className="block text-[12px] font-medium text-[#6e6e73] mb-2 flex items-center gap-1 uppercase tracking-wider"><Shirt className="w-3.5 h-3.5" strokeWidth={1.5} /> Trang phục</label>
            <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1 overscroll-contain">
              {Object.values(IDPhotoOutfit).map((outfit) => (
                <button key={outfit} onClick={() => setIdSettings(s => ({ ...s, outfit }))}
                  className={`px-3 py-2 text-[12px] font-medium rounded-xl border text-left transition-all ${idSettings.outfit === outfit ? 'bg-[#e8f4fd] border-[#0071e3] text-[#0071e3]' : 'bg-[#f5f5f7] border-transparent text-[#6e6e73] hover:bg-[#ebebed]'}`}>{getOutfitLabel(outfit)}</button>
              ))}
            </div>
          </div>
          <div className="h-px bg-[rgba(0,0,0,0.08)] my-5" />
          <div className="space-y-4">
            <label className="block text-[12px] font-medium text-[#6e6e73] uppercase tracking-wider">Làm đẹp da</label>
            <Slider label="Mịn da" value={idSettings.skinSmoothing} onChange={(v) => setIdSettings(s => ({...s, skinSmoothing: v}))} />
            <label className="flex items-center gap-3 cursor-pointer py-1">
              <input type="checkbox" checked={idSettings.removeBlemishes} onChange={(e) => setIdSettings(s => ({...s, removeBlemishes: e.target.checked}))} />
              <div><span className="text-[14px] text-[#1d1d1f]">Xóa mụn / vết xước</span><span className="block text-[11px] text-[#86868b]">Acne & Blemish Removal</span></div>
            </label>
            <label className="flex items-center gap-3 cursor-pointer py-1">
              <input type="checkbox" checked={idSettings.fixLighting} onChange={(e) => setIdSettings(s => ({...s, fixLighting: e.target.checked}))} />
              <span className="text-[14px] text-[#1d1d1f]">Cân bằng ánh sáng</span>
            </label>
          </div>
        </>
      )}
      {activeTab === AppTab.RESTORE && (
        <>
          <h2 className="text-[15px] font-semibold text-[#1d1d1f] mb-5 flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-[#0071e3]" strokeWidth={1.5} />
            Khôi phục ảnh
          </h2>
          <div className="mb-6">
            <label className="block text-[12px] font-medium text-[#6e6e73] mb-2 flex items-center gap-1 uppercase tracking-wider"><Cpu className="w-3.5 h-3.5" strokeWidth={1.5} /> Mô hình AI</label>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setRestoreSettings(s => ({ ...s, model: RestorationModel.OPENAI_FAST }))}
                className={`p-3 rounded-xl border text-left transition-all ${restoreSettings.model === RestorationModel.OPENAI_FAST ? 'bg-[#e8f4fd] border-[#0071e3]' : 'bg-[#f5f5f7] border-transparent hover:bg-[#ebebed]'}`}>
                <div className="font-semibold text-[13px] text-[#1d1d1f]">GPT Image 2.6 Flare</div>
                <div className="text-[11px] text-[#6e6e73]">OpenAI • Nhanh</div>
              </button>
              <button onClick={() => setRestoreSettings(s => ({ ...s, model: RestorationModel.OPENAI_PRO }))}
                className={`p-3 rounded-xl border text-left transition-all ${restoreSettings.model === RestorationModel.OPENAI_PRO ? 'bg-[#e8f4fd] border-[#0071e3]' : 'bg-[#f5f5f7] border-transparent hover:bg-[#ebebed]'}`}>
                <div className="font-semibold text-[13px] text-[#1d1d1f]">GPT Image 2.6 Sunburst</div>
                <div className="text-[11px] text-[#0071e3] font-medium">OpenAI • Chi tiết cao</div>
              </button>
            </div>
          </div>
          <div className="mb-6">
            <label className="block text-[12px] font-medium text-[#6e6e73] mb-2 flex items-center gap-1 uppercase tracking-wider"><Scaling className="w-3.5 h-3.5" strokeWidth={1.5} /> Upscale</label>
            <div className="flex p-1 rounded-xl bg-[#f5f5f7]">
              {[1, 2, 4].map((factor) => (
                <button key={factor} onClick={() => setRestoreSettings(s => ({ ...s, upscaleFactor: factor }))}
                  className={`flex-1 py-2 text-[13px] font-medium rounded-lg transition-all ${restoreSettings.upscaleFactor === factor ? 'bg-white text-[#1d1d1f] shadow-sm' : 'text-[#6e6e73] hover:text-[#1d1d1f]'}`}>
                  {factor === 1 ? 'Tắt (1x)' : `${factor}x`}
                </button>
              ))}
            </div>
          </div>
          <div className="h-px bg-[rgba(0,0,0,0.08)] my-5" />
          <div className="space-y-0 mb-6">
            <label className="block text-[12px] font-medium text-[#6e6e73] mb-2 flex items-center gap-1 uppercase tracking-wider"><Eraser className="w-3.5 h-3.5" strokeWidth={1.5} /> Xử lý vết xước & nhiễu</label>
            <Slider label="Xóa vết xước" value={restoreSettings.scratchReduction} onChange={(v) => setRestoreSettings(s => ({...s, scratchReduction: v}))} />
            <Slider label="Khử nhiễu" value={restoreSettings.denoiseLevel} onChange={(v) => setRestoreSettings(s => ({...s, denoiseLevel: v}))} />
          </div>
          <div className="space-y-3">
            <label className="block text-[12px] font-medium text-[#6e6e73] uppercase tracking-wider">Phục chế</label>
            <label className="flex items-start gap-3 cursor-pointer py-1">
              <input type="checkbox" checked={restoreSettings.colorRestoration} onChange={(e) => setRestoreSettings(s => ({...s, colorRestoration: e.target.checked}))} className="mt-1" />
              <div><span className="text-[14px] text-[#1d1d1f]">Tái tạo màu sắc</span><span className="block text-[11px] text-[#86868b]">Tô màu ảnh đen trắng</span></div>
            </label>
            <label className="flex items-start gap-3 cursor-pointer py-1">
              <input type="checkbox" checked={restoreSettings.faceRestoration} onChange={(e) => setRestoreSettings(s => ({...s, faceRestoration: e.target.checked}))} className="mt-1" />
              <div><span className="text-[14px] text-[#1d1d1f]">Khôi phục khuôn mặt</span><span className="block text-[11px] text-[#86868b]">Giữ nguyên nét gốc</span></div>
            </label>
            <label className="flex items-center gap-3 cursor-pointer py-1">
              <input type="checkbox" checked={restoreSettings.sharpenArtifacts} onChange={(e) => setRestoreSettings(s => ({...s, sharpenArtifacts: e.target.checked}))} />
              <span className="text-[14px] text-[#1d1d1f]">Làm nét & khử mờ</span>
            </label>
          </div>
        </>
      )}
    </>
  );

  if (authChecking) {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-[#f5f5f7] flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-[rgba(0,0,0,0.1)] border-t-[#0071e3] rounded-full animate-spin" />
      </div>
    );
  }

  if (!authUser) {
    return <AuthScreen onSuccess={(user) => setAuthUser(user)} />;
  }

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#f5f5f7] px-3 py-4 sm:px-4 sm:py-5 md:px-6 md:py-6 lg:px-8 lg:py-8 font-sans text-[#1d1d1f] antialiased">
      {/* Header - Logo drTo + Trung Tâm Hộ Chiếu Việt Nam cùng 1 hàng */}
      <header className="max-w-6xl mx-auto mb-4 sm:mb-6">
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          {/* Logo drTo - bao riêng */}
          <div className="inline-flex items-center px-3 py-2 sm:px-4 sm:py-2.5 rounded-full bg-white/90 backdrop-blur-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] border border-[rgba(0,0,0,0.06)]">
            <img src={logoImg} alt="drTo" className="h-6 w-auto sm:h-7 object-contain select-none" />
          </div>
          {/* Trung Tâm Hộ Chiếu Việt Nam */}
          <div className="inline-flex items-center gap-2.5 px-3 py-2 sm:px-4 sm:py-2.5 rounded-full bg-white/90 backdrop-blur-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] border border-[rgba(0,0,0,0.06)]">
            <h1 className="text-base sm:text-xl md:text-2xl font-semibold text-[#1d1d1f] tracking-tight">
              <span className="hidden sm:inline">Trung Tâm Hộ Chiếu Việt Nam</span>
              <span className="sm:hidden">TT Hộ Chiếu VN</span>
            </h1>
          <span className="text-[11px] sm:text-[12px] font-medium text-[#0071e3] px-2 py-0.5 rounded-full bg-[#e8f4fd] flex items-center gap-1 flex-shrink-0">AI</span>
        </div>
          {/* Nút Quản lý 2FA (chỉ hiện cho Quản trị gốc & Quản lý/Sếp) */}
          {canManageAuthenticators(authUser) && (
            <button
              onClick={() => setAuthManagerOpen(true)}
              title="Tạo & quản lý mã Google Authenticator cho Sếp và Nhân viên"
              className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-full bg-white/90 hover:bg-[#e8f4fd] text-[#0071e3] shadow-[0_2px_12px_rgba(0,0,0,0.06)] border border-[rgba(0,0,0,0.06)] text-[12px] font-semibold transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Quản lý mã Auth</span>
            </button>
          )}
          {/* Nút Đăng xuất */}
          <button
            onClick={handleLogout}
            title={`Đang dùng mã: ${authUser.authName} (${authUser.email}) — Bấm để đăng xuất`}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-full bg-white/90 hover:bg-[#fff5f5] text-[#6e6e73] hover:text-[#ff3b30] shadow-[0_2px_12px_rgba(0,0,0,0.06)] border border-[rgba(0,0,0,0.06)] text-[12px] font-medium transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">
              Đăng xuất{authUser.authName ? ` (${authUser.authName})` : ''}
            </span>
          </button>
        </div>
        <p className="text-[12px] sm:text-[13px] text-[#6e6e73] flex items-center justify-center gap-2 flex-wrap justify-center mt-2">
          v2.0 Pro
          <Circle className="w-1 h-1 fill-[#86868b] text-[#86868b] flex-shrink-0" />
          <span className="flex items-center gap-1 text-[#0071e3]"><Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5" strokeWidth={1.5} /> OpenAI • GPT Image 2.6</span>
        </p>
      </header>

      {/* Tab Navigation - Full width on mobile, centered on desktop */}
      <div className="max-w-3xl mx-auto mb-4 sm:mb-6 w-full">
        <div className="flex p-1 rounded-xl sm:rounded-[12px] bg-white/80 backdrop-blur-sm shadow-[0_1px_3px_rgba(0,0,0,0.06)] border border-[rgba(0,0,0,0.06)]">
          {[
            { tab: AppTab.ENHANCE, icon: ImagePlus, label: 'Nâng Cấp', labelFull: 'Nâng Cấp Ảnh' },
            { tab: AppTab.ID_PHOTO, icon: User, label: 'Ảnh Thẻ', labelFull: 'Ảnh Thẻ' },
            { tab: AppTab.RESTORE, icon: RotateCcw, label: 'Khôi Phục', labelFull: 'Khôi Phục' }
          ].map(({ tab, icon: Icon, label, labelFull }) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-5 py-3 sm:py-2.5 rounded-lg sm:rounded-[10px] text-[13px] sm:text-[14px] font-medium transition-all duration-200 ${
                activeTab === tab
                  ? 'bg-white text-[#1d1d1f] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                  : 'text-[#6e6e73] active:bg-white/50'
              }`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
              <span className="hidden sm:inline">{labelFull}</span>
              <span className="sm:hidden">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Mobile: Floating Settings Button - mở drawer */}
        <button
          onClick={() => setSettingsDrawerOpen(true)}
          className="lg:hidden fixed right-4 z-40 w-14 h-14 rounded-full bg-[#0071e3] text-white shadow-[0_4px_20px_rgba(0,113,227,0.4)] flex items-center justify-center active:scale-95 transition-transform"
          style={{ top: '50%', transform: 'translateY(-50%)' }}
          aria-label="Mở cài đặt"
        >
          <Settings2 className="w-6 h-6" strokeWidth={1.5} />
        </button>

        {/* Mobile: Settings Drawer Overlay */}
        {settingsDrawerOpen && (
          <>
            <div 
              className="lg:hidden fixed inset-0 bg-black/40 z-50 transition-opacity"
              onClick={() => setSettingsDrawerOpen(false)}
              aria-hidden="true"
            />
            <div 
              className="lg:hidden fixed top-0 right-0 bottom-0 w-[min(340px,85vw)] max-w-full bg-white z-50 shadow-[-4px_0_24px_rgba(0,0,0,0.12)] flex flex-col animate-slide-in-right"
              style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-[rgba(0,0,0,0.08)] flex-shrink-0">
                <h2 className="text-[17px] font-semibold text-[#1d1d1f] flex items-center gap-2">
                  <Settings2 className="w-5 h-5 text-[#0071e3]" strokeWidth={1.5} />
                  Cài đặt
                </h2>
                <button 
                  onClick={() => setSettingsDrawerOpen(false)}
                  className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-[#f5f5f7] active:bg-[#ebebed] text-[#6e6e73]"
                >
                  <X className="w-5 h-5" strokeWidth={1.5} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 overscroll-contain">
                {/* Settings content - same as sidebar, injected below */}
                {renderSettingsContent()}
              </div>
            </div>
          </>
        )}

      <main className="max-w-6xl mx-auto flex flex-col lg:grid lg:grid-cols-12 gap-4 sm:gap-5 lg:gap-6">
        
        {/* Controls - Desktop sidebar only. Hidden on mobile (replaced by drawer) */}
        <div className="hidden lg:block lg:col-span-4 order-2 lg:order-1">
          <div className="bg-white rounded-2xl shadow-[0_4px_24px_rgba(0,0,0,0.06)] border border-[rgba(0,0,0,0.06)] overflow-hidden">
            <div className="p-6">
            {renderSettingsContent()}
            </div>
          </div>
        </div>

        {/* Workspace - First on mobile, right on desktop */}
        <div className="lg:col-span-8 order-1 lg:order-2 space-y-4 sm:space-y-5">
          
          <div 
            className="bg-white rounded-2xl shadow-[0_4px_24px_rgba(0,0,0,0.06)] border border-[rgba(0,0,0,0.06)] min-h-[380px] sm:min-h-[450px] md:min-h-[520px] lg:min-h-[600px] flex flex-col overflow-hidden relative"
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          >
            <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-[rgba(0,0,0,0.08)] flex justify-between items-center bg-[#fafafa]">
              <div className="flex items-center gap-3">
                <span className="text-[12px] font-medium text-[#6e6e73] uppercase tracking-wider">Workspace</span>
                {activeTab === AppTab.ID_PHOTO && imgState.originalUrl && (
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#e8f4fd] text-[#0071e3]">ẢNH THẺ</span>
                )}
                {activeTab === AppTab.RESTORE && imgState.originalUrl && (
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#fef3e2] text-[#d97706] flex items-center gap-1"><RotateCcw className="w-3 h-3" strokeWidth={1.5} /> KHÔI PHỤC</span>
                )}
              </div>
              {imgState.originalUrl && (
                <button onClick={resetImage} className="p-2.5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center text-[#ff3b30] hover:bg-[#fff5f5] active:bg-[#ffebeb] rounded-lg transition-colors gap-1 text-[13px] font-medium">
                  <Trash2 className="w-4 h-4" strokeWidth={1.5} /> Xóa
                </button>
              )}
            </div>

            <div className={`flex-1 flex flex-col items-center justify-center p-4 sm:p-6 bg-[#f5f5f7] min-h-0 ${imgState.processedUrl && !imgState.isProcessing ? 'overflow-y-auto' : 'overflow-hidden'}`}>
              {!imgState.originalUrl ? (
                <div 
                  className="text-center p-8 sm:p-12 border-2 border-dashed border-[rgba(0,0,0,0.12)] rounded-2xl hover:border-[#0071e3] hover:bg-[#e8f4fd]/30 active:bg-[#e8f4fd]/50 transition-all cursor-pointer group max-w-lg w-full min-h-[280px] sm:min-h-[320px] flex flex-col items-center justify-center"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-[0_4px_12px_rgba(0,0,0,0.06)] group-hover:scale-105 transition-transform">
                    <Upload className="w-8 h-8 text-[#0071e3]" strokeWidth={1.5} />
                  </div>
                  <h3 className="text-[17px] font-semibold text-[#1d1d1f] mb-1">Thả ảnh vào đây</h3>
                  <p className="text-[14px] text-[#6e6e73] mb-4">hoặc nhấn để chọn file</p>
                  <p className="text-[12px] text-[#86868b]">JPG, PNG, WEBP — Tối đa 10MB</p>
                  <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
                </div>
              ) : (
                <div className="w-full h-full flex items-center justify-center relative">
                  {imgState.isProcessing && (
                    <div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-50 flex flex-col items-center justify-center rounded-2xl">
                      <div className="w-12 h-12 border-4 border-[rgba(0,0,0,0.1)] border-t-[#0071e3] rounded-full animate-spin mb-4" />
                      <p className="text-[15px] font-semibold text-[#1d1d1f]">Đang xử lý...</p>
                      <p className="text-[13px] text-[#6e6e73] mt-1">{getProcessingText()}</p>
                    </div>
                  )}

                  {imgState.processedUrl && !imgState.isProcessing ? (
                    <div className="w-full flex-1 min-h-0 flex flex-col">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full flex-1 min-h-[320px] sm:min-h-[400px] p-2">
                        <div className="flex flex-col min-h-[200px] sm:min-h-[280px] rounded-xl bg-white shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[rgba(0,0,0,0.06)] p-3 relative overflow-hidden">
                          <span className="absolute top-3 left-3 text-[10px] font-semibold px-2 py-1 rounded-lg bg-[#f5f5f7] text-[#6e6e73] z-10">TRƯỚC</span>
                          <img src={imgState.originalUrl} className="w-full flex-1 min-h-[180px] object-contain rounded-lg" alt="Original" />
                        </div>
                        <div className="flex flex-col min-h-[200px] sm:min-h-[280px] rounded-xl bg-white shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[#e8f4fd] p-3 relative overflow-hidden">
                          <span className="absolute top-3 left-3 sm:left-auto sm:right-3 text-[10px] font-semibold px-2 py-1 rounded-lg bg-[#0071e3] text-white z-10">SAU</span>
                          <img src={imgState.processedUrl} className="w-full flex-1 min-h-[180px] object-contain rounded-lg" alt="Enhanced" />
                          <div className="absolute bottom-4 right-4 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#34c759] text-white flex items-center gap-1 shadow-sm">
                            <Sparkles className="w-3 h-3" strokeWidth={1.5} /> Sẵn sàng
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="relative max-h-[350px] sm:max-h-[450px] md:max-h-[500px] w-full flex justify-center">
                      <img src={imgState.originalUrl} alt="Original" className="max-h-[350px] sm:max-h-[450px] md:max-h-[500px] max-w-full object-contain rounded-xl shadow-[0_8px_30px_rgba(0,0,0,0.08)]" />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 sm:p-5 border-t border-[rgba(0,0,0,0.08)] bg-white">
              {imgState.error && (
                <div className="mb-4 p-3 bg-[#fff5f5] text-[#ff3b30] rounded-xl flex items-center gap-2 text-[13px] border border-[#ffcccc]">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                  {imgState.error}
                </div>
              )}
              
              <div className="flex flex-col md:flex-row gap-3 justify-end">
                {imgState.processedUrl ? (
                  <>
                    <button onClick={() => setImgState(prev => ({...prev, processedUrl: null}))} className="min-h-[44px] px-5 py-3 rounded-xl border border-[rgba(0,0,0,0.12)] font-semibold text-[14px] text-[#1d1d1f] hover:bg-[#f5f5f7] active:bg-[#ebebed] transition-colors flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4" strokeWidth={1.5} /> Thử lại
                    </button>
                    <button onClick={handleDownload} className="min-h-[44px] px-5 py-3 rounded-xl bg-[#34c759] text-white font-semibold text-[14px] shadow-[0_2px_8px_rgba(52,199,89,0.3)] hover:bg-[#30b350] active:bg-[#2dab4a] transition-all flex items-center justify-center gap-2">
                      <Download className="w-4 h-4" strokeWidth={1.5} /> Tải xuống
                    </button>
                  </>
                ) : (
                  <button 
                    onClick={handleProcess}
                    disabled={!imgState.originalUrl || imgState.isProcessing}
                    className={`w-full md:w-auto min-h-[48px] sm:min-h-[44px] px-8 py-3 rounded-xl font-semibold text-[15px] flex items-center justify-center gap-2 transition-all ${
                      !imgState.originalUrl || imgState.isProcessing
                        ? 'bg-[#e5e5ea] text-[#86868b] cursor-not-allowed'
                        : 'bg-[#0071e3] text-white hover:bg-[#0077ed] shadow-[0_4px_12px_rgba(0,113,227,0.3)]'
                    }`}
                  >
                    {imgState.isProcessing ? 'Đang xử lý...' : (
                      <>
                        {activeTab === AppTab.ID_PHOTO ? <User className="w-5 h-5" strokeWidth={1.5} /> : activeTab === AppTab.RESTORE ? <RotateCcw className="w-5 h-5" strokeWidth={1.5} /> : <ImagePlus className="w-5 h-5" strokeWidth={1.5} />}
                        {activeTab === AppTab.ID_PHOTO ? 'Tạo Ảnh Thẻ' : activeTab === AppTab.RESTORE ? 'Khôi Phục' : 'Nâng Cấp Ảnh'}
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Quick Tips - Hidden on very small mobile */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {activeTab === AppTab.ENHANCE && [
              { icon: ImageIcon, title: "Smart Upscaling", desc: "Phóng to đến 800% không giảm chất lượng" },
              { icon: User, title: "Face Recovery", desc: "Khôi phục khuôn mặt mờ bằng AI" },
              { icon: Sun, title: "Auto Color", desc: "Cân bằng ánh sáng, chỉnh tone màu" }
            ].map((tip, i) => (
              <div key={i} className="bg-white p-4 rounded-xl shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[rgba(0,0,0,0.06)]">
                <div className="flex items-center gap-2 mb-1">
                  <tip.icon className="w-4 h-4 text-[#6e6e73] flex-shrink-0" strokeWidth={1.5} />
                  <h4 className="font-semibold text-[14px] text-[#1d1d1f]">{tip.title}</h4>
                </div>
                <p className="text-[12px] text-[#6e6e73] pl-6">{tip.desc}</p>
              </div>
            ))}
            {activeTab === AppTab.ID_PHOTO && [
              { icon: Layers, title: "Nền Tự Động", desc: "Xóa phông, thêm nền màu đồng nhất" },
              { icon: Shirt, title: "Smart Outfit", desc: "Đổi trang phục sang vest, sơ mi" },
              { icon: BadgeCheck, title: "Chuẩn Quốc Tế", desc: "Kích thước ảnh thẻ, hộ chiếu" }
            ].map((tip, i) => (
              <div key={i} className="bg-white p-4 rounded-xl shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[rgba(0,0,0,0.06)]">
                <div className="flex items-center gap-2 mb-1">
                  <tip.icon className="w-4 h-4 text-[#6e6e73] flex-shrink-0" strokeWidth={1.5} />
                  <h4 className="font-semibold text-[14px] text-[#1d1d1f]">{tip.title}</h4>
                </div>
                <p className="text-[12px] text-[#6e6e73] pl-6">{tip.desc}</p>
              </div>
            ))}
            {activeTab === AppTab.RESTORE && [
              { icon: Sparkles, title: "GPT Image 2.6", desc: "Sử dụng mô hình xử lý ảnh thế hệ mới của OpenAI" },
              { icon: Palette, title: "Smart Colorize", desc: "Tô màu ảnh đen trắng sống động" },
              { icon: RotateCcw, title: "Authentic Restore", desc: "Giữ nguyên đặc trưng khuôn mặt" }
            ].map((tip, i) => (
              <div key={i} className="bg-white p-4 rounded-xl shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[rgba(0,0,0,0.06)]">
                <div className="flex items-center gap-2 mb-1">
                  <tip.icon className="w-4 h-4 text-[#6e6e73] flex-shrink-0" strokeWidth={1.5} />
                  <h4 className="font-semibold text-[14px] text-[#1d1d1f]">{tip.title}</h4>
                </div>
                <p className="text-[12px] text-[#6e6e73] pl-6">{tip.desc}</p>
              </div>
            ))}
          </div>
          
        </div>
      </main>

      {canManageAuthenticators(authUser) && (
        <AuthManagerModal
          isOpen={authManagerOpen}
          onClose={() => setAuthManagerOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
