import { useCallback, useEffect, useRef, useState } from 'react';

const recognitionErrors = {
    'not-allowed': 'Allow microphone access in your browser to use voice input.',
    'service-not-allowed': 'Your browser blocked its speech service. You can still type your question.',
    'audio-capture': 'No working microphone was found. Check your microphone or type your question.',
    'language-not-supported': 'Your browser cannot recognize speech in this language. Try typing your question.',
    'network': 'The speech service could not connect. Try again or type your question.',
    'no-speech': 'No speech was detected. Try speaking again.',
};

function speechChunks(text) {
    // Short utterances also work with Chromium's remote voices.
    const chunkLength = 170;
    const chunks = [];
    let remaining = text.trim();
    while (remaining.length > chunkLength) {
        const prefix = remaining.slice(0, chunkLength + 1);
        const sentenceEnd = [...prefix.matchAll(/[.!?।！？](?=\s)/gu)].at(-1)?.index;
        const space = prefix.search(/\s(?=\S*$)/u);
        let end = sentenceEnd >= chunkLength / 2 ? sentenceEnd + 1 : (space > 0 ? space : chunkLength);
        if (/[\uD800-\uDBFF]/u.test(prefix[end - 1])) end -= 1;
        chunks.push(remaining.slice(0, end));
        remaining = remaining.slice(end).trimStart();
    }
    if (remaining) chunks.push(remaining);
    return chunks;
}

function speechVoice(voices, language) {
    const locale = language.toLowerCase();
    const candidates = voices.filter((voice) => (
        voice.lang.toLowerCase().split(/[-_]/)[0] === locale.split('-')[0]
    ));
    return candidates.find((voice) => voice.lang.toLowerCase().replaceAll('_', '-') === locale) ?? candidates[0];
}

export default function useChatSpeech() {
    const recognition = useRef(null);
    const utterance = useRef(null);
    const [phase, setPhase] = useState('idle');
    const [speaking, setSpeaking] = useState(null);
    const [status, setStatus] = useState('');
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const synthesis = window.speechSynthesis;
    const canSpeak = Boolean(synthesis && window.SpeechSynthesisUtterance);

    const stopSpeaking = useCallback(() => {
        if (!utterance.current) return;
        utterance.current = null;
        synthesis.cancel();
        setSpeaking(null);
    }, [synthesis]);

    const cancelListening = useCallback(() => {
        const active = recognition.current;
        recognition.current = null;
        active?.abort();
        setPhase('idle');
    }, []);

    function stopAll() {
        cancelListening();
        stopSpeaking();
        setStatus('');
    }

    useEffect(() => {
        synthesis?.getVoices();
        return () => {
            const active = recognition.current;
            const wasSpeaking = Boolean(utterance.current);
            recognition.current = null;
            utterance.current = null;
            active?.abort();
            if (wasSpeaking) synthesis.cancel();
        };
    }, [synthesis]);

    function listen(language, onTranscript) {
        if (!Recognition || recognition.current) return;
        stopSpeaking();
        setStatus('');
        let session;
        try {
            session = new Recognition();
            session.lang = language;
            session.continuous = false;
            session.interimResults = false;
            session.maxAlternatives = 1;
            recognition.current = session;
            let heardSpeech = false;

            session.onstart = () => {
                if (recognition.current === session) {
                    setPhase((current) => current === 'starting' ? 'listening' : current);
                }
            };
            session.onresult = (event) => {
                if (recognition.current !== session) return;
                const transcript = Array.from(event.results).slice(event.resultIndex)
                    .filter((result) => result.isFinal).map((result) => result[0]?.transcript).join(' ').trim();
                if (transcript) {
                    heardSpeech = true;
                    onTranscript(transcript);
                }
            };
            session.onerror = ({ error }) => {
                if (recognition.current !== session) return;
                recognition.current = null;
                setPhase('idle');
                if (error !== 'aborted') {
                    setStatus(recognitionErrors[error] || 'Voice input stopped. Try again or type your question.');
                }
            };
            session.onend = () => {
                if (recognition.current !== session) return;
                recognition.current = null;
                setPhase('idle');
                if (heardSpeech) setStatus('Transcript ready. Review it before sending.');
                else setStatus(recognitionErrors['no-speech']);
            };
            setPhase('starting');
            session.start();
        } catch {
            recognition.current = null;
            setPhase('idle');
            setStatus('Could not start voice input. Check your microphone or type your question.');
        }
    }

    function stopListening() {
        const active = recognition.current;
        if (!active) return;
        setPhase('finishing');
        try {
            active.stop();
        } catch {
            cancelListening();
            setStatus('Voice input stopped. You can try again.');
        }
    }

    function speak(text, language, id) {
        if (!canSpeak || recognition.current) return;
        stopSpeaking();
        setStatus('');
        const voices = synthesis.getVoices();
        const voice = speechVoice(voices, language);
        if (!voice) {
            setStatus(voices.length
                ? 'No voice is available for this language on your device. You can read the answer above.'
                : 'No speech voices are available yet. Try the speaker again or read the answer above.');
            return;
        }
        const spokenText = text.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1').replace(/[*`#]/g, '');
        const chunks = speechChunks(spokenText);
        if (!chunks.length) return;
        setSpeaking(id);
        play(0);

        function play(index) {
            const next = new window.SpeechSynthesisUtterance(chunks[index]);
            next.lang = voice.lang;
            next.voice = voice;
            utterance.current = next;

            function finish(error) {
                if (utterance.current !== next) return;
                utterance.current = null;
                if (!error && index + 1 < chunks.length) {
                    play(index + 1);
                    return;
                }
                setSpeaking(null);
                if (error === 'not-allowed') setStatus('Tap the speaker beside the answer to start playback.');
                else if (error === 'language-unavailable' || error === 'voice-unavailable') {
                    setStatus('No voice is available for this language on your device. You can read the answer above.');
                } else if (error && error !== 'interrupted' && error !== 'canceled') {
                    setStatus('The answer could not be read aloud. Try the speaker button again.');
                }
            }

            next.onend = () => finish();
            next.onerror = ({ error }) => finish(error);
            try {
                synthesis.speak(next);
            } catch {
                finish('synthesis-failed');
            }
        }
    }

    return {
        canListen: Boolean(Recognition), canSpeak, phase, speaking, status,
        clearStatus: () => setStatus(''), listen, stopListening, cancelListening, speak, stopSpeaking, stopAll,
    };
}
