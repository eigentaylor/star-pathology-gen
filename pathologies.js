import {
    CANDIDATES,
    canonicalizeProfile,
    createProfileEntry,
    evaluateStarElection,
    prefers,
} from "./star.js";

export const STRATEGIC_MODES = {
    PRESERVE_RANKING: "preserve-ranking",
    ANY_DEVIATION: "any-deviation",
    TOP_BOTTOM_FIXED: "top-bottom-fixed",
};

export function findParticipationFailure(profile) {
    const baseline = evaluateStarElection(profile);
    if (!baseline.winnerUnambiguous) {
        return null;
    }

    for (let index = 0; index < profile.length; index += 1) {
        const entry = profile[index];
        const reducedProfile = removeOneVoter(profile, index);

        if (reducedProfile.length === 0) {
            continue;
        }

        const afterRemoval = evaluateStarElection(reducedProfile);
        if (!afterRemoval.winnerUnambiguous) {
            continue;
        }

        if (prefers(entry.ranking, afterRemoval.winner, baseline.winner)) {
            return {
                pathologyType: "participation",
                baseline,
                improvedOutcome: afterRemoval,
                voter: {
                    ranking: [...entry.ranking],
                    sincereScores: { ...entry.scores },
                },
                reducedProfile: canonicalizeProfile(reducedProfile),
            };
        }
    }

    return null;
}

export function findStrategicIncentive(profile, strategicMode) {
    const baseline = evaluateStarElection(profile);
    if (!baseline.winnerUnambiguous) {
        return null;
    }

    for (let index = 0; index < profile.length; index += 1) {
        const entry = profile[index];
        const alternatives = enumerateStrategicBallots(entry.ranking, strategicMode, entry.scores);

        for (const alternative of alternatives) {
            const manipulatedProfile = replaceOneBallot(profile, index, alternative);
            const manipulatedOutcome = evaluateStarElection(manipulatedProfile);
            if (!manipulatedOutcome.winnerUnambiguous) {
                continue;
            }

            if (prefers(entry.ranking, manipulatedOutcome.winner, baseline.winner)) {
                return {
                    pathologyType: "strategic",
                    baseline,
                    improvedOutcome: manipulatedOutcome,
                    voter: {
                        ranking: [...entry.ranking],
                        sincereScores: { ...entry.scores },
                        strategicScores: { ...alternative.scores },
                    },
                    manipulatedProfile: canonicalizeProfile(manipulatedProfile),
                    strategicMode,
                };
            }
        }
    }

    return null;
}

export function enumerateStrategicBallots(ranking, strategicMode, sincereScores) {
    const ballots = [];

    for (const scores of enumerateScoreVectors()) {
        if (!isAllowedStrategicBallot(ranking, scores, strategicMode)) {
            continue;
        }

        const sameAsSincere = CANDIDATES.every((candidate) => scores[candidate] === sincereScores[candidate]);
        if (sameAsSincere) {
            continue;
        }

        ballots.push({
            ranking: [...ranking],
            scores,
        });
    }

    return ballots.sort(compareScoreVectors);
}

export function isAllowedStrategicBallot(ranking, scores, strategicMode) {
    const [favorite, middle, least] = ranking;

    if (strategicMode === STRATEGIC_MODES.PRESERVE_RANKING) {
        return scores[favorite] > scores[middle] && scores[middle] > scores[least];
    }

    if (strategicMode === STRATEGIC_MODES.TOP_BOTTOM_FIXED) {
        return scores[favorite] === 5 && scores[least] === 0;
    }

    if (strategicMode === STRATEGIC_MODES.ANY_DEVIATION) {
        return true;
    }

    throw new Error(`Unknown strategic mode: ${strategicMode}`);
}

function removeOneVoter(profile, indexToChange) {
    const updated = [];

    for (let index = 0; index < profile.length; index += 1) {
        const entry = profile[index];
        if (index !== indexToChange) {
            updated.push({ ...entry, ranking: [...entry.ranking], scores: { ...entry.scores } });
            continue;
        }

        if (entry.count > 1) {
            updated.push({
                ranking: [...entry.ranking],
                scores: { ...entry.scores },
                count: entry.count - 1,
            });
        }
    }

    return updated;
}

function replaceOneBallot(profile, indexToChange, alternativeBallot) {
    const updated = [];

    for (let index = 0; index < profile.length; index += 1) {
        const entry = profile[index];
        if (index !== indexToChange) {
            updated.push({ ...entry, ranking: [...entry.ranking], scores: { ...entry.scores } });
            continue;
        }

        if (entry.count > 1) {
            updated.push({
                ranking: [...entry.ranking],
                scores: { ...entry.scores },
                count: entry.count - 1,
            });
        }

        appendOrIncrement(updated, createProfileEntry(alternativeBallot, 1));
    }

    return updated;
}

function appendOrIncrement(profile, newEntry) {
    const match = profile.find((entry) => entriesMatch(entry, newEntry));
    if (match) {
        match.count += newEntry.count;
        return;
    }

    profile.push(newEntry);
}

function entriesMatch(left, right) {
    return (
        left.ranking.join("|") === right.ranking.join("|")
        && CANDIDATES.every((candidate) => left.scores[candidate] === right.scores[candidate])
    );
}

function enumerateScoreVectors() {
    const vectors = [];

    for (let a = 0; a <= 5; a += 1) {
        for (let b = 0; b <= 5; b += 1) {
            for (let c = 0; c <= 5; c += 1) {
                vectors.push({ A: a, B: b, C: c });
            }
        }
    }

    return vectors;
}

function compareScoreVectors(left, right) {
    for (const candidate of CANDIDATES) {
        if (left.scores[candidate] !== right.scores[candidate]) {
            return left.scores[candidate] - right.scores[candidate];
        }
    }

    return 0;
}