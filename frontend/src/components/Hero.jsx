import { FiBell, FiCamera, FiCloud, FiGrid, FiLogOut, FiUser } from 'react-icons/fi';
import { LuSprout } from 'react-icons/lu';
import Brand from './Brand';

export default function Hero({ setPage, currentPage, onLogout, userName, language, setLanguage, weather, t }) {
    const navLinks = [
        { label: t.dashboard, page: 'dashboard', Icon: FiGrid },
        { label: t.cropRecommendation, page: 'recommendation', Icon: LuSprout },
        { label: t.cropHealth || 'Crop health', page: 'crop-health', Icon: FiCamera },
        { label: t.weather, page: 'weather', Icon: FiCloud },
        { label: t.notifications, page: 'notifications', Icon: FiBell },
    ];
    return (
        <>
            <header className="site-header">
                <div className="header-inner">
                    <button className="brand-button" type="button" onClick={() => setPage('dashboard')}>
                        <Brand />
                    </button>
                    <nav className="site-nav" aria-label={t.primaryNavigation}>
                        {navLinks.map((link) => {
                            const { label, page, Icon: NavIcon } = link;
                            return (
                                <button type="button" key={page} onClick={() => setPage(page)}
                                    aria-current={currentPage === page ? 'page' : undefined}>
                                    <NavIcon aria-hidden="true" />
                                    {label}
                                </button>
                            );
                        })}
                    </nav>
                    <div className="header-controls">
                        <select value={language} aria-label={t.language} onChange={(event) => setLanguage(event.target.value)}>
                            <option value="en">EN</option>
                            <option value="hi">हिं</option>
                        </select>
                        <button type="button" className="logout-button" aria-label={t.logout} title={t.logout} onClick={onLogout}>
                            <FiLogOut aria-hidden="true" />
                        </button>
                    </div>
                </div>
            </header>
            {currentPage === 'dashboard' && (
                <section className="workspace-hero">
                    <div>
                        {userName && <p className="hero-greeting"><FiUser aria-hidden="true" /> {t.welcome}, {userName}</p>}
                        <h1>{t.heroTitle}</h1>
                        <p className="hero-description">{t.heroSubtitle}</p>
                    </div>
                    {Number.isFinite(weather?.main?.temp) && weather.name && (
                        <button className="hero-weather" type="button" onClick={() => setPage('weather')}>
                            <FiCloud aria-hidden="true" />
                            <span><strong>{Math.round(weather.main.temp)}°C</strong> {weather.name}</span>
                        </button>
                    )}
                </section>
            )}
        </>
    );
}
