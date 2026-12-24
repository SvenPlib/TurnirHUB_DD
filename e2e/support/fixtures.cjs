const { randomUUID } = require('node:crypto');
const { test: base, expect } = require('@playwright/test');
const { databaseUrl, validateDatabaseUrl } = require('./environment.cjs');
const { backendRequire, createDatabase } = require('./db.cjs');

// Vsak klic ustvari svoj nabor zapisov; ni globalnega seeda ali ponastavljanja tabel.
function createTestData() {
  const url = databaseUrl();
  const db = createDatabase(url);
  const prefix = randomUUID();
  const users = new Map();
  const teams = new Set();
  const tournaments = new Set();
  const registrationEmails = new Set();
  const guard = () => validateDatabaseUrl(url);
  const own = (set, id) => {
    if (!set.has(id)) throw new Error('Fixture lahko uporablja samo svoje zapise.');
  };

  return {
    registrationUser() {
      const email = `${prefix}-${randomUUID()}@e2e.invalid`;
      registrationEmails.add(email);
      return { email, displayName: 'E2E novi igralec', password: `E2e-${randomUUID()}` };
    },
    async createUser({ role = 'PLAYER', displayName = 'E2E igralec' } = {}) {
      guard();
      if (!['PLAYER', 'ORGANIZER', 'ADMIN'].includes(role)) throw new Error('Neveljavna testna vloga.');
      const password = `E2e-${randomUUID()}`;
      const passwordHash = await backendRequire('bcrypt').hash(password, 10);
      const user = await db.user.create({ data: {
        email: `${prefix}-${users.size}@e2e.invalid`, displayName, role, passwordHash,
      } });
      users.set(user.id, user.role);
      return { id: user.id, email: user.email, displayName, role, password };
    },
    async createTeam(captain, members = []) {
      guard();
      own(users, captain.id);
      for (const member of members) own(users, member.id);
      const team = await db.team.create({ data: {
        name: `E2E ekipa ${prefix}-${teams.size}`, sport: 'Košarka', captainId: captain.id,
        members: { create: [...new Set([captain.id, ...members.map((m) => m.id)])].map((userId) => ({ userId })) },
      } });
      teams.add(team.id);
      return team;
    },
    async createTournament(organizer, { status = 'REGISTRATION_OPEN' } = {}) {
      guard();
      own(users, organizer.id);
      if (users.get(organizer.id) !== 'ORGANIZER') throw new Error('Potreben je organizator.');
      const now = Date.now();
      const tournament = await db.tournament.create({ data: {
        organizerId: organizer.id, name: `E2E liga ${prefix}-${tournaments.size}`,
        sport: 'Košarka', format: 'ROUND_ROBIN', location: 'Ljubljana',
        startDate: new Date(new Date(now + 30 * 86400000).toISOString().slice(0, 10)),
        registrationDeadline: new Date(now + 20 * 86400000),
        maxTeams: 2, minPlayersPerTeam: 1, pointsWin: 3, pointsDraw: 1, pointsLoss: 0, status,
      } });
      tournaments.add(tournament.id);
      return tournament;
    },
    async createRegistration(tournament, team, status = 'APPROVED') {
      guard(); own(tournaments, tournament.id); own(teams, team.id);
      return db.registration.create({ data: { tournamentId: tournament.id, teamId: team.id, status } });
    },
    async createMatch(tournament, home, away) {
      guard(); own(tournaments, tournament.id); own(teams, home.id); own(teams, away.id);
      return db.match.create({ data: { tournamentId: tournament.id, homeTeamId: home.id,
        awayTeamId: away.id, round: 1, position: 0, status: 'SCHEDULED' } });
    },
    async dispose() {
      try {
        guard();
        await db.$transaction(async (tx) => {
          // Zajame tudi zapise, ki jih bo isti uporabnik ustvaril prek brskalnika.
          await tx.tournament.deleteMany({ where: { organizerId: { in: [...users.keys()] } } });
          await tx.team.deleteMany({ where: { captainId: { in: [...users.keys()] } } });
          await tx.user.deleteMany({ where: { OR: [
            { id: { in: [...users.keys()] } }, { email: { in: [...registrationEmails] } },
          ] } });
        });
      } finally { await db.$disconnect(); }
    },
  };
}

const test = base.extend({
  testData: async ({}, use) => {
    const data = createTestData();
    try { await use(data); } finally { await data.dispose(); }
  },
});

module.exports = { test, expect, createTestData };
