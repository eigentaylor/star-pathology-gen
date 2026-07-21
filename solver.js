import { evaluateConstraintBundle } from "./constraints.js";
import {
    evaluateStarElection,
    canonicalizeProfile,
    createProfileEntry,
    enumerateSincereBallots,
} from "./star.js";
import {
    findParticipationFailure,
    findStrategicIncentive,
    STRATEGIC_MODES,
} from "./pathologies.js";

export const PATHOLOGY_TYPES = {
    NONE: "none",
    PARTICIPATION: "participation",
    STRATEGIC: "strategic",
};

export const DEFAULT_SEARCH_OPTIONS = {
    pathologyType: PATHOLOGY_TYPES.NONE,
    strategicMode: STRATEGIC_MODES.PRESERVE_RANKING,
    maxDistinctBallotTypes: 24,
    maxVoters: 20,
    maxResults: 50,
};

const AUTO_HORIZONS = [
    { maxDistinctBallotTypes: 3, maxVoters: 8 },
    { maxDistinctBallotTypes: 4, maxVoters: 10 },
    { maxDistinctBallotTypes: 5, maxVoters: 12 },
    { maxDistinctBallotTypes: 6, maxVoters: 14 },
    { maxDistinctBallotTypes: 7, maxVoters: 16 },
    { maxDistinctBallotTypes: 8, maxVoters: 18 },
    { maxDistinctBallotTypes: 9, maxVoters: 20 },
];

export function solveMinimalProfile(searchOptions) {
    const sincereBallots = enumerateSincereBallots();
    const baseOptions = {
        ...DEFAULT_SEARCH_OPTIONS,
        ...searchOptions,
    };
    const options = {
        ...baseOptions,
        maxDistinctBallotTypes: Math.min(baseOptions.maxDistinctBallotTypes, sincereBallots.length),
    };

    let totalCheckedProfiles = 0;
    let finalAttempt = null;

    for (const horizon of AUTO_HORIZONS) {
        const attempt = solveWithinHorizon(sincereBallots, {
            ...options,
            maxDistinctBallotTypes: Math.min(options.maxDistinctBallotTypes, horizon.maxDistinctBallotTypes),
            maxVoters: Math.min(options.maxVoters, horizon.maxVoters),
        });
        totalCheckedProfiles += attempt.checkedProfiles;

        if (attempt.results.length > 0) {
            return {
                ...attempt,
                checkedProfiles: totalCheckedProfiles,
                exhaustedAutoHorizon: false,
            };
        }

        finalAttempt = attempt;
    }

    return {
        ...finalAttempt,
        checkedProfiles: totalCheckedProfiles,
        exhaustedAutoHorizon: true,
    };
}

function solveWithinHorizon(sincereBallots, options) {
    const results = [];
    let checkedProfiles = 0;

    for (let distinctBallotTypes = 1; distinctBallotTypes <= options.maxDistinctBallotTypes; distinctBallotTypes += 1) {
        for (let totalVoters = distinctBallotTypes; totalVoters <= options.maxVoters; totalVoters += 1) {
            const levelResults = [];

            for (const chosenBallots of combinations(sincereBallots, distinctBallotTypes)) {
                for (const counts of compositions(totalVoters, distinctBallotTypes)) {
                    const profile = canonicalizeProfile(
                        chosenBallots.map((ballot, index) => createProfileEntry(ballot, counts[index]))
                    );
                    checkedProfiles += 1;

                    const constraintCheck = evaluateConstraintBundle(profile, options.constraints);
                    if (!constraintCheck.hardPass) {
                        continue;
                    }

                    const pathology = findPathology(profile, options);
                    if (!pathology) {
                        continue;
                    }

                    if (!constraintCheck.filterPass) {
                        continue;
                    }

                    levelResults.push({
                        profile,
                        pathology,
                        constraintCheck,
                        signature: buildSignature(profile),
                    });
                }
            }

            if (levelResults.length > 0) {
                results.push(...levelResults.sort((left, right) => left.signature.localeCompare(right.signature)));

                return {
                    results: results.slice(0, options.maxResults),
                    minimality: { distinctBallotTypes, totalVoters },
                    checkedProfiles,
                    truncated: results.length > options.maxResults,
                };
            }
        }
    }

    return {
        results: [],
        minimality: null,
        checkedProfiles,
        truncated: false,
    };
}

function findPathology(profile, options) {
    if (options.pathologyType === PATHOLOGY_TYPES.NONE) {
        const outcome = evaluateStarElection(profile);
        if (!outcome.winnerUnambiguous) {
            return null;
        }

        return {
            pathologyType: PATHOLOGY_TYPES.NONE,
            baseline: outcome,
            improvedOutcome: outcome,
            voter: null,
            strategicMode: null,
        };
    }

    if (options.pathologyType === PATHOLOGY_TYPES.PARTICIPATION) {
        return findParticipationFailure(profile);
    }

    if (options.pathologyType === PATHOLOGY_TYPES.STRATEGIC) {
        return findStrategicIncentive(profile, options.strategicMode);
    }

    throw new Error(`Unknown pathology type: ${options.pathologyType}`);
}

function buildSignature(profile) {
    return profile
        .map(
            (entry) => `${entry.count}:${entry.ranking.join("")}:${Object.values(entry.scores).join("")}`
        )
        .join(";");
}

function* combinations(items, choose, startIndex = 0, picked = []) {
    if (picked.length === choose) {
        yield picked;
        return;
    }

    for (let index = startIndex; index < items.length; index += 1) {
        yield* combinations(items, choose, index + 1, [...picked, items[index]]);
    }
}

function* compositions(total, parts, prefix = []) {
    if (parts === 1) {
        yield [...prefix, total];
        return;
    }

    for (let value = 1; value <= total - parts + 1; value += 1) {
        yield* compositions(total - value, parts - 1, [...prefix, value]);
    }
}