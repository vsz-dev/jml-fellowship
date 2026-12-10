import './style.css'
import { supabase } from './supabaseClient.js'

// make text safe to place inside HTML (visitors can type anything into the public forms)
function escapeHtml(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const loginSection = document.getElementById('loginSection')
const dashboardSection = document.getElementById('dashboardSection')

async function checkSession() {
  const { data: { session } } = await supabase.auth.getSession()
  session ? showDashboard() : showLogin()
}

function showLogin() {
  loginSection.style.display = 'block'
  dashboardSection.style.display = 'none'
}

function showDashboard() {
  loginSection.style.display = 'none'
  dashboardSection.style.display = 'block'
  loadRecentInspirations()
  loadWordOfMonthIntoForm()
  loadSiteContentIntoForm('purpose_vision', 'purposeTitleInput', 'purposeBodyInput')
  loadSiteContentIntoForm('announcement', 'announcementTitleInput', 'announcementBodyInput')
  loadRequests()
  loadSignups()
  loadVideos()
  loadPrayerWeeks()
  loadComments()
  showLastBackup()
}

document.getElementById('loginForm').addEventListener('submit', async function (e) {
  e.preventDefault()
  const email = document.getElementById('loginEmail').value.trim()
  const password = document.getElementById('loginPassword').value
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  const note = document.getElementById('loginNote')
  if (error) {
    note.textContent = 'Login failed: ' + error.message
    return
  }
  note.textContent = ''
  showDashboard()
})

document.getElementById('logoutBtn').addEventListener('click', async function () {
  await supabase.auth.signOut()
  showLogin()
})

// ---------- Tabs ----------
document.querySelectorAll('.admin-tab-btn').forEach(function (btn) {
  btn.addEventListener('click', function () {
    document.querySelectorAll('.admin-tab-btn').forEach(function (b) { b.classList.remove('active') })
    document.querySelectorAll('.admin-panel').forEach(function (p) { p.classList.remove('active') })
    btn.classList.add('active')
    document.getElementById(btn.dataset.panel).classList.add('active')
  })
})

// ---------- Inspirations: add + edit ----------
let editingInspirationId = null

document.getElementById('inspirationForm').addEventListener('submit', async function (e) {
  e.preventDefault()
  const message = document.getElementById('inspMessage').value.trim()
  const author = document.getElementById('inspAuthor').value.trim()
  const note = document.getElementById('inspNote')

  let error
  if (editingInspirationId) {
    const result = await supabase
      .from('inspirations')
      .update({ message: message, author: author || null })
      .eq('id', editingInspirationId)
    error = result.error
  } else {
    const result = await supabase
      .from('inspirations')
      .insert({ message: message, author: author || null })
    error = result.error
  }

  if (error) {
    note.textContent = 'Something went wrong: ' + error.message
    return
  }

  const wasNew = !editingInspirationId
  note.textContent = editingInspirationId ? 'Updated!' : 'Posted! It will now show on the website.'
  cancelInspirationEdit()
  loadRecentInspirations()

  if (wasNew) {
    sendNotification('New Inspiration — JML Fellowship', message.slice(0, 120), '/#inspiration')
  }
})

document.getElementById('inspCancelEditBtn').addEventListener('click', cancelInspirationEdit)

function cancelInspirationEdit() {
  editingInspirationId = null
  document.getElementById('inspirationForm').reset()
  document.getElementById('inspSubmitBtn').textContent = 'Post inspiration'
  document.getElementById('inspCancelEditBtn').style.display = 'none'
}

async function loadRecentInspirations() {
  const { data, error } = await supabase
    .from('inspirations')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(10)

  if (error || !data) return

  document.getElementById('recentList').innerHTML = data.map(function (i) {
    const author = i.author ? ' — ' + i.author : ''
    const shortMessage = i.message.length > 80 ? i.message.slice(0, 80) + '...' : i.message
    return '<div class="recent-item">' +
      '<div class="recent-item-text">' + shortMessage + author + '</div>' +
      '<div class="recent-item-actions">' +
        '<button data-edit-id="' + i.id + '">Edit</button>' +
        '<button data-delete-id="' + i.id + '">Delete</button>' +
      '</div>' +
    '</div>'
  }).join('')

  document.querySelectorAll('[data-edit-id]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      const { data } = await supabase.from('inspirations').select('*').eq('id', btn.dataset.editId).single()
      if (!data) return
      document.getElementById('inspMessage').value = data.message
      document.getElementById('inspAuthor').value = data.author || ''
      editingInspirationId = data.id
      document.getElementById('inspSubmitBtn').textContent = 'Update inspiration'
      document.getElementById('inspCancelEditBtn').style.display = 'inline-block'
      window.scrollTo({ top: 0, behavior: 'smooth' })
    })
  })

  document.querySelectorAll('[data-delete-id]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      if (!confirm('Delete this inspiration?')) return
      await supabase.from('inspirations').delete().eq('id', btn.dataset.deleteId)
      loadRecentInspirations()
    })
  })
}

// ---------- Word of the Month ----------
let currentWordId = null

async function loadWordOfMonthIntoForm() {
  const { data, error } = await supabase
    .from('word_of_month')
    .select('*')
    .eq('is_current', true)
    .single()

  if (error || !data) return

  currentWordId = data.id
  document.getElementById('wordMonthInput').value = data.month_label
  document.getElementById('wordTitleInput').value = data.title
  document.getElementById('wordRefInput').value = data.scripture_ref
  document.getElementById('wordBodyInput').value = data.body
}

document.getElementById('wordForm').addEventListener('submit', async function (e) {
  e.preventDefault()
  const note = document.getElementById('wordNote')
  const payload = {
    month_label: document.getElementById('wordMonthInput').value.trim(),
    title: document.getElementById('wordTitleInput').value.trim(),
    scripture_ref: document.getElementById('wordRefInput').value.trim(),
    body: document.getElementById('wordBodyInput').value.trim(),
    is_current: true
  }

  let error
  if (currentWordId) {
    const result = await supabase.from('word_of_month').update(payload).eq('id', currentWordId)
    error = result.error
  } else {
    const result = await supabase.from('word_of_month').insert(payload).select().single()
    error = result.error
    if (!error && result.data) currentWordId = result.data.id
  }

  note.textContent = error ? 'Something went wrong: ' + error.message : 'Saved! It will now show on the website.'

  if (!error) {
    sendNotification('Word of the Month Updated — JML Fellowship', payload.title, '/#word')
  }
})

// ---------- Purpose & Vision / Announcement (shared logic) ----------
async function loadSiteContentIntoForm(key, titleFieldId, bodyFieldId) {
  const { data } = await supabase.from('site_content').select('*').eq('key', key).single()
  if (!data) return
  document.getElementById(titleFieldId).value = data.title || ''
  document.getElementById(bodyFieldId).value = data.body || ''
}

async function saveSiteContent(key, titleFieldId, bodyFieldId, noteId) {
  const note = document.getElementById(noteId)
  const payload = {
    key: key,
    title: document.getElementById(titleFieldId).value.trim(),
    body: document.getElementById(bodyFieldId).value.trim(),
    updated_at: new Date().toISOString()
  }
  const { error } = await supabase.from('site_content').upsert(payload, { onConflict: 'key' })
  note.textContent = error ? 'Something went wrong: ' + error.message : 'Saved! It will now show on the website.'
  return error
}

document.getElementById('purposeForm').addEventListener('submit', async function (e) {
  e.preventDefault()
  await saveSiteContent('purpose_vision', 'purposeTitleInput', 'purposeBodyInput', 'purposeNote')
})

document.getElementById('announcementForm').addEventListener('submit', async function (e) {
  e.preventDefault()
  const error = await saveSiteContent('announcement', 'announcementTitleInput', 'announcementBodyInput', 'announcementNote')
  if (!error) {
    const title = document.getElementById('announcementTitleInput').value.trim() || 'New Announcement'
    sendNotification('Announcement — JML Fellowship', title, '/')
  }
})

// ---------- Trigger push notification ----------
async function sendNotification(title, body, url) {
  try {
    const { data, error } = await supabase.functions.invoke('send-notification', {
      body: { title: title, body: body, url: url || '/' }
    })
    if (error) {
      console.error('Notification send failed:', error)
    } else {
      console.log('Notification result:', data)
    }
  } catch (e) {
    console.error('Notification send failed:', e)
  }
}

// ---------- Member Requests (read-only) ----------
async function loadRequests() {
  const { data, error } = await supabase
    .from('member_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(30)

  const container = document.getElementById('requestsList')
  if (error || !data || data.length === 0) {
    container.innerHTML = '<p class="admin-note">No requests yet.</p>'
    return
  }

  container.innerHTML = data.map(function (r) {
    const name = r.name ? escapeHtml(r.name) : 'Anonymous'
    const date = new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    return '<div class="recent-item">' +
      '<div class="recent-item-text"><strong>' + name + '</strong> &middot; ' + date + '<br>' + escapeHtml(r.request) + '</div>' +
      '<div class="recent-item-actions"><button data-delete-request-id="' + r.id + '">Delete</button></div>' +
    '</div>'
  }).join('')

  document.querySelectorAll('[data-delete-request-id]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      if (!confirm('Delete this request?')) return
      await supabase.from('member_requests').delete().eq('id', btn.dataset.deleteRequestId)
      loadRequests()
    })
  })
}

// ---------- Sign-ups (read-only) ----------
const MONTH_NAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

async function loadSignups() {
  const { data, error } = await supabase
    .from('signups')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50)

  const container = document.getElementById('signupsList')
  if (error || !data || data.length === 0) {
    container.innerHTML = '<p class="admin-note">No sign-ups yet.</p>'
    return
  }

  container.innerHTML = data.map(function (s) {
    const dob = (s.dob_month && s.dob_day) ? (MONTH_NAMES[s.dob_month] + ' ' + s.dob_day) : 'Not provided'
    const scripture = s.favorite_scripture ? escapeHtml(s.favorite_scripture) : 'Not provided'
    const email = s.email ? escapeHtml(s.email) : 'Not provided'
    return '<div class="recent-item">' +
      '<div class="recent-item-text">' +
        '<strong>' + escapeHtml(s.full_name) + '</strong><br>' +
        'WhatsApp: ' + escapeHtml(s.whatsapp_number) + '<br>' +
        'Email: ' + email + '<br>' +
        'Birthday: ' + dob + '<br>' +
        'Favourite scripture: ' + scripture +
      '</div>' +
      '<div class="recent-item-actions">' +
        '<button data-delete-signup-id="' + s.id + '">Delete</button>' +
      '</div>' +
    '</div>'
  }).join('')

  document.querySelectorAll('[data-delete-signup-id]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      if (!confirm('Delete this sign-up?')) return
      const { error } = await supabase.from('signups').delete().eq('id', btn.dataset.deleteSignupId)
      if (error) {
        console.error('Delete failed:', error)
        alert('Could not delete: ' + error.message)
        return
      }
      loadSignups()
    })
  })
}

// ---------- Videos ----------
const videoSourceType = document.getElementById('videoSourceType')
if (videoSourceType) {
  videoSourceType.addEventListener('change', function () {
    const isUpload = this.value === 'upload'
    document.getElementById('videoLinkField').style.display = isUpload ? 'none' : 'block'
    document.getElementById('videoUploadField').style.display = isUpload ? 'block' : 'none'
  })
}

let editingVideoId = null
let editingVideoType = null
let videosById = {}

function resetVideoForm() {
  editingVideoId = null
  editingVideoType = null
  document.getElementById('videoForm').reset()
  document.getElementById('videoSourceType').disabled = false
  document.getElementById('videoLinkField').style.display = 'block'
  document.getElementById('videoUploadField').style.display = 'none'
  document.getElementById('videoSubmitBtn').textContent = 'Post video'
  document.getElementById('videoCancelEditBtn').style.display = 'none'
}

document.getElementById('videoCancelEditBtn').addEventListener('click', function () {
  resetVideoForm()
  document.getElementById('videoNote').textContent = ''
})

document.getElementById('videoForm').addEventListener('submit', async function (e) {
  e.preventDefault()
  const title = document.getElementById('videoTitle').value.trim()
  const description = document.getElementById('videoDescription').value.trim()
  const note = document.getElementById('videoNote')
  const submitBtn = document.getElementById('videoSubmitBtn')

  // ----- editing an existing video -----
  if (editingVideoId) {
    const changes = { title: title, description: description || null }
    if (editingVideoType === 'link') {
      const newUrl = document.getElementById('videoUrl').value.trim()
      if (!newUrl) {
        note.textContent = 'Please paste the video link.'
        return
      }
      changes.video_url = newUrl
    }
    const { error: updateError } = await supabase.from('videos').update(changes).eq('id', editingVideoId)
    if (updateError) {
      note.textContent = 'Something went wrong: ' + updateError.message
      return
    }
    resetVideoForm()
    note.textContent = 'Updated!'
    loadVideos()
    return
  }

  // ----- posting a new video -----
  const sourceType = document.getElementById('videoSourceType').value
  let videoUrl = ''

  if (sourceType === 'link') {
    videoUrl = document.getElementById('videoUrl').value.trim()
    if (!videoUrl) {
      note.textContent = 'Please paste a YouTube or Vimeo link.'
      return
    }
  } else {
    const file = document.getElementById('videoFile').files[0]
    if (!file) {
      note.textContent = 'Please choose a video file to upload.'
      return
    }

    submitBtn.disabled = true
    note.textContent = 'Uploading video... this may take a while depending on the file size and your connection.'

    const fileExt = file.name.split('.').pop()
    const fileName = Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + fileExt

    const { error: uploadError } = await supabase.storage.from('videos').upload(fileName, file)
    if (uploadError) {
      note.textContent = 'Upload failed: ' + uploadError.message
      submitBtn.disabled = false
      return
    }

    const { data: urlData } = supabase.storage.from('videos').getPublicUrl(fileName)
    videoUrl = urlData.publicUrl
  }

  const { data: inserted, error } = await supabase
    .from('videos')
    .insert({
      title: title,
      description: description || null,
      video_type: sourceType,
      video_url: videoUrl
    })
    .select('id')
    .single()

  submitBtn.disabled = false

  if (error) {
    note.textContent = 'Something went wrong: ' + error.message
    return
  }

  note.textContent = 'Posted! It will now show on the website.'
  resetVideoForm()
  loadVideos()
  // tapping the notification opens this exact video
  const link = inserted && inserted.id ? '/?video=' + inserted.id + '#videos' : '/#videos'
  sendNotification('New Video — JML Fellowship', title, link)
})

// the file name inside the storage bucket is the last part of the public link
function storageFileNameFromUrl(url) {
  try {
    const last = decodeURIComponent(new URL(url).pathname.split('/').pop() || '')
    return last || null
  } catch (e) {
    return null
  }
}

async function loadVideos() {
  const { data, error } = await supabase
    .from('videos')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20)

  const container = document.getElementById('videosList')
  if (error || !data || data.length === 0) {
    container.innerHTML = '<p class="admin-note">No videos posted yet.</p>'
    return
  }

  videosById = {}
  data.forEach(function (v) { videosById[v.id] = v })

  container.innerHTML = data.map(function (v) {
    const typeLabel = v.video_type === 'upload' ? 'Uploaded file' : 'Link'
    const views = v.view_count || 0
    return '<div class="recent-item">' +
      '<div class="recent-item-text"><strong>' + escapeHtml(v.title) + '</strong> &middot; ' + typeLabel +
        ' &middot; 👁 ' + views + (views === 1 ? ' view' : ' views') + '</div>' +
      '<div class="recent-item-actions">' +
        '<button data-edit-video-id="' + v.id + '">Edit</button>' +
        '<button data-delete-video-id="' + v.id + '">Delete</button>' +
      '</div>' +
    '</div>'
  }).join('')

  document.querySelectorAll('[data-edit-video-id]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const v = videosById[btn.dataset.editVideoId]
      if (!v) return
      editingVideoId = v.id
      editingVideoType = v.video_type
      document.getElementById('videoTitle').value = v.title || ''
      document.getElementById('videoDescription').value = v.description || ''
      document.getElementById('videoSourceType').value = v.video_type === 'upload' ? 'upload' : 'link'
      document.getElementById('videoSourceType').disabled = true
      if (v.video_type === 'upload') {
        document.getElementById('videoLinkField').style.display = 'none'
        document.getElementById('videoUploadField').style.display = 'none'
        document.getElementById('videoNote').textContent = 'You can change the title and description. To replace the video file itself, delete this video and post it again.'
      } else {
        document.getElementById('videoLinkField').style.display = 'block'
        document.getElementById('videoUploadField').style.display = 'none'
        document.getElementById('videoUrl').value = v.video_url || ''
        document.getElementById('videoNote').textContent = ''
      }
      document.getElementById('videoSubmitBtn').textContent = 'Update video'
      document.getElementById('videoCancelEditBtn').style.display = 'inline-block'
      window.scrollTo({ top: 0, behavior: 'smooth' })
    })
  })

  document.querySelectorAll('[data-delete-video-id]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      if (!confirm('Delete this video? Its views, reactions and comments will be deleted too.')) return
      const v = videosById[btn.dataset.deleteVideoId]
      const { error } = await supabase.from('videos').delete().eq('id', btn.dataset.deleteVideoId)
      if (error) {
        console.error('Delete failed:', error)
        alert('Could not delete: ' + error.message)
        return
      }
      // uploaded videos also take up storage space, so remove the file too
      if (v && v.video_type === 'upload') {
        const fileName = storageFileNameFromUrl(v.video_url)
        if (fileName) {
          const { error: removeError } = await supabase.storage.from('videos').remove([fileName])
          if (removeError) console.error('Could not remove stored file:', removeError)
        }
      }
      if (editingVideoId === btn.dataset.deleteVideoId) resetVideoForm()
      loadVideos()
    })
  })
}

// ---------- Prayer Points ----------
let editingPrayerWeek = null // { date, ids } while editing a week

function resetPrayerForm() {
  editingPrayerWeek = null
  document.getElementById('prayerForm').reset()
  document.getElementById('prayerSubmitBtn').textContent = 'Save prayer points'
  document.getElementById('prayerCancelEditBtn').style.display = 'none'
}

document.getElementById('prayerCancelEditBtn').addEventListener('click', function () {
  resetPrayerForm()
  document.getElementById('prayerNote').textContent = ''
})

// "Point text | Scripture" per line
function parsePrayerLines(text) {
  return text.split('\n').map(function (line) { return line.trim() }).filter(Boolean).map(function (line, idx) {
    const bar = line.indexOf('|')
    const point = (bar === -1 ? line : line.slice(0, bar)).trim()
    const ref = bar === -1 ? '' : line.slice(bar + 1).trim()
    return { point: point, scripture_ref: ref || null, sort_order: idx + 1 }
  }).filter(function (p) { return p.point })
}

async function fetchWeekRows() {
  const { data, error } = await supabase
    .from('prayer_points')
    .select('*')
    .eq('category', 'week')
    .order('week_of', { ascending: false })
    .order('sort_order', { ascending: true })
  return { rows: data || [], error: error }
}

document.getElementById('prayerForm').addEventListener('submit', async function (e) {
  e.preventDefault()
  const note = document.getElementById('prayerNote')
  const weekOf = document.getElementById('prayerWeekDate').value
  const items = parsePrayerLines(document.getElementById('prayerLines').value)

  if (!weekOf || items.length === 0) {
    note.textContent = 'Please choose a date and write at least one prayer point.'
    return
  }

  // rows that this save will replace (same date, or the week being edited)
  const { rows, error: fetchError } = await fetchWeekRows()
  if (fetchError) {
    note.textContent = 'Something went wrong: ' + fetchError.message
    return
  }
  const oldIds = rows
    .filter(function (r) {
      return r.week_of === weekOf || (editingPrayerWeek && editingPrayerWeek.ids.indexOf(r.id) !== -1)
    })
    .map(function (r) { return r.id })

  if (oldIds.length > 0 && !editingPrayerWeek) {
    if (!confirm('Prayer points already exist for that date. Replace them with these?')) return
  }

  // add the new rows first, so nothing is lost if something fails
  const payload = items.map(function (it) {
    return { category: 'week', week_of: weekOf, point: it.point, scripture_ref: it.scripture_ref, sort_order: it.sort_order }
  })
  const { error: insertError } = await supabase.from('prayer_points').insert(payload)
  if (insertError) {
    note.textContent = 'Something went wrong: ' + insertError.message
    return
  }

  if (oldIds.length > 0) {
    const { error: deleteError } = await supabase.from('prayer_points').delete().in('id', oldIds)
    if (deleteError) {
      note.textContent = 'Saved, but the old version could not be removed: ' + deleteError.message
      loadPrayerWeeks()
      return
    }
  }

  const wasNew = oldIds.length === 0
  resetPrayerForm()
  note.textContent = wasNew ? 'Posted! It will now show on the website.' : 'Updated!'
  loadPrayerWeeks()

  if (wasNew) {
    sendNotification('New Prayer Points — JML Fellowship', 'This week\'s prayer points are up. Join us in prayer.', '/#prayer')
  }
})

async function loadPrayerWeeks() {
  const { rows, error } = await fetchWeekRows()
  const container = document.getElementById('prayerWeeksList')
  if (error || rows.length === 0) {
    container.innerHTML = '<p class="admin-note">No prayer points posted yet.</p>'
    return
  }

  const weeks = {}
  const order = []
  rows.forEach(function (r) {
    if (!weeks[r.week_of]) { weeks[r.week_of] = []; order.push(r.week_of) }
    weeks[r.week_of].push(r)
  })

  container.innerHTML = order.slice(0, 20).map(function (date) {
    const list = weeks[date]
    const label = new Date(date + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    const preview = list.slice(0, 3).map(function (r) { return escapeHtml(r.point) }).join('<br>')
    const more = list.length > 3 ? '<br>…and ' + (list.length - 3) + ' more' : ''
    return '<div class="recent-item">' +
      '<div class="recent-item-text"><strong>' + escapeHtml(label) + '</strong> &middot; ' + list.length + ' point' + (list.length === 1 ? '' : 's') + '<br>' + preview + more + '</div>' +
      '<div class="recent-item-actions">' +
        '<button data-edit-week="' + escapeHtml(date) + '">Edit</button>' +
        '<button data-delete-week="' + escapeHtml(date) + '">Delete</button>' +
      '</div>' +
    '</div>'
  }).join('')

  document.querySelectorAll('[data-edit-week]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const date = btn.dataset.editWeek
      const list = weeks[date] || []
      document.getElementById('prayerWeekDate').value = date
      document.getElementById('prayerLines').value = list.map(function (r) {
        return r.scripture_ref ? r.point + ' | ' + r.scripture_ref : r.point
      }).join('\n')
      editingPrayerWeek = { date: date, ids: list.map(function (r) { return r.id }) }
      document.getElementById('prayerSubmitBtn').textContent = 'Update prayer points'
      document.getElementById('prayerCancelEditBtn').style.display = 'inline-block'
      document.getElementById('prayerNote').textContent = ''
      window.scrollTo({ top: 0, behavior: 'smooth' })
    })
  })

  document.querySelectorAll('[data-delete-week]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      if (!confirm('Delete all prayer points for this week?')) return
      const { error } = await supabase.from('prayer_points').delete().eq('category', 'week').eq('week_of', btn.dataset.deleteWeek)
      if (error) {
        console.error('Delete failed:', error)
        alert('Could not delete: ' + error.message)
        return
      }
      resetPrayerForm()
      loadPrayerWeeks()
    })
  })
}

// ---------- Comment moderation ----------
async function loadComments() {
  const container = document.getElementById('commentsList')

  const [insp, vid] = await Promise.all([
    supabase.from('inspiration_comments').select('*').order('created_at', { ascending: false }).limit(40),
    supabase.from('video_comments').select('*').order('created_at', { ascending: false }).limit(40)
  ])

  const inspRows = (insp.data || []).map(function (c) { return Object.assign({ kind: 'inspiration' }, c) })
  const vidRows = (vid.data || []).map(function (c) { return Object.assign({ kind: 'video' }, c) })
  const all = inspRows.concat(vidRows).sort(function (a, b) {
    return new Date(b.created_at) - new Date(a.created_at)
  }).slice(0, 60)

  if (all.length === 0) {
    container.innerHTML = '<p class="admin-note">' + ((insp.error || vid.error) ? 'Could not load comments.' : 'No comments yet.') + '</p>'
    return
  }

  // look up what each comment was written on
  const inspIds = [...new Set(inspRows.map(function (c) { return c.inspiration_id }))]
  const vidIds = [...new Set(vidRows.map(function (c) { return c.video_id }))]
  const titles = { inspiration: {}, video: {} }
  if (inspIds.length) {
    const r = await supabase.from('inspirations').select('id, message').in('id', inspIds)
    ;(r.data || []).forEach(function (x) { titles.inspiration[x.id] = x.message.length > 50 ? x.message.slice(0, 50) + '...' : x.message })
  }
  if (vidIds.length) {
    const r = await supabase.from('videos').select('id, title').in('id', vidIds)
    ;(r.data || []).forEach(function (x) { titles.video[x.id] = x.title })
  }

  container.innerHTML = all.map(function (c) {
    const parentId = c.kind === 'video' ? c.video_id : c.inspiration_id
    const where = (c.kind === 'video' ? 'Video: ' : 'Inspiration: ') + (titles[c.kind][parentId] || 'removed')
    const date = new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    return '<div class="recent-item">' +
      '<div class="recent-item-text"><strong>' + escapeHtml(c.name) + '</strong> &middot; ' + date +
        '<br><em>' + escapeHtml(where) + '</em><br>' + escapeHtml(c.comment) + '</div>' +
      '<div class="recent-item-actions"><button data-delete-comment-kind="' + c.kind + '" data-delete-comment-id="' + c.id + '">Delete</button></div>' +
    '</div>'
  }).join('')

  document.querySelectorAll('[data-delete-comment-id]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      if (!confirm('Delete this comment?')) return
      const table = btn.dataset.deleteCommentKind === 'video' ? 'video_comments' : 'inspiration_comments'
      const { error } = await supabase.from(table).delete().eq('id', btn.dataset.deleteCommentId)
      if (error) {
        console.error('Delete failed:', error)
        alert('Could not delete: ' + error.message)
        return
      }
      loadComments()
    })
  })
}

// ---------- Downloads: backup + sign-ups CSV ----------
function downloadFile(filename, mimeType, content) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(function () { URL.revokeObjectURL(url) }, 1000)
}

// reads every row of a table, 1000 at a time
async function fetchAllRows(table) {
  const all = []
  const pageSize = 1000
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + pageSize - 1)
    if (error) throw error
    all.push.apply(all, data || [])
    if (!data || data.length < pageSize) break
  }
  return all
}

const BACKUP_TABLES = [
  'site_content', 'word_of_month', 'prayer_points',
  'inspirations', 'inspiration_reactions', 'inspiration_comments',
  'member_requests', 'signups',
  'videos', 'video_reactions', 'video_comments'
]

function todayStamp() {
  return new Date().toISOString().slice(0, 10)
}

function showLastBackup() {
  const el = document.getElementById('backupLast')
  let last = null
  try { last = localStorage.getItem('jml_last_backup') } catch (e) {}
  if (!last) {
    el.textContent = 'No backup has been downloaded from this browser yet. Please download one now.'
    return
  }
  const days = Math.floor((Date.now() - new Date(last).getTime()) / 86400000)
  const when = new Date(last).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
  el.textContent = 'Last backup from this browser: ' + when + (days > 30 ? ' — that was over a month ago, please download a fresh one.' : '.')
}

document.getElementById('backupBtn').addEventListener('click', async function () {
  const btn = this
  const note = document.getElementById('backupNote')
  btn.disabled = true
  note.textContent = 'Collecting everything... one moment.'

  const backup = { app: 'JML Fellowship', created_at: new Date().toISOString(), tables: {}, problems: {} }
  for (const table of BACKUP_TABLES) {
    try {
      backup.tables[table] = await fetchAllRows(table)
    } catch (err) {
      backup.problems[table] = err && err.message ? err.message : String(err)
    }
  }

  const failed = Object.keys(backup.problems)
  const gotSomething = Object.keys(backup.tables).length > 0
  btn.disabled = false

  if (!gotSomething) {
    note.textContent = 'The backup failed — the site could not be reached. Please try again.'
    return
  }

  downloadFile('jml-fellowship-backup-' + todayStamp() + '.json', 'application/json', JSON.stringify(backup, null, 2))
  try { localStorage.setItem('jml_last_backup', new Date().toISOString()) } catch (e) {}
  showLastBackup()
  note.textContent = failed.length
    ? 'Downloaded, but these parts could not be included: ' + failed.join(', ') + '.'
    : 'Backup downloaded! Check your Downloads folder.'
})

function csvCell(value) {
  let text = value == null ? '' : String(value)
  // stop spreadsheets from treating typed text as a formula
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text
  return '"' + text.replace(/"/g, '""') + '"'
}

document.getElementById('signupsCsvBtn').addEventListener('click', async function () {
  const btn = this
  const note = document.getElementById('signupsCsvNote')
  btn.disabled = true
  note.textContent = 'Preparing the file...'
  try {
    const rows = await fetchAllRows('signups')
    rows.sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at) })
    const header = ['Full name', 'WhatsApp', 'Email', 'Birthday month', 'Birthday day', 'Favourite scripture', 'Signed up on']
    const lines = [header.map(csvCell).join(',')]
    rows.forEach(function (s) {
      lines.push([
        s.full_name, s.whatsapp_number, s.email,
        s.dob_month ? MONTH_NAMES[s.dob_month] : '', s.dob_day || '',
        s.favorite_scripture, s.created_at ? new Date(s.created_at).toLocaleDateString('en-US') : ''
      ].map(csvCell).join(','))
    })
    // the leading BOM makes Excel read names and accents correctly
    downloadFile('jml-signups-' + todayStamp() + '.csv', 'text/csv;charset=utf-8', '﻿' + lines.join('\r\n'))
    note.textContent = rows.length + ' sign-up' + (rows.length === 1 ? '' : 's') + ' downloaded.'
  } catch (err) {
    note.textContent = 'Could not download: ' + (err && err.message ? err.message : err)
  }
  btn.disabled = false
})

checkSession()