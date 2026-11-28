import { FiArrowRight } from 'react-icons/fi';

function CropRecommendationCard({ handleAnalyze, soilReady, t }) {
    return (
        <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">{t.cropRecommendation}</h2>
            <p className="mt-2 text-sm text-slate-600">{soilReady ? t.useSensorReadings : t.enterFieldDetails}</p>
            <button type="button" onClick={handleAnalyze}
                className="mt-4 flex w-full items-center justify-between gap-2 rounded-xl bg-[#174b35] px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900">
                {t.getRecommendation} <FiArrowRight aria-hidden="true" className="shrink-0" />
            </button>
        </section>
    );
}

export default CropRecommendationCard;
