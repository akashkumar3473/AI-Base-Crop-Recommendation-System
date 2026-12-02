import { useEffect, useId, useRef, useState } from 'react';
import { FiCamera, FiImage } from 'react-icons/fi';
import { prepareCropHealthPhoto } from '../cropHealthPhoto';

const chooseClass = 'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-emerald-800 px-3 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-emerald-800 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60';
const supportedCrops = [
    { value: 'rice', label: 'Rice' },
    { value: 'maize', label: 'Maize (corn)' },
];

export default function CropHealthPhoto({ onAnalyze, busy = false, onReset, initialCrop }) {
    const id = useId();
    const preparation = useRef(null);
    const ownedPreview = useRef(null);
    const [crop, setCrop] = useState(() => supportedCrops.some(({ value }) => value === initialCrop) ? initialCrop : '');
    const [photo, setPhoto] = useState(null);
    const [preparing, setPreparing] = useState(false);
    const [error, setError] = useState('');
    const photoHelp = `${id}-guidance ${id}-formats`;

    useEffect(() => () => {
        preparation.current?.abort();
        if (ownedPreview.current) URL.revokeObjectURL(ownedPreview.current);
    }, []);

    function clearPhoto() {
        preparation.current?.abort();
        preparation.current = null;
        if (ownedPreview.current) {
            URL.revokeObjectURL(ownedPreview.current);
            ownedPreview.current = null;
        }
        setPhoto(null);
        setPreparing(false);
        setError('');
        onReset?.();
    }

    async function choosePhoto(event) {
        const input = event.currentTarget;
        const file = input.files?.[0];
        input.value = '';
        if (!file || busy) return;

        clearPhoto();
        const controller = new AbortController();
        preparation.current = controller;
        setPreparing(true);
        try {
            const prepared = await prepareCropHealthPhoto(file, controller.signal);
            if (preparation.current !== controller || controller.signal.aborted) {
                URL.revokeObjectURL(prepared.previewUrl);
                return;
            }
            ownedPreview.current = prepared.previewUrl;
            setPhoto(prepared);
        } catch (failure) {
            if (preparation.current === controller && !controller.signal.aborted) {
                setError(failure instanceof Error ? failure.message : 'Could not prepare this photo. Try another close-up.');
            }
        } finally {
            if (preparation.current === controller) {
                preparation.current = null;
                setPreparing(false);
            }
        }
    }

    function analyze(event) {
        event.preventDefault();
        if (!busy && !preparing && crop && photo) onAnalyze({ crop, image: photo.image });
    }

    return (
        <section aria-labelledby={`${id}-heading`} className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
            <h2 id={`${id}-heading`} className="text-xl font-semibold text-slate-900">Leaf photo</h2>
            <form onSubmit={analyze} className="mt-4 grid gap-5 md:grid-cols-2">
                <div className="min-w-0">
                    <label htmlFor={`${id}-crop`} className="block text-sm font-medium text-slate-700">Crop in the photo</label>
                    <select id={`${id}-crop`} value={crop} required disabled={busy}
                        className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:opacity-60"
                        onChange={(event) => {
                            setCrop(event.target.value);
                            onReset?.();
                        }}>
                        <option value="" disabled>Choose rice or maize</option>
                        {supportedCrops.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                    </select>
                    <p id={`${id}-guidance`} className="mt-3 text-sm leading-relaxed text-slate-600">
                        Check the front and back of the leaf. Photograph the side with the clearest spots, damage, or insects.
                        Use daylight and fill the frame with the affected leaf.
                    </p>
                </div>

                <div className="min-w-0 rounded-xl bg-stone-50 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <label className={chooseClass}>
                            <FiImage aria-hidden="true" />
                            Choose photo
                            <input aria-label="Choose photo" aria-describedby={photoHelp} type="file"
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
                            <img src={photo.previewUrl} alt="Preview of the selected leaf photo"
                                className="max-h-72 max-w-full rounded-lg border border-stone-200 bg-white object-contain" />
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
                        <button type="button" onClick={clearPhoto} className="min-h-10 rounded-lg px-2 text-sm font-medium text-slate-700 underline underline-offset-2">
                            Cancel preparation
                        </button>
                    </div>}
                    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
                </div>

                <div className="md:col-span-2">
                    <button type="submit" disabled={busy || preparing || !crop || !photo}
                        className="min-h-11 w-full rounded-xl bg-[#174b35] px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60 sm:w-auto">
                        {busy ? 'Analyzing photo…' : 'Analyze photo'}
                    </button>
                </div>
            </form>
        </section>
    );
}
