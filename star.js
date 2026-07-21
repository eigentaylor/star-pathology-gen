export const CANDIDATES = ["A", "B", "C"];

export function compareByRanking(ranking, left, right) {
    return ranking.indexOf(left) - ranking.indexOf(right);
}

export function prefers(ranking, left, right) {
    return compareByRanking(ranking, left, right) < 0;
}

export function createBallot(ranking, middleScore) {
    if (ranking.length !== CANDIDATES.length) {
        throw new Error("Expected a full ranking for three candidates.");
    }

    if (!Number.isInteger(middleScore) || middleScore <= 0 || middleScore >= 5) {
        throw new Error("Middle score must be an integer between 1 and 4.");
    }

    const [favorite, middle, least] = ranking;
    return {
        ranking: [...ranking],
        scores: {
            [favorite]: 5,
            [middle]: middleScore,
            [least]: 0,
        },
    };
}

export function createProfileEntry(ballot, count = 1) {
    if (!Number.isInteger(count) || count <= 0) {
        throw new Error("Profile entry count must be a positive integer.");
    }

    return {
        ranking: [...ballot.ranking],
        scores: { ...ballot.scores },
        count,
    };
}

export function enumerateSincereBallots() {
    const ballots = [];
    const permutations = permute(CANDIDATES);

    for (const ranking of permutations) {
        for (let middleScore = 1; middleScore <= 4; middleScore += 1) {
            ballots.push(createBallot(ranking, middleScore));
        }
    }

    return ballots;
}

export function tallyScores(profile) {
    const totals = Object.fromEntries(CANDIDATES.map((candidate) => [candidate, 0]));

    for (const entry of profile) {
        for (const candidate of CANDIDATES) {
            totals[candidate] += entry.scores[candidate] * entry.count;
        }
    }

    return totals;
}

export function getFinalists(scoreTotals) {
    return [...CANDIDATES]
        .sort((left, right) => {
            if (scoreTotals[right] !== scoreTotals[left]) {
                return scoreTotals[right] - scoreTotals[left];
            }

            return left.localeCompare(right);
        })
        .slice(0, 2);
}

export function hasUnambiguousRunoff(scoreTotals) {
    const orderedScores = [...CANDIDATES]
        .map((candidate) => scoreTotals[candidate])
        .sort((left, right) => right - left);

    return orderedScores[1] > orderedScores[2];
}

export function tallyRunoff(profile, finalists) {
    const [left, right] = finalists;
    const runoff = {
        [left]: 0,
        [right]: 0,
        tieBallots: 0,
    };

    for (const entry of profile) {
        const leftScore = entry.scores[left];
        const rightScore = entry.scores[right];

        if (leftScore > rightScore) {
            runoff[left] += entry.count;
        } else if (rightScore > leftScore) {
            runoff[right] += entry.count;
        } else {
            runoff.tieBallots += entry.count;
        }
    }

    return runoff;
}

export function resolveWinner(finalists, runoff, scoreTotals) {
    const [left, right] = finalists;

    if (runoff[left] !== runoff[right]) {
        return runoff[left] > runoff[right] ? left : right;
    }

    if (scoreTotals[left] !== scoreTotals[right]) {
        return scoreTotals[left] > scoreTotals[right] ? left : right;
    }

    return [left, right].sort()[0];
}

export function hasDecisiveRunoff(finalists, runoff) {
    const [left, right] = finalists;
    return runoff[left] !== runoff[right];
}

export function evaluateStarElection(profile) {
    const scoreTotals = tallyScores(profile);
    const runoffUnambiguous = hasUnambiguousRunoff(scoreTotals);
    const finalists = getFinalists(scoreTotals);
    const runoff = tallyRunoff(profile, finalists);
    const winner = resolveWinner(finalists, runoff, scoreTotals);
    const runoffDecisive = hasDecisiveRunoff(finalists, runoff);

    return {
        scoreTotals,
        runoffUnambiguous,
        finalists,
        runoff,
        runoffDecisive,
        winner,
        // A pathology profile must produce an unambiguous winner: the score
        // round must not tie for the second runoff slot, and the head-to-head
        // runoff itself must not tie. Any tie means the outcome depends on an
        // arbitrary tie-break rule rather than demonstrating the pathology.
        winnerUnambiguous: runoffUnambiguous && runoffDecisive,
    };
}

export function computePairwiseMatrix(profile) {
    const matrix = {};

    for (const left of CANDIDATES) {
        matrix[left] = {};

        for (const right of CANDIDATES) {
            if (left === right) {
                matrix[left][right] = 0;
                continue;
            }

            let margin = 0;
            for (const entry of profile) {
                const comparison = compareByRanking(entry.ranking, left, right);
                if (comparison < 0) {
                    margin += entry.count;
                } else if (comparison > 0) {
                    margin -= entry.count;
                }
            }

            matrix[left][right] = margin;
        }
    }

    return matrix;
}

export function computeScoreOrder(scoreTotals) {
    return [...CANDIDATES].sort((left, right) => {
        if (scoreTotals[right] !== scoreTotals[left]) {
            return scoreTotals[right] - scoreTotals[left];
        }

        return left.localeCompare(right);
    });
}

export function canonicalizeProfile(profile) {
    return [...profile]
        .map((entry) => ({
            count: entry.count,
            ranking: [...entry.ranking],
            scores: { ...entry.scores },
            key: `${entry.ranking.join("")}:${CANDIDATES.map((candidate) => entry.scores[candidate]).join("")}`,
        }))
        .sort((left, right) => left.key.localeCompare(right.key))
        .map(({ key, ...entry }) => entry);
}

function permute(items) {
    if (items.length <= 1) {
        return [items];
    }

    const results = [];
    for (let index = 0; index < items.length; index += 1) {
        const current = items[index];
        const remaining = [...items.slice(0, index), ...items.slice(index + 1)];
        for (const suffix of permute(remaining)) {
            results.push([current, ...suffix]);
        }
    }

    return results;
}