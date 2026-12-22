import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { User } from '../models/User.js';
import { Match } from '../models/Match.js';

export function buildDemoInitialState(teams) {
  const batTeam = teams[0];
  const bowlTeam = teams[1];
  return {
    striker: batTeam.players[0],
    nonStriker: batTeam.players[1],
    bowler: bowlTeam.bowlers[0],
    nextBatterIdx: 2,
    bowlerIdx: 0,
    legalBallsInInnings: 0,
    legalBallsInOver: 0,
    runs: 0,
    wickets: 0,
    target: null,
    firstInningsRuns: null,
  };
}

export const DEMO_TEAMS = [
  {
    name: 'India',
    shortName: 'IND',
    color: '#0284c7',
    accent: '#38bdf8',
    flag: '🇮🇳',
    players: [
      'R. Sharma',
      'V. Kohli',
      'S. Yadav',
      'R. Pant',
      'H. Pandya',
      'R. Jadeja',
      'A. Patel',
      'J. Bumrah',
      'A. Singh',
      'M. Siraj',
      'K. Yadav',
    ],
    bowlers: ['J. Bumrah', 'A. Singh', 'H. Pandya', 'K. Yadav', 'M. Siraj', 'R. Jadeja'],
  },
  {
    name: 'Australia',
    shortName: 'AUS',
    color: '#eab308',
    accent: '#facc15',
    flag: '🇦🇺',
    players: [
      'T. Head',
      'M. Marsh',
      'S. Smith',
      'G. Maxwell',
      'M. Stoinis',
      'T. David',
      'J. Inglis',
      'P. Cummins',
      'M. Starc',
      'A. Zampa',
      'J. Hazlewood',
    ],
    bowlers: ['M. Starc', 'P. Cummins', 'J. Hazlewood', 'A. Zampa', 'M. Stoinis', 'G. Maxwell'],
  },
];

export async function ensureSeedData() {
  // 1. Seed admin user
  let admin = await User.findOne({ email: config.adminEmail });
  if (!admin) {
    const passwordHash = await bcrypt.hash(config.adminPassword, 10);
    admin = await User.create({
      name: config.adminName,
      email: config.adminEmail,
      passwordHash,
      role: 'admin',
    });
  }

  // 2. Seed always-live demo match (slug: "demo")
  let demo = await Match.findOne({ slug: 'demo' });
  if (!demo) {
    demo = await Match.create({
      slug: 'demo',
      title: 'India vs Australia — Live T6 Thriller',
      shortTitle: 'IND vs AUS',
      series: 'Krikbuzz Live Demo Cup',
      venue: 'Wankhede Stadium, Mumbai',
      status: 'live',
      oversLimit: config.demoOversPerInnings,
      teams: DEMO_TEAMS,
      toss: { winner: 'India', decision: 'bat' },
      currentCycle: 1,
      currentInnings: 1,
      lastSeq: 0,
      isDemo: true,
      autoSimulate: true,
      simulationState: buildDemoInitialState(DEMO_TEAMS),
    });
  }

  // 3. Seed an upcoming match fixture so the match switcher feels authentic
  const upcomingExists = await Match.findOne({ slug: 'eng-sa-t20' });
  if (!upcomingExists) {
    await Match.create({
      slug: 'eng-sa-t20',
      title: 'England vs South Africa — 2nd T20I',
      shortTitle: 'ENG vs SA',
      series: 'Champions Bilateral Series',
      venue: "Lord's, London",
      status: 'upcoming',
      oversLimit: 20,
      teams: [
        {
          name: 'England',
          shortName: 'ENG',
          color: '#dc2626',
          accent: '#f87171',
          flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
          players: ['J. Buttler', 'P. Salt', 'W. Jacks', 'H. Brook', 'L. Livingstone', 'S. Curran'],
          bowlers: ['J. Archer', 'M. Wood', 'A. Rashid', 'S. Curran'],
        },
        {
          name: 'South Africa',
          shortName: 'SA',
          color: '#16a34a',
          accent: '#4ade80',
          flag: '🇿🇦',
          players: ['Q. de Kock', 'A. Markram', 'H. Klaasen', 'D. Miller', 'T. Stubbs', 'M. Jansen'],
          bowlers: ['K. Rabada', 'A. Nortje', 'M. Jansen', 'K. Maharaj'],
        },
      ],
      toss: { winner: '', decision: 'bat' },
      isDemo: false,
      autoSimulate: false,
      startsAt: new Date(Date.now() + 1000 * 60 * 60 * 5),
      simulationState: {},
    });
  }

  return { admin, demo };
}
