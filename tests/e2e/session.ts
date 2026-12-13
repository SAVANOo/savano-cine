import { createHmac } from 'node:crypto'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const databasePath = process.env.CINE_DB_PATH
  ? path.resolve(process.env.CINE_DB_PATH)
  : path.resolve(process.cwd(), 'data', 'catalog.db')

/** Builds the same signed session cookie the Node server issues at /api/session/profile. */
export function signedSessionCookie(profileId: string): string {
  try {
    const database = new DatabaseSync(databasePath, { readOnly: true })
    const secret = database.prepare("SELECT value FROM app_settings WHERE key = 'session_secret'").get() as
      | { value?: string }
      | undefined
    database.close()
    if (!secret?.value) return profileId
    const signature = createHmac('sha256', secret.value).update(`session:${profileId}`).digest('base64url')
    return `${encodeURIComponent(profileId)}.${signature}`
  } catch {
    return profileId
  }
}
