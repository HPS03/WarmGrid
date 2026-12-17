import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Flame, RotateCcw, Package, MapPin, Truck, HeartHandshake, SlidersHorizontal, ArrowRight, X } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './style.css'

const tiers = ['', 'Standard', 'High', 'Critical']
const colors = ['', '#258473', '#b4670d', '#c23f2a']

function ReliefMap({rows, select}) {
  const element = useRef()
  useEffect(() => {
    const map = L.map(element.current, {scrollWheelZoom:false, zoomSnap:0.25})
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map)
    const status = L.control({position:'topright'})
    status.onAdd = () => {
      const label = L.DomUtil.create('div', 'fallback')
      label.textContent = 'Map unavailable · shelter positions only'
      return label
    }
    tiles.once('tileerror', () => status.addTo(map))
    const points = rows.map(({site}) => [site.lat, site.lng])
    const fit = () => map.invalidateSize().fitBounds(points, {padding:[45,45]})
    const observer = new ResizeObserver(fit)
    observer.observe(element.current)
    fit()
    rows.forEach(({site,quantity}, i) => {
      const icon = L.divIcon({className:'', iconSize:[36,36],
        html:'<span class="pin" style="background:'+colors[site.priority]+'">'+(i+1)+'</span>'})
      L.marker(points[i], {icon,title:site.name}).addTo(map)
        .bindTooltip(site.name+' · '+quantity+'/'+site.need)
        .on('click', () => select(i))
    })
    return () => {observer.disconnect(); map.remove()}
  }, [rows])
  return <div ref={element} className="map" aria-label="Shelters in Gwalior" />
}

function App() {
  const [plan,setPlan] = useState(null)
  const [dialog,open] = useState(null)
  const [error,warn] = useState('')
  const [busy,setBusy] = useState(false)
  const modal = useRef()
  useEffect(() => { request() }, [])
  useEffect(() => { if(dialog !== null) modal.current?.showModal() },[dialog])

  async function request(command) {
    setBusy(true)
    warn('')
    try {
      const result = await fetch('/api/plan',command ? {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...command,version:plan.version})
      } : {})
      if(result.status === 409) {
        setPlan(await (await fetch('/api/plan')).json())
        warn('The plan changed. Check the latest assignments and try again.')
      } else if(result.ok) setPlan(await result.json())
      else warn('Update rejected. Check stock and committed deliveries.')
    } catch { warn('Cannot reach the planner. Check the Java server and refresh.') }
    finally { open(null); setBusy(false) }
  }

  if(!plan) return <main>{error || 'Loading relief plan…'}</main>
  const {rows,stock,volunteers} = plan
  const total = fn => rows.reduce((n,row)=>n+fn(row),0)
  const need = total(r=>r.site.need)
  const assigned = total(r=>r.quantity)
  const reserved = total(r=>r.volunteer?r.quantity:0)
  const free = volunteers.filter(v=>!rows.some(r=>r.volunteer===v && !r.delivered))
  const current = rows[dialog]
  const metrics = [
    [Package,'Total stock',stock,(stock-assigned)+' unallocated'],
    [HeartHandshake,'Blankets allocated',assigned,need ? Math.round(100*assigned/need)+'% of demand' : 'No requests'],
    [MapPin,'Unmet demand',need-assigned,rows.filter(r=>r.quantity<r.site.need).length+' shelters short'],
    [Truck,'In transit',reserved-total(r=>r.delivered?r.quantity:0),total(r=>r.delivered?r.quantity:0)+' delivered']
  ]

  function submit(e) {
    e.preventDefault()
    const values = new FormData(e.currentTarget)
    request({action:current?'edit':dialog, id:current?dialog:null,
      amount:Number(values.get('amount')), priority:Number(values.get('priority'))})
  }

  return <>
    <header><nav><b><Flame fill="#ff8458" color="#ff8458"/>WarmGrid</b>
      <span>PrimeStack &nbsp; / &nbsp; Winter Hacks</span>
      <button onClick={()=>request()} disabled={busy}><RotateCcw size={15}/> Refresh</button>
    </nav></header>
    <main>
      <div className="line"><div><small>GWALIOR &nbsp; / &nbsp; SIMULATED DATA</small>
        <h1>Winter relief</h1></div>
        <button className="primary" onClick={()=>open('stock')}><SlidersHorizontal size={16}/> Edit stock</button>
      </div>
      {error && <p role="alert">{error}</p>}
      <section>{metrics.map(([Icon,label,value,detail])=><article key={label}>
        <div className="line">{label}<Icon size={19}/></div><strong>{value}</strong>{detail}
      </article>)}</section>
      <div className="layout">
        <article className="mapbox">
          <h2>Relief map</h2>
          <ReliefMap rows={rows} select={open}/>
          <div className="legend">{[3,2,1].map(i=><span key={i}><i style={{background:colors[i]}}/>{tiers[i]}</span>)}</div>
        </article>
        <article className="list">
          <h2>Distribution plan <small>V{plan.version}</small></h2>
          <div className="row labels"><span>Shelter</span><span>Plan / need</span><span>Dispatch</span></div>
          {rows.map(({site,quantity,volunteer,delivered,previous},id)=>
            <div className="row" key={site.name}>
              <button className="site" onClick={()=>open(id)}><em>{id+1}</em>
                <div>{site.name}<small style={{color:colors[site.priority]}}>{tiers[site.priority]}</small></div>
              </button>
              <div><b>{quantity}</b> / {site.need}
                {quantity!==previous && <small>Was {previous}</small>}</div>
              {volunteer ? <div>{volunteer}{delivered?<small>Delivered</small>:
                <button disabled={busy} onClick={()=>request({action:'deliver',id,volunteer})}>Mark delivered</button>}</div> :
                quantity ? <select disabled={busy||!free.length} aria-label={'Assign '+site.name} value=""
                  onChange={e=>request({action:'claim',id,volunteer:e.target.value})}>
                  <option disabled value="">{free.length?'Assign':'All busy'}</option>
                  {free.map(v=><option key={v}>{v}</option>)}</select> : 'Waiting'}
            </div>)}
        </article>
      </div>
      <footer>Choose a shelter to edit demand. Assigned loads stay fixed.
        <button onClick={()=>open('reset')}>Reset demo</button></footer>
    </main>
    {dialog!==null && <dialog ref={modal} onCancel={()=>open(null)}>
      <form onSubmit={submit}>
        <div className="line"><h2>{current?.site.name || (dialog==='reset'?'Reset demo?':'Update stock')}</h2>
          <button type="button" aria-label="Close" onClick={()=>open(null)}><X size={16}/></button></div>
        {current?.volunteer ? <p>{current.quantity} blankets {current.delivered?'delivered by':'assigned to'} {current.volunteer}. This load is locked.</p> : <>
          {dialog==='reset' ? <p>Restore the sample plan and remove all assignments?</p> : <>
            <label>{current?'Blankets needed':'Total blankets, including dispatched stock'}
              <input name="amount" type="number" min={current?0:reserved} max={current?1000:10000} required defaultValue={current?.site.need ?? stock}/></label>
            {current && <label>Priority<select name="priority" defaultValue={current.site.priority}>
              {[3,2,1].map(i=><option key={i} value={i}>{tiers[i]}</option>)}</select></label>}
          </>}
          <button disabled={busy} className="primary">{dialog==='reset'?'Reset':'Recalculate plan'}<ArrowRight size={16}/></button>
        </>}
      </form>
    </dialog>}
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
