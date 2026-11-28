function NotificationPage({ notifications = [], onMarkAsRead, onMarkAllAsRead, t }) {
    const unreadCount = notifications.filter((item) => !item.read).length;

    return (
        <div className="space-y-5">
            <header>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{t.notifications}</h1>
            </header>
            <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7" aria-labelledby="notification-heading">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
                    <h2 id="notification-heading" className="text-lg font-semibold text-slate-900">
                        {t.recentNotifications} <span className="ml-2 text-sm font-medium text-slate-600">({unreadCount} {t.unread.replace(/:$/, '').toLowerCase()})</span>
                    </h2>
                    {unreadCount > 0 && (
                        <button type="button" onClick={onMarkAllAsRead} className="rounded-xl border border-stone-300 px-3.5 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">
                            {t.markAllAsRead}
                        </button>
                    )}
                </div>
                {notifications.length === 0 ? (
                    <p className="py-8 text-sm text-slate-600">{t.emptyNotifications || 'No notifications yet.'}</p>
                ) : (
                    <ul className="divide-y divide-stone-100">
                        {notifications.map((notification) => (
                            <li key={notification.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                                <div>
                                    <h3 className="font-semibold text-slate-900">{notification.title}</h3>
                                    <p className="mt-1 text-sm text-slate-700">{notification.message}</p>
                                    {notification.timestamp && <p className="mt-1 text-xs text-slate-600">{notification.timestamp}</p>}
                                </div>
                                {!notification.read && (
                                    <button type="button" onClick={() => onMarkAsRead?.(notification.id)} className="text-sm font-medium text-emerald-900 underline underline-offset-4">
                                        {t.markRead}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}

export default NotificationPage;
