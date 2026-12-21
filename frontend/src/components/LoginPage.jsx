import { useState, useRef, useEffect } from 'react';
import { LuArrowLeft, LuArrowRight, LuEye, LuEyeOff } from 'react-icons/lu';
import { API_URL } from '../config';
import Brand from './Brand';
import { Preferences } from './Interface';
import './Auth.css';

export default function LoginPage({ onLogin, t, language, setLanguage, theme, setTheme, register }) {
    const isLogin = !register;
    const hi = language === 'hi';
    const [visible, setVisible] = useState(false);
    const visibilityLabel = visible ? (hi ? 'पासवर्ड छुपाएँ' : 'Hide password') : (hi ? 'पासवर्ड दिखाएँ' : 'Show password');
    const request = useRef(null);
    useEffect(() => () => request.current?.abort(), []);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        if (isLoading) return;

        const form = new FormData(event.currentTarget);
        const email = form.get('email').trim();
        const password = form.get('password');
        const fields = isLogin ? { email, password } : {
            email,
            password,
            name: form.get('name').trim(),
            city: form.get('city').trim(),
            phone: form.get('phone').trim(),
        };
        if (Object.values(fields).some((field) => !field)) {
            setError(t.requiredFields);
            return;
        }

        setError('');
        setIsLoading(true);
        const controller = new AbortController();
        request.current = controller;
        try {
            const response = await fetch(`${API_URL}/api/auth/${isLogin ? 'login' : 'register'}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fields),
                // A sleeping hosted API can take a minute to accept its first signup.
                signal: AbortSignal.any([controller.signal, AbortSignal.timeout(90000)]),
            });
            const data = await response.json().catch(() => null);
            if (controller.signal.aborted) return;
            if (!response.ok || !data?.user || typeof data.token !== 'string' || !data.token) {
                setError(data?.code === 'blocked' && language === 'hi'
                    ? 'इस खाते को ब्लॉक किया गया है। साइट के एडमिन से संपर्क करें।'
                    : data?.error || t.authUnavailable);
                return;
            }

            onLogin(data);
        } catch {
            if (!controller.signal.aborted) setError(t.authUnavailable);
        } finally {
            setIsLoading(false);
        }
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
                    <h1>{isLogin ? t.welcomeBack : t.createAccount}</h1>
                    <p>{isLogin ? t.signInToDashboard : hi ? 'अपने खेत की योजना बनाने के लिए साइन अप करें।' : 'Sign up to start planning your next crop.'}</p>
                    {error && <p className="auth-error" role="alert">{error}</p>}
                    <form className="auth-form" key={isLogin ? 'login' : 'register'} onSubmit={handleSubmit}>
                        {!isLogin && (
                            <label>
                                {t.fullName}
                                <input name="name" autoComplete="name" placeholder="Asha Sharma" required />
                            </label>
                        )}
                        <label>
                            {t.email}
                            <input name="email" type="email" autoComplete="email" placeholder="name@example.com" required />
                        </label>
                        <div className="auth-password">
                            <label htmlFor="account-password">{t.password}</label>
                            <div>
                            <input id="account-password"
                                name="password"
                                type={visible?'text':'password'}
                                aria-describedby={isLogin ? undefined : 'password-help'}
                                autoComplete={isLogin ? 'current-password' : 'new-password'}
                                minLength={isLogin ? undefined : 6}
                                required
                            />
                            <button type="button" onClick={()=>setVisible(v=>!v)} aria-label={visibilityLabel}>
                                {visible ? <LuEyeOff/> : <LuEye/>}
                            </button>
                            </div>
                            {!isLogin && <small id="password-help">{hi?'कम से कम 6 अक्षर।':'Use at least 6 characters.'}</small>}
                        </div>
                        {!isLogin && (
                            <div className="auth-field-row">
                                <label>
                                    {t.city}
                                    <input name="city" autoComplete="address-level2" required />
                                </label>
                                <label>
                                    {t.phoneNumber}
                                    <input name="phone" type="tel" autoComplete="tel" required />
                                </label>
                            </div>
                        )}
                        <button className="primary-button" type="submit" disabled={isLoading}>
                            {isLoading ? t.loading : (isLogin ? t.signIn : t.createAccount)}
                            <LuArrowRight aria-hidden="true" />
                        </button>
                    </form>
                    <button
                        className="auth-switch"
                        type="button"
                        disabled={isLoading}
                        onClick={() => {
                            location.hash = isLogin ? 'register' : 'signin';
                            setError('');
                        }}
                    >
                        {isLogin ? t.dontHaveAccount : t.alreadyHaveAccount}
                    </button>
                </div>
            </main>
        </div>
    );
}
