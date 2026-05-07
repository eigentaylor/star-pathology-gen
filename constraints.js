import { computePairwiseMatrix, computeScoreOrder, tallyScores } from "./star.js";

export const DEFAULT_SCORE_ORDER = "any";

export function analyzeProfileConstraints(profile) {
    const scoreTotals = tallyScores(profile);
    const pairwiseMatrix = computePairwiseMatrix(profile);
    const scoreOrder = computeScoreOrder(scoreTotals).join(">");
    const pairwiseOutcomes = {
        "A-B": describePairwise(pairwiseMatrix, "A", "B"),
        "A-C": describePairwise(pairwiseMatrix, "A", "C"),
        "B-C": describePairwise(pairwiseMatrix, "B", "C"),
    };

    return {
        pairwiseMatrix,
        pairwiseOutcomes,
        scoreTotals,
        scoreOrder,
    };
}

export function evaluateConstraintBundle(profile, constraintBundle) {
    const analysis = analyzeProfileConstraints(profile);
    const details = [];

    for (const constraint of constraintBundle.pairwise) {
        if (constraint.relation === "any") {
            continue;
        }

        const key = `${constraint.left}-${constraint.right}`;
        const actual = analysis.pairwiseOutcomes[key];
        details.push({
            kind: "pairwise",
            mode: constraint.mode,
            key,
            expected: constraint.relation,
            actual,
            matched: actual === constraint.relation,
        });
    }

    if (constraintBundle.scoreOrder.order !== DEFAULT_SCORE_ORDER) {
        details.push({
            kind: "score-order",
            mode: constraintBundle.scoreOrder.mode,
            key: "score-order",
            expected: constraintBundle.scoreOrder.order,
            actual: analysis.scoreOrder,
            matched: analysis.scoreOrder === constraintBundle.scoreOrder.order,
        });
    }

    return {
        analysis,
        details,
        hardPass: details.filter((detail) => detail.mode === "hard").every((detail) => detail.matched),
        filterPass: details.filter((detail) => detail.mode === "filter").every((detail) => detail.matched),
    };
}

export function createEmptyConstraintBundle() {
    return {
        pairwise: [
            { left: "A", right: "B", relation: "any", mode: "hard" },
            { left: "A", right: "C", relation: "any", mode: "hard" },
            { left: "B", right: "C", relation: "any", mode: "hard" },
        ],
        scoreOrder: { order: DEFAULT_SCORE_ORDER, mode: "hard" },
    };
}

export function describePairwise(pairwiseMatrix, left, right) {
    const margin = pairwiseMatrix[left][right];
    if (margin > 0) {
        return `${left}>${right}`;
    }

    if (margin < 0) {
        return `${right}>${left}`;
    }

    return "tie";
}