import test from "node:test";
import assert from "node:assert/strict";

import {
    computePairwiseMatrix,
    createBallot,
    createProfileEntry,
    evaluateStarElection,
    hasUnambiguousRunoff,
    enumerateSincereBallots,
} from "../star.js";
import {
    STRATEGIC_MODES,
    enumerateStrategicBallots,
    findParticipationFailure,
    findStrategicIncentive,
} from "../pathologies.js";
import { PATHOLOGY_TYPES, solveMinimalProfile } from "../solver.js";
import { createEmptyConstraintBundle } from "../constraints.js";

test("enumerateSincereBallots yields all strict sincere ballots", () => {
    const ballots = enumerateSincereBallots();
    assert.equal(ballots.length, 24);
    assert.ok(ballots.every((ballot) => Object.values(ballot.scores).includes(5)));
    assert.ok(ballots.every((ballot) => Object.values(ballot.scores).includes(0)));
});

test("evaluateStarElection tallies scores and runoff", () => {
    const profile = [
        createProfileEntry(createBallot(["A", "B", "C"], 4), 3),
        createProfileEntry(createBallot(["B", "C", "A"], 3), 2),
    ];

    const outcome = evaluateStarElection(profile);
    assert.deepEqual(outcome.scoreTotals, { A: 15, B: 22, C: 6 });
    assert.deepEqual(outcome.finalists, ["B", "A"]);
    assert.deepEqual(outcome.runoff, { B: 2, A: 3, tieBallots: 0 });
    assert.equal(outcome.winner, "A");
});

test("computePairwiseMatrix follows voter rankings", () => {
    const profile = [
        createProfileEntry(createBallot(["A", "B", "C"], 4), 2),
        createProfileEntry(createBallot(["B", "C", "A"], 4), 1),
    ];

    const pairwise = computePairwiseMatrix(profile);
    assert.equal(pairwise.A.B, 1);
    assert.equal(pairwise.B.C, 3);
    assert.equal(pairwise.C.A, -1);
});

test("findParticipationFailure detects a profitable abstention", () => {
    const profile = [
        createProfileEntry(createBallot(["A", "B", "C"], 3), 1),
        createProfileEntry(createBallot(["B", "C", "A"], 1), 2),
        createProfileEntry(createBallot(["C", "A", "B"], 4), 2),
    ];

    const result = findParticipationFailure(profile);
    assert.ok(result);
    assert.equal(result.baseline.winner, "A");
    assert.equal(result.improvedOutcome.winner, "C");
    assert.deepEqual(result.voter.ranking, ["B", "C", "A"]);
});

test("findStrategicIncentive finds a profitable ranking-preserving manipulation", () => {
    const profile = [
        createProfileEntry(createBallot(["A", "B", "C"], 1), 1),
        createProfileEntry(createBallot(["B", "C", "A"], 2), 1),
        createProfileEntry(createBallot(["C", "A", "B"], 2), 1),
    ];

    const result = findStrategicIncentive(profile, STRATEGIC_MODES.PRESERVE_RANKING);
    assert.ok(result);
    assert.equal(result.baseline.winner, "C");
    assert.equal(result.improvedOutcome.winner, "B");
    assert.deepEqual(result.voter.ranking, ["A", "B", "C"]);
    assert.deepEqual(result.voter.strategicScores, { A: 2, B: 1, C: 0 });
});

test("enumerateStrategicBallots respects top-bottom-fixed mode", () => {
    const sincere = createBallot(["A", "B", "C"], 3);
    const ballots = enumerateStrategicBallots(sincere.ranking, STRATEGIC_MODES.TOP_BOTTOM_FIXED, sincere.scores);

    assert.ok(ballots.every((ballot) => ballot.scores.A === 5));
    assert.ok(ballots.every((ballot) => ballot.scores.C === 0));
    assert.ok(ballots.some((ballot) => ballot.scores.B !== sincere.scores.B));
});

test("hasUnambiguousRunoff rejects ties for second place", () => {
    assert.equal(hasUnambiguousRunoff({ A: 13, B: 12, C: 12 }), false);
    assert.equal(hasUnambiguousRunoff({ A: 10, B: 10, C: 9 }), true);
    assert.equal(hasUnambiguousRunoff({ A: 9, B: 8, C: 7 }), true);
});

test("solveMinimalProfile supports constraints-only search", () => {
    const result = solveMinimalProfile({
        pathologyType: PATHOLOGY_TYPES.NONE,
        constraints: createEmptyConstraintBundle(),
    });

    assert.ok(result.results.length > 0);
    assert.equal(result.results[0].pathology.pathologyType, PATHOLOGY_TYPES.NONE);
    assert.equal(result.results[0].pathology.baseline.winnerUnambiguous, true);
});

test("evaluateStarElection flags a tied head-to-head runoff as ambiguous", () => {
    const profile = [
        createProfileEntry(createBallot(["A", "B", "C"], 1), 1),
        createProfileEntry(createBallot(["B", "A", "C"], 1), 1),
    ];

    const outcome = evaluateStarElection(profile);
    assert.deepEqual(outcome.finalists.sort(), ["A", "B"]);
    assert.equal(outcome.runoff.A, outcome.runoff.B);
    assert.equal(outcome.runoffDecisive, false);
    assert.equal(outcome.winnerUnambiguous, false);
});

test("solveMinimalProfile never returns a profile with a tied runoff", () => {
    const result = solveMinimalProfile({
        pathologyType: PATHOLOGY_TYPES.NONE,
        constraints: createEmptyConstraintBundle(),
        maxDistinctBallotTypes: 4,
        maxVoters: 8,
    });

    for (const { pathology } of result.results) {
        assert.notEqual(pathology.baseline.runoff[pathology.baseline.finalists[0]],
            pathology.baseline.runoff[pathology.baseline.finalists[1]]);
    }
});