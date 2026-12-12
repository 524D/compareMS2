// SPDX-License-Identifier: MIT
// Audit table and spectrum-pair match TSV builders for spectra2species Fisher's Exact Test traceability.

const fs = require('fs');
const path = require('path');

function formatTSVNum(val) {
    if (val === Infinity) {
        return 'Inf';
    }
    if (val === -Infinity) {
        return '-Inf';
    }
    if (!Number.isFinite(val)) {
        return 'NA';
    }
    return String(val);
}

function sanitizeField(val) {
    return String(val == null ? '' : val).replace(/[\t\r\n]+/g, ' ').trim();
}

function distanceToSim(distance) {
    if (!Number.isFinite(distance) || distance < 0) {
        return 0;
    }
    return Math.round((1 / (1 + distance)) * 10000) / 10000;
}

/**
 * Builds one per-library-file audit record capturing both directional counts (A->B / B->A)
 * and the exact Fisher input counts used by aggregateSpeciesDistances().
 */
function buildLibraryMatchAudit(checkFileName, compareResults, sample2Species, topN = -1) {
    if (!Array.isArray(compareResults) || compareResults.length === 0) {
        return [];
    }

    const queryFileBase = path.basename(String(checkFileName || ''));
    const rows = [];

    for (const compareResult of compareResults) {
        if (!compareResult || ((checkFileName !== compareResult.sample1) && (checkFileName !== compareResult.sample2))) {
            continue;
        }
        const queryIsA = (checkFileName === compareResult.sample1);
        const otherFile = queryIsA ? compareResult.sample2 : compareResult.sample1;
        const otherFileBase = path.basename(String(otherFile || ''));
        if (!sample2Species || !Object.prototype.hasOwnProperty.call(sample2Species, otherFileBase)) {
            continue;
        }

        const species = sample2Species[otherFileBase];
        const queryQC = queryIsA ? compareResult.datasetAQC : compareResult.datasetBQC;
        const libraryQC = queryIsA ? compareResult.datasetBQC : compareResult.datasetAQC;
        const queryCompared = queryIsA ? compareResult.datasetACompared : compareResult.datasetBCompared;
        const libraryCompared = queryIsA ? compareResult.datasetBCompared : compareResult.datasetACompared;
        const queryMatchedAB = queryIsA ? compareResult.datasetAMatched : compareResult.datasetBMatched;
        const libraryMatchedBA = queryIsA ? compareResult.datasetBMatched : compareResult.datasetAMatched;
        const nrGtCutoff = Number.isFinite(compareResult.nrGtCutoff) ? Math.max(0, compareResult.nrGtCutoff) : 0;
        const nrComparisons = Number.isFinite(compareResult.nrComparisons) ? Math.max(0, compareResult.nrComparisons) : 0;

        const hasDirectionalCounts = Number.isFinite(libraryMatchedBA) && Number.isFinite(libraryCompared);
        let countingMode;
        let fileFisherMatched;
        let fileFisherTotal;

        if (hasDirectionalCounts) {
            countingMode = 'library_directional';
            fileFisherMatched = Math.max(0, libraryMatchedBA);
            fileFisherTotal = Math.max(Math.max(0, libraryCompared), fileFisherMatched);
        } else {
            fileFisherMatched = nrGtCutoff;
            const hasEligibleCounts = Number.isFinite(compareResult.datasetACompared)
                && Number.isFinite(compareResult.datasetBCompared);
            let effA;
            let effB;
            if (hasEligibleCounts) {
                countingMode = 'legacy_symmetric_eligible';
                effA = Math.max(0, compareResult.datasetACompared);
                effB = Math.max(0, compareResult.datasetBCompared);
            } else {
                countingMode = 'legacy_symmetric_qc';
                const qcA = Number.isFinite(compareResult.datasetAQC) ? Math.max(0, compareResult.datasetAQC) : 0;
                const qcB = Number.isFinite(compareResult.datasetBQC) ? Math.max(0, compareResult.datasetBQC) : 0;
                effA = (Number.isFinite(topN) && topN > 0) ? Math.min(qcA, topN) : qcA;
                effB = (Number.isFinite(topN) && topN > 0) ? Math.min(qcB, topN) : qcB;
            }
            fileFisherTotal = Math.max(effA + effB, fileFisherMatched);
        }

        const fileDistance = compareResult.distance;
        rows.push({
            queryFile: queryFileBase,
            libraryFile: otherFileBase,
            species,
            queryIsA,
            countingMode,
            queryQC: Number.isFinite(queryQC) ? queryQC : null,
            queryCompared: Number.isFinite(queryCompared) ? queryCompared : null,
            queryMatchedAB: Number.isFinite(queryMatchedAB) ? queryMatchedAB : null,
            libraryQC: Number.isFinite(libraryQC) ? libraryQC : null,
            libraryCompared: Number.isFinite(libraryCompared) ? libraryCompared : null,
            libraryMatchedBA: Number.isFinite(libraryMatchedBA) ? libraryMatchedBA : null,
            nrGtCutoff,
            nrComparisons,
            fileDistance,
            fileSimilarity: distanceToSim(fileDistance),
            fileFisherMatched,
            fileFisherTotal,
            matchesFile: compareResult.matchesFile || null,
        });
    }

    return rows;
}

/**
 * Serializes per-library-file audit rows joined with aggregated species-level Fisher results.
 */
function libraryMatchesToTSV(auditRows, enrichedDistanceMap) {
    const header = [
        'query_file',
        'library_file',
        'species',
        'species_replicates',
        'counting_mode',
        'query_qc',
        'query_compared',
        'query_matched_ab',
        'library_qc',
        'library_compared',
        'library_matched_ba',
        'nr_gt_cutoff',
        'nr_comparisons',
        'file_distance',
        'file_similarity',
        'file_fisher_matched',
        'file_fisher_total',
        'species_a_matched',
        'species_b_unmatched',
        'species_c_bg_matched',
        'species_d_bg_unmatched',
        'species_fold_enrichment',
        'species_odds_ratio',
        'species_odds_ratio_ha',
        'species_p_enrich_greater',
        'species_fdr_enrich',
        'species_neg_log10_p',
    ].join('\t');

    if (!Array.isArray(auditRows) || auditRows.length === 0) {
        return header + '\n';
    }

    const bySpecies = new Map();
    if (Array.isArray(enrichedDistanceMap)) {
        for (const item of enrichedDistanceMap) {
            if (item && item.species) {
                bySpecies.set(item.species, item);
            }
        }
    }

    const lines = auditRows.map((row) => {
        const spItem = bySpecies.get(row.species) || {};
        const enr = spItem.enrichment || {};
        return [
            sanitizeField(row.queryFile),
            sanitizeField(row.libraryFile),
            sanitizeField(row.species),
            spItem.sampleCount ?? 1,
            row.countingMode,
            formatTSVNum(row.queryQC),
            formatTSVNum(row.queryCompared),
            formatTSVNum(row.queryMatchedAB),
            formatTSVNum(row.libraryQC),
            formatTSVNum(row.libraryCompared),
            formatTSVNum(row.libraryMatchedBA),
            row.nrGtCutoff,
            row.nrComparisons,
            formatTSVNum(row.fileDistance),
            formatTSVNum(row.fileSimilarity),
            row.fileFisherMatched,
            row.fileFisherTotal,
            enr.a ?? '',
            enr.b ?? '',
            enr.c ?? '',
            enr.d ?? '',
            formatTSVNum(enr.foldEnrichment),
            formatTSVNum(enr.oddsRatio),
            formatTSVNum(enr.oddsRatioHA),
            formatTSVNum(enr.pGreater),
            formatTSVNum(enr.fdrGreater),
            formatTSVNum(enr.negLog10P),
        ].join('\t');
    });

    return [header, ...lines].join('\n') + '\n';
}

const SPECTRA_MATCHES_HEADER = [
    'query_file',
    'library_file',
    'species',
    'used_in_fisher',
    'direction',
    'source_spec_idx',
    'source_scan',
    'source_rt',
    'source_precursor_mz',
    'source_charge',
    'source_peaks',
    'source_title',
    'match_spec_idx',
    'match_scan',
    'match_rt',
    'match_precursor_mz',
    'match_charge',
    'match_peaks',
    'match_title',
    'delta_mz',
    'delta_rt',
    'best_score',
    'cutoff',
    'n_hits_gt_cutoff',
].join('\t');

/**
 * Merges per-comparison compareMS2 -M TSV files into one combined query-vs-library
 * MGF spectra-to-spectra match TSV annotated with species and used_in_fisher.
 */
function mergeSpectraMatchesTSV(auditRows, outPath) {
    const fd = fs.openSync(outPath, 'w');
    let totalRows = 0;
    let fisherRows = 0;
    let filesMerged = 0;

    try {
        fs.writeSync(fd, SPECTRA_MATCHES_HEADER + '\n', null, 'utf8');
        if (!Array.isArray(auditRows)) {
            return { totalRows, fisherRows, filesMerged };
        }

        for (const row of auditRows) {
            if (!row || !row.matchesFile || !fs.existsSync(row.matchesFile)) {
                continue;
            }
            filesMerged++;
            const raw = fs.readFileSync(row.matchesFile, 'utf8');
            const lines = raw.split(/\r?\n/);
            if (lines.length <= 1) {
                continue;
            }

            const qName = sanitizeField(row.queryFile);
            const lName = sanitizeField(row.libraryFile);
            const spName = sanitizeField(row.species);
            const fisherDir = row.countingMode === 'library_directional'
                ? (row.queryIsA ? 'B->A' : 'A->B')
                : null;

            const outChunk = [];
            for (let i = 1; i < lines.length; i++) {
                const line = lines[i];
                if (!line) {
                    continue;
                }
                const firstTab = line.indexOf('\t');
                if (firstTab === -1) {
                    continue;
                }
                const secondTab = line.indexOf('\t', firstTab + 1);
                if (secondTab === -1) {
                    continue;
                }
                const rest = line.slice(secondTab + 1);
                const dirTab = rest.indexOf('\t');
                const direction = dirTab === -1 ? rest : rest.slice(0, dirTab);
                const usedInFisher = (fisherDir === null || direction === fisherDir) ? 'yes' : 'no';
                if (usedInFisher === 'yes') {
                    fisherRows++;
                }
                totalRows++;
                outChunk.push(`${qName}\t${lName}\t${spName}\t${usedInFisher}\t${rest}\n`);

                if (outChunk.length >= 2000) {
                    fs.writeSync(fd, outChunk.join(''), null, 'utf8');
                    outChunk.length = 0;
                }
            }
            if (outChunk.length > 0) {
                fs.writeSync(fd, outChunk.join(''), null, 'utf8');
            }
        }
    } finally {
        fs.closeSync(fd);
    }

    return { totalRows, fisherRows, filesMerged };
}

module.exports = {
    buildLibraryMatchAudit,
    libraryMatchesToTSV,
    mergeSpectraMatchesTSV,
    SPECTRA_MATCHES_HEADER,
};
