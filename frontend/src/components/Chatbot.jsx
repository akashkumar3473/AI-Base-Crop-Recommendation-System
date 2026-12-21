import { memo, useEffect, useRef, useState } from 'react';
import { LuGlobe, LuMic, LuSend, LuSquare, LuVolume2, LuX, LuArrowUpRight } from 'react-icons/lu';
import './Assistant.css';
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

function savedLanguage(fallback) {
    try {
        const saved = window.localStorage.getItem(languagePreference);
        return Object.hasOwn(languages, saved) ? saved : fallback;
    } catch {
        return fallback;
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

function Chatbot({ prediction, language: uiLanguage, open, setOpen }) {
    const hi = uiLanguage === 'hi';
    const prompt = hi ? 'खेती के बारे में पूछें' : 'Ask a farming question';
    const suggestions = hi ? [
        { label:'फसल सुझाव', question:'इस मौसम में कौन सी फसल लगाऊँ?' },
        { label:'मिट्टी की सेहत', question:'मैं अपनी मिट्टी की सेहत कैसे सुधार सकता हूँ?' },
        { label:'सिंचाई', question:'कैसे पता करूँ कि मेरी फसल को पानी कब चाहिए?' },
    ] : suggestedQuestions;
    const [message, setMessage] = useState('');
    const [messages, setMessages] = useState([greeting]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [language, setLanguage] = useState(() => savedLanguage(hi ? 'hi-IN' : defaultLanguage));
    const [readVoiceReplies, setReadVoiceReplies] = useState(true);
    const button = useRef(null);
    useEffect(() => {
        if (open) button.current = document.activeElement;
    }, [open]);
    const dialog = useRef(null);
    const input = useRef(null);
    const log = useRef(null);
    const request = useRef(null);
    const voiceDraft = useRef(false);
    const autoReply = useRef(null);
    const speech = useChatSpeech();
    const listening = speech.phase !== 'idle';
    const micLabel = {
        idle: hi ? 'बोलना शुरू करें' : 'Start voice input',
        starting: hi ? 'बोलना बंद करें' : 'Stop voice input',
        listening: hi ? 'बोलना बंद करें' : 'Stop voice input',
        finishing: hi ? 'रद्द करें' : 'Cancel voice input',
    }[speech.phase];

    useEffect(() => () => request.current?.abort(), []);

    useEffect(() => {
        if (!open) return;
        dialog.current?.showModal();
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
        dialog.current?.close();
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
                    ? (hi ? 'सहायक से संपर्क नहीं हो सका। दोबारा कोशिश करें।' : 'Could not reach the assistant. Try again.')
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


    if (!open) return null;
    const info = listening ? {
        starting:hi?'माइक्रोफ़ोन शुरू हो रहा है…':'Starting microphone…',
        listening:hi?'सुन रहे हैं…':'Listening…',
        finishing:hi?'लिख रहे हैं…':'Finishing transcript…',
    }[speech.phase] : speech.status || (speech.canListen
        ? (hi ? 'आपका ब्राउज़र आवाज़ संसाधित कर सकता है। भेजने से पहले लिखे हुए सवाल को जाँचें।'
            : 'Your browser may process microphone audio. You can edit the transcript before sending.')
        : (hi ? 'इस ब्राउज़र में आवाज़ से पूछना उपलब्ध नहीं है। सवाल टाइप करें।'
            : 'Voice input is unavailable in this browser. You can type your question.'));

    return <dialog ref={dialog} id="assistant-dialog" aria-labelledby="assistant-title"
        onCancel={event=>{event.preventDefault(); close();}}>
        <header>
            <img src="/sprout.svg" alt="" width="42" height="42" />
            <h2 id="assistant-title">{hi?'BhoomiSense सहायक':'BhoomiSense assistant'}</h2>
            <button type="button" onClick={close} aria-label={hi?'सहायक बंद करें':'Close assistant'}><LuX/></button>
        </header>
        <div className="voice-settings">
            <label>
                <LuGlobe aria-hidden="true"/>
                <select aria-label={hi?'सहायक की भाषा':'Assistant language'} value={language} onChange={changeLanguage} disabled={listening || loading}>
                    {Object.entries(languages).map(([value,label]) => <option key={value} value={value} lang={value}>{label}</option>)}
                </select>
            </label>
            {speech.canListen && speech.canSpeak && <label>
                <input type="checkbox" checked={readVoiceReplies} onChange={event => {
                    setReadVoiceReplies(event.target.checked);
                    if (!event.target.checked) autoReply.current = null;
                }}/>
                {hi?'बोले गए सवाल का जवाब सुनें':'Read voice replies aloud'}
            </label>}
        </div>
        <div ref={log} role="log" aria-label={hi?'बातचीत':'Conversation'} tabIndex={0}>
            {messages.map(({role, content, language: messageLanguage},index) => {
                const speaking = speech.speaking === index;
                const body = index === 0 && hi ? 'फसल, मिट्टी, खाद या सिंचाई के बारे में अपना सवाल पूछें।' : content;
                return <div key={index} className={'bubble ' + role}>
                    <p lang={messageLanguage}>
                        <span className="sr-only">{role === 'user' ? (hi?'आप ':'You ') : (hi?'सहायक ':'Assistant ')}</span>
                        <span>{role === 'assistant'
                            ? body.split(/\*\*([^*\n]+)\*\*/g).map((part,i)=>i%2?<strong key={i}>{part}</strong>:part)
                            : body}</span>
                    </p>
                    {role === 'assistant' && index > 0 && speech.canSpeak &&
                        <button type="button" disabled={listening}
                            aria-label={speaking ? (hi?'पढ़ना बंद करें':'Stop reading answer') : (hi?'जवाब सुनें':'Read answer aloud')}
                            onClick={()=>speaking?speech.stopSpeaking():speech.speak(content,messageLanguage,index)}>
                            {speaking ? <><LuSquare/>{hi?'रोकें':'Stop'}</> : <><LuVolume2/>{hi?'सुनें':'Listen'}</>}
                        </button>}
                </div>;
            })}
            {messages.length === 1 && <div className="assistant-starters" role="group" aria-label={hi?'उदाहरण':'Example questions'}>
                {suggestions.map(({label,question}) =>
                    <button key={label} type="button" onClick={()=>{
                        voiceDraft.current = false;
                        speech.clearStatus();
                        setMessage(question);
                        if (window.matchMedia('(pointer: fine)').matches) input.current?.focus();
                    }}>{label}<LuArrowUpRight/></button>)}
            </div>}
            {loading && <p className="replying">{hi?'जवाब आ रहा है…':'Getting a reply…'}</p>}
            {error && <p role="alert">{error}</p>}
        </div>
        <form onSubmit={send}>
            <div>
                <textarea aria-label={prompt} rows={2} ref={input} value={message} maxLength={maxQuestionLength}
                    onChange={event=>{
                        if (!event.target.value.trim()) voiceDraft.current = false;
                        setMessage(event.target.value);
                    }} onKeyDown={handleInputKeydown} placeholder={prompt}/>
                {speech.canListen && <button type="button" onClick={toggleMicrophone} disabled={loading}
                    aria-label={micLabel} title={micLabel} className="icon-button" aria-pressed={listening}>
                    {listening ? <LuSquare/> : <LuMic/>}
                </button>}
                <button type="submit" disabled={listening || loading || !message.trim()} aria-label={hi?'संदेश भेजें':'Send message'} className="primary-button">
                    <LuSend/>
                </button>
            </div>
            <p role="status">{info}</p>
        </form>
    </dialog>;
}

export default memo(Chatbot);
