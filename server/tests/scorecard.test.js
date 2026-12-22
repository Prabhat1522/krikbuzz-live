import { describe, it, expect } from 'vitest';
import {
  formatOvers,
  calculateRunRate,
  getRunsBucket,
  scorePredictionBucket,
  computeInningsStats,
} from '../src/services/scorecard.js';

describe('scorecard unit helpers', () => {
  it('formats overs using legal balls only', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(14)).toBe('2.2');
    expect(formatOvers(36)).toBe('6.0');
  });

  it('calculates run rate correctly', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(12, 6)).toBe(12);
    expect(calculateRunRate(10, 4)).toBe(15);
    expect(calculateRunRate(50, 24)).toBe(12.5);
  });

  it('maps runs to buckets and scores predictions accurately', () => {
    expect(getRunsBucket(0)).toBe('0-5');
    expect(getRunsBucket(5)).toBe('0-5');
    expect(getRunsBucket(6)).toBe('6-10');
    expect(getRunsBucket(10)).toBe('6-10');
    expect(getRunsBucket(11)).toBe('11+');
    expect(getRunsBucket(24)).toBe('11+');

    // Exact = 10, Adjacent = 3, Distant = 0
    expect(scorePredictionBucket('0-5', '0-5')).toBe(10);
    expect(scorePredictionBucket('6-10', '6-10')).toBe(10);
    expect(scorePredictionBucket('11+', '11+')).toBe(10);
    expect(scorePredictionBucket('0-5', '6-10')).toBe(3);
    expect(scorePredictionBucket('6-10', '0-5')).toBe(3);
    expect(scorePredictionBucket('6-10', '11+')).toBe(3);
    expect(scorePredictionBucket('11+', '6-10')).toBe(3);
    expect(scorePredictionBucket('0-5', '11+')).toBe(0);
    expect(scorePredictionBucket('11+', '0-5')).toBe(0);
  });

  it('computes accurate batting, bowling, extras, and run rate with wides and wickets', () => {
    const balls = [
      {
        seq: 1, innings: 1, over: 1, ballInOver: 1, overDisplay: '0.1',
        runs: 4, extras: 0, extraType: null, totalRuns: 4, isLegal: true,
        isWicket: false, batter: 'R. Sharma', nonStriker: 'V. Kohli', bowler: 'M. Starc',
        battingTeam: 'India', bowlingTeam: 'Australia',
      },
      {
        seq: 2, innings: 1, over: 1, ballInOver: 2, overDisplay: '0.2',
        runs: 0, extras: 1, extraType: 'wide', totalRuns: 1, isLegal: false,
        isWicket: false, batter: 'R. Sharma', nonStriker: 'V. Kohli', bowler: 'M. Starc',
        battingTeam: 'India', bowlingTeam: 'Australia',
      },
      {
        seq: 3, innings: 1, over: 1, ballInOver: 2, overDisplay: '0.2',
        runs: 6, extras: 0, extraType: null, totalRuns: 6, isLegal: true,
        isWicket: false, batter: 'R. Sharma', nonStriker: 'V. Kohli', bowler: 'M. Starc',
        battingTeam: 'India', bowlingTeam: 'Australia',
      },
      {
        seq: 4, innings: 1, over: 1, ballInOver: 3, overDisplay: '0.3',
        runs: 0, extras: 0, extraType: null, totalRuns: 0, isLegal: true,
        isWicket: true, wicketType: 'bowled', dismissedPlayer: 'R. Sharma',
        batter: 'R. Sharma', nonStriker: 'V. Kohli', bowler: 'M. Starc',
        battingTeam: 'India', bowlingTeam: 'Australia',
      },
      {
        seq: 5, innings: 1, over: 1, ballInOver: 4, overDisplay: '0.4',
        runs: 0, extras: 1, extraType: 'legbye', totalRuns: 1, isLegal: true,
        isWicket: false, batter: 'S. Yadav', nonStriker: 'V. Kohli', bowler: 'M. Starc',
        battingTeam: 'India', bowlingTeam: 'Australia',
      },
    ];

    const stats = computeInningsStats(balls, 6);
    expect(stats.runs).toBe(12);
    expect(stats.wickets).toBe(1);
    expect(stats.legalBalls).toBe(4); // wide does NOT count as legal ball
    expect(stats.overs).toBe('0.4');
    expect(stats.runRate).toBe(18); // 12 * 6 / 4 = 18.0
    expect(stats.extras).toBe(2);
    expect(stats.extrasBreakdown.wides).toBe(1);
    expect(stats.extrasBreakdown.legByes).toBe(1);
    expect(stats.fours).toBe(1);
    expect(stats.sixes).toBe(1);

    const rohit = stats.batters.find((b) => b.name === 'R. Sharma');
    expect(rohit.runs).toBe(10);
    expect(rohit.balls).toBe(3); // wide did not count as a ball faced
    expect(rohit.out).toBe(true);
    expect(rohit.dismissal).toBe('b M. Starc');

    const starc = stats.bowlers.find((b) => b.name === 'M. Starc');
    expect(starc.overs).toBe('0.4');
    expect(starc.wickets).toBe(1);
    expect(starc.runsConceded).toBe(11); // legbye not charged to bowler
    expect(starc.wides).toBe(1);
  });
});
