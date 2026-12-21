import { useEffect, useId, useRef, useState } from 'react';
import { LuCamera, LuImage, LuScanLine } from 'react-icons/lu';
import { cropHealthCrops } from '../cropHealthCrops';
import { prepareCropHealthPhoto } from '../cropHealthPhoto';

const chooseClass = 'outline-button health-picker';
const cropNames = {
    rice: 'धान', maize: 'मक्का', tomato: 'टमाटर', potato: 'आलू', pepper: 'शिमला मिर्च', wheat: 'गेहूँ', mustard: 'सरसों', other: 'अन्य या अज्ञात फसल',
};
const cropGroups = [
    { hindi: 'पत्ती की फोटो से जाँच', label: 'Leaf photo screening', options: cropHealthCrops.filter((crop) => crop.screening) },
    { hindi: 'केवल निरीक्षण', label: 'Observations only', options: cropHealthCrops.filter((crop) => !crop.screening) },
];
const framingOptions = [
    { value: 'leaf', hindi: 'एक पत्ती की पास से ली गई फोटो', hint: 'एक प्रभावित पत्ती या उसका हिस्सा दिख रहा है। धब्बे या नुकसान साफ़ दिखते हैं।', label: 'Close-up of one leaf', description: 'One affected leaf or a section of it fills most of the frame. You can see the spots or damage clearly.' },
    { value: 'wide', hindi: 'पूरा पौधा या दूर से ली गई फोटो', hint: 'कई पत्तियाँ, तना, भुट्टा, पौधे का कोई और हिस्सा या पूरी फसल दिखती है।', label: 'Whole plant or wider view', description: 'The frame shows several leaves, a stalk, a cob or other plant part, or a wider view of the crop.' },
];

export default function CropHealthPhoto({ onAnalyze, onObserve, busy = false, onReset, initialCrop, hi }) {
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
    const photoAction = photo ? (hi ? 'फोटो बदलें' : 'Replace photo') : (hi ? 'फोटो चुनें' : 'Choose photo');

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
        <section aria-labelledby={`${id}-heading`} className="health-photo">
            <h2 id={`${id}-heading`} className="section-title">{hi ? 'फसल की फोटो' : 'Crop photo'}</h2>
            <form onSubmit={submit} className="health-form mt-4">
                <div className="min-w-0">
                    <label htmlFor={`${id}-crop`} className="tool-label">{hi ? 'फोटो में फसल' : 'Crop in the photo'}</label>
                    <select id={`${id}-crop`} value={crop} required disabled={busy}
                        className="tool-input mt-2"
                        onChange={(event) => {
                            setCrop(event.target.value);
                            onReset?.();
                        }}>
                        <option value="" disabled>{hi ? 'फसल चुनें' : 'Choose a crop'}</option>
                        {cropGroups.map(({ label, options, hindi }) => (
                            <optgroup key={label} label={hi ? hindi : label}>
                                {options.map(({ value, label: cropLabel }) => <option key={value} value={value}>{hi ? cropNames[value] ?? cropLabel : cropLabel}</option>)}
                            </optgroup>
                        ))}
                    </select>
                    {selection?.coverage && <p className="mt-2 tool-caption">{hi ? 'जाँच में शामिल रोग और कीट' : 'Checks for'} <span lang="en">{selection.coverage}.</span></p>}
                    <p id={`${id}-guidance`} className="health-hint">
                        {selection && !selection.screening
                            ? (hi ? 'निरीक्षण सूची भरने के लिए आप एक फोटो भी लगा सकते हैं।' : 'You can attach a reference photo to help you complete the observation checklist.')
                            : (hi ? 'दिन की रोशनी में एक प्रभावित पत्ती की पास से साफ़ फोटो लें। क्षति और आसपास का हिस्सा शामिल करें।' : 'For leaf screening, use even daylight and a sharp close-up of one affected leaf. Include the damage and some surrounding leaf tissue.')}
                    </p>
                </div>

                <div className="health-upload">
                    {!photo && <span className="tool-art" aria-hidden="true" />}
                    <div className="flex flex-wrap justify-center items-center gap-2">
                        <label className={chooseClass}>
                            <LuImage aria-hidden="true" />
                            {photoAction}
                            <input ref={filePicker} aria-label={photoAction} aria-describedby={photoHelp} type="file"
                                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                className="sr-only" onChange={choosePhoto} disabled={busy} />
                        </label>
                        <label className={`${chooseClass} [@media(pointer:fine)]:hidden`}>
                            <LuCamera aria-hidden="true" />
                            {hi ? 'फोटो लें' : 'Take photo'}
                            <input aria-label={hi ? 'फोटो लें' : 'Take photo'} aria-describedby={photoHelp} type="file"
                                accept="image/*" capture="environment" className="sr-only"
                                onChange={choosePhoto} disabled={busy} />
                        </label>
                    </div>
                    <p id={`${id}-formats`} className="mt-2 tool-caption">{hi ? 'JPEG, PNG या WebP, 15 MB तक।' : 'JPEG, PNG, or WebP up to 15 MB.'}</p>
                    {photo && (
                        <figure className="mt-3">
                            <img src={photo.previewUrl} alt={hi ? 'चुनी गई फसल की फोटो' : 'Selected crop photo'}
                                className="h-64 w-full rounded-lg object-contain" />
                            <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                <span role="status" className="tool-label">{hi ? 'फोटो तैयार है' : 'Photo ready'}</span>
                                <button type="button" onClick={clearPhoto} disabled={busy}
                                    className="min-h-11 tool-link">
                                    {hi ? 'फोटो हटाएँ' : 'Remove photo'}
                                </button>
                            </figcaption>
                        </figure>
                    )}
                    {preparing && <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <p role="status" className="tool-caption">{hi ? 'फोटो तैयार हो रही है…' : 'Preparing photo…'}</p>
                        <button type="button" onClick={cancelPreparation} className="min-h-11 tool-link">
                            {hi ? 'रद्द करें' : 'Cancel preparation'}
                        </button>
                    </div>}
                    {error && <p role="alert" className="tool-error">{error}</p>}
                </div>

                <div className="min-w-0 space-y-3">
                    {photo && (
                        <fieldset disabled={busy || preparing}>
                            <legend className="tool-label">{hi ? 'फोटो में क्या दिखाई दे रहा है?' : 'What does this photo show?'}</legend>
                            <div className="mt-2 space-y-2">
                                {framingOptions.map(({ value, label, description, hindi, hint }) => (
                                    <label key={value} className="health-option">
                                        <input type="radio" name={`${id}-framing`} value={value} checked={framing === value}
                                            className="mt-1 shrink-0"
                                            onChange={() => {
                                                setFraming(value);
                                                onReset?.();
                                            }} />
                                        <span className="min-w-0">
                                            <span className="block tool-label">{hi ? hindi : label}</span>
                                            <span className="mt-0.5 block tool-caption">{hi ? hint : description}</span>
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    )}
                    {framing === 'wide' && selection?.screening && (
                        <div className="health-warning">
                            <h3 className="font-semibold">{hi ? 'पत्ती की पास से फोटो लें' : 'Prepare a leaf close-up'}</h3>
                            <p className="mt-1">
                                {hi ? 'पूरे पौधे की फोटो सलाहकार के लिए रखें। जाँच के लिए दिन में एक प्रभावित पत्ती की पास से साफ़ फोटो लें।' : 'Keep the wider photo for a field adviser. For screening, take a sharp close-up of one affected leaf in daylight.'}
                            </p>
                            <button type="button" onClick={() => filePicker.current?.click()} disabled={busy}
                                className="mt-1 min-h-10 rounded-lg text-sm font-semibold underline underline-offset-2 disabled:opacity-60">
                                {hi ? 'पत्ती की पास से ली गई फोटो चुनें' : 'Replace with a leaf close-up'}
                            </button>
                        </div>
                    )}
                    {selection && !selection.screening && (
                        <p className="text-sm">
                            <strong>{hi ? 'केवल निरीक्षण।' : 'Observations only.'}</strong>{' '}
                            {hi ? 'सूची से आप नुकसान का विवरण और अगला कदम तय कर सकते हैं।' : 'The checklist helps you describe visible crop damage and decide what to check next.'}
                        </p>
                    )}
                    {selection?.screening && photo && !framing && (
                        <p className="tool-caption">{hi ? 'आगे बढ़ने के लिए सही विकल्प चुनें।' : 'Choose the view that matches your photo to continue.'}</p>
                    )}
                    <button type="submit" disabled={busy || preparing || (!canScreen && !canObserve)}
                        className="primary-button w-full">
                        <LuScanLine aria-hidden="true" />
                        {busy ? (hi ? 'पत्ती की जाँच हो रही है…' : 'Analyzing leaf photo…')
                            : observationsOnly ? (hi ? 'निरीक्षण सूची खोलें' : 'Open observation checklist')
                                : (hi ? 'पत्ती की जाँच करें' : 'Analyze leaf photo')}
                    </button>
                </div>
            </form>
        </section>
    );
}
