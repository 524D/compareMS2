// SPDX-License-Identifier: MIT
// Copyright Rob Marissen.
const searchParams = new URLSearchParams(window.location.search);
const appVersion = searchParams.get('version') || 'unknown';
const availableCPUs = searchParams.get('availableCPUs') || -1;
const msconvertPath = searchParams.get('msconvert') || '';
const sampleDirsSupported = searchParams.get('sampleDirs') === '1';
let optionConfig = null;

const optionInputIds = {
    maxPrecursorDifference: "precmassdif",
    minBasepeakIntensity: "minBasepeakIntensity",
    minTotalIonCurrent: "minTotalIonCurrent",
    maxRTDifference: "maxRTDifference",
    startRT: "startRT",
    endRT: "endRT",
    maxScanNumberDifference: "maxscannumberdifference",
    startScan: "startScan",
    endScan: "endScan",
    cutoff: "cutoff",
    scaling: "scaling",
    noise: "noise",
    qc: "qc",
    topN: "topN",
    outBasename: "outbasename",
    numberOfCPUs: "maxCPUs",
};
const initializedOptionInputs = new Set();

// Info on number of comparisons and Submit button state
// for each compare mode
// The first element is a string with the info text,
// the second element is a boolean indicating if the submit button should be enabled,
var computedItems = {
    'phyltree': ['', false],
    'heatmap': ['', false],
    'spec-to-species': ['', false]
};

// On document ready, request the options from the main process
document.addEventListener('DOMContentLoaded', function () {
    // Request the options from the main process
    window.electronAPI.requestOptions();

    // Register callbacks for main-process-initiated UI updates
    window.electronAPI.onShowAbout(() => {
        document.getElementById('about').style.display = 'block';
    });
    window.electronAPI.onSelectedSpeciesFile((p) => {
        document.getElementById('s2sfile').value = `${p}`;
    });
    window.electronAPI.onSelectedDirectory((p) => {
        document.getElementById('mgfdir').value = p.dir;
    });
    window.electronAPI.onSelectedFile1((p) => {
        document.getElementById('file1').value = `${p}`;
    });
    window.electronAPI.onSelectedFile2((p) => {
        document.getElementById('file2').value = `${p}`;
    });
    window.electronAPI.onSelectedResultDir((p) => {
        document.getElementById('resultdir').value = `${p}`;
    });
    window.electronAPI.onSelectedCacheDir((p) => {
        document.getElementById('cachedir').value = `${p}`;
    });
    window.electronAPI.onShowAlert((type, text) => {
        const modal = document.getElementById('alert-modal');
        const title = document.getElementById('alert-modal-title');
        const msg = document.getElementById('alert-modal-text');
        title.textContent = type === 'error' ? 'Error' : 'Warning';
        title.className = type === 'error' ? 'alert-error' : 'alert-warning';
        msg.textContent = text;
        modal.style.display = 'block';
    });
});

// Set all user interface elements according to options
function setOptions(options) {
    // Set compare mode
    const cmpMode = options.compareMode;
    document.querySelectorAll('input[name="cmpmode"]').forEach(function (radio) {
        radio.checked = (radio.value === cmpMode);
    });

    document.getElementById("mgfdir").value = options.mgfDir;
    document.getElementById("file1").value = options.mzFile1;
    document.getElementById("file2").value = options.mzFile2;
    document.getElementById("precmassdif").value = options.maxPrecursorDifference;
    document.getElementById("minBasepeakIntensity").value = options.minBasepeakIntensity;
    document.getElementById("minTotalIonCurrent").value = options.minTotalIonCurrent;
    document.getElementById("maxRTDifference").value = options.maxRTDifference;
    document.getElementById("startRT").value = options.startRT;
    document.getElementById("endRT").value = options.endRT;
    document.getElementById("maxscannumberdifference").value = options.maxScanNumberDifference;
    document.getElementById("startScan").value = options.startScan;
    document.getElementById("endScan").value = options.endScan;
    document.getElementById("cutoff").value = options.cutoff;
    document.getElementById("specMetric").value = options.specMetric;
    document.getElementById("scaling").value = options.scaling;
    document.getElementById("noise").value = options.noise;
    document.getElementById("metric").value = options.metric;
    document.getElementById("qc").value = options.qc;
    document.getElementById("topN").value = options.topN;
    document.getElementById("s2sfile").value = options.s2sFile;
    document.getElementById("outbasename").value = options.outBasename;
    document.getElementById("avgspecie").checked = options.avgSpecie;
    document.getElementById("outnexus").checked = options.outNexus;
    document.getElementById("outnewick").checked = options.outNewick;
    document.getElementById("outmega").checked = options.outMega;
    document.getElementById("outmega12").checked = options.outMega12;
    document.getElementById("impmiss").checked = options.impMissing;
    document.getElementById("compare-order").value = options.compareOrder;
    document.getElementById("keepsetting").checked = options.keepSettings;
    document.getElementById("resultdir").value = options.resultDir || "";
    document.getElementById("cachedir").value = options.cacheDir || "";
    const maxCPUsInput = document.getElementById("maxCPUs");
    maxCPUsInput.value = options.numberOfCPUs === -1
        ? optionConfig.defaultOptions.numberOfCPUs
        : options.numberOfCPUs;
    if (availableCPUs > 0) {
        maxCPUsInput.setAttribute("placeholder", `${availableCPUs}`);
    } else {
        maxCPUsInput.setAttribute("placeholder", "CPU count");
    }
}

function normalizeOptionInputs() {
    const inputValues = {};
    for (const key of Object.keys(optionInputIds)) {
        inputValues[key] = document.getElementById(optionInputIds[key]).value;
    }

    const normalizedValues = window.compareMS2Options.validateOptions(
        inputValues,
        optionConfig.defaultOptions,
        optionConfig.validationRules,
        true
    );
    for (const [key, inputId] of Object.entries(optionInputIds)) {
        document.getElementById(inputId).value = normalizedValues[key];
    }
}

function initializeOptionInputs(config) {
    optionConfig = config;

    for (const [key, inputId] of Object.entries(optionInputIds)) {
        const input = document.getElementById(inputId);
        const rule = optionConfig.validationRules[key];
        input.required = true;
        if (rule.min !== undefined) {
            input.min = rule.min;
        }
        if (rule.max !== undefined) {
            input.max = rule.max;
        }
        if (rule.step !== undefined) {
            input.step = rule.step;
        } else if (rule.type === "number") {
            input.step = "any";
        }
        if (rule.pattern) {
            input.pattern = rule.pattern;
        }
        if (!initializedOptionInputs.has(key)) {
            input.addEventListener("blur", () => {
                normalizeOptionInputs();
            });
            input.addEventListener("change", () => {
                normalizeOptionInputs();
            });
            initializedOptionInputs.add(key);
        }
    }
}

// Get all values set by user
function getOptions() {
    normalizeOptionInputs();

    var options = {
        compareMode: document.querySelector('input[name="cmpmode"]:checked').value,
        mgfDir: document.getElementById("mgfdir").value,
        mzFile1: document.getElementById("file1").value,
        mzFile2: document.getElementById("file2").value,
        maxPrecursorDifference: parseFloat(document.getElementById("precmassdif").value),
        minBasepeakIntensity: parseFloat(document.getElementById("minBasepeakIntensity").value),
        minTotalIonCurrent: parseFloat(document.getElementById("minTotalIonCurrent").value),
        maxRTDifference: parseFloat(document.getElementById("maxRTDifference").value),
        startRT: parseFloat(document.getElementById("startRT").value),
        endRT: parseFloat(document.getElementById("endRT").value),
        maxScanNumberDifference: parseFloat(document.getElementById("maxscannumberdifference").value),
        startScan: parseFloat(document.getElementById("startScan").value),
        endScan: parseFloat(document.getElementById("endScan").value),
        cutoff: parseFloat(document.getElementById("cutoff").value),
        specMetric: parseFloat(document.getElementById("specMetric").value),
        scaling: parseFloat(document.getElementById("scaling").value),
        noise: parseFloat(document.getElementById("noise").value),
        metric: parseFloat(document.getElementById("metric").value),
        qc: parseFloat(document.getElementById("qc").value),
        topN: parseFloat(document.getElementById("topN").value),
        s2sFile: document.getElementById("s2sfile").value,
        outBasename: document.getElementById("outbasename").value,
        avgSpecie: document.getElementById("avgspecie").checked,
        outNexus: document.getElementById("outnexus").checked,
        outNewick: document.getElementById("outnewick").checked,
        outMega: document.getElementById("outmega").checked,
        outMega12: document.getElementById("outmega12").checked,
        impMissing: document.getElementById("impmiss").checked,
        compareOrder: document.getElementById("compare-order").value,
        keepSettings: document.getElementById("keepsetting").checked,
        numberOfCPUs: parseInt(document.getElementById("maxCPUs").value),
        resultDir: document.getElementById("resultdir").value,
        cacheDir: document.getElementById("cachedir").value,
    };
    return options;
}

function getCmpMode() {
    const mode = document.querySelector('input[name="cmpmode"]:checked').value;
    return mode;
}

// Update elements in the main window
// This is called when the compare mode is changed or when the options are updated
// It updates the MGF info and the submit button.
function updateMainWindowItems() {
    // Get the current compare mode
    const mode = getCmpMode();
    // Update the MGF info
    const mgfinfo = document.getElementById('mgfinfo');
    mgfinfo.innerHTML = computedItems[mode][0];

    // Enable/disable elements depending on compare mode
    // Elements that must be set have class "enable_in_mode"
    // plus the mode name, e.g. "enable_in_mode compare"
    // This is done by adding/removing the class "disabled-area",
    // which makes the elements partly transparent and disables them.
    document.querySelectorAll(`.enable_in_mode.${mode}`).forEach(element => {
        element.classList.remove("disabled-area");
    });

    document.querySelectorAll('.enable_in_mode').forEach(element => {
        if (!element.classList.contains(mode)) {
            element.classList.add("disabled-area");
        }
    });

    // Update the submit button state
    let enabled = computedItems[mode][1];
    document.getElementById('submit').disabled = !enabled;
}

function openTab(evt, tabName) {
    // Declare all variables
    var i, tabcontent, tablinks;

    // Get all elements with class="tabcontent" and hide them
    tabcontent = document.getElementsByClassName("tabcontent");
    for (i = 0; i < tabcontent.length; i++) {
        tabcontent[i].style.display = "none";
    }

    // Get all elements with class="tablinks" and remove the class "active"
    tablinks = document.getElementsByClassName("tablinks");
    for (i = 0; i < tablinks.length; i++) {
        tablinks[i].className = tablinks[i].className.replace(" active", "");
    }

    // Show the current tab, and add an "active" class to the button that opened the tab
    document.getElementById(tabName).style.display = "block";
    evt.currentTarget.className += " active";
}

// *******************************start of initialization ******************************************** //

// Handle browse buttons
document.getElementById('select-directory').addEventListener('click', (event) => {
    window.electronAPI.mainGuiAction('select-dir');
});

document.getElementById('select-file1').addEventListener('click', (event) => {
    window.electronAPI.mainGuiAction('select-file1');
});

document.getElementById('select-file2').addEventListener('click', (event) => {
    window.electronAPI.mainGuiAction('select-file2');
});

const btn1 = document.getElementById('select-file1-dir');
btn1.hidden = !sampleDirsSupported;
btn1.addEventListener('click', () => {
    window.electronAPI.mainGuiAction('select-file1-dir');
});
const btn2 = document.getElementById('select-file2-dir');
btn2.hidden = !sampleDirsSupported;
btn2.addEventListener('click', () => {
    window.electronAPI.mainGuiAction('select-file2-dir');
});

document.getElementById('select-speciesfile').addEventListener('click', (event) => {
    window.electronAPI.mainGuiAction('select-speciesfile');
});

// Clear file 2 input when clear button is clicked
document.getElementById("clear-file2").addEventListener("click", function () {
    window.electronAPI.mainGuiAction('clear-file2');
});

// Clear species file input when clear button is clicked
document.getElementById("clear-speciesfile").addEventListener("click", function () {
    window.electronAPI.mainGuiAction('clear-speciesfile');
});

document.getElementById('select-result-dir').addEventListener('click', () => {
    window.electronAPI.mainGuiAction('select-result-dir');
});

document.getElementById('clear-result-dir').addEventListener('click', () => {
    window.electronAPI.mainGuiAction('clear-result-dir');
});

document.getElementById('select-cache-dir').addEventListener('click', () => {
    window.electronAPI.mainGuiAction('select-cache-dir');
});

document.getElementById('clear-cache-dir').addEventListener('click', () => {
    window.electronAPI.mainGuiAction('clear-cache-dir');
});

document.getElementById('msconvert-info').textContent = msconvertPath ?
    'found: ' + msconvertPath :
    'not found, only MGF input files are supported';

// Handle compare mode selection
document.querySelectorAll('.cmpmode').forEach(radio => {
    radio.addEventListener('change', function () {
        updateMainWindowItems();
    });
});

// Handle the "Compare only N most intense spectra" input
// Init 
document.getElementById('topN').style.display = 'none';

document.getElementById('topAll').addEventListener('change', function () {
    if (this.checked) {
        document.getElementById('topN').style.display = 'none';
        document.getElementById('topN').value = -1;
    }
    else {
        document.getElementById('topN').style.display = 'block';
        document.getElementById('topN').value =
            optionConfig.validationRules.topN.selectedValue;
    }
});

// Handle closing the "about" overlay
document.getElementById("about-close").addEventListener('click', function () {
    document.getElementById('about').style.display = 'none';
});

// Handle closing the alert modal
document.getElementById("alert-modal-close").addEventListener('click', function () {
    document.getElementById('alert-modal').style.display = 'none';
});

// This function handles the request for options from the main process
// It is called when the menu option "Save Options" is clicked
window.electronAPI.onSaveOptions(() => {
    const options = getOptions();
    // Send message to main process to save options
    window.electronAPI.storeOptions(options);
});

// This function handles the update of options from the main process
// It is called when the main process sends an update for options,
// such as when the app starts or when options are loaded through the menu
window.electronAPI.onUpdateOptions((options, receivedOptionConfig) => {
    initializeOptionInputs(receivedOptionConfig);
    // Update the options in the UI
    setOptions(options);
});

// This function handles the update of computed main window items from the main process
window.electronAPI.onUpdateMainWindowItems((mainWindowsComputedItems) => {
    // Update the main window items
    computedItems = mainWindowsComputedItems;
    updateMainWindowItems();
});

// Handle submit button
const submitBtn = document.getElementById('submit');
submitBtn.addEventListener('click', (event) => {
    const params = getOptions();
    // Start the comparison in the selected mode
    const mode = getCmpMode();
    window.electronAPI.startComparison(mode, params);
});

// Show version
const versDiv = document.getElementById('versioninfo');
versDiv.innerHTML = "version: " + appVersion;

// Enable tooltips
$(document).tooltip({
    position: {
        my: "left top",
        at: "left+50 bottom-2",
        collision: "none"
    }
});

function openSourceCodeInBrowser() {
    window.electronAPI.openSourceCodeInBrowser();
}

// Move inline onclick handler to addEventListener
document.addEventListener('DOMContentLoaded', function () {
    // Request the options from the main process
    window.electronAPI.requestOptions();

    // Add event listener for source code link
    const sourceCodeLink = document.querySelector('a.extern-link');
    if (sourceCodeLink) {
        sourceCodeLink.addEventListener('click', function (e) {
            e.preventDefault();
            openSourceCodeInBrowser();
        });
    }

    // Add event listeners for tab buttons using their IDs
    const compareTabBtn = document.getElementById('compare-tab');
    const settingsTabBtn = document.getElementById('settings-tab');

    if (compareTabBtn) {
        compareTabBtn.addEventListener('click', function (event) {
            openTab(event, 'CompareMode');
        });
    }

    if (settingsTabBtn) {
        settingsTabBtn.addEventListener('click', function (event) {
            openTab(event, 'CompareSettings');
        });
    }
});