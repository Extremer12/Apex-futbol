import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { initializeGame } from '../../services/gameFactory';
import { getEstimatedClubDemand } from '../../services/gameLogic';
import { getPlayerPotential } from '../../utils/playerUtils';

test('MARKET VALUATION REALISM (1): Young prodigies (Yamal/Endrick/Cubarsí) far outvalue aging stars (Salah/Kane/Van Dijk)', () => {
    const barca = TEAMS.find(t => t.id === 202)!;
    const state = initializeGame({ selectedTeam: barca });

    const findPlayer = (namePart: string) => {
        for (const t of state.allTeams) {
            const p = t.squad.find(pl => pl.name.includes(namePart));
            if (p) return { player: p, team: t };
        }
        return null;
    };

    const yamal = findPlayer('Yamal');
    const cubarsi = findPlayer('Cubarsí');
    const salah = findPlayer('Salah');
    const vanDijk = findPlayer('van Dijk');
    const griezmann = findPlayer('Griezmann');

    assert.ok(yamal && salah && vanDijk && griezmann && cubarsi, 'Reference stars must exist');

    // Generational teenager (Yamal 19y 87 OVR) must be worth far more than 34-35y veterans (even 89-90 OVR)
    assert.ok(
        yamal.player.value >= 140_000_000,
        `Lamine Yamal (19y, 87 OVR) must be valued >= €140M, got €${(yamal.player.value / 1e6).toFixed(1)}M`
    );
    assert.ok(
        salah.player.value <= 45_000_000,
        `34y Salah must depreciate realistically <= €45M, got €${(salah.player.value / 1e6).toFixed(1)}M`
    );
    assert.ok(
        vanDijk.player.value <= 30_000_000,
        `35y Van Dijk must depreciate realistically <= €30M, got €${(vanDijk.player.value / 1e6).toFixed(1)}M`
    );
    assert.ok(
        yamal.player.value > salah.player.value * 3,
        `Yamal (€${(yamal.player.value / 1e6).toFixed(1)}M) must be > 3x 34y Salah (€${(salah.player.value / 1e6).toFixed(1)}M)`
    );
    assert.ok(
        cubarsi.player.value > vanDijk.player.value,
        `19y Cubarsí (€${(cubarsi.player.value / 1e6).toFixed(1)}M) must outvalue 35y Van Dijk (€${(vanDijk.player.value / 1e6).toFixed(1)}M)`
    );

    // Jewel protection ("Blindaje de Joya") raises selling demand well above base value
    const realMadrid = state.allTeams.find(t => t.id === 201)!;
    const yamalDemand = getEstimatedClubDemand(yamal.player, realMadrid);
    assert.ok(
        yamalDemand >= yamal.player.value * 1.3,
        `Selling club demand for generational U21 star (${yamalDemand}) must include Jewel Protection over market value (${yamal.player.value})`
    );
});

test('MARKET VALUATION REALISM (2): Generic 2nd-division youth no longer inflate into mass cheap 86+ POT wonderkids', () => {
    const genericLowDiv = TEAMS.filter(t => t.tier === 'Lower').slice(0, 5);
    let inflatedCount = 0;
    let totalU20 = 0;
    for (const t of genericLowDiv) {
        for (const p of t.squad) {
            if ((p.age ?? 25) <= 20 && p.rating <= 72 && !p.potential) {
                totalU20++;
                if (getPlayerPotential(p) >= 85) inflatedCount++;
            }
        }
    }
    if (totalU20 > 0) {
        assert.ok(inflatedCount / totalU20 <= 0.10, `Too many generic U20 fillers inflated to 85+ POT: ${inflatedCount}/${totalU20}`);
    }
});
