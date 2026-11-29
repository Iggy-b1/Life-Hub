import { FormEvent, useState } from 'react';
import { save, remove } from './lib/db';
import { useKind } from './lib/hooks';
import { award } from './lib/xp';
import type { V } from './Vehicles';
type Row = { id: string; data: any };
// L/100 km is measured between full-tank fills: litres added since the last full fill, over the distance driven.
function consumption(fills: Row[]) {
  const out: number[] = []; let prev: number | null = null, litres = 0;
  for (const f of fills) {
    if (prev === null) { if (f.data.full) { prev = f.data.km; litres = 0; } continue; }
    litres += f.data.litres;
    if (f.data.full) { const d = f.data.km - prev; if (d > 0) out.push((litres / d) * 100); prev = f.data.km; litres = 0; }
  }
  return out;
}
const fd = (e: FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
const sum = (r: Row[], k: string) => r.reduce((t, x) => t + (+x.data[k] || 0), 0);

export default function VehicleLogs({ v }: { v: { id: string; d: V } }) {
  const mine = (rows: Row[]) => rows.filter((x) => x.data.vehicleId === v.id);
  const fuel = mine(useKind('fuel')).sort((a, b) => a.data.km - b.data.km), mods = mine(useKind('mod')).sort((a, b) => String(b.data.date).localeCompare(String(a.data.date))), svc = mine(useKind('service'));
  const [tab, setTab] = useState<'' | 'fuel' | 'mod'>(''), c = consumption(fuel), avg = c.length ? c.reduce((a, b) => a + b, 0) / c.length : 0;
  async function addFuel(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const frm = e.currentTarget, f = fd(e), km = +f.km || 0;
    await save('vehicles', 'fuel', { vehicleId: v.id, date: f.date, litres: +f.litres || 0, cost: +f.cost || 0, km, full: !!f.full, at: new Date().toISOString() });
    if (km > v.d.odo) await save('vehicles', 'vehicle', { ...v.d, odo: km }, v.id); await award('vehicles', 'fuel log', 5); frm.reset();
  }
  async function addMod(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const frm = e.currentTarget, f = fd(e);
    await save('vehicles', 'mod', { vehicleId: v.id, date: f.date, desc: f.desc.trim(), cost: +f.cost || 0, at: new Date().toISOString() }); frm.reset();
  }
  return <div className="vlogs"><div className="row"><small className="dim">Running costs: service ${sum(svc, 'cost').toFixed(0)}, fuel ${sum(fuel, 'cost').toFixed(0)}, modifications ${sum(mods, 'cost').toFixed(0)}. Total ${(sum(svc, 'cost') + sum(fuel, 'cost') + sum(mods, 'cost')).toFixed(0)}</small></div>
    <div className="acts"><button className={tab === 'fuel' ? 'primary' : 'link'} onClick={() => setTab(tab === 'fuel' ? '' : 'fuel')}>Fuel ({fuel.length})</button>
      <button className={tab === 'mod' ? 'primary' : 'link'} onClick={() => setTab(tab === 'mod' ? '' : 'mod')}>Modifications ({mods.length})</button></div>
    {tab === 'fuel' && <><form className="grid2" onSubmit={addFuel}><input name="date" type="date" required aria-label="Date" /><input name="km" type="number" min={0} placeholder="Odometer km" required />
      <input name="litres" type="number" step="0.01" min={0} placeholder="Litres" required /><input name="cost" type="number" step="0.01" min={0} placeholder="Cost $" required />
      <label className="row" style={{ justifyContent: 'flex-start' }}><input type="checkbox" name="full" defaultChecked style={{ width: 'auto' }} /> Filled to full</label><button className="primary">Save fill-up</button></form>
      <p>{c.length ? `Average ${avg.toFixed(1)} L/100 km, last fill ${c[c.length - 1].toFixed(1)}` : 'Fill to full twice in a row and your L/100 km appears here.'}</p>
      <ul className="log">{[...fuel].reverse().map((x) => <li key={x.id}><div className="row"><span><b>{x.data.date}</b> {x.data.litres} L, ${x.data.cost}, {x.data.km} km{x.data.full ? '' : ' (partial)'}</span><button className="link" onClick={() => remove(x.id)}>Delete</button></div></li>)}</ul></>}
    {tab === 'mod' && <><form className="grid2" onSubmit={addMod}><input name="date" type="date" required aria-label="Date" /><input name="desc" placeholder="What was changed" required />
      <input name="cost" type="number" step="0.01" min={0} placeholder="Cost $" /><button className="primary">Save modification</button></form>
      <ul className="log">{mods.map((x) => <li key={x.id}><div className="row"><span><b>{x.data.date}</b> {x.data.desc}{x.data.cost ? `, $${x.data.cost}` : ''}</span><button className="link" onClick={() => remove(x.id)}>Delete</button></div></li>)}</ul></>}</div>;
}
