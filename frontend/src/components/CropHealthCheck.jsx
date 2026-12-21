import { useEffect, useRef, useState } from 'react';
import { LuCircleCheck, LuInfo, LuShieldCheck, LuVolume2, LuSquare } from 'react-icons/lu';
import { PageHeading } from './Interface';
import './FieldTools.css';
import CropHealthPhoto from './CropHealthPhoto';
import useChatSpeech from './useChatSpeech';
import { cropHealthGuidance, maizePestCheck } from '../cropHealthGuidance';
import { cropHealthCrops } from '../cropHealthCrops';

const uncertainty = {
    title: 'Photo result is inconclusive',
    clue: 'The visible signs did not give a clear match among the conditions covered for this crop.',
    next: [
        'Find one leaf with a clear spot, patch, or damaged edge. In daylight, move close enough for the leaf to fill the frame and tap it to focus.',
        'Take a second photo of the other side of that leaf or another leaf with the same symptoms. Contact your local Krishi Vigyan Kendra (KVK) if the damage is spreading.',
    ],
};

const maizeSilkGuide = {
    title: 'Maize flowering and silk colour',
    url: 'https://inspection.canada.ca/en/plant-health/plant-varieties/novel-traits/applicants/directive-94-08/biology-documents/zea-mays-maize',
};

function GuideLink({ source }) {
    return <a href={source.url} target="_blank" rel="noreferrer"
        className="tool-link" lang="en">{source.title}</a>;
}

function LeafObservations({ crop, hi }) {
    const [damage, setDamage] = useState('');
    const [pestSigns, setPestSigns] = useState(false);
    return (
        <div className="health-observations">
            <label className="block text-sm font-semibold">
                {hi ? 'पत्ती पर दिखने वाले नुकसान का आपका अनुमान' : 'Your estimate of visible leaf damage'}
                <select className="mt-2 tool-input" value={damage} onChange={(event) => setDamage(event.target.value)}>
                    <option value="">{hi ? 'प्रभावित हिस्से का अनुमान लगाएँ' : 'Estimate the area yourself'}</option>
                    <option value="none">{hi ? 'कोई नुकसान नहीं दिख रहा' : 'No visible damage'}</option>
                    <option value="limited">{hi ? 'पत्ती का 10% से कम' : 'Under 10% of the leaf'}</option>
                    <option value="moderate">{hi ? 'पत्ती का 10–25%' : '10–25% of the leaf'}</option>
                    <option value="extensive">{hi ? 'पत्ती का 25% से अधिक' : 'More than 25% of the leaf'}</option>
                </select>
            </label>
            <p className="mt-2 tool-caption">
                {damage && damage !== 'none' && <strong className="capitalize">{hi ? { limited: 'सीमित', moderate: 'मध्यम', extensive: 'अधिक' }[damage] : damage}. </strong>}
                {hi ? 'यह केवल फोटो में दिख रही पत्ती का आपका अनुमान है। नुकसान कितना फैला है, यह जानने के लिए कई पौधे देखें।' : 'This is your estimate for the photographed leaf. Check several plants to judge how widespread the damage is.'}
            </p>
            {crop === 'maize' && (
                <div className="mt-4 border-t border-[var(--border)] pt-4">
                    <p className="mb-2 text-sm font-semibold">{hi ? 'पौधे पर दिखने वाले लक्षण चुनें' : 'Check signs you see on the plant'}</p>
                    <label className="flex items-start gap-2 text-sm font-medium">
                        <input type="checkbox" checked={pestSigns} className="mt-1 shrink-0"
                            onChange={(event) => setPestSigns(event.target.checked)} />
                        {hi ? 'मुझे पौधे के बीच में कटे-फटे छेद और कीट का मल दिख रहा है।' : 'I see ragged holes and droppings around the centre of the plant.'}
                    </label>
                    {pestSigns && (
                        <div className="mt-3 text-sm" lang="en">
                            <h4 className="font-semibold">{maizePestCheck.title}</h4>
                            <p className="mt-1 tool-caption">Based on the signs you selected.</p>
                            <p className="mt-1">{maizePestCheck.clue} {maizePestCheck.next}</p>
                            <div className="mt-2"><GuideLink source={maizePestCheck.source} /></div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function ObservationResult({ result, hi }) {
    const cropInfo = cropHealthCrops.find(({ value }) => value === result.crop);
    const wide = result.framing === 'wide';
    return (
        <section aria-label={hi ? 'निरीक्षण सूची' : 'Observation checklist'} className="panel">
            <h2 className="section-title">
                {wide ? (hi ? 'पूरे पौधे की फोटो के लिए मार्गदर्शन' : 'Whole-plant photo guidance') : (hi ? 'फसल निरीक्षण सूची' : 'Crop observation checklist')}
            </h2>
            <p className="mt-2 text-sm">
                {wide && cropInfo?.screening
                    ? (hi ? 'पूरे पौधे की फोटो से लक्षणों की जगह दिखती है। एआई जाँच के लिए प्रभावित पत्ती की पास से फोटो लें।' : 'A wider photo shows where the symptoms are on the plant. Take a close-up of one affected leaf for an AI check.')
                    : (hi ? 'इस सूची से लक्षण दर्ज करें और स्पष्ट फोटो अपने कृषि विज्ञान केंद्र से साझा करें।' : 'Use this checklist to document symptoms and share clear photos with your local Krishi Vigyan Kendra (KVK).')}
            </p>
            {wide && result.crop === 'maize' && (
                <div className="health-hint">
                    <p>{hi ? 'मक्के के भुट्टे से निकलने वाले गुलाबी या लाल रेशे सामान्य हो सकते हैं।' : 'Pink or red threads emerging from a maize ear can be normal corn silk.'}</p>
                    <div className="mt-2"><GuideLink source={maizeSilkGuide} /></div>
                </div>
            )}
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
                <li>{hi ? 'प्रभावित हिस्से पर धब्बे, भूरापन, छेद, कीट या मुरझाने के लक्षण देखें।' : 'Find the affected part. Look for spots, browning, holes, insects, or wilting.'}</li>
                <li>{hi ? 'दिन में प्रभावित हिस्से की पास से साफ़ फोटो लें और दूसरी फोटो पूरे पौधे की लें।' : 'In daylight, take a sharp close-up of the affected part and a second photo showing the whole plant.'}</li>
                <li>{hi ? 'कुछ आसपास के पौधे जाँचें। लिखें कि कौन से हिस्से प्रभावित हैं, कितने पौधों में लक्षण हैं और कब से हैं।' : 'Check a few nearby plants. Note which parts are affected, how many plants show symptoms, and when the signs started.'}</li>
            </ol>
        </section>
    );
}

function PhotoResult({ result, hi }) {
    const speech = useChatSpeech();
    if (result.status === 'retake') {
        return (
            <section aria-label={hi ? 'फोटो का परिणाम' : 'Photo result'} className="health-warning">
                <h2 className="section-title">{hi ? 'दूसरी फोटो लें' : 'Take another photo'}</h2>
                <p className="mt-1" lang="en">{result.message}</p>
            </section>
        );
    }

    const reason = {
        'photo-scope': 'Use a sharp close-up of one tomato leaf. This image falls outside the photos the tomato check can assess reliably.',
        coverage: 'The strongest match falls outside the conditions this crop check covers.',
    }[result.reason];
    const guidance = cropHealthGuidance[result.condition] ?? { ...uncertainty, clue: reason ?? uncertainty.clue };
    const coverage = cropHealthCrops.find(({ value }) => value === result.crop)?.coverage;
    const isMatch = result.status === 'match' && result.condition !== 'healthy';
    const StatusIcon = isMatch ? LuCircleCheck : LuInfo;
    const speaking = speech.speaking !== null;
    const speakText = [guidance.title, guidance.clue, ...guidance.next].join('. ');
    return (
        <section aria-label={hi ? 'फोटो का परिणाम' : 'Photo result'} className="panel">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="eyebrow">
                        <StatusIcon aria-hidden="true" />{hi ? 'फोटो का परिणाम' : 'Photo result'}
                    </p>
                    <h2 className="section-title mt-2" lang="en">{guidance.title}</h2>
                </div>
                {speech.canSpeak && (
                    <button type="button" onClick={() => speaking ? speech.stopSpeaking() : speech.speak(speakText, 'en-IN', 0)}
                        className="outline-button">
                        {speaking ? <><LuSquare aria-hidden="true" />{hi ? 'रोकें' : 'Stop reading'}</> : <><LuVolume2 aria-hidden="true" />{hi ? 'परिणाम अंग्रेज़ी में सुनें' : 'Read result aloud'}</>}
                    </button>
                )}
            </div>
            <p lang="en" className="mt-3 text-sm">{guidance.clue}</p>
            {(result.status === 'uncertain' || result.condition === 'healthy') && coverage && (
                <p className="mt-2 tool-caption" lang="en"><strong>This photo check covers</strong> {coverage.toLowerCase()}.</p>
            )}
            {result.candidates?.length > 0 && (
                <p className="mt-2 tool-caption" lang="en">
                    Conditions to check further include {result.candidates.map((key) => cropHealthGuidance[key]?.title.replace(/^Possible /, '')).filter(Boolean).join(' and ')}.
                </p>
            )}
            {speech.status && <p className="mt-2 tool-caption" role="status">{speech.status}</p>}
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
                <div className="min-w-0">
                    <h3 className="font-semibold">{hi ? 'अब क्या देखें' : 'What to check next'}</h3>
                    <ul lang="en" className="mb-3 mt-2 list-disc space-y-2 pl-5 text-sm">
                        {guidance.next.map((step) => <li key={step}>{step}</li>)}
                    </ul>
                    {guidance.source && <GuideLink source={guidance.source} />}
                </div>
                <LeafObservations crop={result.crop} hi={hi} />
            </div>
        </section>
    );
}

export default function CropHealthCheck({ initialCrop, language }) {
    const hi = language === 'hi';
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);
    const currentRequest = useRef(null);
    const resultPanel = useRef(null);
    const heading = useRef(null);

    useEffect(() => () => currentRequest.current?.abort(), []);
    useEffect(() => {
        heading.current?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }, []);
    useEffect(() => {
        if (result) resultPanel.current?.scrollIntoView({ block: 'nearest' });
    }, [result]);

    function reset() {
        currentRequest.current?.abort();
        currentRequest.current = null;
        setBusy(false);
        setError('');
        setResult(null);
    }

    async function analyze(input) {
        if (currentRequest.current || input.framing !== 'leaf'
            || !cropHealthCrops.some(({ value, screening }) => value === input.crop && screening)) return;
        const controller = new AbortController();
        currentRequest.current = controller;
        setBusy(true);
        setError('');
        setResult(null);
        try {
            const { analyzeCropPhoto } = await import('../cropHealthModel');
            controller.signal.throwIfAborted();
            const analysis = await analyzeCropPhoto(input, controller.signal);
            if (!controller.signal.aborted) setResult({ ...analysis, crop: input.crop });
        } catch {
            if (!controller.signal.aborted) {
                setError(hi ? 'जाँच शुरू नहीं हुई। इंटरनेट कनेक्शन जाँचें या नए ब्राउज़र में फिर कोशिश करें।' : 'Could not run the photo check. Check your connection or try a recent browser, then retry.');
            }
        } finally {
            if (currentRequest.current === controller) {
                currentRequest.current = null;
                setBusy(false);
            }
        }
    }

    function showObservations({ crop, framing }) {
        reset();
        setResult({ status: 'observation', crop, framing });
    }

    return (
        <div className="space-y-5">
            <PageHeading title={<span ref={heading} tabIndex={-1} className="focus:outline-none">{hi ? 'फसल स्वास्थ्य जाँच' : 'Crop health check'}</span>}
                description={hi ? 'प्रभावित पत्ती की जाँच करें या पूरे पौधे की फोटो के लिए मार्गदर्शन लें।' : 'Check one affected leaf for supported conditions, or get guidance for a whole-plant photo.'} />
            <div className="panel">
                <CropHealthPhoto hi={hi} initialCrop={initialCrop} onAnalyze={analyze} onObserve={showObservations} busy={busy} onReset={reset} />
                <p className="health-privacy tool-caption">
                    <LuShieldCheck aria-hidden="true" className="shrink-0" size={17} />
                    {hi ? 'फोटो आपके डिवाइस पर ही रहती है। पहली जाँच में मॉडल डाउनलोड हो सकता है।' : 'Your photo stays on this device. The first check may download a model.'}
                </p>
                {busy && <p role="status" className="mt-2 text-sm">{hi ? 'फोटो की जाँच चल रही है। पहली जाँच में अधिक समय लग सकता है।' : 'Checking the photo. The first check may take longer.'}</p>}
                {error && <p role="alert" className="tool-error">{error}</p>}
            </div>
            <div ref={resultPanel} aria-live="polite">
                {result?.status === 'observation' && <ObservationResult result={result} hi={hi} />}
                {result && result.status !== 'observation' && <PhotoResult result={result} hi={hi} />}
            </div>
        </div>
    );
}
