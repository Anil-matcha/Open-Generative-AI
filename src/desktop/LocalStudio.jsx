// Local generation (sd.cpp images, Wan2GP video), laid out like the web
// studios: settings on the left, results on the right.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { downloadFile } from '../../packages/studio/src/utils/downloadFile.js';
import { localAI } from '../lib/localInferenceClient.js';
import { LOCAL_MODEL_CATALOG } from '../lib/localModels.js';
import { getLang } from '../lib/i18n.js';
import Link from './next/link.jsx';

const COPY = {
    en: {
        model: 'Model', prompt: 'Prompt', placeholder: { image: 'Describe the image you want to create', video: 'Describe the video you want to create' },
        startFrame: 'Start frame', upload: 'Click or drop an image', aspect: 'Aspect Ratio', advanced: 'Advanced settings',
        negative: 'Negative prompt', steps: 'Steps', guidance: 'Guidance', seed: 'Seed (-1 is random)',
        generate: 'Generate', generating: 'Generating…', cancel: 'Cancel', download: 'Download', history: 'History', how: 'How it works',
        featured: 'Runs on this computer', featuredText: 'Your prompt and files stay on your machine. No API key and no credits.',
        more: 'Local models', ready: 'Ready', needsDownload: 'Not downloaded', needsSetup: 'Needs setup', manage: 'Manage models',
        promptRequired: 'Enter a prompt first.', frameRequired: 'This model needs a start frame.',
        steps3: ['Install the engine and download a model under Models.', 'Pick the model here and write your prompt.', 'Press Generate. Results stay in History.'],
    },
    ko: {
        model: '모델', prompt: '프롬프트', placeholder: { image: '만들고 싶은 이미지를 설명하세요', video: '만들고 싶은 영상을 설명하세요' },
        startFrame: '시작 프레임', upload: '클릭하거나 이미지를 끌어다 놓으세요', aspect: '화면 비율', advanced: '고급 설정',
        negative: '네거티브 프롬프트', steps: '스텝', guidance: '가이던스', seed: '시드 (-1은 무작위)',
        generate: '생성', generating: '생성 중…', cancel: '취소', download: '다운로드', history: '기록', how: '사용 방법',
        featured: '이 컴퓨터에서 실행', featuredText: '프롬프트와 파일은 이 컴퓨터에 남습니다. API 키와 크레딧이 필요 없습니다.',
        more: '로컬 모델', ready: '준비됨', needsDownload: '다운로드 필요', needsSetup: '설정 필요', manage: '모델 관리',
        promptRequired: '프롬프트를 입력하세요.', frameRequired: '이 모델은 시작 프레임이 필요합니다.',
        steps3: ['모델 탭에서 엔진을 설치하고 모델을 내려받으세요.', '여기에서 모델을 고르고 프롬프트를 입력하세요.', '생성을 누르면 결과가 기록에 남습니다.'],
    },
};

const HISTORY_KEY = 'local_studio_history';
// Histories written by earlier versions, which mixed local and cloud results.
const OLD_HISTORY_KEYS = ['muapi_history', 'video_history'];

const modelsFor = (kind) => LOCAL_MODEL_CATALOG.filter((model) => (model.type === 'video') === (kind === 'video'));
const isVideoUrl = (entry) => entry.kind === 'video';

function readList(key) {
    try { const value = JSON.parse(localStorage.getItem(key)); return Array.isArray(value) ? value : []; }
    catch { return []; }
}

function loadHistory() {
    if (localStorage.getItem(HISTORY_KEY) !== null) return readList(HISTORY_KEY);
    const localIds = new Set(LOCAL_MODEL_CATALOG.map((model) => model.id));
    return OLD_HISTORY_KEYS.flatMap(readList)
        .filter((entry) => entry?.url && localIds.has(String(entry.model).replace(/^local:/, '')))
        .map((entry) => {
            const model = String(entry.model).replace(/^local:/, '');
            return { ...entry, model, kind: LOCAL_MODEL_CATALOG.find((m) => m.id === model).type === 'video' ? 'video' : 'image' };
        });
}

const panel = 'rounded-lg border border-white/[0.08] bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50';
const field = `${panel} w-full px-3 py-2.5 text-sm text-white outline-none focus:border-[#edff52]/50 light:!text-zinc-900`;
const label = 'text-xs font-medium text-white/55 light:!text-zinc-600';
const chip = (active) => `inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium ${active ? 'bg-[#edff52] text-black' : 'text-white/60 hover:text-white light:!text-zinc-600'}`;

// The generation in progress. It outlives the screen, so coming back to it shows
// the progress and the Cancel button again.
let activeRun = null; // { kind, progress, done }

export default function LocalStudio({ kind }) {
    const copy = COPY[getLang()] || COPY.en;
    const models = useMemo(() => modelsFor(kind), [kind]);
    const [status, setStatus] = useState(() => new Map());
    const [modelId, setModelId] = useState(models[0].id);
    const [prompt, setPrompt] = useState('');
    const [negative, setNegative] = useState('');
    const [aspect, setAspect] = useState(models[0].aspectRatios[0]);
    const [steps, setSteps] = useState(models[0].defaultSteps ?? 20);
    const [guidance, setGuidance] = useState(models[0].defaultGuidance ?? 7.5);
    const [seed, setSeed] = useState(-1);
    const [frame, setFrame] = useState(null);
    const [progress, setProgress] = useState(() => (activeRun?.kind === kind ? activeRun.progress : null));
    const [error, setError] = useState('');
    const [history, setHistory] = useState(loadHistory);
    const [selected, setSelected] = useState(null);
    const [view, setView] = useState('history');
    const mounted = useRef(true);

    const model = models.find((item) => item.id === modelId) || models[0];
    const isWan2gp = model.provider === 'wan2gp';
    const results = history.filter((entry) => entry.kind === kind);
    const current = results.find((entry) => entry.id === selected);
    const busy = progress !== null;

    const stateOf = useCallback((item) => {
        const info = status.get(item.id);
        if (!info) return null;
        if (item.provider === 'wan2gp') return info.ready ? copy.ready : copy.needsSetup;
        return info.state === 'downloaded' ? copy.ready : copy.needsDownload;
    }, [status, copy]);

    useEffect(() => {
        mounted.current = true;
        localAI.listModels()
            .then((list) => { if (mounted.current) setStatus(new Map(list.map((item) => [item.id, item]))); })
            .catch((err) => console.warn('Could not read local model status:', err));
        return () => { mounted.current = false; };
    }, []);

    // Pick up a generation started before the user left this screen.
    useEffect(() => {
        const run = activeRun;
        if (run?.kind !== kind) return undefined;
        let left = false;
        const unsubscribe = localAI.onProgress(() => { if (!left) setProgress(run.progress); });
        run.done.then((message) => {
            unsubscribe();
            if (left) return;
            setHistory(loadHistory());
            setError(message);
            setProgress(null);
        });
        return () => { left = true; unsubscribe(); };
    }, [kind]);

    const choose = (item) => {
        setModelId(item.id);
        setAspect(item.aspectRatios.includes(aspect) ? aspect : item.aspectRatios[0]);
        setSteps(item.defaultSteps ?? 20);
        setGuidance(item.defaultGuidance ?? 7.5);
        setFrame(null);
        setError('');
        setSelected(null);
        setView('history');
    };

    const pickFrame = async (file) => {
        if (!file?.type.startsWith('image/')) return;
        setError('');
        try {
            const saved = await localAI.uploadFileToWan2gp(file);
            setFrame({ url: saved.url, name: file.name });
        } catch (err) {
            setError(err.message);
        }
    };

    const generate = async () => {
        const text = prompt.trim();
        if (model.needsImage && !frame) return setError(copy.frameRequired);
        if (!text && !model.needsImage) return setError(copy.promptRequired);
        const info = status.get(model.id);
        if (isWan2gp && info && !info.ready) return setError(info.unavailableReason);

        setError('');
        setSelected(null);
        setView('history');
        let finish;
        let failure = '';
        const run = { kind, progress: { progress: 0, label: copy.generating }, done: new Promise((resolve) => { finish = resolve; }) };
        activeRun = run;
        setProgress(run.progress);
        const unsubscribe = localAI.onProgress((event) => {
            const percent = Math.round((event.progress ?? 0) * 100);
            run.progress = { progress: percent, label: event.message || event.status || copy.generating };
            if (mounted.current) setProgress(run.progress);
        });
        try {
            const params = isWan2gp
                ? { model: model.id, prompt: text, aspect_ratio: aspect, ...(frame ? { image: frame.url } : {}) }
                : { model: model.id, prompt: text, negative_prompt: negative || undefined, aspect_ratio: aspect, steps: Number(steps), guidance_scale: Number(guidance), seed: Number(seed) };
            const response = await localAI.generate(params);
            if (!response?.url) throw new Error('No output returned from local generation');
            const entry = {
                id: String(Date.now()), url: response.url, prompt: text, model: model.id, aspect_ratio: aspect, seed: response.seed,
                kind: response.mediaType === 'video' ? 'video' : 'image', timestamp: new Date().toISOString(),
            };
            // Saved even if the user has moved to another screen meanwhile.
            const next = [entry, ...loadHistory()].slice(0, 50);
            localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
            if (mounted.current) { setHistory(next); setSelected(entry.id); }
        } catch (err) {
            if (!/Generation cancelled/.test(err.message)) failure = err.message;
            if (mounted.current) setError(failure);
        } finally {
            unsubscribe();
            if (activeRun === run) activeRun = null;
            finish(failure);
            if (mounted.current) setProgress(null);
        }
    };

    const media = (entry, className, controls = false) => (isVideoUrl(entry)
        ? <video src={entry.url} className={className} controls={controls} muted={!controls} />
        : <img src={entry.url} alt={entry.prompt} className={className} />);

    return (
        <div className="flex h-full min-h-0 w-full bg-[#09090a] text-white light:!bg-slate-50 light:!text-zinc-900">
            <aside className="flex h-full w-[clamp(350px,22vw,425px)] shrink-0 flex-col border-r border-white/[0.08] bg-[#101011] light:!border-zinc-200 light:!bg-white">
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto custom-scrollbar p-4">
                    <div className="space-y-2">
                        <h3 className={label}>{copy.model}</h3>
                        <div className={`${panel} space-y-1 p-3`}>
                            <select aria-label={copy.model} value={model.id} disabled={busy} className="w-full bg-transparent text-sm font-medium outline-none [&>option]:bg-[#101011]" onChange={(event) => choose(models.find((item) => item.id === event.target.value))}>
                                {models.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                            </select>
                            <p className="text-[11px] leading-relaxed text-white/45 light:!text-zinc-500">{model.description}</p>
                        </div>
                    </div>

                    <label className="block space-y-2">
                        <span className={label}>{copy.prompt}</span>
                        <textarea value={prompt} rows={5} placeholder={copy.placeholder[kind]} className={`${field} resize-y`} onChange={(event) => setPrompt(event.target.value)} />
                    </label>

                    {model.needsImage && (
                        <div className="space-y-2">
                            <h3 className={label}>{copy.startFrame}</h3>
                            <label className="flex h-28 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-white/15 bg-[#0d0d0e] text-xs text-white/45 light:!bg-zinc-50" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void pickFrame(event.dataTransfer.files[0]); }}>
                                {frame ? <img src={frame.url} alt={frame.name} className="h-full w-full object-contain" /> : copy.upload}
                                <input type="file" accept="image/*" className="hidden" onChange={(event) => void pickFrame(event.target.files[0])} />
                            </label>
                        </div>
                    )}

                    <label className="block space-y-2">
                        <span className={label}>{copy.aspect}</span>
                        <select value={aspect} className={`${field} [&>option]:bg-[#101011]`} onChange={(event) => setAspect(event.target.value)}>
                            {model.aspectRatios.map((ratio) => <option key={ratio}>{ratio}</option>)}
                        </select>
                    </label>

                    {!isWan2gp && (
                        <details className="space-y-3">
                            <summary className={`${label} cursor-pointer`}>{copy.advanced}</summary>
                            <label className="mt-3 block space-y-2">
                                <span className={label}>{copy.negative}</span>
                                <textarea value={negative} rows={2} className={field} onChange={(event) => setNegative(event.target.value)} />
                            </label>
                            {[[copy.steps, steps, setSteps, 1], [copy.guidance, guidance, setGuidance, 0.1], [copy.seed, seed, setSeed, 1]].map(([name, value, set, step]) => (
                                <label key={name} className="mt-3 block space-y-2">
                                    <span className={label}>{name}</span>
                                    <input type="number" step={step} value={value} className={field} onChange={(event) => set(event.target.value)} />
                                </label>
                            ))}
                        </details>
                    )}
                    {error && <p role="alert" className="break-words rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300 light:!text-red-700">{error}</p>}
                </div>
                <div className="border-t border-white/[0.08] p-4 light:!border-zinc-200">
                    <button type="button" onClick={busy ? () => localAI.cancelGeneration() : generate} className="w-full rounded-lg bg-[#edff52] py-3 text-sm font-semibold text-black hover:brightness-95">
                        {busy ? copy.cancel : copy.generate}
                    </button>
                </div>
            </aside>

            <main className="min-w-0 flex-1 space-y-6 overflow-y-auto custom-scrollbar p-4">
                <div className="flex items-center justify-between gap-3">
                    <div className={`${panel} inline-flex gap-1 p-1`} role="tablist">
                        <button type="button" role="tab" aria-selected={view === 'history'} className={chip(view === 'history')} onClick={() => { setView('history'); setSelected(null); }}>{copy.history} <span className="opacity-60">{results.length}</span></button>
                        <button type="button" role="tab" aria-selected={view === 'how'} className={chip(view === 'how')} onClick={() => setView('how')}>{copy.how}</button>
                    </div>
                    <Link href="/local/models" className="text-xs font-medium text-white/60 hover:text-white light:!text-zinc-600">{copy.manage} →</Link>
                </div>

                {view === 'how' ? (
                    <ol className={`${panel} list-decimal space-y-3 p-6 pl-10 text-sm text-white/70 light:!text-zinc-700`}>
                        {copy.steps3.map((step) => <li key={step}>{step}</li>)}
                    </ol>
                ) : busy ? (
                    <div className={`${panel} flex min-h-[360px] flex-col items-center justify-center gap-4`} aria-live="polite">
                        <p className="text-sm text-white/70 light:!text-zinc-700">{progress.label}</p>
                        <div className="h-1.5 w-64 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-[#edff52] transition-all" style={{ width: `${progress.progress}%` }} /></div>
                    </div>
                ) : current ? (
                    <figure className={`${panel} space-y-3 p-4`}>
                        {media(current, 'mx-auto max-h-[65vh] max-w-full rounded-lg', true)}
                        <figcaption className="flex items-center justify-between gap-4 text-xs text-white/55 light:!text-zinc-600">
                            <span className="min-w-0 truncate">{current.prompt}</span>
                            <button type="button" className={chip(true)} onClick={() => downloadFile(current.url, `${current.model}-${current.id}.${current.kind === 'video' ? 'mp4' : 'png'}`).catch((err) => setError(err.message))}>{copy.download}</button>
                        </figcaption>
                    </figure>
                ) : (
                    <section className="flex min-h-[300px] flex-col justify-center gap-4 rounded-2xl border border-white/[0.08] bg-[#101011] p-10 light:!border-zinc-200 light:!bg-white">
                        <span className="w-fit rounded border border-white/10 px-2 py-1 text-[11px] text-white/60 light:!text-zinc-600">{copy.featured}</span>
                        <h2 className="text-5xl font-bold uppercase tracking-tight">{model.name}</h2>
                        <p className="max-w-xl text-sm leading-relaxed text-white/55 light:!text-zinc-600">{model.description} {copy.featuredText}</p>
                    </section>
                )}

                {view === 'history' && results.length > 0 && (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
                        {results.map((entry) => (
                            <button type="button" key={entry.id} onClick={() => setSelected(entry.id)} className={`${panel} aspect-square overflow-hidden ${entry.id === selected ? '!border-[#edff52]' : ''}`}>
                                {media(entry, 'h-full w-full object-cover')}
                            </button>
                        ))}
                    </div>
                )}

                <section className="space-y-3">
                    <h2 className="text-2xl font-bold uppercase">{copy.more}</h2>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
                        {models.map((item) => (
                            <button type="button" key={item.id} disabled={busy} onClick={() => choose(item)} className={`flex h-40 flex-col justify-end gap-1 rounded-xl border bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#0a0a0b] p-4 text-left light:from-[#edff52]/25 light:via-zinc-100 light:to-white ${item.id === model.id ? 'border-[#edff52]' : 'border-white/[0.08] hover:border-white/25'}`}>
                                <span className="text-sm font-medium">{item.name}</span>
                                <span className="text-[11px] text-white/45 light:!text-zinc-500">{[item.sizeGB && `${item.sizeGB} GB`, stateOf(item)].filter(Boolean).join(' · ')}</span>
                            </button>
                        ))}
                    </div>
                </section>
            </main>
        </div>
    );
}
