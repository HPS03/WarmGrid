import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Flame,
  LayoutDashboard,
  Building2,
  Users,
  History,
  Plus,
  ClipboardList,
  ChevronRight,
  RotateCcw,
  Package,
  MapPin,
  Truck,
  HeartHandshake,
  SlidersHorizontal,
  ArrowRight,
  X,
} from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './style.css'

const tiers = ['', 'Standard', 'High', 'Critical']
const colors = ['', '#258473', '#b4670d', '#c23f2a']

const depot = [26.225, 78.185]
const dispatched = (row) => row.volunteer && !row.delivered

function DispatchLinks({ rows }) {
  const routes = rows.filter(dispatched)
  if (!routes.length) return null
  return (
    <article className="routes">
      <h2>
        Active deliveries <small>Gwalior depot</small>
      </h2>
      <p>
        Dashed lines show direct distances. Open directions for a road route.
      </p>
      {routes.map(({ site, volunteer, quantity }) => (
        <div className="entry" key={volunteer}>
          <b>{volunteer}</b>
          <span>
            {site.name} · {quantity} blankets
          </span>
          <span>
            {(L.latLng(depot).distanceTo([site.lat, site.lng]) / 1000).toFixed(
              1,
            )}{' '}
            km direct
          </span>
          <a
            target="_blank"
            rel="noopener noreferrer"
            href={
              'https://www.google.com/maps/dir/?api=1&origin=' +
              depot.join(',') +
              '&destination=' +
              site.lat +
              ',' +
              site.lng
            }
          >
            Directions ↗
          </a>
        </div>
      ))}
    </article>
  )
}

function Strategy({ plan, busy, request }) {
  const changed = plan.rows.filter((r) => r.previous !== r.quantity).length
  return (
    <article className="strategy">
      <div>
        <b>Split within each priority</b>
        <p>
          {plan.proportional
            ? 'Larger requests get a larger share.'
            : 'One blanket per shelter in each pass.'}{' '}
          Assigned loads stay fixed.
        </p>
        <small>{changed} allocations changed in the latest replan</small>
      </div>
      <div className="switch" role="group" aria-label="Allocation method">
        {['equal', 'proportional'].map((name, i) => (
          <button
            key={name}
            disabled={busy}
            aria-pressed={Boolean(i) === plan.proportional}
            onClick={() =>
              Boolean(i) !== plan.proportional &&
              request({ action: 'policy', name })
            }
          >
            {i ? 'By need' : 'Equal split'}
          </button>
        ))}
      </div>
    </article>
  )
}

function ReliefMap({ rows, select, schematic }) {
  const element = useRef()
  useEffect(() => {
    const map = L.map(element.current, {
      scrollWheelZoom: false,
      zoomAnimation: false,
      trackResize: false,
      zoomSnap: 0.25,
    })
    const tiles =
      !schematic &&
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map)
    const status = L.control({ position: 'topright' })
    status.onAdd = () => {
      const label = L.DomUtil.create('div', 'fallback')
      label.textContent = 'Map unavailable · shelter positions only'
      return label
    }
    let disposed = false
    if (tiles)
      tiles.once('tileerror', () => {
        if (!disposed) status.addTo(map)
      })
    const points = rows.map(({ site }) => [site.lat, site.lng])
    if (rows.some(dispatched)) {
      L.marker(depot, {
        title: 'Gwalior depot',
        icon: L.divIcon({
          className: '',
          iconSize: [30, 30],
          html: '<span class="hub">D</span>',
        }),
      })
        .bindTooltip('Gwalior depot')
        .addTo(map)
      points.push(depot)
      rows.forEach((row, i) => {
        if (!dispatched(row)) return
        const tip = document.createElement('span')
        tip.textContent = row.volunteer + ' → ' + row.site.name
        L.polyline([depot, points[i]], {
          color: '#135c53',
          weight: 4,
          dashArray: '7 6',
        })
          .bindTooltip(tip)
          .addTo(map)
      })
    }
    const fit = () =>
      !disposed &&
      map
        .invalidateSize({ pan: false })
        .fitBounds(points, { animate: false, padding: [45, 45] })
    const observer = new ResizeObserver(fit)
    observer.observe(element.current)
    fit()
    rows.forEach(({ site, quantity }, i) => {
      const icon = L.divIcon({
        className: '',
        iconSize: [36, 36],
        html:
          '<span class="pin" style="background:' +
          colors[site.priority] +
          '">' +
          (i + 1) +
          '</span>',
      })
      const tip = document.createElement('span')
      tip.textContent = site.name + ' · ' + quantity + '/' + site.need
      L.marker(points[i], { icon, title: site.name })
        .addTo(map)
        .bindTooltip(tip)
        .on('click', () => select(i))
    })
    return () => {
      disposed = true
      observer.disconnect()
      map.remove()
    }
  }, [rows, schematic])
  return <div ref={element} className="map" aria-label="Shelters in Gwalior" />
}

const pages = [
  ['Dashboard', LayoutDashboard],
  ['Shelters', Building2],
  ['Inventory', Package],
  ['Volunteers', Users],
  ['Distribution plan', ClipboardList],
  ['Activity', History],
]
const titles = {
  stock: 'Edit stock',
  donate: 'Record donation',
  addVolunteer: 'Add volunteer',
  addSite: 'Add shelter',
  reset: 'Reset demo?',
}
const day = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
})

function Verification({ version }) {
  const [result, setResult] = useState(null)
  const [pending, setPending] = useState(false)
  async function verify() {
    setPending(true)
    try {
      const response = await fetch('/api/check', { cache: 'no-store' })
      if (!response.ok) throw new Error()
      setResult(await response.json())
    } catch {
      setResult({ error: true })
    } finally {
      setPending(false)
    }
  }
  return (
    <article className="verify">
      <h2>
        Storage check
        <button className="primary" onClick={verify} disabled={pending}>
          {pending ? 'Reading…' : 'Check storage'}
        </button>
      </h2>
      <div aria-live="polite">
        {!result ? (
          <p>
            Read the latest plan from the server and compare its version with
            this dashboard.
          </p>
        ) : result.error ? (
          <p role="alert">Storage could not be read. Try again.</p>
        ) : (
          <>
            <p>
              {result.version !== version
                ? 'A newer plan is available. Refresh the dashboard.'
                : result.version === 0
                  ? 'Demo seed loaded. Make a change to store the first revision.'
                  : 'Version ' + version + ' matches the dashboard.'}
            </p>
            <div className="facts">
              {Object.entries({
                'Java runtime': result.runtime,
                Storage: result.storage,
                'Total stock': result.stock + ' blankets',
                Delivered: result.delivered + ' blankets',
              }).map(([label, value]) => (
                <div key={label}>
                  <small>{label}</small>
                  <b>{value}</b>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </article>
  )
}

function Timeline({ items }) {
  return (
    <article>
      <h2>
        Recent activity <small>IST</small>
      </h2>
      {!items.length && (
        <p>Changes will appear here as you coordinate relief.</p>
      )}
      {items.map((event) => (
        <div className="entry" key={event.version}>
          <small>V{event.version}</small>
          <span>{event.detail}</span>
          <time>{day.format(new Date(event.time))}</time>
        </div>
      ))}
    </article>
  )
}

function Comparison({ rows }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.previous, r.quantity]))
  return (
    <article>
      <h2>Allocation changes</h2>
      <p>Blankets before and after the latest replan</p>
      {rows.map(({ site, previous, quantity }) => (
        <div className="change" key={site.name}>
          <b>{site.name}</b>
          <div>
            <div
              className="bar"
              style={{ width: (100 * previous) / max + '%' }}
            />
            <div
              className="bar now"
              style={{ width: (100 * quantity) / max + '%' }}
            />
          </div>
          <span>
            {previous} → <b>{quantity}</b>
          </span>
        </div>
      ))}
      <div className="legend">
        <span>
          <i style={{ background: '#c5d3d1' }} />
          Before
        </span>
        <span>
          <i style={{ background: '#147563' }} />
          Current
        </span>
      </div>
    </article>
  )
}

function App() {
  const [plan, setPlan] = useState(null)
  const [dialog, open] = useState(null)
  const [error, warn] = useState('')
  const [schematic, setSchematic] = useState(false)
  const [storage, setStorage] = useState('')
  const [busy, setBusy] = useState(false)
  const [page, go] = useState(0)
  const [search, filter] = useState('')
  const modal = useRef()
  useEffect(() => {
    request()
  }, [])
  useEffect(() => {
    if (dialog !== null) modal.current?.showModal()
  }, [dialog])

  async function request(command) {
    if (busy) return
    setBusy(true)
    warn('')
    try {
      const result = await fetch(
        '/api/plan',
        command
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...command, version: plan.version }),
            }
          : {},
      )
      if (result.status === 409) {
        const latest = await fetch('/api/plan')
        if (!latest.ok) throw new Error('Refresh failed')
        setPlan(await latest.json())
        warn(
          'Another update was saved. Review the refreshed plan and try again.',
        )
      } else if (result.ok) {
        setStorage(result.headers.get('X-WarmGrid-Storage'))
        setPlan(await result.json())
        if (command?.action === 'reset') go(0)
        if (command?.action === 'addSite') filter('')
      } else if (result.status === 400)
        warn(
          'Check the values. Names must be unique and stock must cover all dispatches.',
        )
      else warn('Unable to save. Check the server and storage, then refresh.')
    } catch {
      warn('Cannot reach the planner. Check the Java server and refresh.')
    } finally {
      open(null)
      setBusy(false)
    }
  }

  if (!plan)
    return (
      <main>
        {error || 'Loading relief plan…'}
        {error && <button onClick={() => request()}>Retry</button>}
      </main>
    )
  const { rows, stock, volunteers, offDuty, history } = plan
  const total = (fn) => rows.reduce((n, row) => n + fn(row), 0)
  const need = total((r) => r.site.need)
  const assigned = total((r) => r.quantity)
  const reserved = total((r) => (r.volunteer ? r.quantity : 0))
  const delivered = total((r) => (r.delivered ? r.quantity : 0))
  const active = (v) => rows.find((r) => r.volunteer === v && !r.delivered)
  const free = volunteers.filter((v) => !active(v) && !offDuty.includes(v))
  const current = rows[dialog]
  const metrics = [
    [Package, 'Total stock', stock, stock - assigned + ' unallocated'],
    [
      HeartHandshake,
      'Allocated',
      assigned,
      need
        ? Math.round((100 * assigned) / need) + '% of demand'
        : 'No requests',
    ],
    [
      MapPin,
      'Unmet demand',
      need - assigned,
      rows.filter((r) => r.quantity < r.site.need).length + ' shelters short',
    ],
    [Truck, 'In transit', reserved - delivered, delivered + ' delivered'],
  ]
  const action = ['donate', 'addSite', 'donate', 'addVolunteer', 'stock', null][
    page
  ]
  const visible = rows
    .map((r, id) => ({ ...r, id }))
    .filter(
      (r) =>
        page !== 1 || r.site.name.toLowerCase().includes(search.toLowerCase()),
    )
  function submit(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    for (const key of ['amount', 'priority', 'lat', 'lng'])
      if (key in data) data[key] = Number(data[key])
    request({
      action: current ? 'edit' : dialog,
      id: current ? dialog : null,
      ...data,
    })
  }
  const table = (
    <article className="list">
      <h2>
        {page === 1 ? 'Shelter directory' : 'Distribution plan'}{' '}
        <small>{visible.length} shelters</small>
      </h2>
      {page === 1 && (
        <input
          type="search"
          placeholder="Search shelters"
          aria-label="Search shelters"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
      )}
      <div className="row labels">
        <span>Shelter</span>
        <span>Plan / need</span>
        <span>Dispatch</span>
      </div>
      {!visible.length && <p>No shelters match this search.</p>}
      {visible.map(({ site, quantity, volunteer, delivered, previous, id }) => (
        <div className="row" key={site.name}>
          <button className="site" onClick={() => open(id)}>
            <em>{id + 1}</em>
            <div>
              {site.name}
              <small style={{ color: colors[site.priority] }}>
                {tiers[site.priority]}
              </small>
            </div>
          </button>
          <div>
            <b>{quantity}</b> / {site.need}
            <div className="coverage" aria-hidden="true">
              <div
                style={{
                  width: (site.need ? (100 * quantity) / site.need : 0) + '%',
                }}
              />
            </div>
            {quantity !== previous && <small>Was {previous}</small>}
          </div>
          {volunteer ? (
            <div>
              {volunteer}
              {delivered ? (
                <small>Delivered</small>
              ) : (
                <button
                  disabled={busy}
                  onClick={() => request({ action: 'deliver', id, volunteer })}
                >
                  Mark delivered
                </button>
              )}
            </div>
          ) : quantity ? (
            <select
              disabled={busy || !free.length}
              aria-label={'Assign ' + site.name}
              value=""
              onChange={(e) =>
                request({ action: 'claim', id, volunteer: e.target.value })
              }
            >
              <option disabled value="">
                {free.length ? 'Assign' : 'All busy'}
              </option>
              {free.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ) : (
            'Waiting'
          )}
        </div>
      ))}
    </article>
  )

  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <Flame fill="#ff895c" color="#ff895c" />
          WarmGrid
        </div>
        <nav>
          {pages.map(([label, Icon], i) => (
            <button
              key={label}
              aria-current={page === i ? 'page' : undefined}
              onClick={() => {
                go(i)
                window.scrollTo(0, 0)
              }}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>
        <div className="team">
          PrimeStack<small>Winter Hacks 2026</small>
        </div>
      </aside>
      <main>
        <header>
          <span>
            <MapPin size={15} /> Gwalior <ChevronRight size={15} />{' '}
            {pages[page][0]}
          </span>
          <button onClick={() => request()} disabled={busy}>
            <RotateCcw size={14} /> Refresh
          </button>
        </header>
        <div className="line title">
          <div>
            <small>
              SIMULATED DATA · V{plan.version} · {storage}
            </small>
            <h1>{page === 0 ? 'Winter relief' : pages[page][0]}</h1>
          </div>
          <div className="buttons">
            {[0, 2].includes(page) && (
              <button onClick={() => open('stock')}>
                <SlidersHorizontal size={16} /> Edit stock
              </button>
            )}
            {action && (
              <button className="primary" onClick={() => open(action)}>
                {action !== 'stock' && <Plus size={16} />}
                {titles[action]}
              </button>
            )}
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        {[0, 2, 4].includes(page) && (
          <section>
            {metrics.map(([Icon, label, value, detail]) => (
              <article key={label}>
                <div className="line">
                  {label}
                  <Icon size={19} />
                </div>
                <strong>{value}</strong>
                {detail}
              </article>
            ))}
          </section>
        )}
        {[0, 4].includes(page) && (
          <Strategy plan={plan} busy={busy} request={request} />
        )}
        {page === 0 && (
          <>
            <div className="layout">
              <article className="mapbox">
                <h2>
                  Relief map
                  <button
                    className="viewToggle"
                    aria-pressed={schematic}
                    onClick={() => setSchematic(!schematic)}
                  >
                    {schematic ? 'Show streets' : 'Grid view'}
                  </button>
                </h2>
                <ReliefMap rows={rows} select={open} schematic={schematic} />
                <div className="legend">
                  {[3, 2, 1].map((i) => (
                    <span key={i}>
                      <i style={{ background: colors[i] }} />
                      {tiers[i]}
                    </span>
                  ))}
                </div>
              </article>
              {table}
            </div>
            <DispatchLinks rows={rows} />
            <div className="layout">
              <Comparison rows={rows} />
              <Timeline items={history.slice(0, 5)} />
            </div>
          </>
        )}
        {page === 1 && table}
        {page === 2 && (
          <>
            <article>
              <h2>Blanket inventory</h2>
              <p>
                Stock includes all donations for this round, including blankets
                already delivered.
              </p>
              {Object.entries({
                'Available to allocate': stock - assigned,
                'Planned for pickup': assigned - reserved,
                'In transit': reserved - delivered,
                Delivered: delivered,
              }).map(([key, n]) => (
                <div className="entry" key={key}>
                  <b>{key}</b>
                  <span>{n} blankets</span>
                </div>
              ))}
            </article>
            <Timeline
              items={history.filter((e) =>
                ['stock', 'donate'].includes(e.action),
              )}
            />
          </>
        )}
        {page === 3 && (
          <article>
            <h2>
              Team roster <small>{free.length} available</small>
            </h2>
            {volunteers.map((v) => (
              <div key={v} className="entry">
                <b>{v}</b>
                <span>
                  {active(v)
                    ? 'In transit · ' + active(v).site.name
                    : offDuty.includes(v)
                      ? 'Off duty'
                      : 'Available'}
                </span>
                {active(v) ? (
                  <button onClick={() => go(4)}>View plan</button>
                ) : (
                  <button
                    disabled={busy}
                    onClick={() => request({ action: 'duty', volunteer: v })}
                  >
                    {offDuty.includes(v) ? 'Start shift' : 'End shift'}
                  </button>
                )}
              </div>
            ))}
          </article>
        )}
        {page === 4 && (
          <div className="layout">
            <Comparison rows={rows} />
            {table}
          </div>
        )}
        {page === 4 && <DispatchLinks rows={rows} />}
        {page === 5 && (
          <>
            <Verification key={plan.version} version={plan.version} />
            <Timeline items={history} />
          </>
        )}
        <footer>
          {[0, 1, 4].includes(page)
            ? 'Select a shelter to edit its request. Assigned loads stay fixed.'
            : 'Demo workspace · Use fictional data only.'}
          <button onClick={() => open('reset')}>Reset demo</button>
        </footer>
      </main>
      {dialog !== null && (
        <dialog ref={modal} onCancel={() => open(null)}>
          <form onSubmit={submit}>
            <div className="line">
              <h2>{current?.site.name || titles[dialog]}</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => open(null)}
              >
                <X size={16} />
              </button>
            </div>
            {current?.volunteer ? (
              <p>
                {current.quantity} blankets{' '}
                {current.delivered ? 'delivered by' : 'assigned to'}{' '}
                {current.volunteer}. This load is locked.
              </p>
            ) : (
              <>
                {dialog === 'reset' ? (
                  <p>
                    Restore sample data? This clears all changes and activity.
                  </p>
                ) : (
                  <>
                    {['addSite', 'donate', 'addVolunteer'].includes(dialog) && (
                      <label>
                        {dialog === 'donate'
                          ? 'Donor or group'
                          : dialog === 'addSite'
                            ? 'Shelter name'
                            : 'Volunteer name'}
                        <input name="name" maxLength="48" required />
                      </label>
                    )}
                    {dialog === 'addSite' && (
                      <div className="line">
                        <label>
                          Latitude
                          <input
                            name="lat"
                            type="number"
                            min="-85"
                            max="85"
                            step="any"
                            required
                            placeholder="26.231"
                          />
                        </label>
                        <label>
                          Longitude
                          <input
                            name="lng"
                            type="number"
                            min="-180"
                            max="180"
                            step="any"
                            required
                            placeholder="78.18"
                          />
                        </label>
                      </div>
                    )}
                    {dialog !== 'addVolunteer' && (
                      <label>
                        {dialog === 'donate'
                          ? 'Blankets donated'
                          : dialog === 'stock'
                            ? 'Total blankets, including dispatched stock'
                            : 'Blankets needed'}
                        <input
                          name="amount"
                          type="number"
                          min={current ? 0 : dialog === 'stock' ? reserved : 1}
                          max={
                            dialog === 'stock'
                              ? 10000
                              : dialog === 'donate'
                                ? 10000 - stock
                                : 1000
                          }
                          required
                          defaultValue={
                            current?.site.need ??
                            (dialog === 'stock' ? stock : '')
                          }
                        />
                      </label>
                    )}
                    {(current || dialog === 'addSite') && (
                      <label>
                        Priority
                        <select
                          name="priority"
                          defaultValue={current?.site.priority ?? 2}
                        >
                          {[3, 2, 1].map((i) => (
                            <option key={i} value={i}>
                              {tiers[i]}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </>
                )}
                <button disabled={busy} className="primary">
                  {dialog === 'reset'
                    ? 'Reset'
                    : dialog === 'addVolunteer'
                      ? 'Save volunteer'
                      : 'Recalculate plan'}
                  <ArrowRight size={16} />
                </button>
              </>
            )}
          </form>
        </dialog>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
