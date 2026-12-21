import { LuBell, LuBellRing, LuCheckCheck } from 'react-icons/lu';
import { PageHeading } from './Interface';
import './FieldTools.css';

function NotificationPage({ notifications = [], onMarkAsRead, onMarkAllAsRead, t, language }) {
    const unreadCount = notifications.filter((item) => !item.read).length;
    return (
        <>
            <PageHeading title={t.notifications} />
            <section className="panel" aria-labelledby="notification-heading">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
                    <h2 id="notification-heading" className="section-title flex flex-wrap items-center gap-3">
                        {t.recentNotifications}
                        <span className="notice-count" role="status">{unreadCount} {t.unread.replace(/:$/, '').toLowerCase()}</span>
                    </h2>
                    {unreadCount > 0 && (
                        <button type="button" onClick={onMarkAllAsRead} className="outline-button">
                            <LuCheckCheck aria-hidden="true" />{t.markAllAsRead}
                        </button>
                    )}
                </div>
                {notifications.length === 0 ? (
                    <div className="notice-empty">
                        <span aria-hidden="true"><LuBell /></span>
                        <p className="font-semibold">{t.emptyNotifications || (language === 'hi' ? 'अभी कोई सूचना नहीं है।' : 'No notifications yet.')}</p>
                    </div>
                ) : (
                    <ul>
                        {notifications.map((notification) => (
                            <li key={notification.id} className="notice-item">
                                <span className="notice-indicator" aria-hidden="true">
                                    {notification.read ? <LuBell /> : <LuBellRing />}
                                </span>
                                <div className="min-w-0">
                                    <h3 className="font-semibold">{notification.title}</h3>
                                    <p className="mt-1 text-sm">{notification.message}</p>
                                    {notification.timestamp && <p className="mt-1 tool-caption">{notification.timestamp}</p>}
                                </div>
                                {!notification.read && (
                                    <button type="button" onClick={() => onMarkAsRead?.(notification.id)} className="outline-button">
                                        {t.markRead}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </>
    );
}

export default NotificationPage;
