import { lazy, Suspense } from 'react';
import { LuArrowRight, LuArrowUpRight, LuBell, LuCalendarDays, LuCloudSun, LuHistory, LuLandPlot, LuMessagesSquare, LuRadio, LuScanLine, LuScanText, LuSprout } from 'react-icons/lu';
import SensorOverview from './SensorOverview';
import RainwaterTank from './RainwaterTank';
import RecentActivity from './RecentActivity';
import { Loading, PageHeading } from './Interface';
import './Dashboard.css';

const DetailedSensorChart = lazy(() => import('./DetailedSensorChart'));

export default function DashboardPage({ sensorData, tankLevel, sensorHistory = [], sensorStatus, handleAnalyze, setPage, t,
    language, weather, user, onRetry, monitoringOnly, prediction, stale, alerts }) {
    const hi = language === 'hi';
    const soilReady = sensorStatus === 'ready' && !stale
        && ['nitrogen', 'phosphorus', 'potassium', 'ph', 'temperature'].every(key => Number.isFinite(sensorData?.[key]));
    const latest = sensorHistory.at(-1);
    const date = new Intl.DateTimeFormat(hi?'hi-IN':'en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'}).format(new Date());
    const shortcuts = [
        ['soil', LuScanText, hi?'मृदा कार्ड स्कैन':'Scan soil card'],
        ['crop-health', LuScanLine, hi?'पत्ती की जाँच':'Check a leaf'],
        ['weather', LuCloudSun, t.weatherForecast],
        ['assistant', LuMessagesSquare, hi?'सहायक से पूछें':'Ask the assistant'],
    ];
    return <div className="field-overview">
        <PageHeading title={monitoringOnly ? (hi?'सेंसर निगरानी':'Sensor monitoring') : t.heroTitle}
            description={monitoringOnly ? (hi?'साझा ESP32 फ़ीड के अंतिम 50 रिकॉर्ड तक। अपने खेत में प्रयोग से पहले स्रोत जाँचें।':'Up to 50 readings from the shared ESP32 feed. Check the source before using them for your field.') : null}>
            <span className="dash-date"><LuCalendarDays />{date}</span>
        </PageHeading>
        {!monitoringOnly && <>
            <section className="field-banner">
                <div>
                    <p>{t.welcome}, {user.name.split(' ')[0]}</p>
                    <h2>{hi?'अगली फसल की योजना बनाएँ':'Plan your next crop'}</h2>
                    <div className="banner-actions">
                        <button className="primary-button" type="button" onClick={handleAnalyze}>
                            {soilReady ? (hi?'सेंसर के मान भरें':'Use sensor readings') : t.getRecommendation}<LuArrowRight/>
                        </button>
                        <a href="#farms"><LuLandPlot/>{hi?'मेरे खेत':'My farms'}</a>
                        <a href="#calendar"><LuCalendarDays/>{hi?'फसल कैलेंडर':'Crop calendar'}</a>
                        <a href="#history"><LuHistory/>{hi?'पिछली सिफारिशें':'History'}</a>
                    </div>
                </div>
                <button className="weather-jump" onClick={()=>setPage('weather')}>
                    <LuCloudSun/>
                    <span>{Number.isFinite(weather?.main?.temp) ? Math.round(weather.main.temp)+'°C · ' : ''}{weather?.name || user.city || t.weather}</span>
                    <LuArrowUpRight size={16}/>
                </button>
            </section>
            <a href="#notifications" className="panel flex items-center gap-3">
                <LuBell aria-hidden="true"/>
                <div className="min-w-0 break-words grow">
                    <strong>{hi?'मौसम अलर्ट और सिंचाई सलाह':'Weather alerts & irrigation'}</strong>
                    <p className="text-sm">{alerts.unread ? t.unread+' '+alerts.unread+' · '+alerts.notices.find(n=>!n.read).title :
                        (hi?'खेतों के पूर्वानुमान और दैनिक कार्य देखें':'Review farm forecasts and daily tasks')}</p>
                </div><LuArrowUpRight aria-hidden="true"/>
            </a>
            <nav className="fast-lanes" aria-label={t.quickActions}>
                {shortcuts.map(shortcut => {
                    const [page,Icon,name] = shortcut;
                    return <button key={page} type="button" onClick={()=>setPage(page)}>
                        <span><Icon /></span>{name}<LuArrowUpRight aria-hidden="true"/>
                    </button>;
                })}
            </nav>
        </>}
        <SensorOverview sensorData={sensorData} sensorStatus={sensorStatus} t={t} latest={latest}
            onRetry={onRetry} hi={hi} setPage={setPage} monitoringOnly={monitoringOnly} stale={stale} />
        <div className="dashboard-bottom">
            {latest ? <Suspense fallback={<Loading label={t.loading} />}>
                <DetailedSensorChart data={sensorHistory} t={t} hi={hi}/>
            </Suspense> : <section className="panel" id="sensor-trends" tabIndex={-1}>
                <h2 className="section-title">{t.detailedSensorData}</h2>
                <div className="empty-history"><LuRadio size={30}/><p>{t.emptyHistory}</p></div>
            </section>}
            <aside>
                {prediction?.recommended_crop && <section className="panel last-crop">
                    <p className="eyebrow"><LuSprout size={17}/>{hi?'पिछला सुझाव':'Last recommendation'}</p>
                    <h2>{prediction.recommended_crop}</h2>
                    <button onClick={()=>setPage('recommendation')}>{t.viewDetails} <LuArrowRight/></button>
                </section>}
                {monitoringOnly && <button className="primary-button" onClick={handleAnalyze}>{t.getRecommendation}<LuArrowRight/></button>}
                <RecentActivity latest={latest} t={t} hi={hi} />
                <RainwaterTank level={tankLevel} t={t} />
                <button className="outline-button" onClick={()=>setPage('notifications')}><LuBell/>{t.viewNotifications}</button>
            </aside>
        </div>
    </div>;
}
