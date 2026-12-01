import { useEffect, useMemo, useRef, useState } from 'react'
import './Notes.css'

export default function Notes({ subjects = [], onSaveNotes, onOpenStudySet }) {
  const notes = useMemo(() => subjects.flatMap(subject =>
    (subject.chapters || []).flatMap(chapter =>
      (chapter.sets || []).map(set => ({
        id: set.id,
        name: set.name,
        content: set.notes || '',
        subjectName: subject.name,
        chapterName: chapter.name,
        subjectId: subject.id,
        chapterId: chapter.id,
      }))
    )
  ), [subjects])

  const [selectedId, setSelectedId] = useState(null)
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [saveState, setSaveState] = useState('Saved')
  const [error, setError] = useState('')
  const saveTimer = useRef(null)
  const saveVersion = useRef(0)

  const selected = notes.find(note => String(note.id) === String(selectedId))

  useEffect(() => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    setDraft(selected?.content || '')
    setSaveState('Saved')
    setError('')
  }, [selectedId]) // A newly selected note starts from its latest saved value.

  useEffect(() => {
    if (!selected || draft === selected.content) return undefined

    const version = ++saveVersion.current
    setSaveState('Saving…')
    setError('')

    saveTimer.current = window.setTimeout(async () => {
      try {
        await onSaveNotes(selected.id, draft)
        if (saveVersion.current === version) setSaveState('Saved')
      } catch (err) {
        console.error('Notes autosave failed:', err)
        if (saveVersion.current === version) {
          setSaveState('Not saved')
          setError('Your changes could not be saved. Check your connection and try again.')
        }
      }
    }, 700)

    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
    }
  }, [draft, selectedId, onSaveNotes])

  const filtered = notes.filter(note => {
    const matchesSearch = `${note.name} ${note.subjectName} ${note.chapterName} ${note.content}`
      .toLocaleLowerCase()
      .includes(search.toLocaleLowerCase().trim())
    const hasContent = Boolean(note.content.trim())
    const matchesFilter = filter === 'all' || (filter === 'written' ? hasContent : !hasContent)
    return matchesSearch && matchesFilter
  })

  const wordCount = draft.trim() ? draft.trim().split(/\s+/).length : 0
  const characterCount = draft.length

  async function clearNotes() {
    if (!selected || !window.confirm('Clear all notes in this study set?')) return
    setDraft('')
    try {
      await onSaveNotes(selected.id, '')
      setSaveState('Saved')
      setError('')
    } catch (err) {
      console.error(err)
      setSaveState('Not saved')
      setError('Your notes could not be cleared. Please try again.')
    }
  }

  return (
    <section className="notes-page">
      <div className="notes-page-heading">
        <div>
          <p className="eyebrow">YOUR PERSONAL KNOWLEDGE SPACE</p>
          <h1>My Notes</h1>
          <p className="welcome-subtitle">All your study-set notes, together in one place.</p>
        </div>
        <div className="notes-total-card">
          <strong>{notes.length}</strong>
          <span>Study set notes</span>
        </div>
      </div>

      <div className="notes-workspace">
        <aside className="notes-list-panel">
          <input
            className="notes-search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search notes, subjects or chapters…"
            aria-label="Search notes"
          />

          <div className="notes-filter-row" role="group" aria-label="Filter notes">
            {[
              { id: 'all', label: 'All' },
              { id: 'written', label: 'With notes' },
              { id: 'empty', label: 'Empty' },
            ].map(item => (
              <button
                key={item.id}
                type="button"
                className={filter === item.id ? 'active' : ''}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="notes-list-heading">
            YOUR STUDY SETS <span>{filtered.length}</span>
          </div>

          {filtered.length ? filtered.map(note => (
            <button
              key={note.id}
              type="button"
              className={`notes-list-item ${String(selectedId) === String(note.id) ? 'active' : ''}`}
              onClick={() => setSelectedId(note.id)}
            >
              <strong>{note.name}</strong>
              <span>{note.subjectName} / {note.chapterName}</span>
              <small>
                {note.content.trim()
                  ? `${note.content.trim().split(/\s+/).length} words`
                  : 'No notes yet'}
              </small>
            </button>
          )) : (
            <div className="notes-list-empty">
              {notes.length
                ? 'No notes match your search or filter.'
                : 'Create a study set in My Library first. Its notes will appear here.'}
            </div>
          )}
        </aside>

        <div className="notes-editor-panel">
          {selected ? (
            <>
              <div className="notes-editor-top">
                <div>
                  <p>{selected.subjectName} / {selected.chapterName}</p>
                  <h2>{selected.name}</h2>
                </div>
                <span className={`notes-save-status ${saveState === 'Not saved' ? 'error' : ''}`}>
                  ● {saveState}
                </span>
              </div>

              <textarea
                className="notes-main-editor"
                value={draft}
                onChange={event => setDraft(event.target.value)}
                placeholder={'Start writing your notes…\n\nAdd definitions, examples, explanations and important points.'}
                aria-label={`Notes for ${selected.name}`}
              />

              <div className="notes-editor-footer">
                <span>{wordCount} words · {characterCount} characters</span>
                <div className="notes-editor-actions">
                  <button className="text-action" type="button" onClick={clearNotes}>
                    Clear notes
                  </button>
                  <button
                    className="text-action"
                    type="button"
                    onClick={() => onOpenStudySet(selected.subjectId, selected.chapterId, selected.id)}
                  >
                    Open in My Library →
                  </button>
                </div>
              </div>
              {error && <p className="notes-error" role="alert">{error}</p>}
            </>
          ) : (
            <div className="notes-empty-editor">
              <span>▧</span>
              <h2>Your notes live here</h2>
              <p>Select a study set to view or edit its notes. Changes are automatically saved to your account.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
