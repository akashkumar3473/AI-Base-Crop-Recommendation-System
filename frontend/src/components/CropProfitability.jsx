import { LuTrendingUp, LuPlus } from 'react-icons/lu';
import { useId, useState } from 'react';
import { calculateCropProfitability } from '../cropProfitability';
import { formatMandiDate } from '../utils/mandiPrices';
import MandiPrices from './MandiPrices';

const inputClass = 'plan-input';
const currency = new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const percentage = new Intl.NumberFormat('en-IN', {
    style: 'percent', maximumFractionDigits: 1,
});
const acresPerHectare = 2.47105381467165;
const emptyCrop = {
    yieldPerAcre: '', pricePerQuintal: '', cultivationCostPerAcre: '',
    irrigationCostPerAcre: '0', marketingCostPerAcre: '0',
};
const cropFields = [
    { name: 'yieldPerAcre', label: 'Expected yield (quintals per acre)' },
    { name: 'pricePerQuintal', label: 'Expected selling price (₹ per quintal)' },
    { name: 'cultivationCostPerAcre', label: 'Cultivation cost (₹ per acre)', hint: 'Seed, fertilizer, field labour and land rent.' },
    { name: 'irrigationCostPerAcre', label: 'Irrigation cost (₹ per acre)' },
    { name: 'marketingCostPerAcre', label: 'Harvest and selling costs (₹ per acre)', hint: 'Harvest, transport and mandi fees.' },
];

const hindiFields = {
    yieldPerAcre: {label: 'अनुमानित उपज (क्विंटल प्रति एकड़)'},
    pricePerQuintal: {label: 'अनुमानित बिक्री भाव (₹ प्रति क्विंटल)'},
    cultivationCostPerAcre: {label: 'खेती की लागत (₹ प्रति एकड़)', hint: 'बीज, खाद, मज़दूरी और ज़मीन का किराया।'},
    irrigationCostPerAcre: {label: 'सिंचाई का खर्च (₹ प्रति एकड़)'},
    marketingCostPerAcre: {label: 'कटाई और बिक्री खर्च (₹ प्रति एकड़)', hint: 'कटाई, परिवहन और मंडी शुल्क।'},
};

function NumberField({ name, label, value, onChange, error, hint, max }) {
    const id = useId();
    const visibleError = value !== '' && error;
    return (
        <div className="min-w-0">
            <label htmlFor={id} className="block text-sm font-medium text-slate-800">{label}</label>
            <input id={id} name={name} type="number" inputMode="decimal" min="0" max={max} step="any" value={value}
                onChange={(event) => onChange(event.target.value)}
                aria-invalid={visibleError ? true : undefined}
                aria-describedby={hint || visibleError ? `${id}-help` : undefined}
                className={inputClass} />
            {(hint || visibleError) && (
                <p id={`${id}-help`} className={`mt-1 text-xs ${visibleError ? 'text-red-800' : 'text-slate-600'}`}>
                    {visibleError || hint}
                </p>
            )}
        </div>
    );
}

function ProfitResults({ crop, estimates, hi }) {
    const headingId = useId();
    const baseline = estimates?.baseline;
    const data = baseline && [
        [hi ? 'प्रति एकड़ अनुमानित आय' : 'Expected revenue per acre', currency.format(baseline.grossRevenuePerAcre)],
        [hi ? 'प्रति एकड़ कुल खर्च' : 'Total cost per acre', currency.format(baseline.totalCostsPerAcre)],
        [hi ? 'पूरे खेत का अनुमानित लाभ' : 'Expected profit for the field', currency.format(baseline.netProfit)],
        ['ROI', baseline.roiPercent === null ? 'Unavailable at zero cost' : percentage.format(baseline.roiPercent / 100)],
        [hi ? 'लागत वसूली का भाव' : 'Break-even price', baseline.breakEvenPricePerQuintal === null
            ? 'Unavailable at zero yield' : `${currency.format(baseline.breakEvenPricePerQuintal)}/quintal`],
        [hi ? 'गिरावट पर प्रति एकड़ लाभ' : 'Downside profit per acre', currency.format(estimates.downside.netProfitPerAcre)],
    ];
    return (
        <article aria-labelledby={headingId} className="min-w-0 rounded-xl border border-stone-200 bg-stone-50 p-4 sm:p-5">
            <h4 id={headingId} className="break-words font-semibold capitalize text-slate-900">{crop}</h4>
            {baseline ? (
                <>
                    <p className="mt-2 text-xs font-medium text-slate-600">{hi ? 'प्रति एकड़ अनुमानित लाभ' : 'Expected profit per acre'}</p>
                    <p className={`crop-total mt-0.5 break-words ${baseline.netProfitPerAcre < 0 ? 'text-red-800' : 'text-field'}`}>
                        {currency.format(baseline.netProfitPerAcre)}
                    </p>
                    <dl className="mt-4 divide-y divide-stone-200 text-sm">
                        {data.map(([label, value]) => (
                            <div key={label} className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 py-2">
                                <dt className="text-slate-600">{label}</dt>
                                <dd className="min-w-0 break-words font-medium tabular-nums text-slate-900">{value}</dd>
                            </div>
                        ))}
                    </dl>
                </>
            ) : (
                <p className="mt-2 text-sm text-slate-600">{hi ? 'अनुमान देखने के लिए ऊपर की जानकारी भरें।' : 'Complete the assumptions above to see an estimate.'}</p>
            )}
        </article>
    );
}

function ProfitLeader({ estimates, scenario }) {
    const best = Math.max(...estimates.map(({ result }) => result[scenario].netProfitPerAcre));
    const amount = currency.format(best);
    const names = estimates.filter(({ result }) => currency.format(result[scenario].netProfitPerAcre) === amount)
        .map(({ crop }) => crop);
    const outlook = scenario === 'downside' ? 'downside' : 'expected';
    const outcome = best < 0 ? 'smallest loss' : 'highest profit';
    return (
        <p className="break-words">
            <strong className="capitalize text-slate-900">{names.join(', ')}</strong>{' '}
            {names.length === 1 ? 'has' : 'tie for'} the {outcome} per acre in the {outlook} scenario ({amount}).
        </p>
    );
}

function CropAssumptions({ crop, hi, index, crops, selected, draft, errors, onChangeCrop, onRemove, onEdit }) {
    const quote = draft.quote;
    return (
        <fieldset className="min-w-0 rounded-xl border border-stone-200 p-4 sm:p-5">
            <legend className="rounded-lg bg-stone-100 px-3 py-1 text-sm font-semibold capitalize text-field">{crop}</legend>
            <div className="flex items-end gap-2">
                <label className="min-w-0 flex-1 text-sm font-medium text-slate-800">
                    {hi ? 'तुलना की फसल' : 'Comparison crop'} {index + 1}
                    <select value={crop} onChange={(event) => onChangeCrop(index, event.target.value)} className={`${inputClass} capitalize`}>
                        {crops.map((name) => (
                            <option key={name} value={name} disabled={name !== crop && selected.includes(name)}>{name}</option>
                        ))}
                    </select>
                </label>
                {index === 2 && (
                    <button type="button" onClick={onRemove} aria-label={`Remove ${crop} from comparison`}
                        className="outline-button">
                        Remove
                    </button>
                )}
            </div>
            <div className="mt-4 space-y-3">
                {cropFields.map((field) => (
                    <div key={field.name}>
                        <NumberField {...field} {...(hi ? hindiFields[field.name] : {})} value={draft[field.name]} error={errors[field.name]}
                            onChange={(value) => onEdit(crop, { [field.name]: value })} />
                        {field.name === 'pricePerQuintal' && quote && (
                            <p className="mt-1 break-words text-xs text-slate-600">
                                {Number(draft.pricePerQuintal) === quote.price ? 'Mandi quote' : 'Original mandi quote'}{' '}
                                {currency.format(quote.price)}/quintal · {quote.market}, {quote.district || quote.state}
                                {quote.variety ? ` · ${quote.variety}` : ''} · {formatMandiDate(quote.date)}
                                {quote.scope === 'state' && ' · Statewide report'}
                            </p>
                        )}
                    </div>
                ))}
            </div>
            {errors._form && <p role="alert" className="mt-3 text-sm text-red-800">{errors._form}</p>}
        </fieldset>
    );
}

export default function CropProfitability({ crops, fieldAreaHectares, city, initialLocation, plannerLocation, hi = false }) {
    const [selected, setSelected] = useState(() => crops.slice(0, 2));
    const [drafts, setDrafts] = useState({});
    const [areaAcres, setAreaAcres] = useState(() => {
        const acres = Number(fieldAreaHectares) * acresPerHectare;
        return Number.isFinite(acres) && acres > 0 ? String(Number(acres.toPrecision(8))) : '1';
    });
    const [priceDropPercent, setPriceDropPercent] = useState('10');
    const [yieldDropPercent, setYieldDropPercent] = useState('0');

    const estimates = selected.map((crop) => {
        const draft = Object.hasOwn(drafts, crop) ? drafts[crop] : emptyCrop;
        const comparison = calculateCropProfitability({ ...draft, areaAcres, priceDropPercent, yieldDropPercent });
        return { crop, draft, ...comparison };
    });
    const commonErrors = estimates[0]?.errors ?? {};
    const gridClass = 'crop-compare';
    const remainingCrop = crops.find((crop) => !selected.includes(crop));
    const ready = estimates.length > 1 && estimates.every(({ result }) => result);

    function updateDraft(crop, values) {
        setDrafts((previous) => {
            const draft = Object.hasOwn(previous, crop) ? previous[crop] : emptyCrop;
            return { ...previous, [crop]: { ...draft, ...values } };
        });
    }

    function changeCrop(index, crop) {
        if (selected.includes(crop) || !crops.includes(crop)) return;
        setSelected((previous) => previous.map((name, i) => i === index ? crop : name));
    }

    function applyMandiPrice(crop, price, quote) {
        if (!selected.includes(crop) || !Number.isFinite(price) || price <= 0) return;
        updateDraft(crop, { pricePerQuintal: String(price), quote: { ...quote, price } });
    }

    return (
        <section id="crop-profitability" tabIndex={-1} aria-labelledby="crop-profitability-heading"
            className="panel">
            <h2 id="crop-profitability-heading" className="crop-tool-heading"><LuTrendingUp />{hi ? 'लाभ और लागत' : 'Crop profitability'}</h2>
            <p className="mt-1 text-sm text-slate-600">{hi ? 'एक ही खेत और मौसम में फसलों की उपज और लागत की तुलना करें।' : 'Use your expected yields and costs to compare recommended crops for the same field and season.'}</p>

            <fieldset className="mt-5 rounded-xl bg-stone-100 p-4">
                <legend className="px-1 text-sm font-semibold text-slate-900">{hi ? 'खेत और गिरावट का अनुमान' : 'Field and downside scenario'}</legend>
                <div className="crop-tool-form">
                    <NumberField name="areaAcres" label={hi ? 'क्षेत्रफल (एकड़)' : 'Field area (acres)'} value={areaAcres} onChange={setAreaAcres}
                        error={commonErrors.areaAcres} />
                    <NumberField name="priceDropPercent" label={hi ? 'बिक्री भाव में गिरावट (%)' : 'Selling price drop (%)'} max={100} value={priceDropPercent}
                        onChange={setPriceDropPercent} error={commonErrors.priceDropPercent} />
                    <NumberField name="yieldDropPercent" label={hi ? 'उपज में गिरावट (%)' : 'Yield drop (%)'} max={100} value={yieldDropPercent}
                        onChange={setYieldDropPercent} error={commonErrors.yieldDropPercent} />
                </div>
                <p className="mt-3 text-xs text-slate-600">{hi ? 'गिरावट के अनुमान में दोनों प्रतिशत लागू होते हैं। खर्च स्थिर रहते हैं।' : 'The downside estimate applies both percentage drops and keeps costs fixed.'}</p>
            </fieldset>

            <details className="mt-4 rounded-xl border border-stone-200">
                <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold text-field hover:bg-emerald-50">
                    {hi ? 'हाल का मंडी भाव भरें' : 'Use a recent mandi price'}
                </summary>
                <div className="px-4 pb-4">
                    <MandiPrices city={city} crops={selected} initialLocation={initialLocation}
                        plannerLocation={plannerLocation} hi={hi} onApplyPrice={applyMandiPrice} />
                </div>
            </details>

            <div className="mb-3 mt-6 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900">{hi ? 'फसल का अनुमान' : 'Crop assumptions'}</h3>
                {selected.length < 3 && remainingCrop && (
                    <button type="button" onClick={() => setSelected((previous) => [...previous, remainingCrop])}
                        className="outline-button">
                        <LuPlus />{hi ? 'फसल जोड़ें' : 'Add crop'}
                    </button>
                )}
            </div>
            <p className="mb-4 text-sm text-slate-600">{hi ? 'हर खर्च एक बार भरें। जो खर्च नहीं हैं उनके लिए 0 डालें।' : 'Enter each expense once. Use 0 for costs you do not pay.'}</p>
            <div className={gridClass}>
                {estimates.map(({ crop, draft, errors }, index) => (
                    <CropAssumptions hi={hi} key={crop} crop={crop} index={index} crops={crops} selected={selected} draft={draft}
                        errors={errors} onChangeCrop={changeCrop} onRemove={() => setSelected((previous) => previous.slice(0, 2))}
                        onEdit={updateDraft} />
                ))}
            </div>

            <h3 className="mt-6 text-base font-semibold text-slate-900">{hi ? 'अनुमानित लाभ' : 'Estimated returns'}</h3>
            <div role="status" className="crop-leaders mt-1 space-y-1 text-sm text-slate-700">
                {ready && <>
                    <ProfitLeader estimates={estimates} scenario="baseline" />
                    <ProfitLeader estimates={estimates} scenario="downside" />
                </>}
            </div>
            <div className={`mt-3 ${gridClass}`}>
                {estimates.map(({ crop, result }) => <ProfitResults hi={hi} key={crop} crop={crop} estimates={result} />)}
            </div>
            <p className="mt-3 text-xs text-slate-600">
                {hi ? 'ROI लागत के प्रतिशत में लाभ है। लागत वसूली का भाव आपकी अनुमानित उपज पर सभी खर्च पूरे करता है।' : 'ROI measures profit as a percentage of costs. The break-even price covers costs at your expected yield.'}
            </p>
        </section>
    );
}
