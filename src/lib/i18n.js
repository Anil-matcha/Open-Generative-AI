const LANG_KEY = 'og_lang';

/** Normalize legacy `zh` and browser locales to BCP-47 zh-CN; Korean browser locales map to `ko`. */
export function normalizeLang(raw) {
    if (!raw) return 'en';
    const lower = String(raw).toLowerCase();
    if (lower === 'zh' || lower.startsWith('zh-') || lower.startsWith('zh_')) return 'zh-CN';
    if (lower === 'ko' || lower.startsWith('ko-') || lower.startsWith('ko_')) return 'ko';
    return lower === 'zh-cn' ? 'zh-CN' : 'en';
}

/** Languages offered by the header language selector, in display order. */
export const SUPPORTED_LANGS = [
    { code: 'en', label: 'English' },
    { code: 'zh-CN', label: '中文' },
    { code: 'ko', label: '한국어' },
];

/** Detect browser locale on first visit; migrates stored `zh` → `zh-CN`. */
export function initLocale() {
    if (typeof localStorage === 'undefined') return 'en';
    const stored = localStorage.getItem(LANG_KEY);
    if (stored) {
        const normalized = normalizeLang(stored);
        if (normalized !== stored) localStorage.setItem(LANG_KEY, normalized);
        return normalized;
    }
    const detected = typeof navigator !== 'undefined' ? navigator.language : 'en';
    const lang = normalizeLang(detected);
    localStorage.setItem(LANG_KEY, lang);
    return lang;
}

export function getLang() {
    if (typeof localStorage === 'undefined') return 'en';
    const stored = localStorage.getItem(LANG_KEY);
    if (!stored) return initLocale();
    const normalized = normalizeLang(stored);
    if (normalized !== stored) localStorage.setItem(LANG_KEY, normalized);
    return normalized;
}

export function setLang(lang, { reload = true } = {}) {
    const normalized = normalizeLang(lang);
    localStorage.setItem(LANG_KEY, normalized);
    if (reload && typeof location !== 'undefined') {
        location.reload();
    } else if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('og_lang_change', { detail: normalized }));
    }
}

function dictFor(lang) {
    const key = normalizeLang(lang);
    if (key === 'zh-CN') return translations['zh-CN'] || translations.zh;
    if (key === 'ko') return translations.ko;
    return translations.en;
}

const translations = {
    en: {
        // Navigation
        'nav.image': 'Image',
        'nav.video': 'Video',
        'nav.lipsync': 'Lip Sync',
        'nav.cinema': 'Cinema Studio',
        'nav.workflows': 'Workflows',
        'nav.agents': 'Agents',
        'nav.mcpcli': 'MCP & CLI',
        'nav.settings': 'Settings',

        // Sidebar
        'sidebar.canvas': 'Canvas',
        'sidebar.video': 'Video',
        'sidebar.library': 'Library',
        'sidebar.settings': 'Settings',

        // Common
        'common.generate': 'Generate ✨',
        'common.generating': 'Generating...',
        'common.download': '↓ Download',
        'common.cancel': 'Cancel',
        'common.close': 'Close',
        'common.save': 'Save',
        'common.history': 'History',
        'common.advanced': 'Advanced',
        'common.less': 'Less',
        'common.tools': 'Tools',
        'common.copy': 'Copy',
        'common.copied': 'Copied!',
        'common.searchModels': 'Search models...',
        'common.retry': 'Retry',
        'common.loading': 'Loading...',
        'common.noResults': 'No local models match',
        'common.regenerate': '↻ Regenerate',
        'common.newItem': '+ New',
        'common.useInGenerator': 'Use in Generator',
        'common.randomize': 'Randomize',

        // Settings Modal
        'settings.title': 'Settings',
        'settings.apiKey': 'API Key',
        'settings.localModels': 'Local Models',
        'settings.muapiKeyLabel': 'Muapi API Key',
        'settings.keyPlaceholder': 'Enter your Muapi API key...',
        'settings.keyNote': 'Your API key is stored locally and never sent anywhere except api.muapi.ai.',
        'settings.invalidKey': 'Please enter a valid API key.',

        // Auth Modal
        'auth.title': 'Muapi API Key Required',
        'auth.subtitle': 'Create a Muapi access key, then paste the key value here to start creating high-aesthetic images.',
        'auth.keyLabel': 'Muapi Access Key',
        'auth.keyPlaceholder': 'Paste your access key value...',
        'auth.keyNote': 'Do not enter the key name or label; paste the generated key value from Muapi.',
        'auth.initBtn': 'Initialize Studio',
        'auth.createKey': 'Create or copy a Muapi access key →',

        // Image Studio
        'image.title': 'Image Studio',
        'image.subtitle': 'Transform images with AI — upscale, stylize, animate and more',
        'image.placeholder': 'Describe the image you want to create',
        'image.placeholderTransform': 'Describe how to transform this image (optional)',
        'image.multiImageNote': 'images selected — describe the transformation (optional)',
        'image.generateTooltip': 'Generate AI image from prompt',
        'image.modelTooltip': 'Select AI generation model',
        'image.arTooltip': 'Change aspect ratio',
        'image.qualityTooltip': 'Set output quality',
        'image.advancedTooltip': 'Show advanced options',
        'image.toolsTooltip': 'Quick starters & prompt enhancer',
        'image.local': '⚡ Local',
        'image.api': '☁ API',
        'image.generatingLocally': 'Generating locally...',
        'image.quickTools': 'Quick Tools',
        'image.quickStarters': 'Quick Starters',
        'image.promptEnhancer': 'Prompt Enhancer',
        'image.basePromptPlaceholder': 'Enter base prompt...',
        'image.enhancementTags': 'Enhancement Tags',
        'image.enhancedPrompt': 'Enhanced Prompt',
        'image.enhancedPlaceholder': 'Your enhanced prompt will appear here...',
        'image.advancedOptions': 'Advanced Options',
        'image.stylePreset': 'Style Preset',
        'image.negPromptLabel': 'Negative Prompt',
        'image.negPromptPlaceholder': 'What to exclude from the image (e.g., blurry, distorted, watermark)',
        'image.guidanceScale': 'Guidance Scale',
        'image.steps': 'Steps',
        'image.seed': 'Seed',
        'image.seedPlaceholder': '-1 for random',
        'image.batchCount': 'Batch Count',
        'image.width': 'Width',
        'image.height': 'Height',
        'image.widthPlaceholder': 'Auto',
        'image.heightPlaceholder': 'Auto',
        'image.refStrength': 'Reference Strength',
        'image.refStrengthNote': 'How much to preserve the reference image characteristics',
        'image.lora': 'LoRA Model (Optional)',
        'image.loraPlaceholder': 'e.g., civitai:1642876@1864626',
        'image.loraWeight': 'LoRA Weight:',
        'image.loraNote': 'Enter a LoRA model ID from Civitai (format: civitai:id@version)',

        // Video Studio
        'video.title': 'Video Studio',
        'video.subtitle': 'Animate images into stunning AI videos with motion effects',
        'video.placeholder': 'Describe the video you want to create',
        'video.generateTooltip': 'Generate AI video',
        'video.history': 'History',
        'video.regenerate': '↻ Regenerate',
        'video.download': '↓ Download',
        'video.extend': '↗ Extend',
        'video.new': '+ New',
        'video.videoTools': 'Video Tools',
        'video.localModels': 'Local models (Wan2GP)',
        'video.localStarting': 'Starting Wan2GP...',
        'video.localDownloading': (size) => `Downloading model weights... ${size}`,
        'video.localLoading': 'Loading model...',
        'video.localEncoding': 'Encoding prompt...',
        'video.localStep': (step, total) => `Denoising step ${step}/${total}`,
        'video.localDecoding': 'Decoding video...',
        'video.localSaving': 'Saving video...',
        'video.localCancelled': 'Cancelled',
        'video.localFailed': 'Failed — see details below',

        // Lip Sync Studio
        'lipsync.title': 'Lip Sync',
        'lipsync.subtitle': 'Animate portraits or sync lips to audio with AI',
        'lipsync.input': 'Input:',
        'lipsync.portraitImage': '🖼 Portrait Image',
        'lipsync.video': '🎬 Video',
        'lipsync.noImage': 'No image',
        'lipsync.noVideo': 'No video',
        'lipsync.noAudio': 'No audio',
        'lipsync.imageReady': '✓ Image ready',
        'lipsync.videoReady': '✓ Video ready',
        'lipsync.promptPlaceholder': 'Optional: describe the talking style or motion...',
        'lipsync.regenerate': '↻ Regenerate',
        'lipsync.download': '↓ Download',
        'lipsync.new': '+ New',
        'lipsync.history': 'History',
        'lipsync.noAudioAlert': 'Please upload an audio file first.',
        'lipsync.noImageAlert': 'Please upload a portrait image first.',
        'lipsync.noVideoAlert': 'Please upload a source video first.',

        // Cinema Studio
        'cinema.tagline': 'Cinema Studio 2.0',
        'cinema.headline': 'What would you shoot<br>with infinite budget?',
        'cinema.placeholder': 'Describe your scene - use @ to add characters & props',
        'cinema.builderTooltip': 'Quick camera builder',
        'cinema.cameraSettings': 'Open camera settings',
        'cinema.generateBtn': 'GENERATE ✨',
        'cinema.shooting': 'SHOOTING...',
        'cinema.history': 'History',
        'cinema.load': 'Load',
        'cinema.regenerate': '↻ Regenerate',
        'cinema.download': '↓ Download',
        'cinema.newShot': '+ New Shot',
        'cinema.cameraBuilder': 'Camera Builder',
        'cinema.camera': 'Camera',
        'cinema.lens': 'Lens',
        'cinema.focal': 'Focal',
        'cinema.aperture': 'Aperture',
        'cinema.preview': 'Preview',
        'cinema.useSetup': 'Use This Setup',
        'cinema.selectSettings': 'Select camera settings to see preview...',
        'cinema.generationFailed': 'Generation Failed: ',

        // Agent Studio
        'agents.title': 'Agent Studio',
        'agents.webOnly': 'Available in the web app at open-generative-ai.com',

        // Workflow Studio
        'workflows.title': 'Workflow Studio',
        'workflows.webOnly': 'Available in the web app at open-generative-ai.com',

        // Local Model Manager
        'localModels.title': 'Local Models',
        'localModels.webOnly': 'Local model inference is only available in the desktop app (Electron build). Use npm run electron:build to build.',
        'localModels.inferenceEngine': 'Inference Engine',
        'localModels.checking': 'Checking...',
        'localModels.installed': 'Installed and ready',
        'localModels.notInstalled': 'Not installed — required for local generation',
        'localModels.installEngine': 'Install Engine',
        'localModels.cannotStart': 'The installed engine cannot start',
        'localModels.repairEngine': 'Repair Engine',
        'localModels.downloading': 'Downloading...',
        'localModels.extracting': 'Extracting...',
        'localModels.storedIn': 'Stored in',
        'localModels.storedDefault': 'Stored in your app data folder',
        'localModels.checkingStorage': 'Checking storage...',
        'localModels.loading': 'Loading...',
        'localModels.featured': '⚡ Featured',
        'localModels.download': 'Download',
        'localModels.requiredComponents': 'Required components',
        'localModels.ready': 'Ready',
        'localModels.available': 'Available',
        'localModels.offline': 'Unavailable',
        'localModels.starting': 'Starting...',
        'localModels.complete': 'Complete!',
        'localModels.preparing': 'Preparing...',
        'localModels.get': 'Get',
        'localModels.notConfigured': 'Not configured',
        'localModels.notConfiguredNote': 'Not configured (Wan2GP models will appear offline)',
        'localModels.wan2gpTitle': 'Wan2GP — local video models (optional)',
        'localModels.wan2gpHelp': 'Install <a href="https://github.com/deepbeepmeep/Wan2GP" target="_blank" class="text-primary hover:underline">Wan2GP</a> on a machine with an NVIDIA/AMD GPU. With its folder set, the app runs Wan2GP itself — weights download on first use of each model.',
        'localModels.wan2gpFolder': 'Wan2GP folder on this computer',
        'localModels.browse': 'Browse',
        'localModels.pythonPath': 'Python (default: <folder>/venv/bin/python)',
        'localModels.pythonDefault': (path) => `Python (default: ${path})`,
        'localModels.wan2gpRemote': 'Or: remote Wan2GP MCP server',
        'localModels.wan2gpRemoteHelp': 'On the GPU machine: python wgp.py --mcp --mcp-api-version 1 --mcp-transport streamable-http --mcp-host 0.0.0.0 --mcp-port 7866. The web UI port (7860) is not an API. A folder takes precedence over a URL.',
        'localModels.check': 'Check',
        'localModels.save': 'Save',
        'localModels.modeLocal': 'Local folder',
        'localModels.modeRemote': 'Remote server',
        'localModels.wan2gpEnterFirst': 'Set the Wan2GP folder or a server URL first',
        'localModels.probing': 'Probing...',
        'localModels.errorLoading': 'Error loading models: ',
        'localModels.deleteConfirm': (name) => `Delete "${name}"? You'll need to re-download it to use it again.`,

        // Web shell
        'web.settingsTitle': 'Settings — API key, local models, preferences',
        'web.switchToEn': 'Switch to English',
        'web.switchToZh': '切换为中文',
        'web.language': 'Language',

        // MCP & CLI page
        'mcp.tagline': 'For developers & AI agents',
        'mcp.title': 'MCP & CLI',
        'mcp.subtitle': 'Use Open Generative AI from your terminal, your IDE, or any MCP-compatible assistant. Generate cinematic images, videos, and audio across 100+ models — without leaving your workflow.',
        'mcp.quickStart': 'Quick start',
    },
    zh: {
        // Navigation
        'nav.image': '图像',
        'nav.video': '视频',
        'nav.lipsync': '唇语同步',
        'nav.cinema': '电影工作室',
        'nav.workflows': '工作流',
        'nav.agents': '智能体',
        'nav.mcpcli': 'MCP & CLI',
        'nav.settings': '设置',

        // Sidebar
        'sidebar.canvas': '画布',
        'sidebar.video': '视频',
        'sidebar.library': '素材库',
        'sidebar.settings': '设置',

        // Common
        'common.generate': '生成 ✨',
        'common.generating': '生成中...',
        'common.download': '↓ 下载',
        'common.cancel': '取消',
        'common.close': '关闭',
        'common.save': '保存',
        'common.history': '历史记录',
        'common.advanced': '高级',
        'common.less': '收起',
        'common.tools': '工具',
        'common.copy': '复制',
        'common.copied': '已复制！',
        'common.searchModels': '搜索模型...',
        'common.retry': '重试',
        'common.loading': '加载中...',
        'common.noResults': '未找到本地模型',
        'common.regenerate': '↻ 重新生成',
        'common.newItem': '+ 新建',
        'common.useInGenerator': '用于生成器',
        'common.randomize': '随机',

        // Settings Modal
        'settings.title': '设置',
        'settings.apiKey': 'API 密钥',
        'settings.localModels': '本地模型',
        'settings.muapiKeyLabel': 'Muapi API 密钥',
        'settings.keyPlaceholder': '输入您的 Muapi API 密钥...',
        'settings.keyNote': '您的 API 密钥仅存储在本地，除 api.muapi.ai 外不会发送到任何地方。',
        'settings.invalidKey': '请输入有效的 API 密钥。',

        // Auth Modal
        'auth.title': '需要 Muapi API 密钥',
        'auth.subtitle': '创建一个 Muapi 访问密钥，然后将密钥值粘贴到这里开始创建高质量图像。',
        'auth.keyLabel': 'Muapi 访问密钥',
        'auth.keyPlaceholder': '粘贴您的访问密钥值...',
        'auth.keyNote': '请不要输入密钥名称或标签；粘贴从 Muapi 生成的密钥值。',
        'auth.initBtn': '初始化工作室',
        'auth.createKey': '创建或复制 Muapi 访问密钥 →',

        // Image Studio
        'image.title': '图像工作室',
        'image.subtitle': '用 AI 转换图像 — 超分辨率、风格化、动画等更多功能',
        'image.placeholder': '描述您想创建的图像',
        'image.multiImageNote': '张图片已选择 — 描述如何变换（可选）',
        'image.placeholderTransform': '描述您想如何转换此图像（可选）',
        'image.generateTooltip': '根据提示词生成 AI 图像',
        'image.modelTooltip': '选择 AI 生成模型',
        'image.arTooltip': '更改宽高比',
        'image.qualityTooltip': '设置输出质量',
        'image.advancedTooltip': '显示高级选项',
        'image.toolsTooltip': '快速启动器与提示词增强器',
        'image.local': '⚡ 本地',
        'image.api': '☁ API',
        'image.generatingLocally': '本地生成中...',
        'image.quickTools': '快速工具',
        'image.quickStarters': '快速启动',
        'image.promptEnhancer': '提示词增强器',
        'image.basePromptPlaceholder': '输入基础提示词...',
        'image.enhancementTags': '增强标签',
        'image.enhancedPrompt': '增强后的提示词',
        'image.enhancedPlaceholder': '增强后的提示词将显示在这里...',
        'image.advancedOptions': '高级选项',
        'image.stylePreset': '风格预设',
        'image.negPromptLabel': '反向提示词',
        'image.negPromptPlaceholder': '图像中要排除的内容（如：模糊、失真、水印）',
        'image.guidanceScale': '引导系数',
        'image.steps': '步数',
        'image.seed': '随机种子',
        'image.seedPlaceholder': '-1 表示随机',
        'image.batchCount': '批量数量',
        'image.width': '宽度',
        'image.height': '高度',
        'image.widthPlaceholder': '自动',
        'image.heightPlaceholder': '自动',
        'image.refStrength': '参考强度',
        'image.refStrengthNote': '保留参考图像特征的程度',
        'image.lora': 'LoRA 模型（可选）',
        'image.loraPlaceholder': '例如：civitai:1642876@1864626',
        'image.loraWeight': 'LoRA 权重：',
        'image.loraNote': '输入来自 Civitai 的 LoRA 模型 ID（格式：civitai:id@version）',

        // Video Studio
        'video.title': '视频工作室',
        'video.subtitle': '用 AI 将图像动态化为精彩视频，配合运动效果',
        'video.placeholder': '描述您想创建的视频',
        'video.generateTooltip': '生成 AI 视频',
        'video.history': '历史记录',
        'video.regenerate': '↻ 重新生成',
        'video.download': '↓ 下载',
        'video.extend': '↗ 延伸',
        'video.new': '+ 新建',
        'video.videoTools': '视频工具',
        'video.localModels': '本地模型 (Wan2GP)',
        'video.localStarting': '正在启动 Wan2GP...',
        'video.localDownloading': (size) => `正在下载模型权重... ${size}`,
        'video.localLoading': '正在加载模型...',
        'video.localEncoding': '正在编码提示词...',
        'video.localStep': (step, total) => `去噪步骤 ${step}/${total}`,
        'video.localDecoding': '正在解码视频...',
        'video.localSaving': '正在保存视频...',
        'video.localCancelled': '已取消',
        'video.localFailed': '失败 — 详见下方',

        // Lip Sync Studio
        'lipsync.title': '唇语同步',
        'lipsync.subtitle': '用 AI 为人像制作动画或将音频与唇语同步',
        'lipsync.input': '输入：',
        'lipsync.portraitImage': '🖼 人像图',
        'lipsync.video': '🎬 视频',
        'lipsync.noImage': '无图像',
        'lipsync.noVideo': '无视频',
        'lipsync.noAudio': '无音频',
        'lipsync.imageReady': '✓ 图像已就绪',
        'lipsync.videoReady': '✓ 视频已就绪',
        'lipsync.promptPlaceholder': '可选：描述说话风格或动作...',
        'lipsync.regenerate': '↻ 重新生成',
        'lipsync.download': '↓ 下载',
        'lipsync.new': '+ 新建',
        'lipsync.history': '历史记录',
        'lipsync.noAudioAlert': '请先上传音频文件。',
        'lipsync.noImageAlert': '请先上传人像图片。',
        'lipsync.noVideoAlert': '请先上传源视频。',

        // Cinema Studio
        'cinema.tagline': '电影工作室 2.0',
        'cinema.headline': '如果预算无限，<br>你会拍什么？',
        'cinema.placeholder': '描述您的场景 - 使用 @ 添加角色和道具',
        'cinema.builderTooltip': '快速摄像机设置',
        'cinema.cameraSettings': '打开摄像机设置',
        'cinema.generateBtn': '生成 ✨',
        'cinema.shooting': '拍摄中...',
        'cinema.history': '历史记录',
        'cinema.load': '加载',
        'cinema.regenerate': '↻ 重新生成',
        'cinema.download': '↓ 下载',
        'cinema.newShot': '+ 新镜头',
        'cinema.cameraBuilder': '摄像机设置',
        'cinema.camera': '摄像机',
        'cinema.lens': '镜头',
        'cinema.focal': '焦距',
        'cinema.aperture': '光圈',
        'cinema.preview': '预览',
        'cinema.useSetup': '使用此设置',
        'cinema.selectSettings': '选择摄像机设置以查看预览...',
        'cinema.generationFailed': '生成失败：',

        // Agent Studio
        'agents.title': '智能体工作室',
        'agents.webOnly': '在网页应用 open-generative-ai.com 上可用',

        // Workflow Studio
        'workflows.title': '工作流工作室',
        'workflows.webOnly': '在网页应用 open-generative-ai.com 上可用',

        // Local Model Manager
        'localModels.title': '本地模型',
        'localModels.webOnly': '本地模型推理仅在桌面应用（Electron 构建版）中可用。使用 npm run electron:build 进行构建。',
        'localModels.inferenceEngine': '推理引擎',
        'localModels.checking': '检查中...',
        'localModels.installed': '已安装，可以使用',
        'localModels.notInstalled': '未安装 — 本地生成所必需',
        'localModels.installEngine': '安装引擎',
        'localModels.cannotStart': '已安装的引擎无法启动',
        'localModels.repairEngine': '修复引擎',
        'localModels.downloading': '下载中...',
        'localModels.extracting': '解压中...',
        'localModels.storedIn': '存储于',
        'localModels.storedDefault': '存储在应用数据文件夹中',
        'localModels.checkingStorage': '检查存储...',
        'localModels.loading': '加载中...',
        'localModels.featured': '⚡ 推荐',
        'localModels.download': '下载',
        'localModels.requiredComponents': '所需组件',
        'localModels.ready': '已就绪',
        'localModels.available': '可用',
        'localModels.offline': '不可用',
        'localModels.starting': '启动中...',
        'localModels.complete': '完成！',
        'localModels.preparing': '准备中...',
        'localModels.get': '获取',
        'localModels.notConfigured': '未配置',
        'localModels.notConfiguredNote': '未配置（Wan2GP 模型将显示为离线）',
        'localModels.wan2gpTitle': 'Wan2GP — 本地视频模型（可选）',
        'localModels.wan2gpHelp': '在配备 NVIDIA/AMD GPU 的机器上安装 <a href="https://github.com/deepbeepmeep/Wan2GP" target="_blank" class="text-primary hover:underline">Wan2GP</a>。设置其文件夹后，应用会自行运行 Wan2GP——每个模型首次使用时下载权重。',
        'localModels.wan2gpFolder': '本机上的 Wan2GP 文件夹',
        'localModels.browse': '浏览',
        'localModels.pythonPath': 'Python（默认：<文件夹>/venv/bin/python）',
        'localModels.pythonDefault': (path) => `Python（默认：${path}）`,
        'localModels.wan2gpRemote': '或：远程 Wan2GP MCP 服务器',
        'localModels.wan2gpRemoteHelp': '在 GPU 机器上运行：python wgp.py --mcp --mcp-api-version 1 --mcp-transport streamable-http --mcp-host 0.0.0.0 --mcp-port 7866。Web 界面端口 (7860) 不是 API。文件夹优先于 URL。',
        'localModels.check': '检查',
        'localModels.save': '保存',
        'localModels.modeLocal': '本地文件夹',
        'localModels.modeRemote': '远程服务器',
        'localModels.wan2gpEnterFirst': '请先设置 Wan2GP 文件夹或服务器 URL',
        'localModels.probing': '探测中...',
        'localModels.errorLoading': '加载模型时出错：',
        'localModels.deleteConfirm': (name) => `删除"${name}"？您需要重新下载才能再次使用。`,

        // Web shell
        'web.settingsTitle': '设置 — API 密钥、本地模型、偏好',
        'web.switchToEn': 'Switch to English',
        'web.switchToZh': '切换为中文',
        'web.language': '语言',

        // MCP & CLI page
        'mcp.tagline': '面向开发者与 AI 智能体',
        'mcp.title': 'MCP & CLI',
        'mcp.subtitle': '在终端、IDE 或任何兼容 MCP 的助手中使用 Open Generative AI。跨 100+ 模型生成电影级图像、视频和音频 — 无需离开您的工作流。',
        'mcp.quickStart': '快速开始',
    },
    ko: {
        // Navigation
        'nav.image': '이미지',
        'nav.video': '동영상',
        'nav.lipsync': '립싱크',
        'nav.cinema': '시네마 스튜디오',
        'nav.workflows': '워크플로',
        'nav.agents': '에이전트',
        'nav.mcpcli': 'MCP & CLI',
        'nav.settings': '설정',

        // Sidebar
        'sidebar.canvas': '캔버스',
        'sidebar.video': '동영상',
        'sidebar.library': '라이브러리',
        'sidebar.settings': '설정',

        // Common
        'common.generate': '생성 ✨',
        'common.generating': '생성 중...',
        'common.download': '↓ 다운로드',
        'common.cancel': '취소',
        'common.close': '닫기',
        'common.save': '저장',
        'common.history': '기록',
        'common.advanced': '고급',
        'common.less': '접기',
        'common.tools': '도구',
        'common.copy': '복사',
        'common.copied': '복사됨!',
        'common.searchModels': '모델 검색...',
        'common.retry': '다시 시도',
        'common.loading': '불러오는 중...',
        'common.noResults': '일치하는 로컬 모델이 없어요',
        'common.regenerate': '↻ 다시 생성',
        'common.newItem': '+ 새로 만들기',
        'common.useInGenerator': '생성기에서 사용',
        'common.randomize': '무작위',

        // Settings Modal
        'settings.title': '설정',
        'settings.apiKey': 'API 키',
        'settings.localModels': '로컬 모델',
        'settings.muapiKeyLabel': 'Muapi API 키',
        'settings.keyPlaceholder': 'Muapi API 키를 입력하세요...',
        'settings.keyNote': 'API 키는 이 기기에만 저장되고 api.muapi.ai 외에는 어디에도 보내지 않아요.',
        'settings.invalidKey': '올바른 API 키를 입력하세요.',

        // Auth Modal
        'auth.title': 'Muapi API 키가 필요해요',
        'auth.subtitle': 'Muapi 액세스 키를 만든 뒤 키 값을 여기에 붙여 넣으면 고품질 이미지를 만들 수 있어요.',
        'auth.keyLabel': 'Muapi 액세스 키',
        'auth.keyPlaceholder': '액세스 키 값을 붙여 넣으세요...',
        'auth.keyNote': '키 이름이나 라벨이 아니라 Muapi에서 생성한 키 값을 붙여 넣으세요.',
        'auth.initBtn': '스튜디오 시작',
        'auth.createKey': 'Muapi 액세스 키 만들기·복사 →',

        // Image Studio
        'image.title': '이미지 스튜디오',
        'image.subtitle': 'AI로 이미지를 바꿔 보세요 — 업스케일, 스타일 변환, 애니메이션 등',
        'image.placeholder': '만들고 싶은 이미지를 설명하세요',
        'image.multiImageNote': '장 선택됨 — 어떻게 바꿀지 설명하세요 (선택)',
        'image.placeholderTransform': '이 이미지를 어떻게 바꿀지 설명하세요 (선택)',
        'image.generateTooltip': '프롬프트로 AI 이미지 생성',
        'image.modelTooltip': 'AI 생성 모델 선택',
        'image.arTooltip': '화면 비율 변경',
        'image.qualityTooltip': '출력 품질 설정',
        'image.advancedTooltip': '고급 옵션 보기',
        'image.toolsTooltip': '빠른 시작과 프롬프트 개선',
        'image.local': '⚡ 로컬',
        'image.api': '☁ API',
        'image.generatingLocally': '로컬에서 생성 중...',
        'image.quickTools': '빠른 도구',
        'image.quickStarters': '빠른 시작',
        'image.promptEnhancer': '프롬프트 개선',
        'image.basePromptPlaceholder': '기본 프롬프트 입력...',
        'image.enhancementTags': '개선 태그',
        'image.enhancedPrompt': '개선된 프롬프트',
        'image.enhancedPlaceholder': '개선된 프롬프트가 여기에 나와요...',
        'image.advancedOptions': '고급 옵션',
        'image.stylePreset': '스타일 프리셋',
        'image.negPromptLabel': '네거티브 프롬프트',
        'image.negPromptPlaceholder': '이미지에서 뺄 요소 (예: 흐림, 왜곡, 워터마크)',
        'image.guidanceScale': '가이던스 스케일',
        'image.steps': '스텝',
        'image.seed': '시드',
        'image.seedPlaceholder': '-1이면 무작위',
        'image.batchCount': '생성 개수',
        'image.width': '너비',
        'image.height': '높이',
        'image.widthPlaceholder': '자동',
        'image.heightPlaceholder': '자동',
        'image.refStrength': '참조 강도',
        'image.refStrengthNote': '참조 이미지의 특징을 얼마나 유지할지',
        'image.lora': 'LoRA 모델 (선택)',
        'image.loraPlaceholder': '예: civitai:1642876@1864626',
        'image.loraWeight': 'LoRA 가중치:',
        'image.loraNote': 'Civitai의 LoRA 모델 ID를 입력하세요 (형식: civitai:id@version)',

        // Video Studio
        'video.title': '동영상 스튜디오',
        'video.subtitle': '이미지에 움직임을 더해 AI 동영상으로 만들어요',
        'video.placeholder': '만들고 싶은 동영상을 설명하세요',
        'video.generateTooltip': 'AI 동영상 생성',
        'video.history': '기록',
        'video.regenerate': '↻ 다시 생성',
        'video.download': '↓ 다운로드',
        'video.extend': '↗ 늘리기',
        'video.new': '+ 새로 만들기',
        'video.videoTools': '동영상 도구',
        'video.localModels': '로컬 모델 (Wan2GP)',
        'video.localStarting': 'Wan2GP 시작 중...',
        'video.localDownloading': (size) => `모델 가중치 내려받는 중... ${size}`,
        'video.localLoading': '모델 불러오는 중...',
        'video.localEncoding': '프롬프트 인코딩 중...',
        'video.localStep': (step, total) => `디노이징 ${step}/${total}단계`,
        'video.localDecoding': '동영상 디코딩 중...',
        'video.localSaving': '동영상 저장 중...',
        'video.localCancelled': '취소됨',
        'video.localFailed': '실패 — 아래 세부 정보를 확인하세요',

        // Lip Sync Studio
        'lipsync.title': '립싱크',
        'lipsync.subtitle': 'AI로 인물 사진을 움직이거나 오디오에 입 모양을 맞춰요',
        'lipsync.input': '입력:',
        'lipsync.portraitImage': '🖼 인물 사진',
        'lipsync.video': '🎬 동영상',
        'lipsync.noImage': '이미지 없음',
        'lipsync.noVideo': '동영상 없음',
        'lipsync.noAudio': '오디오 없음',
        'lipsync.imageReady': '✓ 이미지 준비됨',
        'lipsync.videoReady': '✓ 동영상 준비됨',
        'lipsync.promptPlaceholder': '선택: 말하는 스타일이나 움직임을 설명하세요...',
        'lipsync.regenerate': '↻ 다시 생성',
        'lipsync.download': '↓ 다운로드',
        'lipsync.new': '+ 새로 만들기',
        'lipsync.history': '기록',
        'lipsync.noAudioAlert': '먼저 오디오 파일을 올려 주세요.',
        'lipsync.noImageAlert': '먼저 인물 사진을 올려 주세요.',
        'lipsync.noVideoAlert': '먼저 원본 동영상을 올려 주세요.',

        // Cinema Studio
        'cinema.tagline': '시네마 스튜디오 2.0',
        'cinema.headline': '예산이 무한하다면<br>무엇을 찍겠어요?',
        'cinema.placeholder': '장면을 설명하세요 - @로 인물과 소품 추가',
        'cinema.builderTooltip': '빠른 카메라 설정',
        'cinema.cameraSettings': '카메라 설정 열기',
        'cinema.generateBtn': '생성 ✨',
        'cinema.shooting': '촬영 중...',
        'cinema.history': '기록',
        'cinema.load': '불러오기',
        'cinema.regenerate': '↻ 다시 생성',
        'cinema.download': '↓ 다운로드',
        'cinema.newShot': '+ 새 샷',
        'cinema.cameraBuilder': '카메라 빌더',
        'cinema.camera': '카메라',
        'cinema.lens': '렌즈',
        'cinema.focal': '초점 거리',
        'cinema.aperture': '조리개',
        'cinema.preview': '미리보기',
        'cinema.useSetup': '이 설정 사용',
        'cinema.selectSettings': '카메라 설정을 고르면 미리보기가 나와요...',
        'cinema.generationFailed': '생성 실패: ',

        // Agent Studio
        'agents.title': '에이전트 스튜디오',
        'agents.webOnly': 'open-generative-ai.com 웹 앱에서 쓸 수 있어요',

        // Workflow Studio
        'workflows.title': '워크플로 스튜디오',
        'workflows.webOnly': 'open-generative-ai.com 웹 앱에서 쓸 수 있어요',

        // Local Model Manager
        'localModels.title': '로컬 모델',
        'localModels.webOnly': '로컬 모델 추론은 데스크톱 앱(Electron 빌드)에서만 돼요. npm run electron:build로 빌드하세요.',
        'localModels.inferenceEngine': '추론 엔진',
        'localModels.checking': '확인 중...',
        'localModels.installed': '설치됨, 사용 가능',
        'localModels.notInstalled': '설치 안 됨 — 로컬 생성에 필요해요',
        'localModels.installEngine': '엔진 설치',
        'localModels.cannotStart': '설치된 엔진을 시작할 수 없어요',
        'localModels.repairEngine': '엔진 복구',
        'localModels.downloading': '내려받는 중...',
        'localModels.extracting': '압축 푸는 중...',
        'localModels.storedIn': '저장 위치',
        'localModels.storedDefault': '앱 데이터 폴더에 저장돼요',
        'localModels.checkingStorage': '저장 공간 확인 중...',
        'localModels.loading': '불러오는 중...',
        'localModels.featured': '⚡ 추천',
        'localModels.download': '다운로드',
        'localModels.requiredComponents': '필수 구성 요소',
        'localModels.ready': '준비됨',
        'localModels.available': '사용 가능',
        'localModels.offline': '사용 불가',
        'localModels.starting': '시작 중...',
        'localModels.complete': '완료!',
        'localModels.preparing': '준비 중...',
        'localModels.get': '받기',
        'localModels.notConfigured': '설정 안 됨',
        'localModels.notConfiguredNote': '설정 안 됨 (Wan2GP 모델은 사용 불가로 표시돼요)',
        'localModels.wan2gpTitle': 'Wan2GP — 로컬 동영상 모델 (선택)',
        'localModels.wan2gpHelp': 'NVIDIA/AMD GPU가 있는 컴퓨터에 <a href="https://github.com/deepbeepmeep/Wan2GP" target="_blank" class="text-primary hover:underline">Wan2GP</a>를 설치하세요. 폴더를 지정하면 앱이 Wan2GP를 직접 실행하고, 모델 가중치는 각 모델을 처음 쓸 때 내려받아요.',
        'localModels.wan2gpFolder': '이 컴퓨터의 Wan2GP 폴더',
        'localModels.browse': '찾아보기',
        'localModels.pythonPath': 'Python (기본값: <폴더>/venv/bin/python)',
        'localModels.pythonDefault': (path) => `Python (기본값: ${path})`,
        'localModels.wan2gpRemote': '또는: 원격 Wan2GP MCP 서버',
        'localModels.wan2gpRemoteHelp': 'GPU 컴퓨터에서 실행: python wgp.py --mcp --mcp-api-version 1 --mcp-transport streamable-http --mcp-host 0.0.0.0 --mcp-port 7866. 웹 UI 포트(7860)는 API가 아니에요. 폴더와 URL을 둘 다 넣으면 폴더가 우선이에요.',
        'localModels.check': '확인',
        'localModels.save': '저장',
        'localModels.modeLocal': '로컬 폴더',
        'localModels.modeRemote': '원격 서버',
        'localModels.wan2gpEnterFirst': '먼저 Wan2GP 폴더나 서버 URL을 지정하세요',
        'localModels.probing': '확인 중...',
        'localModels.errorLoading': '모델을 불러오지 못했어요: ',
        'localModels.deleteConfirm': (name) => `"${name}"을(를) 삭제할까요? 다시 쓰려면 새로 내려받아야 해요.`,

        // Web shell
        'web.settingsTitle': '설정 — API 키, 로컬 모델, 환경설정',
        'web.switchToEn': 'Switch to English',
        'web.switchToZh': '切换为中文',
        'web.language': '언어',

        // MCP & CLI page
        'mcp.tagline': '개발자와 AI 에이전트를 위해',
        'mcp.title': 'MCP & CLI',
        'mcp.subtitle': '터미널, IDE, MCP 호환 어시스턴트에서 Open Generative AI를 쓰세요. 100개가 넘는 모델로 영화 같은 이미지·동영상·오디오를 지금 쓰는 작업 흐름 안에서 만들 수 있어요.',
        'mcp.quickStart': '빠른 시작',
    },
};

translations['zh-CN'] = translations.zh;

// Exported for tests (key-coverage checks); app code should use t()/tf().
export { translations };

export function t(key) {
    const lang = getLang();
    const dict = dictFor(lang);
    const val = dict[key] !== undefined ? dict[key] : (translations.en[key] !== undefined ? translations.en[key] : key);
    return typeof val === 'function' ? val : val;
}

export function tf(key, ...args) {
    const lang = getLang();
    const dict = dictFor(lang);
    const val = dict[key] !== undefined ? dict[key] : (translations.en[key] !== undefined ? translations.en[key] : key);
    return typeof val === 'function' ? val(...args) : val;
}
