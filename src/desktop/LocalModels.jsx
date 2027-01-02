// Local generation exists only in the desktop app: two studios (sd.cpp images,
// Wan2GP video) and the model manager.
import { useEffect, useRef } from 'react';
import Link from './next/link.jsx';
import LocalStudio from './LocalStudio.jsx';
import { keepLocale } from './localePath.js';
import { LocalModelManager } from '../components/LocalModelManager.js';
import { getLang, setLang } from '../lib/i18n.js';

const SECTIONS = [
    { id: 'image', label: { en: 'Image', ko: '이미지' } },
    { id: 'video', label: { en: 'Video', ko: '영상' } },
    { id: 'models', label: { en: 'Models', ko: '모델' } },
];

function ModelManager() {
    const hostRef = useRef(null);
    useEffect(() => {
        const element = LocalModelManager();
        hostRef.current.replaceChildren(element);
        return () => element.remove();
    }, []);
    return (
        <div className="desktop-local-manager h-full w-full overflow-y-auto custom-scrollbar p-6">
            <div ref={hostRef} className="mx-auto max-w-3xl" />
        </div>
    );
}

export default function LocalModels({ section }) {
    const current = SECTIONS.find((item) => item.id === section) || SECTIONS[2];
    const language = getLang() === 'ko' ? 'ko' : 'en';

    return (
        <div className="desktop-local">
            <nav className="desktop-local-tabs">
                {SECTIONS.map((item) => (
                    <Link key={item.id} href={keepLocale(`/local/${item.id}`)} aria-current={item === current ? 'page' : undefined}>
                        {item.label[language]}
                    </Link>
                ))}
                <select aria-label="Language" value={language} onChange={(event) => setLang(event.target.value)}>
                    <option value="en">English</option>
                    <option value="ko">한국어</option>
                </select>
            </nav>
            <div className="desktop-local-body">
                {current.id === 'models' ? <ModelManager /> : <LocalStudio key={current.id} kind={current.id} />}
            </div>
        </div>
    );
}
