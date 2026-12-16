// SPDX-License-Identifier: MIT
// Copyright Rob Marissen.

function createOptionConfig(homedir, cpuCount) {
    const defaultOptions = {
        compareMode: "phyltree",
        mgfDir: homedir,
        mzFile1: "",
        mzFile2: "",
        maxPrecursorDifference: 2.05,
        minBasepeakIntensity: 10000,
        minTotalIonCurrent: 0,
        maxRTDifference: 60,
        startRT: 0,
        endRT: 100000,
        maxScanNumberDifference: 10000,
        startScan: 1,
        endScan: 1000000,
        cutoff: 0.8,
        specMetric: 0,
        scaling: 1.0,
        noise: 10,
        metric: 2,
        qc: 0,
        topN: -1,
        s2sFile: "",
        outBasename: "distance_matrix",
        avgSpecie: true,
        outNexus: false,
        outNewick: false,
        outMega: false,
        outMega12: false,
        impMissing: false,
        compareOrder: "smallest-largest",
        keepSettings: true,
        numberOfCPUs: cpuCount,
        resultDir: "",
        cacheDir: "",
    };

    const validationRules = {
        compareMode: { values: ["phyltree", "heatmap", "spec-to-species"] },
        maxPrecursorDifference: {
            type: "number", min: 0, max: 10, step: 0.001
        },
        minBasepeakIntensity: { type: "number", min: 0 },
        minTotalIonCurrent: { type: "number", min: 0 },
        maxRTDifference: {
            type: "number", min: 0, max: 100000, step: 1
        },
        startRT: {
            type: "number", min: 0, max: 1000000, step: 1, rangeEnd: "endRT"
        },
        endRT: { type: "number", min: 0, max: 1000000, step: 1 },
        maxScanNumberDifference: {
            type: "integer", min: 0, max: 100000, step: 1
        },
        startScan: {
            type: "integer",
            min: 1,
            max: 1000000,
            step: 1,
            rangeEnd: "endScan"
        },
        endScan: { type: "integer", min: 1, max: 1000000, step: 1 },
        cutoff: { type: "number", min: 0, max: 1, step: 0.001 },
        specMetric: { type: "integer", values: [0, 1] },
        scaling: { type: "number", min: 0, max: 1, step: 0.001 },
        noise: { type: "number", min: 0, max: 10000, step: 1 },
        metric: { type: "integer", values: [0, 1, 2] },
        qc: { type: "integer", values: [0], step: 1 },
        topN: {
            type: "integer",
            min: -1,
            max: 1000000,
            step: 1,
            selectedValue: 1000
        },
        outBasename: {
            type: "string",
            pattern: "^[a-zA-Z0-9._-]+$"
        },
        compareOrder: {
            values: ["smallest-largest", "smallest", "largest", "random"]
        },
        numberOfCPUs: {
            type: "integer",
            min: 1,
            max: cpuCount,
            step: 1,
            additionalValues: [-1],
            hideAdditionalValuesFromInput: true
        },
    };

    return { defaultOptions, validationRules };
}

function validateOptions(options, defaultOptions, validationRules, forInput = false) {
    const source = options && typeof options === "object" && !Array.isArray(options)
        ? options
        : {};
    const validatedOptions = { ...source };

    for (const key in defaultOptions) {
        if (!Object.prototype.hasOwnProperty.call(source, key)) {
            validatedOptions[key] = defaultOptions[key];
            continue;
        }

        const rule = validationRules[key];
        const value = source[key];

        if (rule && (rule.type === "number" || rule.type === "integer")) {
            const normalizedValue = typeof value === "string" && value.trim() !== ""
                ? Number(value)
                : value;
            const isNumeric = typeof normalizedValue === "number" &&
                Number.isFinite(normalizedValue);
            const isInteger = rule.type !== "integer" || Number.isInteger(normalizedValue);
            const allowAdditionalValue = !forInput || !rule.hideAdditionalValuesFromInput;
            const isAdditionalValue = allowAdditionalValue && rule.additionalValues &&
                rule.additionalValues.includes(normalizedValue);
            const isAllowedValue = !rule.values || rule.values.includes(normalizedValue);
            const isInRange = rule.min === undefined || normalizedValue >= rule.min;
            const isBelowMaximum = rule.max === undefined || normalizedValue <= rule.max;
            const stepBase = rule.min === undefined ? 0 : rule.min;
            const stepPosition = rule.step === undefined
                ? 0
                : (normalizedValue - stepBase) / rule.step;
            const isStepAligned = rule.step === undefined ||
                Math.abs(stepPosition - Math.round(stepPosition)) < 1e-9;

            if (isNumeric && isInteger && isAllowedValue &&
                (isAdditionalValue ||
                    (isInRange && isBelowMaximum && isStepAligned))) {
                validatedOptions[key] = normalizedValue;
            } else {
                validatedOptions[key] = defaultOptions[key];
            }
        } else if (rule && rule.pattern) {
            const isValidBasename = typeof value === "string" &&
                new RegExp(rule.pattern).test(value);
            validatedOptions[key] = isValidBasename ? value : defaultOptions[key];
        } else if (rule && rule.values) {
            validatedOptions[key] = rule.values.includes(value)
                ? value
                : defaultOptions[key];
        } else if (value === null || value === undefined ||
            typeof value !== typeof defaultOptions[key]) {
            validatedOptions[key] = defaultOptions[key];
        } else {
            validatedOptions[key] = value;
        }
    }

    for (const [key, rule] of Object.entries(validationRules)) {
        if (rule.rangeEnd &&
            validatedOptions[key] > validatedOptions[rule.rangeEnd]) {
            validatedOptions[key] = defaultOptions[key];
            validatedOptions[rule.rangeEnd] = defaultOptions[rule.rangeEnd];
        }
    }

    return validatedOptions;
}

const optionFunctions = { createOptionConfig, validateOptions };

if (typeof module !== "undefined") {
    module.exports = optionFunctions;
}
if (typeof window !== "undefined") {
    window.compareMS2Options = optionFunctions;
}
