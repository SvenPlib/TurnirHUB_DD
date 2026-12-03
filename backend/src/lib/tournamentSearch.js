const PAGE_SIZE = 20;
const QUERY_KEYS = ['sport', 'location', 'date', 'registrationState', 'page'];

function parseTournamentQuery(query = {}) {
  const fields = Object.create(null);
  const values = {};
  for (const key of Object.keys(query)) {
    if (!QUERY_KEYS.includes(key)) {
      fields[key] = 'Nepodprt parameter';
    } else if (typeof query[key] !== 'string') {
      fields[key] = 'Parameter mora biti en sam niz';
    } else {
      values[key] = query[key].trim();
    }
  }

  const date = values.date || '';
  let startDate = null;
  if (date) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && !date.startsWith('0000')) {
      const parsed = new Date(`${date}T00:00:00.000Z`);
      if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date) {
        startDate = parsed;
      }
    }
    if (!startDate) fields.date = 'Vnesite veljaven datum v obliki YYYY-MM-DD';
  }

  const registrationState = values.registrationState || 'ALL';
  if (!['ALL', 'OPEN', 'CLOSED'].includes(registrationState)) {
    fields.registrationState = 'Izberite ALL, OPEN ali CLOSED';
  }

  const page = values.page === undefined ? 1 : Number(values.page);
  if (values.page !== undefined &&
      (!/^\d+$/.test(values.page) || !Number.isSafeInteger(page) || page < 1)) {
    fields.page = 'Stran mora biti pozitivno celo število v varnem številskem obsegu';
  }

  return {
    fields,
    filters: {
      sport: values.sport || '',
      location: values.location || '',
      startDate,
      registrationState,
    },
    page,
  };
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function buildTournamentWhere(filters, now) {
  const where = { status: { notIn: ['DRAFT', 'CANCELLED'] } };
  // PostgreSQL uporablja ILIKE tudi za equals z mode: insensitive.
  if (filters.sport) where.sport = { equals: escapeLike(filters.sport), mode: 'insensitive' };
  if (filters.location) {
    // Prisma contains uporablja LIKE: uporabniške %, _ in \ obravnavamo dobesedno.
    const location = escapeLike(filters.location);
    where.location = { contains: location, mode: 'insensitive' };
  }
  if (filters.startDate) where.startDate = filters.startDate;
  if (filters.registrationState === 'OPEN') {
    where.AND = [{ status: 'REGISTRATION_OPEN', registrationDeadline: { gt: now } }];
  } else if (filters.registrationState === 'CLOSED') {
    where.OR = [
      { status: { not: 'REGISTRATION_OPEN' } },
      { registrationDeadline: { lte: now } },
    ];
  }
  return where;
}

function registrationState(tournament, now) {
  return tournament.status === 'REGISTRATION_OPEN' && tournament.registrationDeadline > now
    ? 'OPEN' : 'CLOSED';
}

function tournamentPagination(page, total) {
  return { page, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) };
}

module.exports = {
  PAGE_SIZE,
  parseTournamentQuery,
  buildTournamentWhere,
  registrationState,
  tournamentPagination,
};
