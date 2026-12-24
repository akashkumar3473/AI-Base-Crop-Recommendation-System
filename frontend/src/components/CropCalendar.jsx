import { useState } from 'react';
import { LuChevronLeft, LuChevronRight, LuPlus } from 'react-icons/lu';
import { formatDate, monthGrid, taskNames } from './calendarTools';

export function TaskRow({ task, hi, today, toggle, pending, locked, subtitle }) {
    const overdue = task.day < today && !task.done && !locked;
    return <label className={'season-task' + (task.done?' completed':'')}>
        <input type="checkbox" checked={Boolean(task.done)} disabled={locked || pending} onChange={() => toggle(task)}/>
        <span>{task.title || taskNames[task.kind]?.[Number(hi)] || task.kind}
            <small>{subtitle && subtitle + ' · '}{formatDate(task.day, hi)}
                {overdue && <b>{hi?'देरी':'Overdue'}</b>}
                {task.done && <b>{hi?'पूरा':'Done'}{task.done !== task.day && ' · ' + formatDate(task.done,hi)}</b>}
            </small>
        </span>
    </label>;
}

export default function CropCalendar({ cycle, today, hi, pending, save, locked }) {
    const [selected, select] = useState(() => {
        if (cycle.tasks.some(t => t.day === today)) return today;
        return cycle.tasks.find(t => t.day > today)?.day || cycle.tasks.at(-1)?.day || today;
    });
    const [adding, add] = useState(false);
    const {start, previous, next, dates, blanks} = monthGrid(selected);
    const byDay = new Map();
    for (const task of cycle.tasks) {
        if (!byDay.has(task.day)) byDay.set(task.day, []);
        byDay.get(task.day).push(task);
    }
    const tasks = byDay.get(selected) || [];
    const move = day => { select(day); add(false); };
    const saveTask = async event => {
        event.preventDefault();
        const title = new FormData(event.currentTarget).get('title').trim();
        if (await save('/tasks', {day:selected,title})) add(false);
    };
    const jump = day => move(byDay.has(day) ? day : cycle.tasks.find(t => t.day.slice(0,7) === day.slice(0,7))?.day || day);
    return <section className="panel season-month">
        <div>
            <div className="season-line">
                <h2 className="section-title" aria-live="polite">{formatDate(start,hi,true)}</h2>
                <div className="season-line">
                    <button className="icon-button" aria-label={hi?'पिछला महीना':'Previous month'} disabled={pending || start <= '1900-01-01'} onClick={() => jump(previous)}><LuChevronLeft/></button>
                    <button className="icon-button" aria-label={hi?'अगला महीना':'Next month'} disabled={pending || next > '9900-12-31'} onClick={() => jump(next)}><LuChevronRight/></button>
                </div>
            </div>
            <div className="season-grid">
                {(hi ? ['र','सो','मं','बु','गु','शु','श'] : ['Su','Mo','Tu','We','Th','Fr','Sa']).map(d => <small key={d}>{d}</small>)}
                {dates.map((day,i) => {
                    const entries = byDay.get(day) || [];
                    const done = entries.length && entries.every(t => t.done);
                    return <button key={day} style={i === 0 ? {gridColumnStart: blanks + 1} : undefined}
                        disabled={pending} aria-pressed={day===selected} aria-current={day === today?'date':undefined}
                        aria-label={formatDate(day,hi) + ' · ' + entries.length + (hi?' कार्य':' tasks')}
                        onClick={() => move(day)}>
                        {i+1}{entries.length > 0 && <i className={done?'all-done':''}/>}
                    </button>;
                })}
            </div>
            <div className="season-line season-chips">
                <button disabled={pending} onClick={() => move(today)}>{hi?'आज':'Today'}</button>
                <button disabled={pending} onClick={() => move(cycle.sown)}>{hi?'बुवाई':'Sowing'}</button>
                <button disabled={pending} onClick={() => move(cycle.target)}>{hi?'कटाई':'Harvest'}</button>
                <small>{hi?'• कार्य वाला दिन':'• Task day'}</small>
            </div>
        </div>
        <div className="season-agenda">
            <p className="eyebrow">{hi?'दिन की योजना':'Day plan'}</p>
            <h3 className="section-title" aria-live="polite">{formatDate(selected,hi)}</h3>
            {tasks.length ? tasks.map(task => <TaskRow key={task.id} {...{hi,today,task,pending,locked}}
                toggle={t => save('/tasks/' + t.id, {done:!t.done},'PATCH')}/>)
                : <p>{hi?'कोई कार्य तय नहीं है।':'No tasks scheduled.'}</p>}
            {!locked && selected >= today && (adding ?
                <form onSubmit={saveTask}>
                    <label>{hi?'कार्य का नाम':'Task name'}<input required name="title" maxLength={160} pattern=".*\S.*"/></label>
                    <div className="season-line">
                        <button className="primary-button" disabled={pending}>{hi?'सहेजें':'Save task'}</button>
                        <button type="button" disabled={pending} onClick={() => add(false)}>{hi?'रद्द करें':'Cancel'}</button>
                    </div>
                </form> :
                <button className="outline-button" disabled={pending} onClick={() => add(true)}><LuPlus/>{hi?'कार्य जोड़ें':'Add task'}</button>)}
        </div>
    </section>;
}
