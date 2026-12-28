import { formatDate, progress, shift } from './components/calendarTools.js';

// Planning thresholds only. Daily totals include hours that may have already passed.
export function forecastWindow(days, today) {
    return [today, shift(today, 1), shift(today, 2)].map(date => {
        const d = days?.find(day => day.date === date);
        if (!d || ![d.maxC,d.minC,d.rainMm,d.wind].every(Number.isFinite)
            || d.minC > d.maxC || d.minC < -90 || d.maxC > 65 || d.rainMm < 0
            || d.wind < 0 || typeof d.thunderstorm !== 'boolean') return null;
        return d;
    });
}

export function weatherNotices(farm, location, days, hi) {
    return days.flatMap(d => {
        if (!d) return [];
        const risks = [];
        const add = (key,en,hindi) => risks.push({key, label:hi?hindi:en});
        if (d.thunderstorm) add('storm','Thunderstorm risk','आंधी और बिजली का खतरा');
        if (d.rainMm >= 25) add('rain',d.rainMm+' mm rain · check drainage for pooling',d.rainMm+' मिमी बारिश · जलभराव और निकासी जाँचें');
        if (d.maxC >= 38) add('heat',d.maxC+'°C high · check for heat stress',d.maxC+'°C अधिकतम · गर्मी का असर जाँचें');
        if (d.minC <= 2) add('cold',d.minC+'°C low · possible frost',d.minC+'°C न्यूनतम · पाले की आशंका');
        if (d.wind >= 30) add('wind',d.wind+' km/h wind · check plant supports',d.wind+' किमी/घं हवा · पौधों के सहारे जाँचें');
        if (!risks.length) return [];
        return [{
            id:[location.id,d.date,...risks.map(r=>r.key)].join('/'), farmId:farm.id, day:d.date,
            title:farm.name+' · '+formatDate(d.date,hi),
            message:risks.map(r=>r.label).join(' • '),
            detail:(d.thunderstorm || d.wind >= 30 || d.rainMm >= 25)
                ? (hi?'खेत के काम और छिड़काव से पहले स्थानीय चेतावनी देखें।':'Review local warnings before fieldwork or spraying.') : '',
        }];
    });
}

export function taskNotice(cycle, farm, today, hi) {
    const due = cycle.tasks.filter(t=>!t.done && t.day <= today);
    if (!due.length) return [];
    const late = due.filter(t=>t.day < today).length;
    return [{
        id:[cycle.id,today,...due.map(t=>t.id)].join('/'), farmId:farm.id, day:today, calendar:true,
        title:farm.name+' · '+cycle.crop,
        message:hi ? (due.length-late)+' आज के कार्य · '+late+' बकाया' : (due.length-late)+' due today · '+late+' overdue',
    }];
}

export function waterCheck(cycle, farm, days, today, moisture, hi) {
    const say = (en,hindi) => hi?hindi:en;
    const {elapsed,label} = progress(cycle,today,hi);
    const stage = cycle.stages.filter(s=>s.day<=today).at(-1)?.name;
    const notes = [];
    const result = action => ({label,action,notes});
    if (elapsed < 0) return result(say('Before sowing, check seedbed moisture and the sowing planner.','बुवाई से पहले खेत की नमी और बुवाई योजना देखें।'));
    if (elapsed >= cycle.days) return result(say('Check maturity and local harvest guidance before watering.','सिंचाई से पहले परिपक्वता और कटाई की स्थानीय सलाह जाँचें।'));
    if (['initial','development'].includes(stage)) notes.push(say('Check moisture around young roots.','नई जड़ों के पास नमी जाँचें।'));
    if (['reproductive','mid'].includes(stage)) notes.push(say('Check for crop stress at this stage.','इस चरण में फसल में तनाव के संकेत देखें।'));
    if (/sand|रेत|बलु/i.test(farm.soil_type)) notes.push(say('Sandy soil can dry quickly. Recheck sooner.','रेतीली मिट्टी जल्दी सूख सकती है। जल्द दोबारा जाँचें।'));
    else if (/clay|चिकनी/i.test(farm.soil_type)) notes.push(say('Check for slow drainage in clay soil.','चिकनी मिट्टी में धीमी निकासी जाँचें।'));
    if (farm.irrigation === 'unavailable') notes.push(say('Rainfed field · track actual rainfall.','वर्षा आधारित खेत · वास्तविक बारिश दर्ज करें।'));
    if (moisture === 'wet') return result(say('Check for excess water before adding any more.','और पानी देने से पहले अतिरिक्त पानी जाँचें।'));
    const [now,next] = days;
    if (!now || !next) return result(say('Forecast incomplete. Check field moisture and local guidance.','पूर्वानुमान अधूरा है। खेत की नमी और स्थानीय सलाह जाँचें।'));
    if (now.thunderstorm || next.thunderstorm) return result(say('Storm risk. Check local warnings before visiting the field.','आंधी की आशंका। खेत जाने से पहले स्थानीय चेतावनी देखें।'));
    if (Math.max(now.maxC,next.maxC)>=38) notes.push(say('High heat forecast. Recheck moisture today.','तेज़ गर्मी की संभावना। आज नमी फिर जाँचें।'));
    if (now.rainMm+next.rainMm >= 10) return result(say('Rain forecast. Check actual rainfall and root moisture before watering.','बारिश की संभावना। सिंचाई से पहले वास्तविक बारिश और जड़ों की नमी जाँचें।'));
    if (moisture !== 'dry') return result(say('Check moisture near the roots before deciding.','निर्णय से पहले जड़ों के पास नमी जाँचें।'));
    if (farm.irrigation !== 'available') return result(say('Dry soil. Ask a local adviser about water conservation options.','सूखी मिट्टी। स्थानीय विशेषज्ञ से जल संरक्षण के विकल्प पूछें।'));
    if (Math.min(now.minC,next.minC)<=2 || /rice|paddy|धान/i.test(cycle.crop))
        return result(say('Confirm the local crop water plan before changing irrigation.','सिंचाई बदलने से पहले स्थानीय फसल जल योजना की पुष्टि करें।'));
    return result(say('Dry roots and little rain forecast. Consider irrigation if your crop plan calls for it.','जड़ों के पास सूखापन और कम बारिश की संभावना। फसल योजना के अनुसार सिंचाई पर विचार करें।'));
}
