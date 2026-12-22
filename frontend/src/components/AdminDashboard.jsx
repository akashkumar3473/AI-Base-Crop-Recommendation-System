import { useEffect, useRef, useState } from 'react';
import {
    LuChevronLeft, LuChevronRight, LuEyeOff, LuLock, LuMapPin, LuRefreshCw,
    LuSearch, LuShield, LuTrash2, LuLockOpen, LuUserRoundPlus, LuUsers, LuX,
} from 'react-icons/lu';
import { API_URL } from '../config';
import './AdminDashboard.css';

const labels = {
    en: {
        area: 'Admin dashboard', title: 'Registered users', lock: 'Lock dashboard', refresh: 'Refresh',
        total: 'Total users', recent: 'Joined in the last 7 days', cities: 'Cities',
        name: 'User', email: 'Email', city: 'City', phone: 'Phone', joined: 'Registered', id: 'Account ID',
        search: 'Search users', hint: 'Name, email, city or phone', clear: 'Clear search',
        show: 'Show phone numbers', hidden: 'Hidden', you: 'You', close: 'Close', details: 'View details for',
        next: 'Next', prev: 'Previous', of: 'of', loading: 'Loading registrations…',
        empty: 'No registered users yet.', noMatch: 'No users match your search.',
        failure: 'Could not load registrations. Please try again.', retry: 'Try again',
        locked: 'Dashboard locked', prompt: 'Enter your BhoomiSense password to view user details for 15 minutes.',
        unlock: 'Unlock dashboard', unlocking: 'Checking…', password: 'Password',
        failed: 'Could not unlock. Check your password or sign in again.', signIn: 'Return to sign-in',
        unavailable: 'Admin access is no longer available. Sign in again.',
        active: 'Active', blocked: 'Blocked', owner: 'Your admin account is protected.',
        block: 'Block user', unblock: 'Unblock user', delete: 'Delete user', cancel: 'Cancel',
        confirm: { block: 'Confirm block', unblock: 'Confirm unblock', delete: 'Delete permanently' },
        explain: {
            block: 'This will end current sessions and prevent sign-in. You can unblock this account later.',
            unblock: 'This user will be able to sign in again using their usual sign-in method.',
            delete: 'This permanently deletes the account, its farms and recommendation history, and ends current sessions. The email can be registered again. This cannot be undone.',
        },
        done: { block: 'User blocked', unblock: 'User unblocked', delete: 'Registration deleted' },
        saving: 'Saving…', ownerPassword: 'Your admin password', wrong: 'Incorrect admin password. Try again.',
        changed: 'This account has changed or was removed. Review the updated list before trying again.',
        uncertain: 'Could not confirm the change. Close this window and refresh the list to check.',
    },
    hi: {
        area: 'एडमिन डैशबोर्ड', title: 'पंजीकृत उपयोगकर्ता', lock: 'डैशबोर्ड लॉक करें', refresh: 'रीफ़्रेश',
        total: 'कुल उपयोगकर्ता', recent: 'पिछले 7 दिनों में जुड़े', cities: 'शहर',
        name: 'उपयोगकर्ता', email: 'ईमेल', city: 'शहर', phone: 'फ़ोन', joined: 'पंजीकरण', id: 'खाता आईडी',
        search: 'उपयोगकर्ता खोजें', hint: 'नाम, ईमेल, शहर या फ़ोन से खोजें', clear: 'खोज हटाएँ',
        show: 'फ़ोन नंबर दिखाएँ', hidden: 'छिपा है', you: 'आप', close: 'बंद करें', details: 'विवरण देखें',
        next: 'आगे', prev: 'पीछे', of: 'में से', loading: 'पंजीकरण लोड हो रहे हैं…',
        empty: 'अभी तक कोई पंजीकरण नहीं हुआ है।', noMatch: 'इस खोज से कोई उपयोगकर्ता नहीं मिला।',
        failure: 'पंजीकरण लोड नहीं हो सके। फिर से कोशिश करें।', retry: 'फिर कोशिश करें',
        locked: 'डैशबोर्ड लॉक है', prompt: '15 मिनट तक उपयोगकर्ता विवरण देखने के लिए अपना BhoomiSense पासवर्ड डालें।',
        unlock: 'डैशबोर्ड खोलें', unlocking: 'जाँच जारी है…', password: 'पासवर्ड',
        failed: 'पासवर्ड जाँचें या फिर से साइन इन करें।', signIn: 'साइन इन पर लौटें',
        unavailable: 'एडमिन एक्सेस अब उपलब्ध नहीं है। फिर से साइन इन करें।',
        active: 'सक्रिय', blocked: 'ब्लॉक है', owner: 'आपका एडमिन खाता सुरक्षित है।',
        block: 'ब्लॉक करें', unblock: 'अनब्लॉक करें', delete: 'खाता हटाएँ', cancel: 'रद्द करें',
        confirm: { block: 'ब्लॉक की पुष्टि करें', unblock: 'अनब्लॉक की पुष्टि करें', delete: 'हमेशा के लिए हटाएँ' },
        explain: {
            block: 'सभी मौजूदा सत्र खत्म हो जाएँगे और उपयोगकर्ता साइन इन नहीं कर सकेगा। आप बाद में अनब्लॉक कर सकते हैं।',
            unblock: 'उपयोगकर्ता अपने पहले वाले तरीके से फिर साइन इन कर सकेगा।',
            delete: 'खाता, उसके खेत और पिछली सिफारिशें हमेशा के लिए हट जाएँगी और सभी सत्र खत्म हो जाएँगे। इसी ईमेल से दोबारा पंजीकरण हो सकेगा। यह कार्रवाई वापस नहीं ली जा सकती।',
        },
        done: { block: 'उपयोगकर्ता ब्लॉक हुआ', unblock: 'उपयोगकर्ता अनब्लॉक हुआ', delete: 'पंजीकरण हटाया गया' },
        saving: 'सहेज रहे हैं…', ownerPassword: 'आपका एडमिन पासवर्ड', wrong: 'एडमिन पासवर्ड गलत है। फिर कोशिश करें।',
        changed: 'खाता बदल गया है या हटा दिया गया है। दोबारा कोशिश करने से पहले सूची देखें।',
        uncertain: 'बदलाव की पुष्टि नहीं हो सकी। विंडो बंद करके सूची रीफ़्रेश करें।',
    },
};

function requestAdmin(action, token, body, signal) {
    return fetch(`${API_URL}/api/admin/${action}`, {
        method: 'POST',
        cache: 'no-store',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
        signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
    });
}

function Unlock({ authToken, setAdmin, onLogout, t }) {
    const current = useRef(null);
    const [state, setState] = useState('idle');
    useEffect(() => () => current.current?.abort(), []);

    async function unlock(event) {
        event.preventDefault();
        if (state === 'pending') return;
        const form = event.currentTarget;
        const password = new FormData(form).get('password');
        form.reset();
        const controller = new AbortController();
        current.current = controller;
        setState('pending');
        try {
            const response = await requestAdmin('unlock', authToken, { password }, controller.signal);
            const data = await response.json();
            if (controller.signal.aborted) return;
            if (response.ok && data.admin_token && data.admin_expires_at) setAdmin(data);
            else setState(response.status === 403 ? 'denied' : 'failed');
        } catch {
            if (!controller.signal.aborted) setState('failed');
        }
    }

    return (
        <section className="admin-unlock">
            <LuLock size={26} aria-hidden="true" />
            <h1>{t.locked}</h1>
            <p>{t.prompt}</p>
            <form onSubmit={unlock} className="auth-form">
                <label>{t.password}
                    <input type="password" name="password" autoComplete="current-password" required />
                </label>
                {['failed', 'denied'].includes(state) && <p role="alert">{state === 'denied' ? t.unavailable : t.failed}</p>}
                <button className="primary-button" disabled={state === 'pending'}>
                    {state === 'pending' ? t.unlocking : t.unlock}
                </button>
            </form>
            <button type="button" className="auth-switch" onClick={onLogout}>{t.signIn}</button>
        </section>
    );
}

function Avatar({ name }) {
    const initials = name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('');
    return <span className="admin-avatar" aria-hidden="true">{initials.toUpperCase()}</span>;
}

function AccountStatus({ person, t }) {
    if (typeof person.blocked !== 'boolean') return null;
    return <small className={person.blocked ? 'account-blocked' : 'account-active'}>
        {person.blocked ? t.blocked : t.active}
    </small>;
}

function Details({ person, t, locale, onClose, onChange, admin, setAdmin }) {
    const dialog = useRef(null);
    const current = useRef(null);
    const [action, setAction] = useState('');
    const [state, setState] = useState('');
    const pending = state === 'pending';
    const toggle = person.blocked ? 'unblock' : 'block';
    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => {
            current.current?.abort();
            element.close();
        };
    }, []);

    async function submit(event) {
        event.preventDefault();
        if (current.current || !action) return;
        const form = event.currentTarget;
        const body = { user_id: person.id, version: person.version, action };
        if (action === 'delete') body.password = new FormData(form).get('password');
        form.reset();
        const controller = new AbortController();
        current.current = controller;
        setState('pending');
        try {
            const response = await requestAdmin('users/manage', admin.token, body, controller.signal);
            const data = await response.json();
            if (controller.signal.aborted) return;
            if (response.ok && data.ok) onChange(action);
            else if (response.status === 403 && data.code === 'wrong_password') setState('wrong');
            else if ([401, 403].includes(response.status)) setAdmin(null);
            else if ([404, 409].includes(response.status)) onChange('changed');
            else setState('uncertain');
        } catch {
            if (!controller.signal.aborted) setState('uncertain');
        } finally {
            current.current = null;
        }
    }

    return (
        <dialog className="admin-details" ref={dialog} aria-labelledby="person-heading"
            onCancel={event => { if (pending) event.preventDefault(); else onClose(); }}>
            <header>
                <Avatar name={person.name} />
                <div>
                    <h2 id="person-heading">{person.name}</h2>
                    <AccountStatus person={person} t={t} />
                </div>
                <button type="button" disabled={pending} onClick={onClose} aria-label={t.close}><LuX /></button>
            </header>
            {action ? (
                <form className="account-confirm" onSubmit={submit}>
                    <p className="account-email">{person.email}</p>
                    <h3>{t[action]}</h3>
                    <p>{t.explain[action]}</p>
                    {action === 'delete' && (
                        <label>{t.ownerPassword}
                            <input name="password" type="password" autoComplete="current-password" disabled={pending} required />
                        </label>
                    )}
                    {state && !pending && <p role="alert">{t[state]}</p>}
                    <div className="admin-actions">
                        <button type="button" disabled={pending} onClick={() => { setAction(''); setState(''); }}>{t.cancel}</button>
                        <button type="submit" disabled={pending || state === 'uncertain'}
                            className={action === 'delete' ? 'delete-confirm' : 'change-confirm'}>
                            {pending ? t.saving : t.confirm[action]}
                        </button>
                    </div>
                </form>
            ) : (
                <>
                    <dl>
                        {[
                            [t.email, person.email], [t.phone, person.phone ?? t.hidden], [t.city, person.city],
                            [t.joined, new Date(person.created_at).toLocaleString(locale)], [t.id, person.id],
                        ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                    </dl>
                    {person.is_owner ? <p className="owner-note"><LuShield />{t.owner}</p>
                        : person.is_owner === false && Number.isInteger(person.version) && (
                            <div className="admin-actions account-options">
                                <button type="button" onClick={() => setAction(toggle)}>
                                    {person.blocked ? <LuLockOpen /> : <LuLock />}{t[toggle]}
                                </button>
                                <button type="button" className="delete-option" onClick={() => setAction('delete')}>
                                    <LuTrash2 />{t.delete}
                                </button>
                            </div>
                        )}
                </>
            )}
        </dialog>
    );
}

function Directory({ admin, setAdmin, user, t, locale }) {
    const [filters, setFilters] = useState({ search: '', page: 1, phones: false });
    const [result, setResult] = useState(null);
    const [error, setError] = useState(false);
    const [selected, setSelected] = useState(null);
    const [notice, setNotice] = useState(null);
    const { search, page, phones } = filters;
    const ready = result?.filters === filters;

    function update(changes) {
        setError(false);
        setSelected(null);
        setNotice(null);
        setFilters(previous => ({ ...previous, ...changes }));
    }

    function refreshAfterChange(action) {
        const lastOnPage = action === 'delete' && result.users.length === 1 && page > 1;
        update({ page: action === 'changed' ? 1 : lastOnPage ? page - 1 : page });
        setNotice({ action, email: selected.email });
    }

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            try {
                const response = await requestAdmin('users', admin.token, filters, controller.signal);
                if (controller.signal.aborted) return;
                if ([401, 403].includes(response.status)) {
                    setAdmin(null);
                    return;
                }
                if (!response.ok) throw new Error();
                const data = await response.json();
                if (!Array.isArray(data.users)) throw new Error();
                if (!controller.signal.aborted) setResult({ ...data, filters });
            } catch {
                if (!controller.signal.aborted) setError(true);
            }
        }
        const timer = window.setTimeout(load, filters.search ? 240 : 0);
        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [admin.token, filters, setAdmin]);

    const start = ready ? (page - 1) * result.page_size : 0;
    const fmt = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' });
    return (
        <>
            <header className="admin-heading">
                <div>
                    <p><LuShield aria-hidden="true" />{t.area}</p>
                    <h1>{t.title}</h1>
                </div>
                <div className="admin-actions">
                    <button type="button" onClick={() => update({})} disabled={!ready && !error}>
                        <LuRefreshCw aria-hidden="true" />{t.refresh}
                    </button>
                    <button type="button" onClick={() => setAdmin(null)}><LuLock aria-hidden="true" />{t.lock}</button>
                </div>
            </header>
            <dl className="admin-stats">
                {[[<LuUsers />, t.total, result?.total], [<LuUserRoundPlus />, t.recent, result?.recent], [<LuMapPin />, t.cities, result?.cities]]
                    .map(([icon, label, value]) => (
                        <div key={label}>
                            <dt><span aria-hidden="true">{icon}</span>{label}</dt>
                            <dd>{value?.toLocaleString(locale) ?? '–'}</dd>
                        </div>
                    ))}
            </dl>
            {notice && (
                <p className="account-notice" role="status">
                    {notice.action === 'changed' ? t.changed : <>{t.done[notice.action]} · {notice.email}</>}
                </p>
            )}
            <section className="admin-list" aria-label={t.title}>
                <div className="admin-tools">
                    <label className="admin-query">
                        <LuSearch aria-hidden="true" />
                        <input type="search" aria-label={t.search} placeholder={t.hint} maxLength={320} value={search}
                            onChange={event => update({ search: event.target.value, page: 1 })} />
                    </label>
                    <label className="admin-reveal">
                        <input type="checkbox" checked={phones} onChange={event => update({ phones: event.target.checked })} />
                        {t.show}
                    </label>
                </div>
                {error ? (
                    <p className="admin-message" role="alert">
                        {t.failure} <button onClick={() => update({})}>{t.retry}</button>
                    </p>
                ) : !ready ? (
                    <p className="admin-message" role="status">{t.loading}</p>
                ) : !result.users.length ? (
                    <div className="admin-message" role="status">
                        <LuSearch aria-hidden="true" />{search ? t.noMatch : t.empty}
                        {search && <button onClick={() => update({ page: 1, search: '' })}>{t.clear}</button>}
                    </div>
                ) : (
                    <table>
                        <thead><tr>
                            <th>{t.name}</th><th>{t.city}</th><th>{t.phone}</th><th>{t.joined}</th><th aria-label={t.details} />
                        </tr></thead>
                        <tbody>
                            {result.users.map(person => (
                                <tr key={person.id}>
                                    <td>
                                        <div className="admin-identity">
                                            <Avatar name={person.name} />
                                            <div>
                                                <strong>{person.name}</strong>
                                                {(person.is_owner || person.email === user.email) && <small>{t.you}</small>}
                                                <AccountStatus person={person} t={t} />
                                                <span>{person.email}</span>
                                            </div>
                                        </div>
                                    </td>
                                    <td data-label={t.city}>{person.city}</td>
                                    <td data-label={t.phone}>{person.phone ?? <span className="admin-hidden"><LuEyeOff aria-hidden="true" />{t.hidden}</span>}</td>
                                    <td data-label={t.joined}><time dateTime={person.created_at}>{fmt.format(new Date(person.created_at))}</time></td>
                                    <td>
                                        <button type="button" aria-label={`${t.details} ${person.name}`} onClick={() => setSelected(person)}>
                                            <LuChevronRight aria-hidden="true" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {ready && (result.matched > 0 || page > 1) && (
                    <footer>
                        <span role="status">{start + 1}–{start + result.users.length} {t.of} {result.matched}</span>
                        <div className="admin-actions">
                            <button disabled={page <= 1} onClick={() => update({ page: page - 1 })}>
                                <LuChevronLeft aria-hidden="true" />{t.prev}
                            </button>
                            <button disabled={start + result.users.length >= result.matched} onClick={() => update({ page: page + 1 })}>
                                {t.next}<LuChevronRight aria-hidden="true" />
                            </button>
                        </div>
                    </footer>
                )}
            </section>
            {selected && <Details person={selected} locale={locale} t={t} onClose={() => setSelected(null)}
                admin={admin} setAdmin={setAdmin} onChange={refreshAfterChange} />}
        </>
    );
}

export default function AdminDashboard({ language, ...props }) {
    const t = labels[language] || labels.en;
    return (
        <div className="admin-page">
            {props.admin
                ? <Directory {...props} t={t} locale={language === 'hi' ? 'hi-IN' : 'en-IN'} />
                : <Unlock {...props} t={t} />}
        </div>
    );
}
