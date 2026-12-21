import { useState } from 'react';
import { FiArrowRight } from 'react-icons/fi';
import { API_URL } from '../config';
import Brand from './Brand';

export default function LoginPage({ onLogin, t, language, setLanguage }) {
    const [isLogin, setIsLogin] = useState(true);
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
        try {
            const response = await fetch(`${API_URL}/api/auth/${isLogin ? 'login' : 'register'}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fields),
                // A sleeping hosted API can take a minute to accept its first signup.
                signal: AbortSignal.timeout(90000),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || !data?.user || typeof data.token !== 'string' || !data.token) {
                setError(data?.code === 'blocked' && language === 'hi'
                    ? 'इस खाते को ब्लॉक किया गया है। साइट के एडमिन से संपर्क करें।'
                    : data?.error || t.authUnavailable);
                return;
            }

            onLogin(data);
        } catch {
            setError(t.authUnavailable);
        } finally {
            setIsLoading(false);
        }
    }

    return (
        <div className="auth-layout">
            <aside className="auth-photo">
                <div className="auth-photo-content">
                    <p>{t.fieldHeadline}</p>
                    <span>{t.fieldDescription}</span>
                </div>
            </aside>
            <main className="auth-main">
                <div className="auth-top">
                    <Brand />
                    <select aria-label={t.language} value={language} onChange={(event) => setLanguage(event.target.value)}>
                        <option value="en">English</option>
                        <option value="hi">हिन्दी</option>
                    </select>
                </div>
                <div className="auth-form-wrap">
                    <h1>{isLogin ? t.welcomeBack : t.createAccount}</h1>
                    <p>{isLogin ? t.signInToDashboard : t.createAccountSubtitle}</p>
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
                        <label>
                            {t.password}
                            <input
                                name="password"
                                type="password"
                                autoComplete={isLogin ? 'current-password' : 'new-password'}
                                minLength={isLogin ? undefined : 6}
                                required
                            />
                        </label>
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
                            <FiArrowRight aria-hidden="true" />
                        </button>
                    </form>
                    <button
                        className="auth-switch"
                        type="button"
                        disabled={isLoading}
                        onClick={() => {
                            setIsLogin(!isLogin);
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
