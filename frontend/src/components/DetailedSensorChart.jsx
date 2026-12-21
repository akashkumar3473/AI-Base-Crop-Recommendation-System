import { memo, useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatReading, sensorMetrics } from './sensorMetrics';

const day = 24 * 60 * 60 * 1000;
const timeRanges = { '24h': day, '7d': 7 * day, '30d': 30 * day };
const chartTypes = {
    line: { Chart: LineChart, Series: Line },
    bar: { Chart: BarChart, Series: Bar },
    area: { Chart: AreaChart, Series: Area },
};
const timestampFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function DetailedSensorChart({ data, t, hi }) {
    const [chartType, setChartType] = useState('line');
    const [timeRange, setTimeRange] = useState('24h');
    const [selected, setSelected] = useState(['temperature', 'moisture']);
    const { Chart, Series } = chartTypes[chartType];

    const timestampsAvailable = data.every((reading) => Number.isFinite(Date.parse(reading.timestamp)));
    const readings = useMemo(() => {
        if (!timestampsAvailable) return data;
        const cutoff = Date.now() - timeRanges[timeRange];
        return data.filter((reading) => Date.parse(reading.timestamp) >= cutoff).map((reading) => ({
            ...reading,
            time: timestampFormat.format(Date.parse(reading.timestamp)),
        }));
    }, [data, timeRange, timestampsAvailable]);

    const available = sensorMetrics.filter(({ key }) => readings.some((reading) => Number.isFinite(reading[key])));
    const displayed = available.filter(({ key }) => selected.includes(key));
    const latest = readings.at(-1);

    return (
        <section id="sensor-trends" tabIndex={-1} className="panel">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="section-title">{t.detailedSensorData}</h2>
                <div className="flex flex-wrap gap-2">
                    <select value={chartType} onChange={(event) => setChartType(event.target.value)} aria-label={hi?'चार्ट का प्रकार':'Chart type'}
                        className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm text-slate-700">
                        <option value="line">{hi?'रेखा':'Line chart'}</option>
                        <option value="bar">{hi?'स्तंभ':'Bar chart'}</option>
                        <option value="area">{hi?'क्षेत्र':'Area chart'}</option>
                    </select>
                    {timestampsAvailable && (
                        <select value={timeRange} onChange={(event) => setTimeRange(event.target.value)} aria-label={hi?'समय सीमा':'Sensor chart time range'}
                            className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm text-slate-700">
                            <option value="24h">{hi?'पिछले 24 घंटे':'Last 24 hours'}</option>
                            <option value="7d">{hi?'पिछले 7 दिन':'Last 7 days'}</option>
                            <option value="30d">{hi?'पिछले 30 दिन':'Last 30 days'}</option>
                        </select>
                    )}
                </div>
            </div>
            {available.length === 0 ? (
                <p className="mt-4 text-sm text-slate-600">{t.emptyChart || 'No sensor readings are available for this period.'}</p>
            ) : (
                <>
                    <div className="mb-3 mt-4 flex flex-wrap gap-2" role="group" aria-label={hi?'दिखाए जाने वाले सेंसर':'Sensors to display'}>
                        {available.map(({ key, label, color }) => (
                            <button type="button" key={key} aria-pressed={selected.includes(key)}
                                onClick={() => setSelected((previous) => previous.includes(key)
                                    ? previous.filter((current) => current !== key)
                                    : [...previous, key])}
                                className="metric-choice">
                                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                                {t[key] || label}
                            </button>
                        ))}
                    </div>
                    {displayed.length > 0 ? (
                        <div className="h-64 min-w-0">
                            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                                <Chart data={readings} accessibilityLayer margin={{ top: 12, right: 12, left: 0, bottom: 3 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                                    <XAxis dataKey="time" minTickGap={25} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                                    <YAxis width={42} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                                    <Tooltip contentStyle={{background:'var(--surface)', borderColor:'var(--line)', borderRadius:12, fontSize:12}}/>
                                    <Legend wrapperStyle={{ fontSize: 12 }} />
                                    {displayed.map(({ key, label, unit, color }) => (
                                        <Series key={key} dataKey={key} name={unit ? `${t[key] || label} (${unit})` : t[key] || label}
                                            stroke={color} strokeWidth={2} fill={color} fillOpacity={chartType === 'area' ? 0.18 : 1}
                                            isAnimationActive={false} {...(chartType !== 'bar' ? { dot: readings.length <= 5 } : {})} />
                                    ))}
                                </Chart>
                            </ResponsiveContainer>
                        </div>
                    ) : <p className="my-5 text-sm text-slate-600">{t.selectSensor || 'Select a sensor to display its readings.'}</p>}
                    <dl className="mt-4 grid gap-2 border-t border-stone-100 pt-4 sm:grid-cols-2">
                        {available.map(({ key, label, unit }) => {
                            const values = readings.map((reading) => reading[key]).filter(Number.isFinite);
                            const average = values.reduce((sum, reading) => sum + reading, 0) / values.length;
                            return (
                                <div key={key} className="rounded-lg bg-stone-50 px-3 py-2">
                                    <dt className="text-xs font-semibold text-slate-700">{t[key] || label}</dt>
                                    <dd className="mt-1 text-xs text-slate-600">
                                        {t.latest || 'Latest'} {Number.isFinite(latest?.[key]) ? `${formatReading.format(latest[key])}${unit ? ` ${unit}` : ''}` : '—'}
                                        <span className="ml-3">{t.average || 'Average'} {formatReading.format(average)}{unit && ` ${unit}`}</span>
                                    </dd>
                                </div>
                            );
                        })}
                    </dl>
                </>
            )}
        </section>
    );
}

export default memo(DetailedSensorChart);
