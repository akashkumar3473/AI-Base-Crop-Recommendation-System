import { lazy, Suspense } from 'react';
import SensorOverview from './SensorOverview';
import RainwaterTank from './RainwaterTank';
import RecentActivity from './RecentActivity';
import CropRecommendationCard from './CropRecommendationCard';
import QuickActions from './QuickActions';

const DetailedSensorChart = lazy(() => import('./DetailedSensorChart'));

function DashboardPage({ sensorData, tankLevel, sensorHistory = [], sensorStatus, handleAnalyze, setPage, t }) {
    const soilReady = sensorStatus === 'ready'
        && ['nitrogen', 'phosphorus', 'potassium', 'ph', 'temperature'].every((key) => Number.isFinite(sensorData?.[key]));
    const latest = sensorHistory.at(-1);

    return (
        <div className="space-y-5">
            <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
                <SensorOverview sensorData={sensorData} sensorStatus={sensorStatus} t={t} />
                <aside className="min-w-0 space-y-5">
                    <CropRecommendationCard handleAnalyze={handleAnalyze} soilReady={soilReady} t={t} />
                    <QuickActions setPage={setPage} t={t} />
                </aside>
            </div>

            <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
                {latest ? (
                    <Suspense fallback={<section className="rounded-2xl border border-stone-200 bg-white p-5 text-sm text-slate-600" role="status">{t.loading}</section>}>
                        <DetailedSensorChart data={sensorHistory} t={t} />
                    </Suspense>
                ) : (
                    <section className="min-w-0 rounded-2xl border border-stone-200 bg-white p-5">
                        <h2 className="text-lg font-semibold text-slate-900">{t.detailedSensorData}</h2>
                        <p className="mt-2 text-sm text-slate-600">{t.emptyHistory || 'Sensor history appears here after the first reading.'}</p>
                    </section>
                )}
                <aside className="space-y-5">
                    <RainwaterTank level={tankLevel} t={t} />
                    <RecentActivity latest={latest} t={t} />
                </aside>
            </div>
        </div>
    );
}

export default DashboardPage;
