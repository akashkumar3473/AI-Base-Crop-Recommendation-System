import { useState, useRef, useEffect } from 'react';
import { LuArrowLeft, LuArrowRight, LuEye, LuEyeOff } from 'react-icons/lu';
import { API_URL } from '../config';
import Brand from './Brand';
import GoogleSignIn from './GoogleSignIn';
import { Preferences } from './Interface';
import './Auth.css';

const hindiErrors = {
    blocked: 'इस खाते को ब्लॉक किया गया है। साइट के एडमिन से संपर्क करें।',
    invalid_google: 'Google खाते की पुष्टि नहीं हो सकी। फिर से Google से साइन इन करें।',
    google_unavailable: 'Google से साइन इन अभी उपलब्ध नहीं है। ईमेल से साइन इन करें या बाद में कोशिश करें।',
    invalid_password: 'BhoomiSense का पासवर्ड गलत है। फिर से कोशिश करें।',
    invalid_profile: 'अपना नाम, शहर और फ़ोन नंबर जाँचें।',
    google_conflict: 'यह Google खाता नहीं जोड़ा जा सका। अपने पहले वाले तरीके से साइन इन करें।',
};

export default function LoginPage({ onLogin, t, language, setLanguage, theme, setTheme, register }) {
    const hi = language === 'hi';
    const [google, setGoogle] = useState(null);
    const linking = google?.next === 'link';
    const creating = google ? google.next === 'register' : register;
    const heading = useRef(null);
    useEffect(() => {
        if (google) heading.current?.focus();
    }, [google]);
    const [visible, setVisible] = useState(false);
    const visibilityLabel = visible ? (hi ? 'पासवर्ड छुपाएँ' : 'Hide password') : (hi ? 'पासवर्ड दिखाएँ' : 'Show password');
    const request = useRef(null);
    useEffect(() => () => request.current?.abort(), []);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    function handleSubmit(event) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const fields = google
            ? { credential: google.credential, action: google.next }
            : { email: form.get('email').trim() };
        if (!google || linking) fields.password = form.get('password');
        if (creating) {
            for (const key of ['name', 'city', 'phone']) fields[key] = form.get(key).trim();
        }
        if (Object.values(fields).some((field) => !field)) {
            setError(t.requiredFields);
            return;
        }
        authenticate(google ? 'google' : register ? 'register' : 'login', fields);
    }

    async function authenticate(method, fields) {
        if (request.current) return;
        setError('');
        setIsLoading(true);
        const controller = new AbortController();
        request.current = controller;
        try {
            const response = await fetch(`${API_URL}/api/auth/${method}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fields),
                // A sleeping hosted API can take a minute to accept its first signup.
                signal: AbortSignal.any([controller.signal, AbortSignal.timeout(90000)]),
            });
            const data = await response.json().catch(() => null);
            if (controller.signal.aborted) return;
            if (method === 'google' && response.ok && ['link', 'register'].includes(data?.next) && data.email) {
                setVisible(false);
                setGoogle({ credential: fields.credential, next: data.next, email: data.email, name: data.name });
                return;
            }
            if (!response.ok || !data?.user || typeof data.token !== 'string' || !data.token) {
                if (google && ['invalid_google', 'google_conflict', 'blocked'].includes(data?.code)) {
                    setGoogle(null);
                    setVisible(false);
                }
                setError((hi && hindiErrors[data?.code]) || data?.error || t.authUnavailable);
                return;
            }

            onLogin(data);
        } catch {
            if (!controller.signal.aborted) setError(t.authUnavailable);
        } finally {
            request.current = null;
            setIsLoading(false);
        }
    }

    let title = register ? t.createAccount : t.welcomeBack;
    let subtitle = register
        ? (hi ? 'अपने खेत की योजना बनाने के लिए साइन अप करें।' : 'Sign up to start planning your next crop.')
        : t.signInToDashboard;
    let submitLabel = creating ? t.createAccount : t.signIn;
    if (linking) {
        title = hi ? 'अपना खाता जोड़ें' : 'Link your account';
        subtitle = hi
            ? 'इस ईमेल पर आपका खाता पहले से है। Google से जोड़ने के लिए एक बार अपना BhoomiSense पासवर्ड डालें।'
            : 'You already have an account with this email. Enter your BhoomiSense password once to link it to Google.';
        submitLabel = hi ? 'खाता जोड़कर साइन इन करें' : 'Link and sign in';
    } else if (google) {
        title = hi ? 'अपनी प्रोफ़ाइल पूरी करें' : 'Complete your profile';
        subtitle = hi
            ? 'Google से अपना BhoomiSense खाता बनाने के लिए ये जानकारी भरें।'
            : 'Confirm your details to create your BhoomiSense account with Google.';
    }

    return (
        <div className="auth-layout">
            <header className="auth-top">
                <a href="#home" aria-label={hi?'BhoomiSense होम':'BhoomiSense home'}><Brand /></a>
                <Preferences {...{ language, setLanguage, theme, setTheme }} />
            </header>
            <main className="auth-main">
                <aside className="auth-photo">
                    <div>
                        <p>{hi ? 'अपनी मिट्टी जानें।' : 'Know your soil.'}<br/>
                            <em>{hi ? 'अगली फसल चुनें।' : 'Plan your crop.'}</em>
                        </p>
                        <span>{t.fieldDescription}</span>
                    </div>
                </aside>
                <div className="auth-form-wrap">
                    <a href="#home"><LuArrowLeft />{hi?'मुख्य पृष्ठ':'Back to home'}</a>
                    <h1 ref={heading} tabIndex={-1}>{title}</h1>
                    <p>{subtitle}</p>
                    {error && <p className="auth-error" role="alert">{error}</p>}
                    <form className="auth-form" key={google?.next || 'email'} onSubmit={handleSubmit} aria-busy={isLoading}>
                        {creating && (
                            <label>
                                {t.fullName}
                                <input name="name" autoComplete="name" placeholder="Asha Sharma"
                                    defaultValue={google?.name} maxLength={200} required />
                            </label>
                        )}
                        <label>
                            {t.email}
                            <input name="email" type="email" autoComplete={linking ? 'username' : 'email'}
                                defaultValue={google?.email} readOnly={Boolean(google)}
                                placeholder="name@example.com" maxLength={320} required />
                        </label>
                        {(!google || linking) && (
                            <div className="auth-password">
                                <label htmlFor="account-password">
                                    {linking ? (hi ? 'BhoomiSense पासवर्ड' : 'BhoomiSense password') : t.password}
                                </label>
                                <div>
                                    <input id="account-password"
                                        name="password"
                                        type={visible?'text':'password'}
                                        aria-describedby={creating ? 'password-help' : undefined}
                                        autoComplete={creating ? 'new-password' : 'current-password'}
                                        minLength={creating ? 6 : undefined}
                                        required
                                    />
                                    <button type="button" onClick={()=>setVisible(v=>!v)} aria-label={visibilityLabel}>
                                        {visible ? <LuEyeOff/> : <LuEye/>}
                                    </button>
                                </div>
                                {creating && <small id="password-help">{hi?'कम से कम 6 अक्षर।':'Use at least 6 characters.'}</small>}
                            </div>
                        )}
                        {creating && (
                            <div className="auth-field-row">
                                <label>
                                    {t.city}
                                    <input name="city" autoComplete="address-level2" maxLength={200} required />
                                </label>
                                <label>
                                    {t.phoneNumber}
                                    <input name="phone" type="tel" autoComplete="tel" maxLength={50} required />
                                </label>
                            </div>
                        )}
                        <button className="primary-button" type="submit" disabled={isLoading}>
                            {isLoading ? t.loading : submitLabel}
                            <LuArrowRight aria-hidden="true" />
                        </button>
                    </form>
                    {!google && (
                        <GoogleSignIn language={language} theme={theme} t={t} disabled={isLoading}
                            onCredential={credential => authenticate('google', { credential })} />
                    )}
                    <button
                        className="auth-switch"
                        type="button"
                        disabled={isLoading}
                        onClick={() => {
                            if (google) {
                                setGoogle(null);
                                setVisible(false);
                                heading.current?.focus();
                            } else location.hash = register ? 'signin' : 'register';
                            setError('');
                        }}
                    >
                        {google ? (hi ? 'रद्द करें' : 'Cancel') : register ? t.alreadyHaveAccount : t.dontHaveAccount}
                    </button>
                </div>
            </main>
        </div>
    );
}
