import { useEffect, useRef, useState } from 'react';
import { FiCheckCircle, FiInfo, FiVolume2, FiSquare } from 'react-icons/fi';
import CropHealthPhoto from './CropHealthPhoto';
import useChatSpeech from './useChatSpeech';
import { cropHealthGuidance, maizePestCheck } from '../cropHealthGuidance';
import { cropHealthCrops } from '../cropHealthCrops';

const selectClass = 'mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20';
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
        className="text-sm font-medium text-emerald-900 underline underline-offset-2">{source.title}</a>;
}

function LeafObservations({ crop }) {
    const [damage, setDamage] = useState('');
    const [pestSigns, setPestSigns] = useState(false);
    return (
        <div className="min-w-0 rounded-xl border border-stone-200 bg-stone-50 p-4">
            <label className="block text-sm font-semibold text-slate-900">
                Your estimate of visible leaf damage
                <select className={selectClass} value={damage} onChange={(event) => setDamage(event.target.value)}>
                    <option value="">Estimate the area yourself</option>
                    <option value="none">No visible damage</option>
                    <option value="limited">Under 10% of the leaf</option>
                    <option value="moderate">10–25% of the leaf</option>
                    <option value="extensive">More than 25% of the leaf</option>
                </select>
            </label>
            <p className="mt-2 text-sm text-slate-600">
                {damage && damage !== 'none' && <strong className="capitalize text-slate-800">{damage}. </strong>}
                This is your estimate for the photographed leaf. Check several plants to judge how widespread the damage is.
            </p>
            {crop === 'maize' && (
                <div className="mt-4 border-t border-stone-200 pt-4">
                    <p className="mb-2 text-sm font-semibold text-slate-900">Check signs you see on the plant</p>
                    <label className="flex items-start gap-2 text-sm font-medium text-slate-800">
                        <input type="checkbox" checked={pestSigns} className="mt-1 accent-emerald-900"
                            onChange={(event) => setPestSigns(event.target.checked)} />
                        I see ragged holes and droppings around the centre of the plant.
                    </label>
                    {pestSigns && (
                        <div className="mt-3 text-sm text-slate-700">
                            <h4 className="font-semibold text-slate-900">{maizePestCheck.title}</h4>
                            <p className="mt-1 text-xs text-slate-600">Based on the signs you selected.</p>
                            <p className="mt-1">{maizePestCheck.clue} {maizePestCheck.next}</p>
                            <div className="mt-2"><GuideLink source={maizePestCheck.source} /></div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function ObservationResult({ result }) {
    const cropInfo = cropHealthCrops.find(({ value }) => value === result.crop);
    const wide = result.framing === 'wide';
    return (
        <section aria-label="Observation checklist" className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
            <h2 className="text-xl font-semibold text-slate-900">
                {wide ? 'Whole-plant photo guidance' : 'Crop observation checklist'}
            </h2>
            <p className="mt-2 text-sm text-slate-700">
                {wide && cropInfo?.screening
                    ? 'A wider photo shows where the symptoms are on the plant. Take a close-up of one affected leaf for an AI check.'
                    : 'Use this checklist to document symptoms and share clear photos with your local Krishi Vigyan Kendra (KVK).'}
            </p>
            {wide && result.crop === 'maize' && (
                <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">
                    <p>Pink or red threads emerging from a maize ear can be normal corn silk.</p>
                    <div className="mt-2"><GuideLink source={maizeSilkGuide} /></div>
                </div>
            )}
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-slate-700">
                <li>Find the affected part. Look for spots, browning, holes, insects, or wilting.</li>
                <li>In daylight, take a sharp close-up of the affected part and a second photo showing the whole plant.</li>
                <li>Check a few nearby plants. Note which parts are affected, how many plants show symptoms, and when the signs started.</li>
            </ol>
        </section>
    );
}

function PhotoResult({ result }) {
    const speech = useChatSpeech();
    if (result.status === 'retake') {
        return (
            <section aria-label="Photo result" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-7">
                <h2 className="font-semibold text-amber-950">Take another photo</h2>
                <p className="mt-1 text-sm text-amber-900">{result.message}</p>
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
    const StatusIcon = isMatch ? FiCheckCircle : FiInfo;
    const speaking = speech.speaking !== null;
    const speakText = [guidance.title, guidance.clue, ...guidance.next].join('. ');
    return (
        <section aria-label="Photo result" className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-900">
                        <StatusIcon aria-hidden="true" /> Photo result
                    </p>
                    <h2 className="mt-1 text-xl font-semibold text-slate-900">{guidance.title}</h2>
                </div>
                {speech.canSpeak && (
                    <button type="button" onClick={() => speaking ? speech.stopSpeaking() : speech.speak(speakText, 'en-IN', 0)}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-emerald-800 px-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">
                        {speaking ? <><FiSquare aria-hidden="true" /> Stop reading</> : <><FiVolume2 aria-hidden="true" /> Read result aloud</>}
                    </button>
                )}
            </div>
            <p className="mt-2 text-sm text-slate-700">{guidance.clue}</p>
            {(result.status === 'uncertain' || result.condition === 'healthy') && coverage && (
                <p className="mt-2 text-sm text-slate-600"><strong>This photo check covers</strong> {coverage.toLowerCase()}.</p>
            )}
            {result.candidates?.length > 0 && (
                <p className="mt-2 text-sm text-slate-600">
                    Conditions to check further include {result.candidates.map((key) => cropHealthGuidance[key].title.replace(/^Possible /, '')).join(' and ')}.
                </p>
            )}
            {speech.status && <p className="mt-2 text-sm text-slate-600" role="status">{speech.status}</p>}
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
                <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900">What to check next</h3>
                    <ul className="mb-3 mt-2 list-disc space-y-2 pl-5 text-sm text-slate-700">
                        {guidance.next.map((step) => <li key={step}>{step}</li>)}
                    </ul>
                    {guidance.source && <GuideLink source={guidance.source} />}
                </div>
                <LeafObservations crop={result.crop} />
            </div>
        </section>
    );
}

export default function CropHealthCheck({ initialCrop }) {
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
                setError('Could not run the photo check. Check your connection or try a recent browser, then retry.');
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
            <header>
                <h1 ref={heading} tabIndex={-1} className="text-3xl font-semibold tracking-tight text-slate-900 focus:outline-none sm:text-4xl">Crop health check</h1>
                <p className="mt-2 text-sm text-slate-600">Check one affected leaf for supported conditions, or get guidance for a whole-plant photo.</p>
            </header>
            <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
                <CropHealthPhoto initialCrop={initialCrop} onAnalyze={analyze} onObserve={showObservations} busy={busy} onReset={reset} />
                <p className="mt-3 text-xs text-slate-600">
                    The first check may download a model. Your photo stays on this device.
                </p>
                {busy && <p role="status" className="mt-2 text-sm text-slate-700">Checking the photo. The first check may take longer.</p>}
                {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            </div>
            <div ref={resultPanel} aria-live="polite">
                {result?.status === 'observation' && <ObservationResult result={result} />}
                {result && result.status !== 'observation' && <PhotoResult result={result} />}
            </div>
        </div>
    );
}
