import { Team, LeagueTableRow, MatchLiveStats, CwcCardEvent } from '../../types';
import { getFitnessEffect } from '../staffService';
import { checkDerbyMatch } from './derbyRegistry';
import { getConditionMultiplier } from '../tacticsService';
import { getCwcFairPlayPenalty } from './cwcFairPlayHelper';

/**
 * Fast Poisson-based macro-simulation for distant AI-only leagues.
 * Executes in ~0.01ms per match (85-90% faster than full simulation)
 * while maintaining authentic football scorelines, standings, and top scorer statistics.
 */
export const simulateMacroMatch = (
    homeTeam: Team,
    awayTeam: Team,
    homeTableRow?: LeagueTableRow,
    awayTableRow?: LeagueTableRow,
    isCupMatch: boolean = false,
    aggregateContext?: { firstLegHomeScore: number; firstLegAwayScore: number },
    options?: { isNeutralVenue?: boolean; skipExtraTime?: boolean }
): {
    homeScore: number;
    awayScore: number;
    ninetyMinScore: { home: number; away: number };
    events: string[];
    scorers: { playerId: number; playerName: string; minute: number }[];
    penalties?: { home: number; away: number };
    cardEvents: CwcCardEvent[];
    fairPlayDelta: { home: number; away: number };
    stats: MatchLiveStats;
} => {
    const derbyInfo = checkDerbyMatch(homeTeam, awayTeam);

    // 1. Fast calculation of attacking, midfield & defensive power driven by real squad ratings & fatigue
    const getQuickRatings = (team: Team) => {
        if (!team.squad || team.squad.length === 0) {
            const fb = team.squadPower?.overall || 70;
            return { att: fb, mid: fb, def: fb, avgOvr: fb, gkRating: fb };
        }

        const active = team.squad.filter(p => !p.isInjured && !p.isSuspended);
        const pool = active.length >= 11 ? active : team.squad;
        const ranked = pool
            .map(p => ({ p, eff: p.rating * getConditionMultiplier(p.condition ?? 100) }))
            .sort((a, b) => b.eff - a.eff);
        const top11 = ranked.length > 11 ? ranked.slice(0, 11) : ranked;

        let attSum = 0, attCount = 0;
        let midSum = 0, midCount = 0;
        let defSum = 0, defCount = 0;
        let totalSum = 0;
        let gkRating = 70;

        for (const { p, eff } of top11) {
            totalSum += eff;
            if (p.position === 'DEL') {
                attSum += eff;
                attCount++;
            } else if (p.position === 'CEN') {
                midSum += eff;
                midCount++;
            } else if (p.position === 'POR') {
                gkRating = eff;
                defSum += eff;
                defCount++;
            } else {
                defSum += eff;
                defCount++;
            }
        }

        const avgOvr = totalSum / Math.max(1, top11.length);
        const attBase = attCount > 0 ? attSum / attCount : (team.squadPower?.attack || avgOvr);
        const midBase = midCount > 0 ? midSum / midCount : (team.squadPower?.midfield || avgOvr);
        const defBase = defCount > 0 ? defSum / defCount : (team.squadPower?.defense || avgOvr);

        return {
            att: attBase * 0.65 + avgOvr * 0.35,
            mid: midBase,
            def: defBase * 0.65 + avgOvr * 0.35,
            avgOvr,
            gkRating
        };
    };

    const homeRatings = getQuickRatings(homeTeam);
    const awayRatings = getQuickRatings(awayTeam);

    const getFormDelta = (row?: LeagueTableRow) => {
        if (!row || !row.form || row.form.length === 0) return 0;
        return row.form.slice(0, 3).reduce((acc, r) => acc + (r === 'W' ? 0.08 : r === 'L' ? -0.05 : 0), 0);
    };

    // Exponential Poisson model calibrated to reflect true club hierarchy
    // On neutral-venue finals, suppress artificial home boost (+3.2 / -1.8)
    const isNeutral = Boolean(options?.isNeutralVenue);
    const homeBias = isNeutral ? 0.5 : 3.2;
    const awayBias = isNeutral ? 0.5 : -1.8;
    const homePrestige = ((homeTeam.coach?.prestige ?? 75) - 75) * 0.05;
    const awayPrestige = ((awayTeam.coach?.prestige ?? 75) - 75) * 0.05;
    const cupSlope = isCupMatch ? 0.076 : 0.054;
    const baseLambda = isNeutral ? 1.18 : 1.32;
    const awayBaseLambda = isNeutral ? 1.18 : 1.04;

    const midWeight = isCupMatch ? 0.42 : 0.35;
    const homePowerDiff = (homeRatings.att - awayRatings.def) + (homeRatings.mid - awayRatings.mid) * midWeight + (homePrestige - awayPrestige) + homeBias;
    const awayPowerDiff = (awayRatings.att - homeRatings.def) + (awayRatings.mid - homeRatings.mid) * midWeight + (awayPrestige - homePrestige) + awayBias;

    const homeLambda = Math.max(0.18, Math.min(4.3, baseLambda * Math.exp(homePowerDiff * cupSlope) + getFormDelta(homeTableRow)));
    const awayLambda = Math.max(0.14, Math.min(4.0, awayBaseLambda * Math.exp(awayPowerDiff * cupSlope) + getFormDelta(awayTableRow)));

    // Knuth's algorithm for Poisson random variable
    const samplePoisson = (lambda: number): number => {
        const L = Math.exp(-lambda);
        let k = 0;
        let p = 1;
        do {
            k++;
            p *= Math.random();
        } while (p > L && k < 12);
        return Math.min(8, k - 1);
    };

    let homeScore = samplePoisson(homeLambda);
    let awayScore = samplePoisson(awayLambda);

    const scorers: { playerId: number; playerName: string; minute: number }[] = [];

    const cardEvents: CwcCardEvent[] = [];
    const fairPlayDelta = { home: 0, away: 0 };

    // Award appearances, minutes, cards, and fatigue drain to top 11 active squad members (resets streak for rotated players)
    const processMacroSquadParticipation = (team: Team, concededGoals: number, side: 'home' | 'away') => {
        if (!team.squad || team.squad.length === 0) return;
        const { fatigueResistancePct } = getFitnessEffect(team.clubStaff?.fitnessCoach);
        const fatigueMitigation = fatigueResistancePct / 100;

        const available = team.squad.filter(p => !p.isInjured && !p.isSuspended);
        const pool = available.length >= 11 ? available : team.squad;
        const starters = [...pool]
            .sort((a, b) => (b.rating * getConditionMultiplier(b.condition ?? 100)) - (a.rating * getConditionMultiplier(a.condition ?? 100)))
            .slice(0, 11);
        const starterIds = new Set(starters.map(p => p.id));

        starters.forEach(p => {
            p.stats = p.stats ? { ...p.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
            p.stats.appearances += 1;
            p.stats.minutes += 90;
            if (Math.random() < 0.005) {
                const cardRoll = Math.random();
                const cardType: CwcCardEvent['type'] = cardRoll < 0.45 ? 'SECOND_YELLOW' : cardRoll < 0.85 ? 'DIRECT_RED' : 'YELLOW_AND_DIRECT_RED';
                p.stats.redCards += 1;
                if (cardType !== 'DIRECT_RED') p.stats.yellowCards += 1;
                cardEvents.push({ teamId: team.id, playerId: p.id, week: 0, type: cardType });
                fairPlayDelta[side] += getCwcFairPlayPenalty(cardType);
            } else if (Math.random() < 0.14) {
                p.stats.yellowCards += 1;
                cardEvents.push({ teamId: team.id, playerId: p.id, week: 0, type: 'YELLOW' });
                fairPlayDelta[side] += getCwcFairPlayPenalty('YELLOW');
            }
            const prevStreak = p.consecutiveMatches ?? 0;
            // Distant AI leagues auto-rotate moderately; cap macro fatigue so long 38-game leagues don't collapse vs short leagues
            const drain = (12 + Math.min(5, prevStreak * 1.5)) * (1 - fatigueMitigation);
            p.condition = Math.round(Math.max(35, (p.condition ?? 100) - drain));
            p.consecutiveMatches = prevStreak + 1;
        });

        team.squad.forEach(p => {
            if (!starterIds.has(p.id)) {
                p.consecutiveMatches = 0;
            }
        });

        if (concededGoals === 0) {
            const gk = starters.find(p => p.position === 'POR') || team.squad.find(p => p.position === 'POR') || starters[0];
            if (gk) {
                gk.stats = gk.stats ? { ...gk.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
                gk.stats.cleanSheets = (gk.stats.cleanSheets || 0) + 1;
            }
        }
    };

    processMacroSquadParticipation(homeTeam, awayScore, 'home');
    processMacroSquadParticipation(awayTeam, homeScore, 'away');

    // Weighted goal and assist assignment based on player ratings
    const assignGoals = (team: Team, count: number) => {
        if (count <= 0 || !team.squad || team.squad.length === 0) return;
        const attackers = team.squad.filter(p => p.position === 'DEL' || p.position === 'CEN');
        const pool = attackers.length > 0 ? attackers : team.squad;

        // Weight exponentially by rating: rating 85 gets ~3.5x weight of rating 70
        const weights = pool.map(p => Math.pow(Math.max(45, p.rating) - 40, 2.5));
        const totalWeight = weights.reduce((sum, w) => sum + w, 0);

        for (let i = 0; i < count; i++) {
            const minute = Math.floor(Math.random() * 90) + 1;
            let rand = Math.random() * totalWeight;
            let scorer = pool[0];
            for (let j = 0; j < pool.length; j++) {
                rand -= weights[j];
                if (rand <= 0) {
                    scorer = pool[j];
                    break;
                }
            }

            scorer.stats = scorer.stats ? { ...scorer.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
            scorer.stats.goals++;
            scorers.push({ playerId: scorer.id, playerName: scorer.name, minute });

            // Assign assist in ~65% of goals
            if (Math.random() < 0.65 && pool.length > 1) {
                const assisterCandidates = team.squad.filter(p => p.id !== scorer.id && (p.position === 'CEN' || p.position === 'DEL' || p.position === 'DEF'));
                if (assisterCandidates.length > 0) {
                    const assisterWeights = assisterCandidates.map(p => Math.pow(Math.max(45, p.rating) - 40, 2));
                    const totalAssisterWeight = assisterWeights.reduce((s, w) => s + w, 0);
                    let aRand = Math.random() * totalAssisterWeight;
                    let assister = assisterCandidates[0];
                    for (let k = 0; k < assisterCandidates.length; k++) {
                        aRand -= assisterWeights[k];
                        if (aRand <= 0) {
                            assister = assisterCandidates[k];
                            break;
                        }
                    }
                    assister.stats = assister.stats ? { ...assister.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
                    assister.stats.assists++;
                }
            }
        }
    };

    assignGoals(homeTeam, homeScore);
    assignGoals(awayTeam, awayScore);

    const ninetyMinScore = { home: homeScore, away: awayScore };
    let penaltiesResult: { home: number; away: number } | undefined;
    const isTied = aggregateContext
        ? (aggregateContext.firstLegAwayScore + homeScore === aggregateContext.firstLegHomeScore + awayScore)
        : (homeScore === awayScore);

    if (isCupMatch && isTied) {
        if (!options?.skipExtraTime) {
            const etHomeGoals = samplePoisson(homeLambda * 0.28);
            const etAwayGoals = samplePoisson(awayLambda * 0.28);
            if (etHomeGoals > 0) {
                homeScore = Math.min(8, homeScore + etHomeGoals);
                assignGoals(homeTeam, etHomeGoals);
            }
            if (etAwayGoals > 0) {
                awayScore = Math.min(8, awayScore + etAwayGoals);
                assignGoals(awayTeam, etAwayGoals);
            }
        }

        const isStillTied = aggregateContext
            ? (aggregateContext.firstLegAwayScore + homeScore === aggregateContext.firstLegHomeScore + awayScore)
            : (homeScore === awayScore);

        if (isStillTied) {
            const penSkillWeight = isNeutral || isCupMatch ? 0.011 : 0.006;
            const homePenProb = Math.max(0.58, Math.min(0.88, 0.73 + (homeRatings.avgOvr - awayRatings.gkRating) * penSkillWeight));
            const awayPenProb = Math.max(0.58, Math.min(0.88, 0.73 + (awayRatings.avgOvr - homeRatings.gkRating) * penSkillWeight));

            let homePens = 0;
            let awayPens = 0;
            for (let k = 0; k < 5; k++) {
                if (Math.random() < homePenProb) homePens++;
                if (Math.random() < awayPenProb) awayPens++;
            }
            let suddenDeath = 0;
            while (homePens === awayPens && suddenDeath < 20) {
                if (Math.random() < homePenProb) homePens++;
                if (Math.random() < awayPenProb) awayPens++;
                suddenDeath++;
            }
            if (homePens === awayPens) {
                if (Math.random() < (homePenProb / (homePenProb + awayPenProb))) homePens++;
                else awayPens++;
            }
            penaltiesResult = { home: homePens, away: awayPens };
        }
    }

    const macroPossession = Math.round(Math.max(25, Math.min(75, 50 + (homePowerDiff * 1.5))));
    const macroHomeShots = Math.max(homeScore, Math.round(homeLambda * 3 + (Math.random() * 2)));
    const macroAwayShots = Math.max(awayScore, Math.round(awayLambda * 3 + (Math.random() * 2)));

    return {
        homeScore,
        awayScore,
        ninetyMinScore,
        events: [],
        scorers,
        penalties: penaltiesResult,
        cardEvents,
        fairPlayDelta,
        stats: {
            homePossession: macroPossession,
            awayPossession: 100 - macroPossession,
            homeShots: macroHomeShots,
            awayShots: macroAwayShots,
            homeShotsOnTarget: Math.max(homeScore, Math.round(macroHomeShots * 0.4)),
            awayShotsOnTarget: Math.max(awayScore, Math.round(macroAwayShots * 0.4)),
            homeFouls: Math.floor(Math.random() * 8) + 6,
            awayFouls: Math.floor(Math.random() * 8) + 6,
            isDerby: derbyInfo.isDerby,
            derbyName: derbyInfo.derbyName
        }
    };
};
