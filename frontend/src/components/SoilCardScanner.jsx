import { useEffect, useId, useRef, useState } from 'react';
import { FiUploadCloud } from 'react-icons/fi';
import { parseSoilCard } from '../soilCardFields';
import { readSoilCard } from '../soilCardReader';
import { soilCardFormFields } from '../soilCardUnits';

const readings = [
    { key: 'nitrogen', formKey: 'N', label: 'Nitrogen (N)' },
    { key: 'phosphorus', formKey: 'P', label: 'Phosphorus (P)', basis: 'P2O5', oxideLabel: 'Phosphate (P₂O₅)' },
    { key: 'potassium', formKey: 'K', label: 'Potassium (K)', basis: 'K2O', oxideLabel: 'Potash (K₂O)' },
    { key: 'ph', formKey: 'pH', label: 'Soil pH' },
];
const units = ['mg/kg', 'ppm', 'kg/ha', 'g/kg', '%'];
const emptySoil = { factor: '', depthCm: '', bulkDensity: '' };
const inputClass = 'mt-1 w-full min-w-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 disabled:opacity-60';

function asMessages(value) {
    if (Array.isArray(value)) return value.filter((item) => typeof item === 'string');
    return typeof value === 'string' && value ? [value] : [];
}

function fieldMessages(feedback, key, formKey) {
    return asMessages(feedback?.[key] ?? feedback?.[formKey]);
}

function ReviewMessages({ id, errors, warnings }) {
    if (errors.length === 0 && warnings.length === 0) return null;

    return (
        <div id={id} className="mt-1.5 space-y-1 text-xs">
            {errors.map((message) => <p key={message} className="text-red-800">{message}</p>)}
            {warnings.map((message) => <p key={message} className="text-amber-900">{message}</p>)}
        </div>
    );
}

function ReviewReading({ definition, entry, id, converted, errors, warnings, update }) {
    const isPh = definition.key === 'ph';
    const notes = errors.length > 0 || warnings.length > 0;
    const descriptions = [notes ? `${id}-notes` : '', converted != null ? `${id}-preview` : ''].filter(Boolean).join(' ');

    return (
        <div className="py-3 first:pt-0 last:pb-0">
            <div className={isPh ? 'max-w-40' : 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2'}>
                <label className="min-w-0 text-sm font-medium text-slate-800" htmlFor={`${id}-value`}>
                    {definition.label}
                    <input
                        id={`${id}-value`}
                        value={entry.value}
                        onChange={(event) => update('value', event.target.value)}
                        inputMode="decimal"
                        type="text"
                        className={inputClass}
                        aria-invalid={errors.length ? true : undefined}
                        aria-describedby={descriptions || undefined}
                    />
                </label>
                {!isPh && (
                    <label className="min-w-0 text-sm font-medium text-slate-800" htmlFor={`${id}-unit`}>
                        Unit on card
                        <select
                            id={`${id}-unit`}
                            aria-label={`${definition.label} unit`}
                            aria-describedby={descriptions || undefined}
                            value={entry.unit}
                            onChange={(event) => update('unit', event.target.value)}
                            className={inputClass}
                        >
                            <option value="">Choose unit</option>
                            {units.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                            {entry.unit && !units.includes(entry.unit) && <option value={entry.unit}>{entry.unit}</option>}
                        </select>
                    </label>
                )}
            </div>
            {definition.basis && (
                <label className="mt-2 block text-sm font-medium text-slate-800" htmlFor={`${id}-basis`}>
                    Nutrient label on card
                    <select
                        id={`${id}-basis`}
                        aria-label={`${definition.label} nutrient label`}
                        value={entry.basis || ''}
                        onChange={(event) => update('basis', event.target.value)}
                        className={inputClass}
                    >
                        <option value="">Choose label</option>
                        <option value="elemental">{definition.label}</option>
                        <option value={definition.basis}>{definition.oxideLabel}</option>
                    </select>
                </label>
            )}
            <ReviewMessages id={`${id}-notes`} errors={errors} warnings={warnings} />
            {converted != null && (
                <p id={`${id}-preview`} className="mt-1.5 text-xs font-semibold text-emerald-900">
                    Crop form value {converted}{isPh ? '' : ' mg/kg'}
                </p>
            )}
        </div>
    );
}

export default function SoilCardScanner({ onApply, disabled = false }) {
    const id = useId();
    const activeRead = useRef(null);
    const reviewHeading = useRef(null);
    const [reading, setReading] = useState(null);
    const [review, setReview] = useState(null);
    const [soil, setSoil] = useState(emptySoil);
    const [confirmed, setConfirmed] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const hasReview = review !== null;

    useEffect(() => () => {
        const controller = activeRead.current;
        activeRead.current = null;
        controller?.abort();
    }, []);

    useEffect(() => {
        if (hasReview) reviewHeading.current?.focus();
    }, [hasReview]);

    const result = review ? soilCardFormFields(review, soil) : null;
    const values = result?.values || {};
    const valueCount = Object.keys(values).length;
    const depthNeeded = review && readings.some(({ key }) => key !== 'ph'
        && review[key].unit === 'kg/ha' && review[key].value.trim() !== '');

    function discard() {
        const controller = activeRead.current;
        activeRead.current = null;
        controller?.abort();
        setReading(null);
        setReview(null);
        setSoil(emptySoil);
        setConfirmed(false);
        setFeedback(null);
    }

    async function scan(event) {
        const input = event.currentTarget;
        const file = input.files?.[0];
        input.value = '';
        if (!file || disabled || activeRead.current) return;

        discard();
        const controller = new AbortController();
        activeRead.current = controller;
        setReading({ stage: 'Preparing scan' });
        try {
            const text = await readSoilCard(file, {
                signal: controller.signal,
                onProgress(update) {
                    if (activeRead.current !== controller) return;
                    const stage = update?.stage || 'Reading card';
                    const progress = Number.isFinite(update?.progress)
                        ? Math.max(0, Math.min(100, Math.round(update.progress * 100)))
                        : undefined;
                    setReading((previous) => previous?.stage === stage && previous?.progress === progress
                        ? previous : { stage, progress });
                },
            });
            if (activeRead.current !== controller) return;

            const detected = parseSoilCard(text);
            setReview(Object.fromEntries(readings.map(({ key }) => [key, {
                value: detected?.[key]?.value ?? '',
                unit: detected?.[key]?.unit ?? '',
                basis: detected?.[key]?.basis ?? '',
            }])));
        } catch (error) {
            if (activeRead.current !== controller) return;
            setFeedback({ error: true, message: error instanceof Error && error.message
                ? error.message : 'Could not read the card. Try a sharper photo or enter the readings in the crop form.' });
        } finally {
            if (activeRead.current === controller) {
                activeRead.current = null;
                setReading(null);
            }
        }
    }

    function updateReading(key, field, value) {
        setReview((previous) => ({ ...previous, [key]: { ...previous[key], [field]: value } }));
        setConfirmed(false);
    }

    function updateSoil(key, value) {
        setSoil((previous) => ({ ...previous, [key]: value }));
        setConfirmed(false);
    }

    function apply() {
        if (disabled || !confirmed || !valueCount) return;
        onApply(values);
        discard();
        setFeedback({ error: false, message: `Added ${valueCount} reviewed ${valueCount === 1 ? 'reading' : 'readings'} to the crop form.` });
    }

    return (
        <section className="my-5 rounded-xl border border-stone-200 bg-stone-50 p-4" aria-labelledby={`${id}-title`}>
            <h3 id={`${id}-title`} className="font-semibold text-slate-900">Scan a Soil Health Card</h3>
            <p className="mt-1 text-sm text-slate-600">Choose a photo or PDF. Your card stays in this browser.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="cursor-pointer rounded-lg border border-emerald-800 px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-emerald-800 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
                    <span className="inline-flex items-center gap-2">
                        <FiUploadCloud aria-hidden="true" />
                        Choose photo or PDF
                    </span>
                    <input
                        aria-label="Choose soil card photo or PDF"
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                        className="sr-only"
                        onChange={scan}
                        disabled={disabled || Boolean(reading)}
                    />
                </label>
                {reading && (
                    <button type="button" onClick={discard} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-stone-200">
                        Cancel scan
                    </button>
                )}
            </div>

            {reading && (
                <div className="mt-3 space-y-1">
                    <p role="status" className="text-sm text-slate-700">{reading.stage}</p>
                    {reading.progress != null && (
                        <progress aria-label="Soil card scan progress" max="100" value={reading.progress}
                            className="h-2 w-full accent-emerald-800" />
                    )}
                </div>
            )}
            {feedback && (
                <p role={feedback.error ? 'alert' : 'status'} className={`mt-3 text-sm ${feedback.error ? 'text-red-800' : 'text-emerald-900'}`}>
                    {feedback.message}
                </p>
            )}

            {review && (
                <div className="mt-4 rounded-xl border border-stone-200 bg-white p-3 sm:p-4">
                    <h4 ref={reviewHeading} tabIndex="-1" className="font-semibold text-slate-900">Review soil readings</h4>
                    <p className="mt-1 text-sm text-slate-600">Check each reading and unit against the card. You can correct the scan or use a subset of the readings.</p>
                    <fieldset disabled={disabled} className="mt-3 divide-y divide-stone-200">
                        <legend className="sr-only">Soil readings from the card</legend>
                        {readings.map((definition) => (
                            <ReviewReading
                                key={definition.key}
                                definition={definition}
                                id={`${id}-${definition.key}`}
                                entry={review[definition.key]}
                                converted={values[definition.formKey]}
                                errors={fieldMessages(result?.errors, definition.key, definition.formKey)}
                                warnings={fieldMessages(result?.warnings, definition.key, definition.formKey)}
                                update={(field, value) => updateReading(definition.key, field, value)}
                            />
                        ))}
                        {depthNeeded && (
                            <div className="pt-3">
                                <p className="text-sm font-semibold text-slate-900">Convert reported kg/ha</p>
                                <p className="mt-1 text-xs text-slate-600">Use your lab’s conversion factor, or enter the sample depth and bulk density to calculate mg/kg.</p>
                                <label htmlFor={`${id}-factor`} className="mt-2 block text-sm font-medium text-slate-800">
                                    Lab factor (kg/ha per mg/kg)
                                    <input id={`${id}-factor`} type="text" inputMode="decimal" value={soil.factor}
                                        onChange={(event) => updateSoil('factor', event.target.value)} className={inputClass} />
                                </label>
                                {!soil.factor.trim() && (
                                    <div className="mt-2 grid grid-cols-2 gap-2">
                                        <label htmlFor={`${id}-depth`} className="min-w-0 text-sm font-medium text-slate-800">
                                            Sample depth (cm)
                                            <input id={`${id}-depth`} type="text" inputMode="decimal" value={soil.depthCm}
                                                onChange={(event) => updateSoil('depthCm', event.target.value)} className={inputClass} />
                                        </label>
                                        <label htmlFor={`${id}-density`} className="min-w-0 text-sm font-medium text-slate-800">
                                            Bulk density (g/cm³)
                                            <input id={`${id}-density`} type="text" inputMode="decimal" value={soil.bulkDensity}
                                                onChange={(event) => updateSoil('bulkDensity', event.target.value)} className={inputClass} />
                                        </label>
                                    </div>
                                )}
                                <ReviewMessages id={`${id}-soil-notes`}
                                    errors={['factor', 'depthCm', 'bulkDensity'].flatMap((field) => fieldMessages(result?.errors, field))}
                                    warnings={['factor', 'depthCm', 'bulkDensity'].flatMap((field) => fieldMessages(result?.warnings, field))} />
                            </div>
                        )}
                    </fieldset>
                    <ReviewMessages id={`${id}-review-notes`}
                        errors={Array.isArray(result?.errors) ? asMessages(result.errors) : fieldMessages(result?.errors, '_form')}
                        warnings={Array.isArray(result?.warnings) ? asMessages(result.warnings) : fieldMessages(result?.warnings, '_form')} />
                    <p className="mt-3 text-sm font-medium text-slate-700">
                        {valueCount ? `${valueCount} of 4 readings ready for the crop form.` : 'Add a usable reading and its unit to continue.'}
                    </p>
                    <label className="mt-3 flex items-start gap-2 text-sm text-slate-800">
                        <input type="checkbox" checked={confirmed} disabled={disabled || !valueCount}
                            onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-emerald-800" />
                        I checked the values and units on the card.
                    </label>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={apply} disabled={disabled || !confirmed || !valueCount}
                            className="rounded-lg bg-[#174b35] px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60">
                            Apply reviewed values
                        </button>
                        <button type="button" onClick={discard} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-stone-100">
                            Continue manually
                        </button>
                    </div>
                </div>
            )}
        </section>
    );
}
