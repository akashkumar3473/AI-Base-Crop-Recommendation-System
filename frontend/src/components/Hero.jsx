import { useEffect, useRef, useState } from 'react';
import {
    LuBell, LuCalendarDays, LuChevronRight, LuCloudSun, LuEllipsis, LuLayoutDashboard, LuLogOut, LuMapPin,
    LuMessagesSquare, LuPanelLeftOpen, LuPanelLeftClose, LuRadio, LuScanLine, LuScanText, LuShieldCheck, LuSprout,
    LuCalendarCheck, LuStore, LuTrendingUp, LuX, LuHistory, LuLandPlot,
} from 'react-icons/lu';
import Brand from './Brand';
import { Preferences } from './Interface';
import './Workspace.css';

function MoreMenu({ children, close, label, closeLabel }) {
    const ref = useRef(null);
    useEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    return <dialog className="more-sheet" ref={ref} onCancel={close} aria-labelledby="more-title"
        onClick={e => {if(e.target === ref.current) close()}}>
        <div>
            <div className="sheet-heading"><h2 id="more-title">{label}</h2>
                <button className="icon-button" type="button" onClick={close} aria-label={closeLabel}><LuX/></button>
            </div>
            {children}
        </div>
    </dialog>;
}

export default function Hero({ unread, setPage, currentPage, pageName, user, onLogout, t, chatOpen, ...prefs }) {
    const hi = prefs.language === 'hi';
    const [collapsed, setCollapsed] = useState(() => matchMedia('(max-width: 1050px)').matches);
    const [more,setMore] = useState(false);
    const primary = [
        ['dashboard', LuLayoutDashboard, t.dashboard, hi?'होम':'Home'],
        ['recommendation', LuSprout, hi?'फसल की सिफारिश':'Crop recommendation',hi?'फसलें':'Crops'],
        ['crop-health', LuScanLine, t.cropHealth,hi?'जाँच':'Health'],
        ['sensors', LuRadio, hi?'सेंसर निगरानी':'Sensor monitoring'],
        ['weather', LuCloudSun, t.weatherForecast],
    ];
    const personal = [
        ['farms', LuLandPlot, hi?'मेरे खेत':'My farms'],
        ['calendar', LuCalendarCheck, hi?'फसल कैलेंडर':'Crop calendar'],
        ['history', LuHistory, hi?'पिछली सिफारिशें':'Recommendation history'],
    ];
    const planning = [
        ['district-insights', LuMapPin, hi?'ज़िला फसल विश्लेषण':'District Crop Insights'],
        ['soil', LuScanText, hi?'मृदा स्वास्थ्य कार्ड':'Soil card scanner'],
        ['sowing', LuCalendarDays, hi?'बुवाई योजना':'Sowing planner'],
        ['mandi', LuStore, hi?'मंडी भाव':'Mandi prices'],
        ['roi', LuTrendingUp, hi?'लाभ और लागत':'Profit & ROI'],
    ];
    const admin = ['admin',LuShieldCheck,hi?'एडमिन':'Admin'];
    const chat = ['assistant', LuMessagesSquare, hi?'खेती सहायक':'AI assistant',hi?'सहायक':'Ask AI'];
    const mobile = [...primary.slice(0,3), ...(currentPage==='admin'?[primary[4]]:[chat])];
    const label = hi?'और विकल्प':'More';
    const toggle = collapsed ? (hi?'मेन्यू खोलें':'Expand sidebar') : (hi?'मेन्यू समेटें':'Collapse sidebar');
    const logout = <button type="button" aria-label={t.logout} title={t.logout} className="logout-button" onClick={onLogout}><LuLogOut /></button>;
    const profileTitle = hi?'मेरी प्रोफ़ाइल':'My profile';
    const account = <div className="rail-account">
        <button type="button" className="profile-button" title={profileTitle}
            aria-label={collapsed && !more ? profileTitle : undefined}
            aria-current={currentPage === 'profile' ? 'page' : undefined}
            onClick={() => {setMore(false); setPage('profile');}}>
            <span aria-hidden="true">{Array.from(user.name.trim())[0]?.toUpperCase()}</span>
            <span><strong>{user.name}</strong><small>{profileTitle}</small></span>
            <LuChevronRight aria-hidden="true"/>
        </button>{logout}
    </div>;

    function item(entry, compact = false) {
        const [id,Icon,name,short] = entry;
        const selected = id === currentPage;
        return <button key={id} type="button" className="nav-entry" title={name} aria-label={compact && short ? short : name}
            aria-current={selected?'page':undefined} aria-expanded={id==='assistant'?chatOpen:undefined}
            onClick={() => {setMore(false); setPage(id);}}>
            <Icon aria-hidden="true" /><span>{compact && short ? short : name}</span>
        </button>;
    }
    return <>
        <aside className={'app-rail' + (collapsed ? ' is-small' : '')}>
            <a href="#dashboard" aria-label="BhoomiSense" className="rail-brand"><Brand compact={collapsed}/></a>
            <nav aria-label={t.primaryNavigation}>
                <p>{hi?'मेरा खेत':'Workspace'}</p>
                {[primary[0], personal[0], primary[1], ...personal.slice(1), ...primary.slice(2)].map(entry=>item(entry))}
                <p>{hi?'योजना':'Planning tools'}</p>
                {planning.map(entry=>item(entry))}
                <div className="rail-extra">
                    {currentPage !== 'admin' && item(chat)}
                    {user.is_admin && item(admin)}
                </div>
            </nav>
            {account}
        </aside>
        <header className="app-bar">
            <button type="button" className="icon-button rail-toggle" aria-label={toggle} title={toggle}
                onClick={() => setCollapsed(!collapsed)}>{collapsed ? <LuPanelLeftOpen/> : <LuPanelLeftClose/>}</button>
            <a href="#dashboard" className="bar-logo"><Brand /></a>
            <span className="bar-crumb"><LuChevronRight />{pageName}</span>
            <div className="bar-actions">
                {user.city && <span className="bar-location"><LuMapPin size={17}/><span>{user.city}</span></span>}
                <Preferences {...prefs}/>
                <button type="button" className="icon-button relative" aria-label={t.notifications + (unread ? ' · '+t.unread+' '+unread : '')} title={t.notifications}
                    aria-current={currentPage==='notifications'?'page':undefined}
                    onClick={()=>setPage('notifications')}><LuBell />{unread>0 && <span className="absolute -right-1 -top-1 rounded-full px-1.5 text-xs font-bold bg-[var(--danger)] text-[var(--surface)]">{unread>99?'99+':unread}</span>}</button>
            </div>
        </header>
        <nav className="bottom-nav" aria-label={t.primaryNavigation}>
            {mobile.map(entry=>item(entry,true))}
            <button type="button" className="nav-entry" aria-haspopup="dialog" onClick={()=>setMore(true)}
                aria-current={mobile.some(([id])=>id===currentPage)?undefined:'page'}><LuEllipsis /><span>{label}</span></button>
        </nav>
        {more && <MoreMenu label={label} closeLabel={hi?'बंद करें':'Close'} close={()=>setMore(false)}>
            <div className="more-grid">
                {[...personal,...primary.slice(3),...planning,...(user.is_admin?[admin]:[])].map(entry=>item(entry))}
            </div>
            {account}
        </MoreMenu>}
    </>;
}
