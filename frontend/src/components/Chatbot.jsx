import { memo, useEffect, useRef, useState } from 'react';
import { FiMessageCircle, FiMic, FiSend, FiSquare, FiVolume2, FiX } from 'react-icons/fi';
import { API_URL } from '../config';
import useChatSpeech from './useChatSpeech';

const greeting = { role: 'assistant', content: 'Ask me about crops, soil, fertilizer or irrigation.' };
const maxQuestionLength = 2000;
const defaultLanguage = 'en-IN';
const languagePreference = 'bhoomisense-assistant-language';
const languages = {
    'en-IN': 'English',
    'hi-IN': 'हिन्दी',
    'bn-IN': 'বাংলা',
    'mr-IN': 'मराठी',
    'pa-IN': 'ਪੰਜਾਬੀ',
    'gu-IN': 'ગુજરાતી',
    'ta-IN': 'தமிழ்',
    'te-IN': 'తెలుగు',
    'or-IN': 'ଓଡ଼ିଆ',
    'kn-IN': 'ಕನ್ನಡ',
    'ml-IN': 'മലയാളം',
};
const suggestedQuestions = [
    { label: 'Crop suggestions', question: 'What crops could I grow this season?' },
    { label: 'Soil health', question: 'How can I improve my soil health?' },
    { label: 'Irrigation', question: 'How do I know when my crops need water?' },
];

function savedLanguage() {
    try {
        const saved = window.localStorage.getItem(languagePreference);
        return Object.hasOwn(languages, saved) ? saved : defaultLanguage;
    } catch {
        return defaultLanguage;
    }
}

async function requestReply(payload, signal) {
    const response = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
    });
    const data = await response.json().catch(() => null);
    return { response, data };
}

function Chatbot({ prediction }) {
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('');
    const [messages, setMessages] = useState([greeting]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [language, setLanguage] = useState(savedLanguage);
    const [readVoiceReplies, setReadVoiceReplies] = useState(true);
    const button = useRef(null);
    const dialog = useRef(null);
    const input = useRef(null);
    const log = useRef(null);
    const request = useRef(null);
    const voiceDraft = useRef(false);
    const autoReply = useRef(null);
    const speech = useChatSpeech();
    const listening = speech.phase !== 'idle';
    const micLabel = {
        idle: 'Start voice input',
        starting: 'Stop voice input',
        listening: 'Stop voice input',
        finishing: 'Cancel voice input',
    }[speech.phase];

    useEffect(() => () => request.current?.abort(), []);

    useEffect(() => {
        if (!open) return;
        if (window.matchMedia('(pointer: fine)').matches) input.current?.focus();
        const viewport = window.visualViewport;
        const panel = dialog.current;
        if (!viewport || !panel) return;

        function fitViewport() {
            const covered = viewport.scale === 1
                ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
                : 0;
            if (covered > 0) {
                panel.style.setProperty('--assistant-bottom', `${covered + 8}px`);
                panel.style.setProperty('--assistant-height', `${Math.max(0, viewport.height - 24)}px`);
            } else {
                panel.style.removeProperty('--assistant-bottom');
                panel.style.removeProperty('--assistant-height');
            }
        }
        fitViewport();
        viewport.addEventListener('resize', fitViewport);
        viewport.addEventListener('scroll', fitViewport);
        return () => {
            viewport.removeEventListener('resize', fitViewport);
            viewport.removeEventListener('scroll', fitViewport);
        };
    }, [open]);

    useEffect(() => {
        if (log.current) log.current.scrollTop = log.current.scrollHeight;
    }, [open, messages, loading, error]);

    const close = () => {
        autoReply.current = null;
        speech.stopAll();
        setOpen(false);
        button.current?.focus();
    };

    function changeLanguage(event) {
        const selected = event.target.value;
        speech.stopAll();
        voiceDraft.current = false;
        setLanguage(selected);
        try {
            window.localStorage.setItem(languagePreference, selected);
        } catch {
            // The selected language still applies to this conversation when storage is blocked.
        }
    }

    function toggleMicrophone() {
        if (speech.phase === 'finishing') {
            speech.cancelListening();
            return;
        }
        if (listening) {
            speech.stopListening();
            return;
        }
        speech.listen(language, (transcript) => {
            voiceDraft.current = true;
            setMessage((draft) => [draft.trim(), transcript].filter(Boolean).join(' ').slice(0, maxQuestionLength));
            if (window.matchMedia('(pointer: fine)').matches) input.current?.focus();
        });
    }

    const send = async (event) => {
        event.preventDefault();
        const question = message.trim();
        if (!question || listening || request.current) return;

        const controller = new AbortController();
        request.current = controller;
        const fromVoice = voiceDraft.current;
        voiceDraft.current = false;
        autoReply.current = fromVoice && readVoiceReplies ? controller : null;
        speech.stopSpeaking();
        speech.clearStatus();
        const conversation = messages.at(-1)?.role === 'user' ? messages.slice(0, -1) : messages;
        const history = conversation.slice(1).slice(-6).map(({ role, content }) => ({
            role,
            content: content.slice(0, role === 'assistant' ? 4000 : maxQuestionLength),
        }));
        setMessages([...conversation, { role: 'user', content: question, language }]);
        setMessage('');
        setError('');
        setLoading(true);
        try {
            const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(35000)]);
            const payload = { message: question, history, language };
            const token = prediction?.context_token;
            let reply = await requestReply(token ? { ...payload, prediction: { context_token: token } } : payload, signal);
            if (token && reply.response.status === 400 && reply.data?.code === 'invalid_prediction_context') {
                reply = await requestReply(payload, signal);
            }
            const { response, data } = reply;
            if (!response.ok || typeof data?.response !== 'string' || !data.response.trim()) {
                throw new Error(data?.error || 'Could not get a reply. Try again.');
            }
            const replyLanguage = Object.hasOwn(languages, data.reply_locale) ? data.reply_locale : defaultLanguage;
            setMessages((previous) => [...previous, { role: 'assistant', content: data.response, language: replyLanguage }]);
            if (autoReply.current === controller) {
                speech.speak(data.response, replyLanguage, conversation.length + 1);
            }
        } catch (requestError) {
            if (!controller.signal.aborted) {
                setError(requestError instanceof TypeError || requestError.name === 'TimeoutError'
                    ? 'Could not reach the assistant. Try again.'
                    : requestError.message);
                if (input.current && !input.current.value) voiceDraft.current = fromVoice;
                setMessage((current) => current || question);
            }
        } finally {
            if (autoReply.current === controller) autoReply.current = null;
            if (!controller.signal.aborted) setLoading(false);
            request.current = null;
        }
    };

    const handleInputKeydown = (event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
        }
    };

    return (
        <>
            <button type="button" ref={button} onClick={open ? close : () => setOpen(true)}
                aria-label={open ? 'Close BhoomiSense assistant' : 'Open BhoomiSense assistant'}
                aria-expanded={open} aria-controls={open ? 'assistant-dialog' : undefined}
                className="fixed bottom-4 right-4 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-[#174b35] text-white shadow-lg hover:bg-emerald-900 sm:bottom-6 sm:right-6">
                {open ? <FiX size={21} aria-hidden="true" /> : <FiMessageCircle size={21} aria-hidden="true" />}
            </button>

            {open && (
                <section ref={dialog} id="assistant-dialog" role="dialog" aria-labelledby="assistant-title"
                    onKeyDown={(event) => { if (event.key === 'Escape') close(); }}
                    className="fixed bottom-[var(--assistant-bottom,5rem)] right-4 z-50 flex h-[min(35rem,var(--assistant-height,calc(100dvh-7rem)))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl sm:right-6">
                    <header className="flex items-center justify-between gap-3 bg-[#174b35] px-4 py-3 text-white">
                        <h2 id="assistant-title" className="text-base font-semibold">BhoomiSense assistant</h2>
                        <button type="button" onClick={close} aria-label="Close assistant" className="rounded-lg p-1.5 hover:bg-white/15">
                            <FiX size={19} aria-hidden="true" />
                        </button>
                    </header>

                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-stone-200 bg-white px-4 py-2 text-xs text-slate-700">
                        <label className="flex items-center gap-2">
                            <span>Language</span>
                            <select aria-label="Assistant language" value={language} onChange={changeLanguage} disabled={listening || loading}
                                className="max-w-36 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm text-slate-900 disabled:opacity-55">
                                {Object.entries(languages).map(([value, label]) => (
                                    <option key={value} value={value} lang={value}>{label}</option>
                                ))}
                            </select>
                        </label>
                        {speech.canListen && speech.canSpeak && (
                            <label className="flex items-center gap-1.5">
                                <input type="checkbox" checked={readVoiceReplies} className="accent-emerald-900"
                                    onChange={(event) => {
                                        setReadVoiceReplies(event.target.checked);
                                        if (!event.target.checked) autoReply.current = null;
                                    }} />
                                Read voice replies aloud
                            </label>
                        )}
                    </div>

                    <div ref={log} role="log" aria-label="Conversation" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-stone-50 p-4 text-sm">
                        {messages.map(({ role, content, language: messageLanguage }, index) => (
                            <div key={index} className={`max-w-[88%] rounded-xl px-3 py-2.5 leading-relaxed ${role === 'user'
                                ? 'self-end bg-[#174b35] text-white'
                                : 'self-start border border-stone-200 bg-white text-slate-800'}`}>
                                <p className="whitespace-pre-wrap break-words">
                                    <span className="sr-only">{role === 'user' ? 'You ' : 'Assistant '}</span>
                                    <span lang={messageLanguage}>{content}</span>
                                </p>
                                {role === 'assistant' && index > 0 && speech.canSpeak && (
                                    <button type="button" disabled={listening}
                                        aria-label={speech.speaking === index ? 'Stop reading answer' : 'Read answer aloud'}
                                        onClick={() => speech.speaking === index
                                            ? speech.stopSpeaking()
                                            : speech.speak(content, messageLanguage, index)}
                                        className="mt-2 flex min-h-9 items-center gap-1.5 rounded-lg border border-stone-200 px-2 text-xs font-medium text-emerald-900 hover:bg-emerald-50 disabled:opacity-50">
                                        {speech.speaking === index
                                            ? <><FiSquare aria-hidden="true" /> Stop</>
                                            : <><FiVolume2 aria-hidden="true" /> Listen</>}
                                    </button>
                                )}
                            </div>
                        ))}
                        {messages.length === 1 && (
                            <div className="flex flex-wrap gap-2" aria-label="Example questions" role="group">
                                {suggestedQuestions.map(({ label, question }) => (
                                    <button key={label} type="button" className="rounded-full border border-emerald-800/30 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50"
                                        onClick={() => {
                                            voiceDraft.current = false;
                                            speech.clearStatus();
                                            setMessage(question);
                                            if (window.matchMedia('(pointer: fine)').matches) input.current?.focus();
                                        }}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        )}
                        {loading && <p className="text-xs text-slate-600">Getting a reply…</p>}
                        {error && <p role="alert" className="text-xs text-red-800">{error}</p>}
                    </div>

                    <form onSubmit={send} className="border-t border-stone-200 bg-white p-3">
                        <div className="flex items-end gap-2">
                            <label className="min-w-0 flex-1">
                                <span className="sr-only">Ask a farming question</span>
                                <textarea rows={2} ref={input} value={message} maxLength={maxQuestionLength}
                                    onChange={(event) => {
                                        if (!event.target.value.trim()) voiceDraft.current = false;
                                        setMessage(event.target.value);
                                    }}
                                    onKeyDown={handleInputKeydown} placeholder="Ask a farming question"
                                    className="block w-full resize-none rounded-xl border border-stone-300 p-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20" />
                            </label>
                            {speech.canListen && (
                                <button type="button" onClick={toggleMicrophone} disabled={loading}
                                    aria-label={micLabel} title={micLabel}
                                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-900/30 disabled:opacity-50 ${listening
                                        ? 'bg-emerald-100 text-emerald-950' : 'bg-white text-emerald-900 hover:bg-emerald-50'}`}>
                                    {listening ? <FiSquare size={15} aria-hidden="true" /> : <FiMic size={17} aria-hidden="true" />}
                                </button>
                            )}
                            <button type="submit" disabled={listening || loading || !message.trim()} aria-label="Send message"
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#174b35] text-white hover:bg-emerald-900 disabled:opacity-55">
                                <FiSend size={16} aria-hidden="true" />
                            </button>
                        </div>
                        <p role="status" className="mt-2 text-xs text-slate-600">
                            {listening ? {
                                starting: 'Starting microphone…',
                                listening: 'Listening…',
                                finishing: 'Finishing transcript…',
                            }[speech.phase] : speech.status || (speech.canListen
                                ? 'Your browser may process microphone audio. You can edit the transcript before sending.'
                                : 'Voice input is unavailable in this browser. You can type your question.')}
                        </p>
                    </form>
                </section>
            )}
        </>
    );
}

export default memo(Chatbot);
