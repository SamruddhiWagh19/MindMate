import { useEffect, useMemo, useState } from 'react'

const pad = value => String(value).padStart(2, '0')
const dateKey = date =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

const makeTimer = (mode = 'pomodoro', duration = 25) => ({
  mode,
  duration,
  accumulatedMs: 0,
  startedAt: null,
  status: 'idle',
  subject: 'Study session',
})

const formatTime = milliseconds => {
  const seconds = Math.floor(milliseconds / 1000)
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`
}

export default function Productivity({ userId, initialView = 'planner' }) {
  const storageKey = `mindmate-productivity-${userId || 'guest'}`
  const timerKey = `mindmate-focus-timer-${userId || 'guest'}`
  const sessionsKey = `mindmate-focus-sessions-${userId || 'guest'}`

  const [view, setView] = useState(initialView)
  const [todayKey, setTodayKey] = useState(() => dateKey(new Date()))
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  )
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()))

  const [events, setEvents] = useState([])
  const [tasks, setTasks] = useState([])
  const [storageLoaded, setStorageLoaded] = useState(false)

  const [eventTitle, setEventTitle] = useState('')
  const [eventTime, setEventTime] = useState('09:00')
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDue, setTaskDue] = useState(() => dateKey(new Date()))
  const [taskPriority, setTaskPriority] = useState('Medium')

  const [timer, setTimer] = useState(() => makeTimer())
  const [sessions, setSessions] = useState([])
  const [timerLoaded, setTimerLoaded] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [focusSubject, setFocusSubject] = useState('Study session')

  useEffect(() => {
    setView(initialView)
  }, [initialView])

  // Keep the calendar date current.
  useEffect(() => {
    const refreshDate = () => setTodayKey(dateKey(new Date()))
    const interval = window.setInterval(refreshDate, 60000)

    document.addEventListener('visibilitychange', refreshDate)
    window.addEventListener('focus', refreshDate)

    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshDate)
      window.removeEventListener('focus', refreshDate)
    }
  }, [])

  useEffect(() => {
    setSelectedDate(todayKey)
    setTaskDue(todayKey)
    setMonth(
      new Date(
        Number(todayKey.slice(0, 4)),
        Number(todayKey.slice(5, 7)) - 1,
        1
      )
    )
  }, [todayKey])

  // Load planner data.
  useEffect(() => {
    setStorageLoaded(false)

    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
      setEvents(Array.isArray(saved.events) ? saved.events : [])
      setTasks(Array.isArray(saved.tasks) ? saved.tasks : [])
    } catch {
      setEvents([])
      setTasks([])
    }

    setStorageLoaded(true)
  }, [storageKey])

  // Save planner data.
  useEffect(() => {
    if (!storageLoaded) return

    localStorage.setItem(storageKey, JSON.stringify({ events, tasks }))

    window.dispatchEvent(
      new CustomEvent('mindmate-tasks-updated', {
        detail: { userId: userId || 'guest', tasks },
      })
    )
  }, [storageKey, events, tasks, storageLoaded, userId])

  useEffect(() => {
    function handleTaskUpdate(event) {
      if (event.detail?.userId !== (userId || 'guest')) return
      if (Array.isArray(event.detail.tasks)) setTasks(event.detail.tasks)
    }

    window.addEventListener('mindmate-tasks-updated', handleTaskUpdate)
    return () =>
      window.removeEventListener('mindmate-tasks-updated', handleTaskUpdate)
  }, [userId])

  // Load timer and saved session history.
  useEffect(() => {
    setTimerLoaded(false)

    try {
      const savedTimer = JSON.parse(localStorage.getItem(timerKey) || 'null')
      const savedSessions = JSON.parse(
        localStorage.getItem(sessionsKey) || '[]'
      )

      setTimer(savedTimer || makeTimer())
      setSessions(Array.isArray(savedSessions) ? savedSessions : [])
    } catch {
      setTimer(makeTimer())
      setSessions([])
    }

    setNow(Date.now())
    setTimerLoaded(true)
  }, [timerKey, sessionsKey])

  // Persist timer state, including its start timestamp.
  useEffect(() => {
    if (!timerLoaded) return
    localStorage.setItem(timerKey, JSON.stringify(timer))
  }, [timer, timerKey, timerLoaded])

  // Refresh the display. Actual time is calculated from timestamps,
  // so browser background-tab throttling won't lose elapsed time.
  useEffect(() => {
    if (!timer.startedAt) return

    const interval = window.setInterval(() => {
      setNow(Date.now())
    }, 250)

    return () => window.clearInterval(interval)
  }, [timer.startedAt])

  const elapsedMs =
    timer.accumulatedMs +
    (timer.startedAt ? Math.max(0, now - timer.startedAt) : 0)

  const isCountdown = timer.mode !== 'stopwatch'
  const totalMs = timer.duration * 60 * 1000
  const remainingMs = isCountdown
    ? Math.max(0, totalMs - elapsedMs)
    : elapsedMs

  const running = Boolean(timer.startedAt)

  // A countdown reaching zero becomes stopped and can be saved.
  useEffect(() => {
    if (!running || !isCountdown || remainingMs > 0) return

    setTimer(current => ({
      ...current,
      accumulatedMs: current.duration * 60 * 1000,
      startedAt: null,
      status: 'stopped',
    }))
  }, [running, isCountdown, remainingMs])

  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const mondayOffset = (first.getDay() + 6) % 7
    const start = new Date(first)
    start.setDate(first.getDate() - mondayOffset)

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start)
      date.setDate(start.getDate() + index)
      return date
    })
  }, [month])

  const selectedEvents = events
    .filter(event => event.date === selectedDate)
    .sort((a, b) => a.time.localeCompare(b.time))

  const selectedTasks = tasks
    .filter(task => task.due === selectedDate)
    .sort((a, b) => (a.done === b.done ? 0 : a.done ? 1 : -1))

  const completedTasks = tasks.filter(task => task.done).length

  function addEvent(event) {
    event.preventDefault()
    if (!eventTitle.trim()) return

    setEvents(items => [
      ...items,
      {
        id: crypto.randomUUID(),
        title: eventTitle.trim(),
        date: selectedDate,
        time: eventTime,
      },
    ])

    setEventTitle('')
  }

  function addTask(event) {
    event.preventDefault()
    if (!taskTitle.trim()) return

    setTasks(items => [
      ...items,
      {
        id: crypto.randomUUID(),
        title: taskTitle.trim(),
        due: taskDue,
        priority: taskPriority,
        done: false,
      },
    ])

    setTaskTitle('')
  }

  function chooseTimerMode(mode) {
    if (
      elapsedMs > 0 &&
      !window.confirm('Discard the current timer session and switch modes?')
    ) {
      return
    }

    const nextDuration = mode === 'pomodoro' ? 25 : timer.duration
    setTimer(makeTimer(mode, nextDuration))
  }

  function changeDuration(value) {
    const nextDuration = Math.max(1, Math.min(180, Number(value) || 1))

    setTimer(current => ({
      ...current,
      duration: nextDuration,
      accumulatedMs: 0,
      startedAt: null,
      status: 'idle',
    }))
  }

  function startTimer() {
    if (running) return

    setTimer(current => ({
      ...current,
      subject: focusSubject.trim() || 'Study session',
      startedAt: Date.now(),
      status: 'running',
    }))

    setNow(Date.now())
  }

  function pauseTimer() {
    if (!running) return

    const frozenElapsed =
      timer.accumulatedMs + Math.max(0, Date.now() - timer.startedAt)

    setTimer(current => ({
      ...current,
      accumulatedMs: frozenElapsed,
      startedAt: null,
      status: 'paused',
    }))
  }

  function stopTimer() {
    if (running) {
      const frozenElapsed =
        timer.accumulatedMs + Math.max(0, Date.now() - timer.startedAt)

      setTimer(current => ({
        ...current,
        accumulatedMs: frozenElapsed,
        startedAt: null,
        status: 'stopped',
      }))
    } else {
      setTimer(current => ({ ...current, status: 'stopped' }))
    }

    setNow(Date.now())
  }

  function resetTimer() {
    if (
      elapsedMs > 0 &&
      !window.confirm('Reset this timer? The unsaved session will be discarded.')
    ) {
      return
    }

    setTimer(makeTimer(timer.mode, timer.duration))
  }

  function saveSession() {
    if (running) {
      window.alert('Stop the timer before saving your session.')
      return
    }

    const durationSeconds = Math.floor(elapsedMs / 1000)

    if (durationSeconds < 1) {
      window.alert('There is no time recorded to save yet.')
      return
    }

    const session = {
      id: crypto.randomUUID(),
      subject: timer.subject || focusSubject.trim() || 'Study session',
      mode: timer.mode,
      durationSeconds,
      date: dateKey(new Date()),
      completedAt: new Date().toISOString(),
    }

    setSessions(current => {
      const updated = [session, ...current]
      localStorage.setItem(sessionsKey, JSON.stringify(updated))
      return updated
    })

    setTimer(makeTimer(timer.mode, timer.duration))
  }

  const clockText = formatTime(remainingMs)

  return (
    <section className="mmprod">
      <style>{`
        .mmprod{color:var(--text-primary,#eef7fb);display:grid;gap:22px}
        .mmprod *{box-sizing:border-box}
        .mmprod-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap}
        .mmprod-head h1{font-size:clamp(26px,3vw,36px);margin:5px 0 8px}
        .mmprod-head p{color:var(--text-muted,#91a3ad);margin:0}
        .mmprod-tabs{display:flex;gap:8px;flex-wrap:wrap}
        .mmprod button,.mmprod input,.mmprod select{font:inherit}
        .mmprod button{cursor:pointer}
        .mmprod-tab,.mmprod-btn,.mmprod-iconbtn{border:1px solid rgba(155,220,245,.16);background:rgba(255,255,255,.035);color:inherit;border-radius:12px;padding:10px 14px}
        .mmprod-tab.active,.mmprod-btn.primary{background:linear-gradient(135deg,#bfefff,#70c9ec);color:#071219;border-color:transparent;font-weight:700}
        .mmprod-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(300px,.9fr);gap:20px;align-items:start}
        .mmprod-card{background:rgba(255,255,255,.035);border:1px solid rgba(160,220,245,.12);border-radius:18px;padding:24px;min-width:0}
        .mmprod-card h3{margin:0 0 5px;font-size:17px}
        .mmprod-muted{color:var(--text-muted,#91a3ad);font-size:13px}
        .mmprod-monthbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:18px 0}
        .mmprod-monthbar strong{font-size:18px}
        .mmprod-weekdays,.mmprod-calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
        .mmprod-weekdays span{text-align:center;color:var(--text-muted,#91a3ad);font-size:11px;padding:7px 0}
        .mmprod-day{min-height:76px;border:1px solid rgba(160,220,245,.09);background:rgba(0,0,0,.12);border-radius:11px;color:inherit;text-align:left;padding:8px;display:flex;flex-direction:column;gap:7px}
        .mmprod-day.outside{opacity:.35}.mmprod-day.today{border-color:#8bdcf8}.mmprod-day.selected{background:rgba(112,201,236,.15);border-color:#8bdcf8}
        .mmprod-daynum{font-size:13px}.mmprod-dots{display:flex;gap:4px;flex-wrap:wrap}.mmprod-dot{width:6px;height:6px;border-radius:50%;background:#8bdcf8}
        .mmprod-list{display:grid;gap:9px;margin-top:15px}
        .mmprod-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:13px 14px;border:1px solid rgba(160,220,245,.1);border-radius:12px;background:rgba(0,0,0,.12);min-width:0}
        .mmprod-row > div{min-width:0;flex:1}
        .mmprod-row > span,.mmprod-row > strong{flex:0 0 auto;text-align:right}
        .mmprod-row strong{max-width:58%;overflow-wrap:anywhere;line-height:1.4}
        .mmprod-row small{display:block;color:var(--text-muted,#91a3ad);margin-top:5px;line-height:1.45}
        .mmprod-form{display:grid;gap:10px;margin:18px 0 20px}
        .mmprod-form label{display:grid;gap:9px;line-height:1.45}
        .mmprod-form input,.mmprod-form select{width:100%;min-width:0;background:rgba(0,0,0,.2);border:1px solid rgba(160,220,245,.17);border-radius:10px;padding:13px 14px;color:inherit;outline:none;min-height:48px}
        .mmprod-form input:focus,.mmprod-form select:focus{border-color:#8bdcf8}
        .mmprod-formline{display:grid;grid-template-columns:1fr auto;gap:8px}
        .mmprod-empty{color:var(--text-muted,#91a3ad);font-size:13px;padding:15px 0}
        .mmprod-check{display:flex;align-items:center;gap:9px;min-width:0}.mmprod-check input{accent-color:#8bdcf8}
        .mmprod-done{text-decoration:line-through;opacity:.55}
        .mmprod-timer{text-align:center;padding:34px 26px}
        .mmprod-timer .mmprod-tabs{justify-content:center;gap:10px;margin-bottom:8px}
        .mmprod-tab{padding:12px 16px;min-height:46px}
        .mmprod-clock{font-size:clamp(58px,8vw,88px);font-weight:750;letter-spacing:-3px;font-variant-numeric:tabular-nums;line-height:1.05;margin:24px 0 12px}
        .mmprod-timer > .mmprod-muted{line-height:1.6;margin:0 auto;max-width:34rem}
        .mmprod-timer-actions{display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;margin-top:26px}
        .mmprod-timer-actions .mmprod-btn{min-height:46px;padding:12px 20px;min-width:88px}
        .mmprod-timer > p:last-child{margin:22px auto 0!important;line-height:1.55;max-width:34rem}
        .mmprod-card > h3 + .mmprod-muted{line-height:1.65;margin:8px 0 18px}
        .mmprod-card > h3{margin-bottom:8px}
        .mmprod-list{display:grid;gap:11px;margin-top:16px}
        .mmprod-priority{font-size:11px;border-radius:20px;padding:4px 8px;background:rgba(139,220,248,.12);color:#bfefff}
        .mmprod-delete{border:0;background:transparent;color:#ff9b9b;font-size:18px;padding:3px 7px}
        @media(max-width:850px){.mmprod-grid{grid-template-columns:minmax(0,1fr)}.mmprod-day{min-height:58px;padding:6px}.mmprod-card{padding:20px}}
        @media(max-width:520px){.mmprod-timer{padding:26px 16px}.mmprod-timer .mmprod-tabs{gap:7px}.mmprod-tab{padding:10px 11px;font-size:13px}.mmprod-clock{font-size:clamp(52px,15vw,72px)}.mmprod-timer-actions{gap:9px}.mmprod-timer-actions .mmprod-btn{flex:1 1 42%;min-width:0}.mmprod-row{align-items:flex-start;padding:11px}.mmprod-row strong{max-width:55%}}
        @media(max-width:480px){.mmprod-day{min-height:48px}.mmprod-daynum{font-size:11px}.mmprod-weekdays span{font-size:10px}.mmprod-dots{gap:2px}.mmprod-dot{width:5px;height:5px}.mmprod-formline{grid-template-columns:1fr}.mmprod-monthbar strong{font-size:15px}}
      `}</style>

      <div className="mmprod-head">
        <div>
          <p className="eyebrow">PLAN · FOCUS · MAKE PROGRESS</p>
          <h1>{initialView === 'focus' ? 'Focus Centre' : 'My Planner'}</h1>
          <p>
            {initialView === 'focus'
              ? 'Give one thing your full attention.'
              : 'Your tasks, schedule and study calendar in one place.'}
          </p>
        </div>

        <div className="mmprod-tabs">
          {initialView !== 'focus' && (
            <>
              <button className={`mmprod-tab ${view === 'planner' ? 'active' : ''}`} onClick={() => setView('planner')}>Planner</button>
              <button className={`mmprod-tab ${view === 'calendar' ? 'active' : ''}`} onClick={() => setView('calendar')}>Calendar</button>
              <button className={`mmprod-tab ${view === 'tasks' ? 'active' : ''}`} onClick={() => setView('tasks')}>Tasks</button>
            </>
          )}
          <button className={`mmprod-tab ${view === 'focus' ? 'active' : ''}`} onClick={() => setView('focus')}>Focus Centre</button>
        </div>
      </div>

      {(view === 'planner' || view === 'calendar') && (
        <div className="mmprod-grid">
          <div className="mmprod-card">
            <div className="mmprod-monthbar">
              <button className="mmprod-iconbtn" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>←</button>
              <strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
              <button className="mmprod-iconbtn" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>→</button>
              <button className="mmprod-btn" onClick={() => { setMonth(new Date()); setSelectedDate(todayKey) }}>Today</button>
            </div>

            <div className="mmprod-weekdays">
              {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => <span key={day}>{day}</span>)}
            </div>

            <div className="mmprod-calendar">
              {calendarDays.map(date => {
                const key = dateKey(date)
                const hasEvents = events.some(event => event.date === key)
                const hasTasks = tasks.some(task => task.due === key)

                return (
                  <button
                    key={key}
                    className={`mmprod-day ${date.getMonth() !== month.getMonth() ? 'outside' : ''} ${key === todayKey ? 'today' : ''} ${key === selectedDate ? 'selected' : ''}`}
                    onClick={() => setSelectedDate(key)}
                  >
                    <span className="mmprod-daynum">{date.getDate()}</span>
                    <span className="mmprod-dots">
                      {hasEvents && <i className="mmprod-dot" title="Event" />}
                      {hasTasks && <i className="mmprod-dot" title="Task" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mmprod-card">
            <h3>{new Date(`${selectedDate}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
            <p className="mmprod-muted">Your schedule for this day</p>

            <div className="mmprod-list">
              {selectedEvents.map(event => (
                <div className="mmprod-row" key={event.id}>
                  <div><strong>{event.title}</strong><small>{event.time}</small></div>
                  <button className="mmprod-delete" onClick={() => setEvents(items => items.filter(item => item.id !== event.id))}>×</button>
                </div>
              ))}

              {selectedTasks.map(task => (
                <div className="mmprod-row" key={task.id}>
                  <label className="mmprod-check">
                    <input type="checkbox" checked={task.done} onChange={() => setTasks(items => items.map(item => item.id === task.id ? { ...item, done: !item.done } : item))} />
                    <span className={task.done ? 'mmprod-done' : ''}>{task.title}</span>
                  </label>
                  <span className="mmprod-priority">{task.priority}</span>
                </div>
              ))}

              {!selectedEvents.length && !selectedTasks.length && (
                <div className="mmprod-empty">Nothing scheduled yet. Add an event or task below.</div>
              )}
            </div>

            <form className="mmprod-form" onSubmit={addEvent}>
              <strong>Add an event</strong>
              <input value={eventTitle} onChange={event => setEventTitle(event.target.value)} placeholder="e.g. Java revision" required />
              <div className="mmprod-formline">
                <input type="time" value={eventTime} onChange={event => setEventTime(event.target.value)} />
                <button className="mmprod-btn primary" type="submit">Add event</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {(view === 'planner' || view === 'tasks') && (
        <div className="mmprod-card">
          <div className="mmprod-head">
            <div>
              <h3>Task planner</h3>
              <p className="mmprod-muted">All saved tasks · {completedTasks} of {tasks.length} completed</p>
            </div>
            <span className="mmprod-priority">{tasks.length ? Math.round(completedTasks / tasks.length * 100) : 0}% complete</span>
          </div>

          <form className="mmprod-form" onSubmit={addTask}>
            <input value={taskTitle} onChange={event => setTaskTitle(event.target.value)} placeholder="What do you need to get done?" required />
            <div className="mmprod-formline">
              <input type="date" value={taskDue} onChange={event => setTaskDue(event.target.value)} />
              <select value={taskPriority} onChange={event => setTaskPriority(event.target.value)}>
                <option>Low</option><option>Medium</option><option>High</option>
              </select>
              <button className="mmprod-btn primary" type="submit">Add task</button>
            </div>
          </form>

          <div className="mmprod-list">
            {tasks.length ? tasks.slice().sort((a,b) => a.due.localeCompare(b.due)).map(task => (
              <div className="mmprod-row" key={task.id}>
                <label className="mmprod-check">
                  <input type="checkbox" checked={task.done} onChange={() => setTasks(items => items.map(item => item.id === task.id ? { ...item, done: !item.done } : item))} />
                  <span className={task.done ? 'mmprod-done' : ''}>{task.title}<small>{task.due}</small></span>
                </label>
                <div>
                  <span className="mmprod-priority">{task.priority}</span>
                  <button className="mmprod-delete" onClick={() => setTasks(items => items.filter(item => item.id !== task.id))}>×</button>
                </div>
              </div>
            )) : <div className="mmprod-empty">Your task list is clear. Add your first task above.</div>}
          </div>
        </div>
      )}

      {view === 'focus' && (
        <div className="mmprod-grid">
          <div className="mmprod-card mmprod-timer">
            <div className="mmprod-tabs" style={{ justifyContent: 'center' }}>
              <button className={`mmprod-tab ${timer.mode === 'pomodoro' ? 'active' : ''}`} onClick={() => chooseTimerMode('pomodoro')}>Pomodoro</button>
              <button className={`mmprod-tab ${timer.mode === 'countdown' ? 'active' : ''}`} onClick={() => chooseTimerMode('countdown')}>Countdown</button>
              <button className={`mmprod-tab ${timer.mode === 'stopwatch' ? 'active' : ''}`} onClick={() => chooseTimerMode('stopwatch')}>Stopwatch</button>
            </div>

            <div className="mmprod-clock">{clockText}</div>

            <p className="mmprod-muted">
              {timer.mode === 'stopwatch'
                ? 'Track how long you focus.'
                : timer.mode === 'pomodoro'
                  ? '25 minutes of focus, followed by a break.'
                  : 'Set a custom focus countdown.'}
            </p>

            {timer.mode === 'countdown' && (
              <div style={{ maxWidth: 180, margin: '14px auto' }}>
                <label className="mmprod-muted">
                  Minutes
                  <input
                    style={{ width: '100%', marginTop: 6 }}
                    type="number"
                    min="1"
                    max="180"
                    value={timer.duration}
                    disabled={running}
                    onChange={event => changeDuration(event.target.value)}
                  />
                </label>
              </div>
            )}

            <div className="mmprod-timer-actions">
              {running ? (
                <>
                  <button className="mmprod-btn primary" onClick={pauseTimer}>Pause</button>
                  <button className="mmprod-btn" onClick={stopTimer}>Stop</button>
                </>
              ) : (
                <button className="mmprod-btn primary" onClick={startTimer}>
                  {timer.status === 'paused' ? 'Resume' : 'Start'}
                </button>
              )}

              {!running && elapsedMs > 0 && (
                <button className="mmprod-btn primary" onClick={saveSession}>Save Session</button>
              )}

              <button className="mmprod-btn" onClick={resetTimer}>Reset</button>
            </div>

            <p className="mmprod-muted" style={{ marginTop: 16 }}>
              {running ? 'Timer running — you can move to another page.' :
                timer.status === 'paused' ? 'Timer paused.' :
                  timer.status === 'stopped' ? 'Session stopped. Save it to add it to your history.' :
                    'Your timer state is saved automatically.'}
            </p>
          </div>

          <div className="mmprod-card">
            <h3>Focus session</h3>
            <p className="mmprod-muted">Give this session a name and keep your attention on one thing.</p>

            <form className="mmprod-form" onSubmit={event => event.preventDefault()}>
              <label className="mmprod-muted">
                Session name
                <input
                  value={focusSubject}
                  onChange={event => setFocusSubject(event.target.value)}
                  placeholder="What are you working on?"
                  disabled={running}
                />
              </label>
            </form>

            <div className="mmprod-list">
              <div className="mmprod-row">
                <span>Saved focus sessions</span>
                <strong>{sessions.length}</strong>
              </div>
              <div className="mmprod-row">
                <span>Current session</span>
                <strong>{focusSubject || 'Study session'}</strong>
              </div>
              <div className="mmprod-row">
                <span>Total focus time</span>
                <strong>
                  {Math.floor(sessions.reduce((sum, item) => sum + item.durationSeconds, 0) / 60)} min
                </strong>
              </div>
            </div>

            <h3 style={{ marginTop: 24 }}>Recent sessions</h3>
            <div className="mmprod-list">
              {sessions.slice(0, 5).map(session => (
                <div className="mmprod-row" key={session.id}>
                  <div>
                    <strong>{session.subject}</strong>
                    <small>{new Date(session.completedAt).toLocaleString()}</small>
                  </div>
                  <span className="mmprod-priority">
                    {Math.floor(session.durationSeconds / 60)} min
                  </span>
                </div>
              ))}

              {!sessions.length && (
                <p className="mmprod-empty">Your saved focus sessions will appear here.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}