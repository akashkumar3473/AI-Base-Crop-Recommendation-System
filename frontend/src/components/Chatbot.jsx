import { memo, useEffect, useRef, useState } from 'react';
import { FiMessageCircle, FiSend, FiX } from 'react-icons/fi';
import { API_URL } from '../config';

const greeting = { role: 'assistant', content: 'Ask me about crops, soil, fertilizer or irrigation.' };
const maxQuestionLength = 2000;
const suggestedQuestions = [
    { label: 'Crop suggestions', question: 'What crops could I grow this season?' },
    { label: 'Soil health', question: 'How can I improve my soil health?' },
    { label: 'Irrigation', question: 'How do I know when my crops need water?' },
];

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
    const button = useRef(null);
    const input = useRef(null);
    const log = useRef(null);
    const request = useRef(null);

    useEffect(() => () => request.current?.abort(), []);

    useEffect(() => {
        if (open) input.current?.focus();
    }, [open]);

    useEffect(() => {
        if (log.current) log.current.scrollTop = log.current.scrollHeight;
    }, [open, messages, loading, error]);

    const close = () => {
        setOpen(false);
        button.current?.focus();
    };

    const send = async (event) => {
        event.preventDefault();
        const question = message.trim();
        if (!question || request.current) return;

        const controller = new AbortController();
        request.current = controller;
        const conversation = messages.at(-1)?.role === 'user' ? messages.slice(0, -1) : messages;
        const history = conversation.slice(1).slice(-6).map(({ role, content }) => ({
            role,
            content: content.slice(0, role === 'assistant' ? 4000 : maxQuestionLength),
        }));
        setMessages([...conversation, { role: 'user', content: question }]);
        setMessage('');
        setError('');
        setLoading(true);
        try {
            const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(35000)]);
            const payload = { message: question, history };
            const token = prediction?.context_token;
            let reply = await requestReply(token ? { ...payload, prediction: { context_token: token } } : payload, signal);
            if (token && reply.response.status === 400 && reply.data?.code === 'invalid_prediction_context') {
                reply = await requestReply(payload, signal);
            }
            const { response, data } = reply;
            if (!response.ok || typeof data?.response !== 'string' || !data.response.trim()) {
                throw new Error(data?.error || 'Could not get a reply. Try again.');
            }
            setMessages((previous) => [...previous, { role: 'assistant', content: data.response }]);
        } catch (requestError) {
            if (!controller.signal.aborted) {
                setError(requestError instanceof TypeError || requestError.name === 'TimeoutError'
                    ? 'Could not reach the assistant. Try again.'
                    : requestError.message);
                setMessage((current) => current || question);
            }
        } finally {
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
                <section id="assistant-dialog" role="dialog" aria-labelledby="assistant-title"
                    onKeyDown={(event) => { if (event.key === 'Escape') close(); }}
                    className="fixed bottom-20 right-4 z-50 flex h-[min(35rem,calc(100dvh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl sm:right-6">
                    <header className="flex items-center justify-between gap-3 bg-[#174b35] px-4 py-3 text-white">
                        <h2 id="assistant-title" className="text-base font-semibold">BhoomiSense assistant</h2>
                        <button type="button" onClick={close} aria-label="Close assistant" className="rounded-lg p-1.5 hover:bg-white/15">
                            <FiX size={19} aria-hidden="true" />
                        </button>
                    </header>

                    <div ref={log} role="log" aria-label="Conversation" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-stone-50 p-4 text-sm">
                        {messages.map(({ role, content }, index) => (
                            <p key={index} className={`max-w-[88%] whitespace-pre-wrap break-words rounded-xl px-3 py-2.5 leading-relaxed ${role === 'user'
                                ? 'self-end bg-[#174b35] text-white'
                                : 'self-start border border-stone-200 bg-white text-slate-800'}`}>
                                <span className="sr-only">{role === 'user' ? 'You ' : 'Assistant '}</span>{content}
                            </p>
                        ))}
                        {messages.length === 1 && (
                            <div className="flex flex-wrap gap-2" aria-label="Example questions" role="group">
                                {suggestedQuestions.map(({ label, question }) => (
                                    <button key={label} type="button" className="rounded-full border border-emerald-800/30 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50"
                                        onClick={() => {
                                            setMessage(question);
                                            input.current?.focus();
                                        }}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        )}
                        {loading && <p className="text-xs text-slate-600">Getting a reply…</p>}
                        {error && <p role="alert" className="text-xs text-red-800">{error}</p>}
                    </div>

                    <form onSubmit={send} className="flex items-end gap-2 border-t border-stone-200 bg-white p-3">
                        <label className="min-w-0 flex-1">
                            <span className="sr-only">Ask a farming question</span>
                            <textarea rows={2} ref={input} value={message} maxLength={maxQuestionLength} onChange={(event) => setMessage(event.target.value)}
                                onKeyDown={handleInputKeydown} placeholder="Ask a farming question"
                                className="block w-full resize-none rounded-xl border border-stone-300 p-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20" />
                        </label>
                        <button type="submit" disabled={loading || !message.trim()} aria-label="Send message"
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#174b35] text-white hover:bg-emerald-900 disabled:opacity-55">
                            <FiSend size={16} aria-hidden="true" />
                        </button>
                    </form>
                </section>
            )}
        </>
    );
}

export default memo(Chatbot);
