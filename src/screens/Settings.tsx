import { X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import Button, { IconLink } from '../components/ui/Button.tsx'
import { deleteAllData } from '../data/db.ts'
import { getPref, setPref } from '../data/prefs.ts'
import { syncNow } from '../data/sync.ts'
import { exportCsv, exportJson, importJson, restoreJson } from '../data/transfer.ts'
import { toDateTimeInput } from '../lib/time.ts'

type Section = 'data' | 'app' | 'sync' | 'delete' | 'seed'
type Status = { tone: 'ok' | 'error'; message: string; section: Section } | null

const DELETE_CONFIRMATION = 'confirm'

export default function Settings() {
  const [status, setStatus] = useState<Status>(null)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const restoreInput = useRef<HTMLInputElement>(null)
  const [token, setToken] = useState(() => getPref('syncToken'))
  const [lastSyncAt, setLastSyncAt] = useState(() => getPref('lastSyncAt'))
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleteConfirmation, setDeleteConfirmation] = useState('')
  const deleteConfirmed = deleteConfirmation.trim().toLowerCase() === DELETE_CONFIRMATION

  async function run(section: Section, job: () => Promise<string>) {
    setBusy(true)
    setStatus(null)
    try {
      setStatus({ tone: 'ok', message: await job(), section })
    } catch (error) {
      setStatus({ tone: 'error', message: (error as Error).message, section })
    } finally {
      setBusy(false)
    }
  }

  const exportFile = (extension: 'json' | 'csv', type: string, build: () => Promise<string>) =>
    run('data', async () => {
      const name = `activity-tracker-${toDateTimeInput(Date.now()).slice(0, 10)}.${extension}`
      download(name, await build(), type)
      return `Saved ${name}.`
    })

  const saveToken = () =>
    void run('sync', async () => {
      setPref('syncToken', token.trim())
      setToken(token.trim())
      return token.trim().length === 0 ? 'Sync turned off on this device.' : 'Sync token saved.'
    })

  async function syncAndReport(): Promise<string> {
    setPref('syncToken', token.trim())
    const { syncedAt } = await syncNow()
    setLastSyncAt(syncedAt)
    return 'Synced.'
  }

  async function importFile(file: File) {
    await run('data', async () => {
      const { activities, entries, completions } = await importJson(await file.text())
      return (
        `Imported ${activities} ${plural(activities, 'activity', 'activities')}, ` +
        `${entries} ${plural(entries, 'entry', 'entries')} and ` +
        `${completions} ${plural(completions, 'check-off', 'check-offs')}.`
      )
    })
    if (fileInput.current) fileInput.current.value = ''
  }

  async function restoreFile(file: File) {
    const proceed = window.confirm(
      `Replace ALL current data with “${file.name}”?\n\n` +
        'Everything on this device is overwritten by the backup, and the change syncs to your ' +
        'other devices. This cannot be undone.',
    )
    if (proceed) {
      await run('data', async () => {
        const { activities, entries, completions } = await restoreJson(await file.text())
        return (
          `Restored ${activities} ${plural(activities, 'activity', 'activities')}, ` +
          `${entries} ${plural(entries, 'entry', 'entries')} and ` +
          `${completions} ${plural(completions, 'check-off', 'check-offs')} from the backup.`
        )
      })
    }
    if (restoreInput.current) restoreInput.current.value = ''
  }

  /** Imported dynamically from this dev-only branch so the seed never reaches a production bundle. */
  const seedEverything = () => {
    const proceed = window.confirm(
      'Replace ALL current data with the sample database?\n\n' +
        'Everything on this device is overwritten. This cannot be undone.',
    )
    if (!proceed) return
    void run('seed', async () => {
      const { seedSampleData } = await import('../data/seed.ts')
      const { activities, entries, completions } = await seedSampleData()
      return (
        `Wrote ${activities} ${plural(activities, 'activity', 'activities')}, ` +
        `${entries} ${plural(entries, 'entry', 'entries')} and ` +
        `${completions} ${plural(completions, 'check-off', 'check-offs')}.`
      )
    })
  }

  const deleteEverything = () =>
    void run('delete', async () => {
      await deleteAllData()
      setConfirmingDelete(false)
      setDeleteConfirmation('')
      return 'Deleted all activities, entries and check-offs from this device.'
    })

  return (
    <section className="screen-pad mx-auto w-full max-w-2xl">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-ink">Settings</h1>
        <IconLink to="/" label="Close settings">
          <X className="size-5" aria-hidden />
        </IconLink>
      </header>

      <Section title="Data">
        <p className="text-sm text-ink-muted">
          A JSON backup restores exactly what you export, deletions included; the CSV is for a
          spreadsheet and cannot be imported back.
        </p>
        <p className="mt-2 text-sm text-ink-muted">
          <strong className="font-medium text-ink-soft">Import</strong> merges a backup in, keeping
          the newest copy of each record — so it will not bring back anything you deleted after the
          backup was made. <strong className="font-medium text-ink-soft">Replace</strong> overwrites
          everything with the backup instead, which does restore those deletions.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => exportFile('json', 'application/json', exportJson)} disabled={busy}>
            Export JSON
          </Button>
          <Button onClick={() => exportFile('csv', 'text/csv', exportCsv)} disabled={busy}>
            Export CSV
          </Button>
          <Button onClick={() => fileInput.current?.click()} disabled={busy}>
            Import JSON
          </Button>
          <Button onClick={() => restoreInput.current?.click()} disabled={busy}>
            Replace all data
          </Button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void importFile(file)
          }}
        />
        <input
          ref={restoreInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void restoreFile(file)
          }}
        />
        <StatusLine status={status} section="data" />
      </Section>

      <Section title="Deleted activities">
        <p className="text-sm text-ink-muted">
          A deleted activity keeps its history and can be brought back at any time.
        </p>
        <div className="mt-3">
          <Link
            to="/deleted"
            className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg bg-raised px-4 text-sm font-medium text-ink hover:bg-raised-hover"
          >
            View deleted activities
          </Link>
        </div>
      </Section>

      <Section title="App">
        <p className="text-sm text-ink-muted">
          The app is cached on this device and works with no network. Updates install in the
          background and take over the next time you open the app.
        </p>
        <div className="mt-3">
          <Button onClick={() => void run('app', checkForUpdate)} disabled={busy}>
            Check for updates
          </Button>
        </div>
        <StatusLine status={status} section="app" />
      </Section>

      <Section title="Sync">
        <p className="text-sm text-ink-muted">
          Paste the same sync token on every device to keep them in step. There is no account and
          no password — the token is the whole of it, it is stored on this device only, and it
          never travels with your data.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            aria-label="Sync token"
            placeholder="Sync token"
            className="min-w-48 flex-1 rounded-lg bg-raised px-3 py-2 text-ink focus-ring"
          />
          <Button onClick={saveToken} disabled={busy}>
            Save token
          </Button>
          <Button
            onClick={() => void run('sync', syncAndReport)}
            disabled={busy || token.length === 0}
          >
            Sync now
          </Button>
        </div>
        <p className="mt-3 text-sm text-ink-muted">
          {lastSyncAt === 0
            ? 'Never synced from this device.'
            : `Last synced ${toDateTimeInput(lastSyncAt).replace('T', ' ')}.`}
        </p>
        <StatusLine status={status} section="sync" />
      </Section>

      {import.meta.env.DEV && (
        <Section title="Sample data">
          <p className="text-sm text-ink-muted">
            Replace everything on this device with a generated year of activities, entries and
            check-offs. Development builds only.
          </p>
          <div className="mt-3">
            <Button onClick={seedEverything} disabled={busy}>
              Load sample data
            </Button>
          </div>
          <StatusLine status={status} section="seed" />
        </Section>
      )}

      <Section title="Delete all data">
        <p className="text-sm text-ink-muted">
          Permanently erase every activity, entry and check-off stored on this device. This cannot
          be undone. Your sync token stays, so a device still holding this data would sync it back.
        </p>
        {!confirmingDelete ? (
          <div className="mt-3">
            <Button variant="danger" onClick={() => setConfirmingDelete(true)} disabled={busy}>
              Delete all data
            </Button>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              aria-label={`Type ${DELETE_CONFIRMATION} to delete all data`}
              placeholder={`Type ${DELETE_CONFIRMATION}`}
              autoFocus
              className="min-w-48 flex-1 rounded-lg bg-raised px-3 py-2 text-ink focus-ring"
            />
            <Button
              variant="danger"
              onClick={deleteEverything}
              disabled={busy || !deleteConfirmed}
            >
              Delete everything
            </Button>
          </div>
        )}
        <StatusLine status={status} section="delete" />
      </Section>

      <p className="mt-4 text-center text-2xs text-ink-muted">Version {__APP_VERSION__}</p>
    </section>
  )
}

async function checkForUpdate(): Promise<string> {
  const registration = await navigator.serviceWorker?.getRegistration()
  if (!registration) return 'This copy is not installed, so there is nothing to update.'

  try {
    await registration.update()
  } catch {
    return 'Could not check for updates without a connection.'
  }
  return registration.installing || registration.waiting
    ? 'An update is downloading.'
    : 'You are on the latest version.'
}

/** Revoking on the next frame keeps Safari's download alive. */
function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many)

function StatusLine({ status, section }: { status: Status; section: Section }) {
  if (!status || status.section !== section) return null

  return (
    <p
      role="status"
      className={`mt-3 text-sm ${status.tone === 'error' ? 'text-danger' : 'text-positive'}`}
    >
      {status.message}
    </p>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 panel p-4">
      <h2 className="font-medium text-ink">{title}</h2>
      <div className="mt-1">{children}</div>
    </div>
  )
}

