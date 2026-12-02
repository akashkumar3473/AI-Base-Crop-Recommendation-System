import { useEffect, useId, useRef, useState } from 'react';
import { FiCamera, FiImage } from 'react-icons/fi';
import { cropHealthCrops } from '../cropHealthCrops';
import { prepareCropHealthPhoto } from '../cropHealthPhoto';

const chooseClass = 'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-emerald-800 px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-emerald-800 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60';
const cropGroups = [
    { label: 'Leaf photo screening', options: cropHealthCrops.filter((crop) => crop.screening) },
    { label: 'Observations only', options: cropHealthCrops.filter((crop) => !crop.screening) },
];
const framingOptions = [
    { value: 'leaf', label: 'Close-up of one leaf', description: 'One affected leaf or a section of it fills most of the frame. You can see the spots or damage clearly.' },
    { value: 'wide', label: 'Whole plant or wider view', description: 'The frame shows several leaves, a stalk, a cob or other plant part, or a wider view of the crop.' },
];

export default function CropHealthPhoto({ onAnalyze, onObserve, busy = false, onReset, initialCrop }) {
    const id = useId();
    const preparation = useRef(null);
    const ownedPreview = useRef(null);
    const filePicker = useRef(null);
    const [crop, setCrop] = useState(() => {
        if (!initialCrop) return '';
        return cropHealthCrops.some(({ value }) => value === initialCrop) ? initialCrop : 'other';
    });
    const [photo, setPhoto] = useState(null);
    const [framing, setFraming] = useState('');
    const [preparing, setPreparing] = useState(false);
    const [error, setError] = useState('');
    const photoHelp = `${id}-guidance ${id}-formats`;
    const selection = cropHealthCrops.find(({ value }) => value === crop);
    const observationsOnly = Boolean(selection && (!selection.screening || framing === 'wide'));
    const canScreen = Boolean(selection?.screening && photo && framing === 'leaf');
    const canObserve = Boolean(observationsOnly && onObserve);
    const photoAction = photo ? 'Replace photo' : 'Choose photo';

    useEffect(() => () => {
        preparation.current?.abort();
        if (ownedPreview.current) URL.revokeObjectURL(ownedPreview.current);
    }, []);

    function cancelPreparation() {
        preparation.current?.abort();
        preparation.current = null;
        setPreparing(false);
        setError('');
    }

    function clearPhoto() {
        cancelPreparation();
        if (ownedPreview.current) {
            URL.revokeObjectURL(ownedPreview.current);
            ownedPreview.current = null;
        }
        setPhoto(null);
        setFraming('');
        onReset?.();
        filePicker.current?.focus();
    }

    async function choosePhoto(event) {
        const input = event.currentTarget;
        const file = input.files?.[0];
        input.value = '';
        if (!file || busy) return;

        cancelPreparation();
        const controller = new AbortController();
        preparation.current = controller;
        setPreparing(true);
        try {
            const prepared = await prepareCropHealthPhoto(file, controller.signal);
            if (preparation.current !== controller || controller.signal.aborted) {
                URL.revokeObjectURL(prepared.previewUrl);
                return;
            }
            if (ownedPreview.current) URL.revokeObjectURL(ownedPreview.current);
            ownedPreview.current = prepared.previewUrl;
            setPhoto(prepared);
            setFraming('');
            onReset?.();
        } catch (failure) {
            if (preparation.current === controller && !controller.signal.aborted) {
                setError(failure instanceof Error ? failure.message : 'Could not open this photo. Try another image.');
            }
        } finally {
            if (preparation.current === controller) {
                preparation.current = null;
                setPreparing(false);
            }
        }
    }

    function submit(event) {
        event.preventDefault();
        if (busy || preparing) return;
        setError('');
        if (canScreen) onAnalyze({ crop, image: photo.image, framing });
        if (canObserve) onObserve({ crop, framing: framing || null });
    }

    return (
        <section aria-labelledby={`${id}-heading`}>
            <h2 id={`${id}-heading`} className="text-xl font-semibold text-slate-900">Crop photo</h2>
            <form onSubmit={submit} className="mt-4 space-y-5">
                <div className="max-w-md">
                    <label htmlFor={`${id}-crop`} className="block text-sm font-medium text-slate-700">Crop in the photo</label>
                    <select id={`${id}-crop`} value={crop} required disabled={busy}
                        className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/20 disabled:opacity-60"
                        onChange={(event) => {
                            setCrop(event.target.value);
                            onReset?.();
                        }}>
                        <option value="" disabled>Choose a crop</option>
                        {cropGroups.map(({ label, options }) => (
                            <optgroup key={label} label={label}>
                                {options.map(({ value, label: cropLabel }) => <option key={value} value={value}>{cropLabel}</option>)}
                            </optgroup>
                        ))}
                    </select>
                    {selection?.coverage && <p className="mt-2 text-sm text-slate-600">{selection.coverage}.</p>}
                </div>

                <div className="grid items-start gap-5 md:grid-cols-2">
                    <div className="min-w-0 rounded-xl border border-stone-200 bg-stone-50 p-4">
                        <p id={`${id}-guidance`} className="mb-3 text-sm leading-relaxed text-slate-700">
                            {selection && !selection.screening
                                ? 'You can attach a reference photo to help you complete the observation checklist.'
                                : 'For leaf screening, use even daylight and a sharp close-up of one affected leaf. Include the damage and some surrounding leaf tissue.'}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                            <label className={chooseClass}>
                                <FiImage aria-hidden="true" />
                                {photoAction}
                                <input ref={filePicker} aria-label={photoAction} aria-describedby={photoHelp} type="file"
                                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                    className="sr-only" onChange={choosePhoto} disabled={busy} />
                            </label>
                            <label className={`${chooseClass} [@media(pointer:fine)]:hidden`}>
                                <FiCamera aria-hidden="true" />
                                Take photo
                                <input aria-label="Take photo" aria-describedby={photoHelp} type="file"
                                    accept="image/*" capture="environment" className="sr-only"
                                    onChange={choosePhoto} disabled={busy} />
                            </label>
                        </div>
                        <p id={`${id}-formats`} className="mt-2 text-xs text-slate-600">JPEG, PNG, or WebP up to 15 MB.</p>
                        {photo && (
                            <figure className="mt-3">
                                <img src={photo.previewUrl} alt="Selected crop photo"
                                    className="max-h-72 w-full rounded-lg border border-stone-200 bg-white object-contain" />
                                <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                    <span role="status" className="text-sm text-emerald-900">Photo ready</span>
                                    <button type="button" onClick={clearPhoto} disabled={busy}
                                        className="min-h-10 rounded-lg px-2 text-sm font-medium text-slate-700 underline underline-offset-2 hover:text-emerald-900 disabled:opacity-60">
                                        Remove photo
                                    </button>
                                </figcaption>
                            </figure>
                        )}
                        {preparing && <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <p role="status" className="text-sm text-slate-600">Preparing photo…</p>
                            <button type="button" onClick={cancelPreparation} className="min-h-10 rounded-lg px-2 text-sm font-medium text-slate-700 underline underline-offset-2">
                                Cancel preparation
                            </button>
                        </div>}
                        {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
                    </div>

                    <div className="min-w-0 space-y-3">
                        {photo && (
                            <fieldset disabled={busy || preparing}>
                                <legend className="text-sm font-semibold text-slate-900">What does this photo show?</legend>
                                <div className="mt-2 space-y-2">
                                    {framingOptions.map(({ value, label, description }) => (
                                        <label key={value} className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 p-3 hover:bg-stone-50 has-[:checked]:border-emerald-700 has-[:checked]:bg-emerald-50">
                                            <input type="radio" name={`${id}-framing`} value={value} checked={framing === value}
                                                className="mt-1 accent-emerald-800"
                                                onChange={() => {
                                                    setFraming(value);
                                                    onReset?.();
                                                }} />
                                            <span className="min-w-0">
                                                <span className="block text-sm font-semibold text-slate-900">{label}</span>
                                                <span className="mt-0.5 block text-sm text-slate-600">{description}</span>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        )}
                        {framing === 'wide' && selection?.screening && (
                            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                                <h3 className="font-semibold">Prepare a leaf close-up</h3>
                                <p className="mt-1">
                                    Keep the wider photo for a field adviser. For screening, take a sharp close-up of one affected leaf in daylight.
                                </p>
                                <button type="button" onClick={() => filePicker.current?.click()} disabled={busy}
                                    className="mt-1 min-h-10 rounded-lg text-sm font-semibold underline underline-offset-2 disabled:opacity-60">
                                    Replace with a leaf close-up
                                </button>
                            </div>
                        )}
                        {selection && !selection.screening && (
                            <p className="text-sm text-slate-700">
                                <strong>Observations only.</strong> The checklist helps you describe visible crop damage and decide what to check next.
                            </p>
                        )}
                        {selection?.screening && photo && !framing && (
                            <p className="text-sm text-slate-600">Choose the view that matches your photo to continue.</p>
                        )}
                        <button type="submit" disabled={busy || preparing || (!canScreen && !canObserve)}
                            className="min-h-11 w-full rounded-xl bg-[#174b35] px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60 sm:w-auto">
                            {busy ? 'Analyzing leaf photo…' : observationsOnly ? 'Open observation checklist' : 'Analyze leaf photo'}
                        </button>
                    </div>
                </div>
            </form>
        </section>
    );
}
