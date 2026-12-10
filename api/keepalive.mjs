// Runs once a day (see vercel.json). A tiny read keeps the free Supabase project
// "active" so it is never auto-paused for inactivity.
export default async function handler(req, res) {
  const base = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, '')
  const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ''

  if (!base || !key) {
    res.status(500).json({ ok: false, error: 'Supabase settings are missing in Vercel.' })
    return
  }

  try {
    const r = await fetch(base + '/rest/v1/site_content?select=key&limit=1', {
      headers: { apikey: key, Authorization: 'Bearer ' + key }
    })
    if (!r.ok) {
      res.status(500).json({ ok: false, status: r.status })
      return
    }
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).json({ ok: true, checked_at: new Date().toISOString() })
  } catch (e) {
    res.status(500).json({ ok: false, error: 'Could not reach Supabase.' })
  }
}