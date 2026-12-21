import { LuChevronDown, LuGlobe, LuMoon, LuSun } from 'react-icons/lu';

export function Preferences({ language, setLanguage, theme, setTheme }) {
    const hindi = language === 'hi';
    const dark = theme === 'dark';
    const label = dark ? (hindi ? 'लाइट मोड' : 'Light mode') : (hindi ? 'डार्क मोड' : 'Dark mode');
    return (
        <div className="preferences">
            <div className="language-picker">
                <LuGlobe size={17} aria-hidden="true" /><span aria-hidden="true">{hindi ? 'हिं' : 'EN'}</span>
                <LuChevronDown size={14} aria-hidden="true" />
                <select aria-label={hindi ? 'भाषा' : 'Language'} value={language} onChange={e => setLanguage(e.target.value)}>
                    <option value="en" lang="en">English</option>
                    <option value="hi" lang="hi">हिन्दी</option>
                </select>
            </div>
            <button type="button" className="icon-button" aria-label={label} title={label} onClick={() => setTheme(dark ? 'light' : 'dark')}>
                {dark ? <LuSun /> : <LuMoon />}
            </button>
        </div>
    );
}

export function PageHeading({ eyebrow, title, description, children }) {
    return (
        <header className="page-heading">
            <div>
                {eyebrow && <p className="eyebrow">{eyebrow}</p>}
                <h1>{title}</h1>
                {description && <p>{description}</p>}
            </div>
            {children}
        </header>
    );
}

export function Loading({ label }) {
    return (
        <div role="status" className="page-load">
            <span className="sr-only">{label}</span>
            <i className="skeleton" /><i className="skeleton" /><i className="skeleton" />
        </div>
    );
}
