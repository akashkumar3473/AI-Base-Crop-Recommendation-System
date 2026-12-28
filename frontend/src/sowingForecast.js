const forecastUnavailable = 'Could not load the sowing forecast. Try again or check the official IMD district forecast.';
const thunderstormCodes = new Set([95, 96, 97, 99]);

export async function getSowingForecast(location, signal) {
    const params = new URLSearchParams({
        latitude: location.latitude,
        longitude: location.longitude,
        daily: 'rain_sum,showers_sum,temperature_2m_max,temperature_2m_min,weather_code,wind_speed_10m_max',
        wind_speed_unit: 'kmh',
        timezone: 'Asia/Kolkata',
        forecast_days: 7,
    });
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal });
    if (!response.ok) throw new Error(forecastUnavailable);
    const { daily } = await response.json();
    if (!Array.isArray(daily?.time) || !daily.time.length) throw new Error(forecastUnavailable);

    const days = daily.time.map((date, index) => {
        const rain = daily.rain_sum?.[index];
        const showers = daily.showers_sum?.[index];
        const min = daily.temperature_2m_min?.[index];
        const max = daily.temperature_2m_max?.[index];
        const code = daily.weather_code?.[index];
        const wind = daily.wind_speed_10m_max?.[index];
        return {
            date,
            wind: Number.isFinite(wind) && wind >= 0 ? wind : null,
            rainMm: Number.isFinite(rain) && rain >= 0 && Number.isFinite(showers) && showers >= 0
                ? Math.round((rain + showers) * 10) / 10
                : null,
            minC: Number.isFinite(min) ? min : null,
            maxC: Number.isFinite(max) ? max : null,
            thunderstorm: Number.isFinite(code) ? thunderstormCodes.has(code) : null,
        };
    });

    return {
        source: 'Open-Meteo',
        sourceUrl: 'https://open-meteo.com/',
        locationLabel: location.label,
        days,
    };
}
