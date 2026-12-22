import { useEffect, useRef, useState } from 'react';
import { LuCheck, LuLock, LuMapPin, LuRefreshCw, LuSave } from 'react-icons/lu';
import translations from '../translations';
import { Loading, PageHeading } from './Interface';
import './ProfilePage.css';

const editable = ['name', 'city', 'phone'];

function readProfile(data) {
    const user = data?.user;
    if (![...editable, 'email'].every(key => typeof user?.[key] === 'string')) {
        throw new TypeError('Invalid profile');
    }
    return user;
}

function ProfileForm({ initial, hi, request, onProfile }) {
    const t = translations[hi ? 'hi' : 'en'];
    const [saved, setSaved] = useState(initial);
    const [draft, setDraft] = useState(initial);
    const [status, setStatus] = useState('idle');
    const saving = status === 'saving';
    const changed = editable.some(key => draft[key] !== saved[key]);
    const pending = useRef(null);
    useEffect(() => () => pending.current?.abort(), []);

    function change({ target }) {
        setDraft({ ...draft, [target.name]: target.value });
        setStatus('idle');
    }

    async function save(event) {
        event.preventDefault();
        if (!changed || pending.current) return;
        const missing = editable.find(key => !draft[key].trim());
        if (missing) {
            setStatus('required');
            event.currentTarget.elements.namedItem(missing).focus();
            return;
        }
        // Leave unchanged contact fields alone if another session edited them.
        const body = Object.fromEntries(editable.filter(key => draft[key] !== saved[key])
            .map(key => [key, draft[key].trim()]));
        const controller = new AbortController();
        pending.current = controller;
        setStatus('saving');
        try {
            const response = await request('/api/profile', { method: 'PATCH', body, signal: controller.signal });
            if (controller.signal.aborted) return;
            const user = readProfile(response);
            setDraft(user);
            setSaved(user);
            onProfile(user);
            setStatus('saved');
        } catch (error) {
            if (!controller.signal.aborted) setStatus(error.status === 400 ? 'invalid' : 'error');
        } finally {
            pending.current = null;
        }
    }

    const errors = {
        required: hi ? 'सभी फ़ील्ड भरें।' : 'Complete all fields.',
        invalid: hi ? 'नाम, शहर और फ़ोन नंबर जाँचें।' : 'Check your name, city and phone number.',
        error: hi ? 'बदलाव सहेजने की पुष्टि नहीं हुई। फिर कोशिश करें।' : 'Could not confirm your changes. Please try again.',
    };
    return (
        <div className="profile-grid">
            <section className="panel profile-summary" aria-label={hi ? 'खाते का विवरण' : 'Account summary'}>
                <div className="profile-cover" aria-hidden="true" />
                <div>
                    <span className="profile-initial" aria-hidden="true">{Array.from(saved.name)[0]?.toUpperCase()}</span>
                    <h2>{saved.name}</h2>
                    <p><LuMapPin aria-hidden="true" />{saved.city}</p>
                    <dl>
                        <dt><LuLock aria-hidden="true" />{hi ? 'साइन इन का ईमेल' : 'Sign-in email'}</dt>
                        <dd>{saved.email}</dd>
                    </dl>
                </div>
            </section>
            <section className="panel">
                <h2 className="section-title">{hi ? 'व्यक्तिगत जानकारी' : 'Personal details'}</h2>
                <form className="auth-form" onSubmit={save}>
                    <label>{t.fullName}
                        <input required name="name" autoComplete="name" maxLength={200}
                            value={draft.name} disabled={saving} onChange={change} />
                    </label>
                    <div>
                        <label>{t.city}
                            <input required name="city" autoComplete="address-level2" maxLength={200}
                                aria-describedby="profile-city-note" value={draft.city} disabled={saving} onChange={change} />
                        </label>
                        <p id="profile-city-note">{hi ? 'मौसम की जानकारी के लिए इस शहर का उपयोग होता है।' :
                            'BhoomiSense uses this city for local weather.'}</p>
                    </div>
                    <label>{t.phoneNumber}
                        <input required name="phone" type="tel" autoComplete="tel" maxLength={50}
                            value={draft.phone} disabled={saving} onChange={change} />
                    </label>
                    {errors[status] && <p role="alert">{errors[status]}</p>}
                    <div className="profile-actions">
                        <button className="primary-button" disabled={!changed || saving}>
                            <LuSave aria-hidden="true" />
                            {saving ? (hi ? 'सहेज रहे हैं…' : 'Saving…') : (hi ? 'बदलाव सहेजें' : 'Save changes')}
                        </button>
                        {changed && <button type="button" className="outline-button" disabled={saving}
                            onClick={() => { setDraft(saved); setStatus('idle'); }}>{hi ? 'रीसेट करें' : 'Reset'}</button>}
                        <span role="status">{status === 'saved' && <>
                            <LuCheck aria-hidden="true" />{hi ? 'प्रोफ़ाइल सहेजी गई' : 'Profile saved'}
                        </>}</span>
                    </div>
                </form>
            </section>
        </div>
    );
}

export default function ProfilePage({ language, request, onProfile }) {
    const hi = language === 'hi';
    const [attempt, setAttempt] = useState(0);
    const [user, setUser] = useState(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        request('/api/profile', { signal }).then(data => {
            if (!signal.aborted) setUser(readProfile(data));
        }).catch(() => {
            if (!signal.aborted) setFailed(true);
        });
        return () => controller.abort();
    }, [request, attempt]);

    return <>
        <PageHeading eyebrow={hi ? 'मेरा खाता' : 'Account'} title={hi ? 'मेरी प्रोफ़ाइल' : 'My profile'} />
        {failed ? (
            <div className="panel">
                <p role="alert">{hi ? 'प्रोफ़ाइल लोड नहीं हो सकी।' : 'Could not load your profile.'}</p>
                <button className="outline-button mt-4" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>
                    <LuRefreshCw aria-hidden="true" />{hi ? 'फिर कोशिश करें' : 'Try again'}
                </button>
            </div>
        ) : user ? <ProfileForm initial={user} {...{ hi, request, onProfile }} /> :
            <Loading label={hi ? 'प्रोफ़ाइल लोड हो रही है…' : 'Loading profile…'} />}
    </>;
}
