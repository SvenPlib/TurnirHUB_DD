import { formatDate } from '../tournaments'

export default function TournamentList({ form, onChange, onSearch, onReset, onPage, loading, error, data }) {
  const fields = error?.status === 400 ? error.fields || {} : {}
  const pagination = data?.pagination
  const missingPage = pagination?.total > 0 && pagination.page > pagination.totalPages
  const denied = error?.status === 403
  return (
    <section className="card">
      <h1>Turnirji</h1>
      {!denied && <form onSubmit={onSearch}>
        {[
          ['sport', 'Šport', 'text'],
          ['location', 'Kraj', 'text'],
          ['date', 'Datum začetka', 'date'],
        ].map(([name, label, type]) => <label key={name}>
          {label}
          <input name={name} type={type} value={form[name]} onChange={(event) => onChange(name, event.target.value)}
            aria-invalid={!!fields[name]} aria-describedby={fields[name] ? `${name}-error` : undefined} />
          {fields[name] && <span className="error" id={`${name}-error`}>{fields[name]}</span>}
        </label>)}
        <label>Stanje prijav
          <select name="registrationState" value={form.registrationState} onChange={(event) => onChange('registrationState', event.target.value)}
            aria-invalid={!!fields.registrationState} aria-describedby={fields.registrationState ? 'registrationState-error' : undefined}>
            <option value="ALL">Vsa</option><option value="OPEN">Odprte</option><option value="CLOSED">Zaprte</option>
          </select>
          {fields.registrationState && <span className="error" id="registrationState-error">{fields.registrationState}</span>}
        </label>
        <div className="actions">
          <button type="submit">Išči</button>
          <button type="button" className="secondary" onClick={onReset}>Ponastavi filtre</button>
        </div>
      </form>}
      <div aria-live="polite" aria-busy={loading}>
        {loading ? <p className="muted">Nalaganje turnirjev ...</p> : error ? <div role="alert">
          <p className="error">{denied ? 'Dostop zavrnjen' : error.status === 400 ? error.message : 'Turnirjev ni mogoče naložiti. Poskusite znova.'}</p>
          {denied && <p>Nimate dovoljenja za ogled turnirjev.</p>}
          {fields.page && <p className="error">{fields.page}</p>}
        </div> : data && <>
          {pagination.total === 0 ? <p>Ni najdenih turnirjev</p> : missingPage ? <>
            <p>Zahtevana stran ne obstaja</p>
            <button type="button" onClick={() => onPage(1)}>Na prvo stran</button>
          </> : <ul className="list">
            {data.tournaments.map((tournament) => <li className="card" key={tournament.id}>
              <h2>{tournament.name}</h2>
              <p>{tournament.sport} · {tournament.location}</p>
              <p>Datum začetka: {formatDate(tournament.startDate)}</p>
              <p>{tournament.registrationState === 'OPEN' ? 'Prijave odprte' : 'Prijave zaprte'}</p>
            </li>)}
          </ul>}
        </>}
      </div>
      {pagination?.total > 0 && !error && <nav aria-label="Strani turnirjev" className="actions">
        <button type="button" disabled={loading || missingPage || pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>Prejšnja</button>
        <span>Stran {pagination.page} od {pagination.totalPages}</span>
        <button type="button" disabled={loading || pagination.page >= pagination.totalPages} onClick={() => onPage(pagination.page + 1)}>Naslednja</button>
      </nav>}
    </section>
  )
}
