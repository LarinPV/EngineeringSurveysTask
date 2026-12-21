/**
 * Application controller for Engineering Surveys Task (Задание на инженерные изыскания).
 */

let dictionaries = {};
let currentFormData = {};
let validationErrors = [];
let validateTimeout = null;

function escapeHtml(str) {
    if (str == null) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

const BASIC_SURVEY_DEFAULTS = {
    "1": {
        type: "1",
        label: "Инженерно-геодезические изыскания",
        purposes: ["Получение достоверных и достаточных данных"],
        tasks: [
            "Развитие съемочной геодезической сети",
            "Топографическая съемка площадки в границах землеотвода",
            "Подеревная съемка и согласование подземных коммуникаций с эксплуатирующими организациями"
        ],
        additionalRequirements: "В соответствии с СП 47.13330.2016 и СП 11-104-97."
    },
    "2": {
        type: "2",
        label: "Инженерно-геологические изыскания",
        purposes: ["Установление физико-механических свойств грунтов и гидрогеологического режима"],
        tasks: [
            "Проходка инженерно-геологических скважин глубиной до 15-20 м",
            "Отбор монолитов и проб грунта ненарушенной структуры, проб подземных вод",
            "Полевые испытания грунтов методом статического зондирования",
            "Лабораторные исследования физико-механических свойств грунтов и химического состава вод"
        ],
        additionalRequirements: "В соответствии с СП 47.13330.2016 и СП 11-105-97."
    },
    "3": {
        type: "3",
        label: "Инженерно-гидрометеорологические изыскания",
        purposes: [
            "Изучение гидрологического режима водных объектов, климатических условий и метеорологических характеристик района строительства",
            "Определение расчетных гидрологических и климатических характеристик для обоснования проектных решений"
        ],
        tasks: [
            "Сбор, анализ и обобщение материалов гидрометеорологической изученности района",
            "Определение расчетных климатических характеристик (температурный режим, ветровое давление, снеговой покров, глубина сезонного промерзания грунта, интенсивность осадков)",
            "Определение расчетных гидрологических характеристик водных объектов (наивысшие уровни и максимальные расходы вод, границы зон затопления)"
        ],
        additionalRequirements: "В соответствии с требованиями СП 47.13330.2016, СП 131.13330.2020 и СП 11-103-97."
    },
    "4": {
        type: "4",
        label: "Инженерно-экологические изыскания",
        purposes: ["Оценка экологической обстановки площадки строительства и прогноз возможных изменений"],
        tasks: [
            "Маршрутные экологические наблюдения",
            "Опробование почвенного покрова на содержание тяжелых металлов, бенз(а)пирена, нефтепродуктов",
            "Радиационно-экологические исследования (гамма-съемка, измерение плотности потока радона)",
            "Санитарно-эпидемиологические замеры уровня шума и вибрации"
        ],
        additionalRequirements: "В соответствии с СП 47.13330.2016 и СП 11-102-97."
    },
    "5": {
        type: "5",
        label: "Инженерно-геотехнические изыскания",
        purposes: ["Построение расчетных геомеханических моделей взаимодействия зданий и сооружений с грунтовым основанием"],
        tasks: [
            "Определение прочностных и деформационных характеристик грунтов методами трехосного сжатия",
            "Моделирование напряженно-деформированного состояния массива грунтов основания"
        ],
        additionalRequirements: "В соответствии с СП 47.13330.2016 и СП 22.13330.2016."
    }
};

document.addEventListener("DOMContentLoaded", async () => {
    await loadDictionaries();
    initEventListeners();
    initClassifier();
    initTransferActions();
    
    // Check if there is saved draft in localStorage
    const saved = localStorage.getItem("surveys_task_draft");
    if (saved) {
        try {
            const data = JSON.parse(saved);
            // Ensure hydrometeorological survey card is included if not present in draft
            const basicList = data.engineeringSurveyTypes?.basic;
            if (Array.isArray(basicList)) {
                const hasHydro = basicList.some(s => String(s.type) === "3");
                if (!hasHydro) {
                    basicList.push(BASIC_SURVEY_DEFAULTS["3"]);
                }
            }

            // Migrate legacy requirements in draft if present
            if (data.engineeringSurveyTypes?.basic) {
                data.engineeringSurveyTypes.basic.forEach(s => {
                    if (String(s.type) === "1" && s.additionalRequirements?.includes("Балтийская система высот")) {
                        s.additionalRequirements = "В соответствии с СП 47.13330.2016 и СП 11-104-97.";
                    }
                });
            }
            if (data.objectInfo) {
                if (data.objectInfo.designFeatures === "Каркасное двухэтажное здание из металлоконструкций со сэндвич-панелями" ||
                    data.objectInfo.designFeatures === "Каркасное двухэтажное здание из металлоконструкций со сэндвич-панелями и административно-бытовым блоком") {
                    data.objectInfo.designFeatures = "Каркасное здание. Габариты здания в плане, этажность, высотные отметки, нагрузки и тип фундамента являются ориентировочными (предварительными) и подлежат окончательному расчету и уточнению на этапе разработки проектной документации по результатам настоящих инженерных изысканий.";
                }
            }
            if (data.purposes && Array.isArray(data.purposes)) {
                data.purposes = data.purposes.map(p => {
                    if (typeof p === "string" && (p.includes("об ин") || p.includes("достоверных материалов") || p === "Получение необходимых и достаточных данных для обоснования основных проектных решений")) {
                        return "Получение необходимых и достаточных данных для обоснования основных проектных решений, выбора типа основания и фундамента, глубины его заложения";
                    }
                    return p;
                });
            }
            if (data.tasks && Array.isArray(data.tasks)) {
                const hasFoundTask = data.tasks.some(t => typeof t === "string" && t.includes("варианты фундаментов"));
                if (!hasFoundTask) {
                    data.tasks.splice(2, 0, "Определение физико-механических характеристик грунтов для расчета основания по деформациям и несущей способности под различные варианты фундаментов (ленточные, плитные, свайные)");
                }
            }
            if (data.requirements) {
                if (data.requirements.accuracySecurity?.includes("В соответствии с требованиями СП 47.13330.2016")) {
                    data.requirements.accuracySecurity = "согласно СП 47.13330.2016";
                }
                if (data.requirements.forecast?.includes("Выполнить прогноз возможных изменений") || data.requirements.forecast?.includes("Выполнить прогноз возможного подъема")) {
                    data.requirements.forecast = "отсутствуют";
                }
                if (data.requirements.suggestions?.includes("Предусмотреть рекомендации")) {
                    data.requirements.suggestions = "-";
                }
                if (data.requirements.insideControlQuality?.includes("Многоступенчатый") || data.requirements.insideControlQuality?.includes("Контроль качества силами")) {
                    data.requirements.insideControlQuality = "осуществляется исполнителем инженерных изысканий";
                }
                if (data.requirements.compositionOrderTransfer?.includes("USB-носителе") || data.requirements.compositionOrderTransfer?.includes("XML по установленной схеме")) {
                    data.requirements.compositionOrderTransfer = "Технический отчет передается заказчику в 3-х печатных экземплярах и в электронном виде на CD-носителе (файлы в формате PDF/A).";
                }
                if (data.requirements.modelFormat?.includes("Предоставить цифровую") || data.requirements.modelFormat?.includes("IFC")) {
                    data.requirements.modelFormat = "не требуется";
                }
            }
            populateForm(data, false);
            const autosaveNotice = document.getElementById("autosaveStatus");
            if (autosaveNotice) autosaveNotice.textContent = "Черновик из памяти";
        } catch (e) {
            localStorage.removeItem("surveys_task_draft");
            loadPreset("areal", false);
        }
    } else {
        // Load default areal preset
        loadPreset("areal", false);
    }

    const reqDateEl = document.getElementById("reqDate");
    if (reqDateEl && !reqDateEl.value) {
        reqDateEl.value = new Date().toISOString().split('T')[0];
    }
});

/**
 * Loads official dictionaries from backend API.
 */
async function loadDictionaries() {
    if (window.SCHEMA_DICTIONARIES && Object.keys(window.SCHEMA_DICTIONARIES).length > 0) {
        dictionaries = window.SCHEMA_DICTIONARIES;
        populateDictionarySelects();
        return;
    }
    try {
        const res = await fetch("/api/dictionaries");
        dictionaries = await res.json();
        populateDictionarySelects();
    } catch (e) {
        console.warn("Could not fetch dictionaries from API, using fallback:", e);
        if (window.SCHEMA_DICTIONARIES) {
            dictionaries = window.SCHEMA_DICTIONARIES;
            populateDictionarySelects();
        }
    }
}

function populateDictionarySelects() {
    // Regions
    const regionSelects = document.querySelectorAll(".region-select");
    const regions = dictionaries["tRegionCode"] || [];
    regionSelects.forEach(sel => {
        sel.innerHTML = "";
        regions.forEach(r => {
            const opt = document.createElement("option");
            opt.value = r.value;
            opt.textContent = `${r.value} - ${r.label}`;
            sel.appendChild(opt);
        });
        sel.value = "77"; // default region
    });

    // Object Status
    populateSelect("objStatus", "tObjectStatus", "Проектируемый");
    // Dangerous Industrial Class
    populateSelect("objDangerClass", "tDangerIndustrialClass", "Не относится к опасным производственным объектам");
    // Fire Danger
    populateSelect("objFireCategory", "tFireDangerCategory", "Категория не устанавливается");
    // Foundation Type
    populateSelect("foundType", "tFoundationType", "Столбчатый");
    const updateFoundationLoadLabel = () => {
        const ft = document.getElementById("foundType")?.value || "";
        const lbl = document.querySelector('label[for="foundSoilLoad"]');
        const conv = document.getElementById("pileLoadConverter");
        const isPile = ft.toLowerCase().includes("свайн");
        if (lbl) {
            lbl.innerHTML = isPile
                ? 'Нагрузка на сваю / куст свай (PileLoad), кН <span class="req">*</span>'
                : 'Предполагаемая нагрузка на грунты, кН/м² <span class="req">*</span>';
        }
        if (conv) {
            conv.style.display = isPile ? "flex" : "none";
            if (isPile) {
                const knVal = parseFloat(document.getElementById("foundSoilLoad")?.value);
                const tonsEl = document.getElementById("foundPileTons");
                if (tonsEl && !isNaN(knVal) && document.activeElement !== tonsEl) {
                    tonsEl.value = (knVal / 9.80665).toFixed(1);
                }
            }
        }
    };
    document.getElementById("foundType")?.addEventListener("change", updateFoundationLoadLabel);
    document.getElementById("foundPileTons")?.addEventListener("input", (e) => {
        const tons = parseFloat(e.target.value);
        const knInput = document.getElementById("foundSoilLoad");
        if (knInput && !isNaN(tons)) {
            knInput.value = Math.round(tons * 9.80665);
            triggerAutoSaveAndValidate();
        }
    });
    document.getElementById("foundSoilLoad")?.addEventListener("input", (e) => {
        const tonsEl = document.getElementById("foundPileTons");
        const isPile = (document.getElementById("foundType")?.value || "").toLowerCase().includes("свайн");
        if (tonsEl && isPile && document.activeElement !== tonsEl) {
            const kn = parseFloat(e.target.value);
            tonsEl.value = isNaN(kn) ? "" : (kn / 9.80665).toFixed(1);
        }
    });
    updateFoundationLoadLabel();
    // Foundation Material
    populateSelect("foundMaterial", "tFoundationMaterial", "Железобетон");
    // Scales
    populateSelect("shootingScale", "tScale", "1:500");
    populateSelect("linearScale", "tScale", "1:1000");
    populateSelect("linearProfileScale", "tScale", "1:1000");
    // Section Relief
    populateSelect("sectionRelief", "tSectionRelief", "0,5");
    populateSelect("linearSectionRelief", "tSectionRelief", "0,5");
    // Construction Type
    populateSelect("constructionType", "tConstructionType", "строительство");
    // Survey Stage
    populateSelect("surveyStage", "tEngineeringSurveyStage", "4");

    // Dangerous processes checkboxes
    const procContainer = document.getElementById("processesCheckboxes");
    if (procContainer) {
        procContainer.innerHTML = "";
        const procs = dictionaries["tProcess"] || [];
        procs.forEach((p, idx) => {
            const label = document.createElement("label");
            label.className = "checkbox-label";
            label.innerHTML = `
                <input type="checkbox" name="dangProcess" value="${p.value}" ${p.value === 'подтопление' ? 'checked' : ''}>
                <span>${p.label}</span>
            `;
            procContainer.appendChild(label);
        });
    }

    // Specific soils checkboxes
    const soilsContainer = document.getElementById("soilsCheckboxes");
    if (soilsContainer) {
        soilsContainer.innerHTML = "";
        const soils = dictionaries["tSoil"] || [];
        soils.forEach((s, idx) => {
            const label = document.createElement("label");
            label.className = "checkbox-label";
            label.innerHTML = `
                <input type="checkbox" name="specSoil" value="${s.value}">
                <span>${s.label}</span>
            `;
            soilsContainer.appendChild(label);
        });
    }
}

function populateSelect(elemId, dictKey, defaultValue = "") {
    const sel = document.getElementById(elemId);
    if (!sel) return;
    sel.innerHTML = "";
    const items = dictionaries[dictKey] || [];
    items.forEach(item => {
        const opt = document.createElement("option");
        opt.value = item.value;
        opt.textContent = item.label || item.value;
        sel.appendChild(opt);
    });
    if (defaultValue) {
        sel.value = defaultValue;
    }
}

/**
 * Initializes all UI event listeners.
 */
function initEventListeners() {
    // Navigation tabs
    document.querySelectorAll(".nav-item").forEach(btn => {
        btn.addEventListener("click", () => {
            switchTab(btn.getAttribute("data-tab"));
        });
    });

    document.querySelectorAll(".btn-next").forEach(btn => {
        btn.addEventListener("click", () => {
            switchTab(btn.getAttribute("data-next"));
        });
    });

    document.querySelectorAll(".btn-prev").forEach(btn => {
        btn.addEventListener("click", () => {
            switchTab(btn.getAttribute("data-prev"));
        });
    });

    // Object type toggle
    document.querySelectorAll('input[name="objType"]').forEach(radio => {
        radio.addEventListener("change", (e) => {
            toggleObjectType(e.target.value);
            triggerAutoSaveAndValidate();
        });
    });

    // Linear subtype toggle
    document.getElementById("linearSubType")?.addEventListener("change", () => {
        toggleLinearSubType();
        triggerAutoSaveAndValidate();
    });

    // Presets
    document.getElementById("btnPresetAreal").addEventListener("click", () => loadPreset("areal"));
    document.getElementById("btnPresetLinear").addEventListener("click", () => loadPreset("linear"));

    // Reset / Clear form
    const resetModal = document.getElementById("resetModal");
    const openResetModal = () => {
        if (resetModal) resetModal.classList.add("show");
    };
    const closeResetModal = () => {
        if (resetModal) resetModal.classList.remove("show");
    };

    document.getElementById("btnClearForm")?.addEventListener("click", openResetModal);
    document.getElementById("btnCloseResetModal")?.addEventListener("click", closeResetModal);
    document.getElementById("btnCancelReset")?.addEventListener("click", closeResetModal);
    resetModal?.addEventListener("click", (e) => {
        if (e.target === resetModal) closeResetModal();
    });

    document.getElementById("btnConfirmReset")?.addEventListener("click", () => {
        closeResetModal();
        resetToBlank();
    });
    document.getElementById("btnResetToBlank")?.addEventListener("click", () => {
        closeResetModal();
        resetToBlank();
    });

    // Unified Import (XML or 1-4 Word .docx)
    const fileImportInput = document.getElementById("fileImportInput");
    document.getElementById("btnImport")?.addEventListener("click", () => fileImportInput?.click());
    fileImportInput?.addEventListener("change", (e) => {
        if (e.target.files.length > 0) {
            handleImportedFiles(e.target.files);
            e.target.value = "";
        }
    });

    // Discrepancies modal listeners
    const discModal = document.getElementById("discrepanciesModal");
    const closeDiscModal = () => discModal?.classList.remove("show");
    document.getElementById("btnCloseDiscrepanciesModal")?.addEventListener("click", closeDiscModal);
    document.getElementById("btnCancelDiscrepancies")?.addEventListener("click", closeDiscModal);
    discModal?.addEventListener("click", (e) => {
        if (e.target === discModal) closeDiscModal();
    });
    document.getElementById("btnApplyDiscrepancies")?.addEventListener("click", () => {
        if (!pendingDocxMergeResult) return;
        const { merged, discrepancies, loadedFiles } = pendingDocxMergeResult;
        if (typeof window.applyDiscrepancyChoices === "function") {
            window.applyDiscrepancyChoices(merged, discrepancies);
        }
        closeDiscModal();
        populateForm(merged, true);
        showToast(`Импортировано из Word (${loadedFiles.length} файл(а)). Проверьте ОГРН и координаты контура.`, "success");
        pendingDocxMergeResult = null;
    });

    // Drag and drop XML or Word (.docx) onto window
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("drop", (e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length > 0) {
            handleImportedFiles(e.dataTransfer.files);
        }
    });

    // Export XML
    document.getElementById("btnExportXml").addEventListener("click", () => exportXml(true));
    document.getElementById("btnDownloadXmlFromTab").addEventListener("click", () => exportXml(true));
    
    // Copy XML
    document.getElementById("btnCopyXml").addEventListener("click", () => {
        const viewer = document.getElementById("rawXmlViewer");
        navigator.clipboard.writeText(viewer.textContent).then(() => {
            showToast("XML скопирован в буфер обмена");
        });
    });

    // Official preview (XSLT)
    document.getElementById("btnPreviewOfficial").addEventListener("click", () => showOfficialPreview());
    document.getElementById("btnPreviewFromTab").addEventListener("click", () => showOfficialPreview());

    // Toggle Fullscreen Preview Modal
    const btnFullscreen = document.getElementById("btnToggleFullscreen");
    const previewModalDialog = document.getElementById("previewModalDialog");
    btnFullscreen?.addEventListener("click", () => {
        if (!previewModalDialog) return;
        const isFull = previewModalDialog.classList.toggle("modal-fullscreen");
        const icon = btnFullscreen.querySelector("i");
        const textSpan = document.getElementById("fullscreenBtnText");
        if (icon) {
            icon.className = isFull ? "fa-solid fa-compress" : "fa-solid fa-expand";
        }
        if (textSpan) {
            textSpan.textContent = isFull ? "Свернуть" : "Во весь экран";
        }
    });

    // Print Modal
    document.getElementById("btnPrintModal").addEventListener("click", () => {
        const iframe = document.getElementById("previewIframe");
        if (iframe && iframe.contentWindow) {
            iframe.contentWindow.print();
        }
    });

    // Close preview modal
    const closePreviewModal = () => {
        document.getElementById("previewModal")?.classList.remove("show");
        if (previewModalDialog) {
            previewModalDialog.classList.remove("modal-fullscreen");
            const icon = btnFullscreen?.querySelector("i");
            const textSpan = document.getElementById("fullscreenBtnText");
            if (icon) icon.className = "fa-solid fa-expand";
            if (textSpan) textSpan.textContent = "Во весь экран";
        }
    };

    document.getElementById("btnCloseModal")?.addEventListener("click", closePreviewModal);
    document.getElementById("previewModal")?.addEventListener("click", (e) => {
        if (e.target.id === "previewModal") closePreviewModal();
    });

    // Validation badge click
    document.getElementById("validationBadge")?.addEventListener("click", async () => {
        const badge = document.getElementById("validationBadge");
        if (badge && badge.classList.contains("status-invalid") && validationErrors.length > 0) {
            showErrorsModal();
            return;
        }
        await runValidation(collectFormData(), true);
    });

    document.getElementById("btnCloseErrorsModal").addEventListener("click", () => {
        document.getElementById("errorsModal").classList.remove("show");
    });
    document.getElementById("btnDismissErrors").addEventListener("click", () => {
        document.getElementById("errorsModal").classList.remove("show");
    });
    document.getElementById("btnForceDownloadXml")?.addEventListener("click", () => {
        document.getElementById("errorsModal").classList.remove("show");
        exportXml(true, true);
    });

    // Dynamic table handlers
    document.getElementById("btnAddInitDoc").addEventListener("click", () => addInitDocRow());
    document.getElementById("btnAddAvailDoc").addEventListener("click", () => addAvailDocRow());
    document.getElementById("btnAddBasicSurvey").addEventListener("click", () => addSurveyCard());
    document.getElementById("btnAddPoint").addEventListener("click", () => addPointRow());
    document.getElementById("btnAddPurpose").addEventListener("click", () => addListItem("purposesContainer", ""));
    document.getElementById("btnAddTask").addEventListener("click", () => addListItem("tasksContainer", ""));
    document.getElementById("btnAddUsedNorm").addEventListener("click", () => addListItem("usedNormsContainer", ""));
    document.getElementById("btnAddAgreedAuthor")?.addEventListener("click", () => {
        addAgreedAuthorCard();
        triggerAutoSaveAndValidate();
    });
    document.getElementById("btnAddDeveloper")?.addEventListener("click", () => {
        addDeveloperCard();
        triggerAutoSaveAndValidate();
    });
    document.getElementById("btnAddTechCustomer")?.addEventListener("click", () => {
        addTechCustomerCard();
        triggerAutoSaveAndValidate();
    });
    document.getElementById("btnAddResearcher")?.addEventListener("click", () => {
        addResearcherCard();
        triggerAutoSaveAndValidate();
    });

    // Coords CSV modal
    document.getElementById("btnImportCoordsCsv").addEventListener("click", () => {
        document.getElementById("coordsModal").classList.add("show");
    });
    document.getElementById("btnCloseCoordsModal").addEventListener("click", () => {
        document.getElementById("coordsModal").classList.remove("show");
    });
    document.getElementById("btnCancelCoords").addEventListener("click", () => {
        document.getElementById("coordsModal").classList.remove("show");
    });
    document.getElementById("btnApplyCoords").addEventListener("click", applyCoordsFromCsv);

    // Boundary image upload
    const imgZone = document.getElementById("imageUploadZone");
    const imgFile = document.getElementById("boundaryImageFile");
    imgZone.addEventListener("click", () => imgFile.click());
    imgFile.addEventListener("change", (e) => {
        if (e.target.files.length > 0) {
            handleImageUpload(e.target.files[0]);
        }
    });
    imgZone.addEventListener("dragover", (e) => {
        e.preventDefault();
        imgZone.classList.add("dragover");
    });
    imgZone.addEventListener("dragleave", () => imgZone.classList.remove("dragover"));
    imgZone.addEventListener("drop", (e) => {
        e.preventDefault();
        imgZone.classList.remove("dragover");
        if (e.dataTransfer.files.length > 0) {
            handleImageUpload(e.dataTransfer.files[0]);
        }
    });

    // Helper button to insert preliminary clause for designFeatures
    document.getElementById("btnInsertPreClause")?.addEventListener("click", () => {
        const dfEl = document.getElementById("objDesignFeatures");
        const clause = "Габариты здания в плане, этажность, высотные отметки, нагрузки и тип фундамента являются ориентировочными (предварительными) и подлежат окончательному расчету и уточнению на этапе разработки проектной документации по результатам настоящих инженерных изысканий.";
        if (!dfEl.value.trim()) {
            dfEl.value = "Каркасное здание. " + clause;
        } else if (!dfEl.value.includes("ориентировочными (предварительными)")) {
            dfEl.value = dfEl.value.trim() + " " + clause;
        }
        triggerAutoSaveAndValidate();
        showToast("Оговорка об ориентировочных параметрах добавлена");
    });

    // Form inputs change trigger auto-save & validate
    document.querySelector(".app-content").addEventListener("input", () => triggerAutoSaveAndValidate());
    document.querySelector(".app-content").addEventListener("change", () => triggerAutoSaveAndValidate());
}

function switchTab(tabId) {
    document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
    document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));

    const targetPane = document.getElementById(tabId);
    const targetNav = document.querySelector(`.nav-item[data-tab="${tabId}"]`);
    if (targetPane) targetPane.classList.add("active");
    if (targetNav) targetNav.classList.add("active");

    if (tabId === "tab-xml") {
        updateRawXmlViewer();
    }
}

function toggleObjectType(type) {
    const areal = document.getElementById("arealFieldsContainer");
    const linear = document.getElementById("linearFieldsContainer");
    const cardCoords = document.getElementById("cardArealCoords");
    const coordsIcon = document.getElementById("coordsCardIcon");
    const coordsTitle = document.getElementById("coordsCardTitle");
    const coordsDesc = document.getElementById("coordsCardDesc");
    const nameLabel = document.getElementById("coordAreaNameLabel");
    const nameInput = document.getElementById("coordAreaName");
    const thPointNum = document.getElementById("thPointNum");

    if (type === "linear") {
        if (areal) areal.style.display = "none";
        if (linear) linear.style.display = "block";
        if (cardCoords) cardCoords.style.display = "block";
        if (coordsIcon) coordsIcon.className = "fa-solid fa-route";
        if (coordsTitle) coordsTitle.textContent = "Каталог координат трассы линейного объекта (маршрут)";
        if (coordsDesc) coordsDesc.textContent = "Для линейного объекта каталог координат описывает ось трассы: начальную точку, промежуточные точки поворота и конечную точку (минимум 2 точки).";
        if (nameLabel) nameLabel.textContent = "Наименование / шифр трассы";
        if (nameInput && (nameInput.value === "Площадка изысканий №1" || !nameInput.value)) {
            nameInput.value = "Основная трасса ПК 0+00 - ПК 48+00";
        }
        if (nameInput) nameInput.placeholder = "Например: Основная трасса ПК 0+00 - ПК 48+00";
        if (thPointNum) thPointNum.textContent = "Точка маршрута";
        toggleLinearSubType();
    } else {
        if (areal) areal.style.display = "block";
        if (linear) linear.style.display = "none";
        if (cardCoords) cardCoords.style.display = "block";
        if (coordsIcon) coordsIcon.className = "fa-solid fa-draw-polygon";
        if (coordsTitle) coordsTitle.textContent = "Каталог координат границ площадки (замкнутый контур)";
        if (coordsDesc) coordsDesc.textContent = "Для площадного объекта указываются характерные поворотные точки замкнутого контура границы площадки (минимум 3 точки).";
        if (nameLabel) nameLabel.textContent = "Наименование / номер участка";
        if (nameInput && (nameInput.value === "Основная трасса ПК 0+00 - ПК 48+00" || !nameInput.value)) {
            nameInput.value = "Площадка изысканий №1";
        }
        if (nameInput) nameInput.placeholder = "Например: Площадка изысканий №1";
        if (thPointNum) thPointNum.textContent = "Точка №";
    }
    renumberPoints();
}

function toggleLinearSubType() {
    const subType = document.getElementById("linearSubType")?.value || "AutomobileRoad";
    const groupEmbankment = document.getElementById("groupEmbankment");
    const groupRailwayExtra = document.getElementById("groupRailwayExtra");
    
    // Hide all subtype specific groups
    document.querySelectorAll(".linear-subtype-group").forEach(el => el.style.display = "none");
    if (groupRailwayExtra) groupRailwayExtra.style.display = "none";
    if (groupEmbankment) groupEmbankment.style.display = "none";

    if (subType === "AutomobileRoad") {
        if (groupEmbankment) {
            groupEmbankment.style.display = "block";
            const lbl = groupEmbankment.querySelector("label");
            if (lbl) lbl.innerHTML = 'Высота насыпи автодороги, м <span class="req">*</span>';
        }
    } else if (subType === "LineRailway") {
        if (groupEmbankment) {
            groupEmbankment.style.display = "block";
            const lbl = groupEmbankment.querySelector("label");
            if (lbl) lbl.innerHTML = 'Высота насыпи ж/д, м <span class="req">*</span>';
        }
        if (groupRailwayExtra) groupRailwayExtra.style.display = "block";
    } else if (subType === "Pipeline") {
        document.querySelectorAll(".group-pipeline").forEach(el => el.style.display = "block");
    } else if (subType === "LinePower") {
        document.querySelectorAll(".group-power").forEach(el => el.style.display = "block");
    } else if (subType === "LineCommunication") {
        document.querySelectorAll(".group-communication").forEach(el => el.style.display = "block");
    } else if (subType === "Bridge") {
        document.querySelectorAll(".group-bridge").forEach(el => el.style.display = "block");
    }
}

/**
 * Collects all current form data into clean JSON dictionary.
 */
function collectFormData() {
    const isLinear = document.querySelector('input[name="objType"]:checked')?.value === "linear";
    
    // Checked dangerous processes
    const dangProcesses = [];
    document.querySelectorAll('input[name="dangProcess"]:checked').forEach(cb => {
        dangProcesses.push(cb.value);
    });

    // Checked specific soils
    const specSoils = [];
    document.querySelectorAll('input[name="specSoil"]:checked').forEach(cb => {
        specSoils.push(cb.value);
    });

    const collectDocRows = (tableSelector, idPrefix, defaultAuthor) => {
        const list = [];
        document.querySelectorAll(`${tableSelector} tbody tr`).forEach(tr => {
            const item = {
                id: tr.getAttribute("data-id") || `${idPrefix}_${list.length + 1}`,
                type: tr.querySelector(".doc-type")?.value || "01.01",
                name: tr.querySelector(".doc-name")?.value || "",
                number: tr.querySelector(".doc-number")?.value || "Б/Н",
                date: tr.querySelector(".doc-date")?.value || "2026-01-01",
                authorNote: tr.querySelector(".doc-author")?.value || defaultAuthor
            };
            const webLink = tr.querySelector(".doc-weblink")?.value.trim() || "";
            if (webLink) item.webLink = webLink;
            if (tr.dataset.fileName) {
                item.file = {
                    name: tr.dataset.fileName,
                    format: tr.dataset.fileFormat || "pdf",
                    checksum: tr.dataset.fileChecksum || "00000000"
                };
            }
            list.push(item);
        });
        return list;
    };

    const initDocs = collectDocRows("#initDocsTable", "doc_init", "Заказчик");
    const availDocs = collectDocRows("#availDocsTable", "doc_avail", "Уполномоченный орган");

    // Basic Surveys
    const basicSurveys = [];
    document.querySelectorAll(".survey-card").forEach(card => {
        const typeVal = card.querySelector(".survey-type-select")?.value || "1";
        const purpInputs = card.querySelectorAll(".survey-purp-input");
        const taskInputs = card.querySelectorAll(".survey-task-input");
        const addReq = card.querySelector(".survey-add-req")?.value || "";

        const purposes = Array.from(purpInputs).map(i => i.value.trim()).filter(Boolean);
        const tasks = Array.from(taskInputs).map(i => i.value.trim()).filter(Boolean);

        basicSurveys.push({
            type: typeVal,
            purposes: purposes.length ? purposes : ["Выполнение инженерных изысканий"],
            tasks: tasks.length ? tasks : ["Полевые и камеральные работы"],
            additionalRequirements: addReq
        });
    });

    // Coordinates points
    const points = [];
    document.querySelectorAll("#pointsTable tbody tr").forEach(tr => {
        const x = tr.querySelector(".pt-x")?.value.trim();
        const y = tr.querySelector(".pt-y")?.value.trim();
        if (x && y) {
            points.push({ x, y });
        }
    });

    // List items helper
    const getListItems = (containerId) => {
        const items = [];
        document.querySelectorAll(`#${containerId} .list-item-input`).forEach(i => {
            const val = i.value.trim();
            if (val) items.push(val);
        });
        return items;
    };

    // Authors (Approver + Agreed authors)
    const authorEntityType = document.getElementById("authorEntityType")?.value || "Organization";
    const approverItem = authorEntityType === "IndividualEntrepreneur"
        ? {
            type: "IndividualEntrepreneur",
            individualEntrepreneur: {
                functionalRole: "Утверждено",
                noprizNumber: document.getElementById("authorOrgNopriz")?.value.trim() || "Не требуется",
                surname: document.getElementById("authorRepSurname")?.value.trim() || "",
                name: document.getElementById("authorRepName")?.value.trim() || "",
                patronymic: document.getElementById("authorRepPatronymic")?.value.trim() || "",
                ogrnip: document.getElementById("authorOrgOgrn")?.value.trim() || "",
                inn: document.getElementById("authorOrgInn")?.value.trim() || "",
                regionCode: document.getElementById("authorRegionCode")?.value || "77",
                postIndex: document.getElementById("authorPostIndex")?.value.trim() || "",
                oktmoCode: document.getElementById("authorOktmoCode")?.value.trim() || "45382000",
                oktmoName: document.getElementById("authorOktmoName")?.value.trim() || "муниципальный округ Тверской",
                note: document.getElementById("authorAddressNote")?.value.trim() || "",
                email: document.getElementById("authorRepEmail")?.value.trim() || ""
            }
        }
        : {
            type: "Organization",
            organization: {
                fullName: document.getElementById("authorOrgFullName")?.value.trim() || "",
                abbreviatedName: document.getElementById("authorOrgShortName")?.value.trim() || "",
                inn: document.getElementById("authorOrgInn")?.value.trim() || "",
                kpp: document.getElementById("authorOrgKpp")?.value.trim() || "",
                ogrn: document.getElementById("authorOrgOgrn")?.value.trim() || "",
                noprizNumber: document.getElementById("authorOrgNopriz")?.value.trim() || "Не требуется",
                email: document.getElementById("authorRepEmail")?.value.trim() || "",
                regionCode: document.getElementById("authorRegionCode")?.value || "77",
                oktmoCode: document.getElementById("authorOktmoCode")?.value.trim() || "45382000",
                oktmoName: document.getElementById("authorOktmoName")?.value.trim() || "муниципальный округ Тверской",
                note: document.getElementById("authorAddressNote")?.value.trim() || ""
            },
            representatives: [{
                functionalRole: "Утверждено",
                surname: document.getElementById("authorRepSurname")?.value.trim() || "",
                name: document.getElementById("authorRepName")?.value.trim() || "",
                patronymic: document.getElementById("authorRepPatronymic")?.value.trim() || "",
                position: document.getElementById("authorRepPosition")?.value.trim() || "",
                email: document.getElementById("authorRepEmail")?.value.trim() || ""
            }]
        };
    const authors = [approverItem];

    document.querySelectorAll("#agreedAuthorsContainer .agreed-author-card").forEach(card => {
        authors.push({
            type: "Organization",
            organization: {
                fullName: card.querySelector(".agreed-org-fullname")?.value.trim() || "",
                abbreviatedName: card.querySelector(".agreed-org-shortname")?.value.trim() || "",
                inn: card.querySelector(".agreed-org-inn")?.value.trim() || "",
                kpp: card.querySelector(".agreed-org-kpp")?.value.trim() || "",
                ogrn: card.querySelector(".agreed-org-ogrn")?.value.trim() || "",
                noprizNumber: card.querySelector(".agreed-org-nopriz")?.value.trim() || "Не требуется",
                email: card.querySelector(".agreed-rep-email")?.value.trim() || "",
                regionCode: card.querySelector(".agreed-org-region")?.value || "77",
                oktmoCode: card.querySelector(".agreed-org-oktmo-code")?.value.trim() || "45382000",
                oktmoName: card.querySelector(".agreed-org-oktmo-name")?.value.trim() || "муниципальный округ Тверской",
                note: card.querySelector(".agreed-org-address")?.value.trim() || ""
            },
            representatives: [{
                functionalRole: "Согласовано",
                surname: card.querySelector(".agreed-rep-surname")?.value.trim() || "",
                name: card.querySelector(".agreed-rep-name")?.value.trim() || "",
                patronymic: card.querySelector(".agreed-rep-patronymic")?.value.trim() || "",
                position: card.querySelector(".agreed-rep-position")?.value.trim() || "",
                email: card.querySelector(".agreed-rep-email")?.value.trim() || ""
            }]
        });
    });

    // Developers
    const developers = [];
    document.querySelectorAll("#developersContainer .developer-card").forEach(card => {
        const devType = card.querySelector(".dev-entity-type")?.value || "Organization";
        if (devType === "Person") {
            developers.push({
                type: "Person",
                person: {
                    surname: card.querySelector(".dev-person-surname")?.value.trim() || "",
                    name: card.querySelector(".dev-person-name")?.value.trim() || "",
                    patronymic: card.querySelector(".dev-person-patronymic")?.value.trim() || "",
                    email: card.querySelector(".dev-org-email")?.value.trim() || "",
                    regionCode: card.querySelector(".dev-org-region")?.value || "77",
                    postIndex: card.querySelector(".dev-person-postindex")?.value.trim() || "",
                    oktmoCode: card.querySelector(".dev-org-oktmo-code")?.value.trim() || "45382000",
                    oktmoName: card.querySelector(".dev-org-oktmo-name")?.value.trim() || "муниципальный округ Тверской",
                    note: card.querySelector(".dev-org-address")?.value.trim() || ""
                }
            });
        } else {
            developers.push({
                type: "Organization",
                organization: {
                    fullName: card.querySelector(".dev-org-fullname")?.value.trim() || "",
                    abbreviatedName: card.querySelector(".dev-org-shortname")?.value.trim() || "",
                    inn: card.querySelector(".dev-org-inn")?.value.trim() || "",
                    kpp: card.querySelector(".dev-org-kpp")?.value.trim() || "",
                    ogrn: card.querySelector(".dev-org-ogrn")?.value.trim() || "",
                    email: card.querySelector(".dev-org-email")?.value.trim() || "",
                    regionCode: card.querySelector(".dev-org-region")?.value || "77",
                    oktmoCode: card.querySelector(".dev-org-oktmo-code")?.value.trim() || "45382000",
                    oktmoName: card.querySelector(".dev-org-oktmo-name")?.value.trim() || "муниципальный округ Тверской",
                    note: card.querySelector(".dev-org-address")?.value.trim() || ""
                }
            });
        }
    });

    // Technical Customers
    const technicalCustomers = [];
    document.querySelectorAll("#techCustomersContainer .tech-customer-card").forEach(card => {
        technicalCustomers.push({
            organization: {
                fullName: card.querySelector(".tc-org-fullname")?.value.trim() || "",
                abbreviatedName: card.querySelector(".tc-org-shortname")?.value.trim() || "",
                inn: card.querySelector(".tc-org-inn")?.value.trim() || "",
                kpp: card.querySelector(".tc-org-kpp")?.value.trim() || "",
                ogrn: card.querySelector(".tc-org-ogrn")?.value.trim() || "",
                noprizNumber: card.querySelector(".tc-org-nopriz")?.value.trim() || "Не требуется",
                email: card.querySelector(".tc-org-email")?.value.trim() || "",
                regionCode: card.querySelector(".tc-org-region")?.value || "77",
                oktmoCode: card.querySelector(".tc-org-oktmo-code")?.value.trim() || "45382000",
                oktmoName: card.querySelector(".tc-org-oktmo-name")?.value.trim() || "муниципальный округ Тверской",
                note: card.querySelector(".tc-org-address")?.value.trim() || ""
            }
        });
    });

    // Researchers
    const researchers = [];
    document.querySelectorAll("#researchersContainer .researcher-card").forEach(card => {
        researchers.push({
            organization: {
                fullName: card.querySelector(".res-org-fullname")?.value.trim() || "",
                abbreviatedName: card.querySelector(".res-org-shortname")?.value.trim() || "",
                noprizNumber: card.querySelector(".res-org-nopriz")?.value.trim() || "Не требуется",
                inn: card.querySelector(".res-org-inn")?.value.trim() || "",
                kpp: card.querySelector(".res-org-kpp")?.value.trim() || "",
                ogrn: card.querySelector(".res-org-ogrn")?.value.trim() || "",
                email: card.querySelector(".res-org-email")?.value.trim() || "",
                regionCode: card.querySelector(".res-org-region")?.value || "77",
                oktmoCode: card.querySelector(".res-org-oktmo-code")?.value.trim() || "45382000",
                oktmoName: card.querySelector(".res-org-oktmo-name")?.value.trim() || "муниципальный округ Тверской",
                note: card.querySelector(".res-org-address")?.value.trim() || ""
            },
            contract: {
                number: card.querySelector(".res-contract-num")?.value.trim() || "",
                date: card.querySelector(".res-contract-date")?.value || "",
                ...(card.dataset.contractFileName ? {
                    file: {
                        name: card.dataset.contractFileName,
                        format: card.dataset.contractFileFormat || "pdf",
                        checksum: card.dataset.contractFileChecksum || "00000000"
                    }
                } : {})
            }
        });
    });

    const data = {
        versionNumber: parseInt(document.getElementById("docVersionNumber").value) || 1,
        requisites: {
            number: document.getElementById("reqNumber").value.trim(),
            date: document.getElementById("reqDate").value,
            securityLabel: document.getElementById("reqSecurityLabel").value,
            authors: authors
        },
        objectInfo: {
            type: isLinear ? "linear" : "areal",
            objectStatus: document.getElementById("objStatus").value,
            name: document.getElementById("objName").value.trim(),
            regionCode: document.getElementById("objRegionCode").value,
            oktmoCode: document.getElementById("objOktmoCode").value.trim(),
            oktmoName: document.getElementById("objOktmoName").value.trim(),
            note: document.getElementById("objAddressNote").value.trim(),
            cadastralDistrict: document.getElementById("objCadastralDistrict").value.trim(),
            cadastralSite: document.getElementById("objCadastralSite").value.trim(),
            responsibilityLevel: document.getElementById("objResponsibility").value,
            functionsClass: document.getElementById("objFunctionsClass")?.value.trim() || "02.01.001.001",
            functionsFeatures: document.getElementById("objFunctionsFeatures")?.value.trim() || "",
            dangerousIndustrialObject: document.getElementById("objDangerClass")?.value || "Не относится к опасным производственным объектам",
            fireDangerCategory: document.getElementById("objFireCategory")?.value || "Категория не устанавливается",
            peoplePermanentStay: document.getElementById("objPeopleStay")?.value || "да",
            designFeatures: document.getElementById("objDesignFeatures")?.value.trim() || "",
            width: parseFloat(document.getElementById("objWidth")?.value) || 36,
            length: isLinear ? (parseFloat(document.getElementById("linearLength")?.value) || 5.0) : (parseFloat(document.getElementById("objLength")?.value) || 60),
            height: parseFloat(document.getElementById("objHeight")?.value) || 12,
            numberFloors: parseInt(document.getElementById("objNumberFloors")?.value) || 2,
            approximateWeight: parseFloat(document.getElementById("objWeight")?.value) || 3500,
            foundation: {
                type: document.getElementById("foundType")?.value || "Столбчатый",
                material: document.getElementById("foundMaterial")?.value || "Железобетон",
                size: parseFloat(document.getElementById("foundSize")?.value) || 2.5,
                depth: parseFloat(document.getElementById("foundDepth")?.value) || 2.5,
                soilLoad: parseFloat(document.getElementById("foundSoilLoad")?.value) || 200
            },
            siteWidth: parseFloat(document.getElementById("siteWidth")?.value) || 100,
            siteLength: parseFloat(document.getElementById("siteLength")?.value) || 150,
            shootingScale: isLinear ? (document.getElementById("linearScale")?.value || "1:1000") : (document.getElementById("shootingScale")?.value || "1:500"),
            sectionRelief: isLinear ? (document.getElementById("linearSectionRelief")?.value || "0,5") : (document.getElementById("sectionRelief")?.value || "0,5"),

            // Linear specific
            linearSubType: document.getElementById("linearSubType")?.value || "AutomobileRoad",
            embankmentHeight: parseFloat(document.getElementById("linearEmbankment")?.value) || 2.0,
            sleepersMaterial: document.getElementById("linearSleepersMaterial")?.value || "Железобетон",
            layingMethod: (document.getElementById("linearSubType")?.value === "LineCommunication" ? document.getElementById("linearCommLayingMethod")?.value : document.getElementById("linearLayingMethod")?.value) || "Подземные",
            materialPipe: document.getElementById("linearMaterialPipe")?.value || "Металл",
            pipeDepth: document.getElementById("linearPipeDepth")?.value ? parseFloat(document.getElementById("linearPipeDepth").value) : null,
            pipeDiameter: document.getElementById("linearPipeDiameter")?.value ? parseFloat(document.getElementById("linearPipeDiameter").value) : null,
            pressure: document.getElementById("linearPressure")?.value ? parseFloat(document.getElementById("linearPressure").value) : null,
            foundationType: (document.getElementById("linearSubType")?.value === "Bridge" ? document.getElementById("linearBridgeFoundType")?.value : document.getElementById("linearPowerFoundType")?.value) || "Столбчатый",
            foundationMaterial: (document.getElementById("linearSubType")?.value === "Bridge" ? document.getElementById("linearBridgeFoundMaterial")?.value : document.getElementById("linearPowerFoundMaterial")?.value) || "Железобетон",
            foundationDepth: parseFloat((document.getElementById("linearSubType")?.value === "Bridge" ? document.getElementById("linearBridgeFoundDepth")?.value : document.getElementById("linearPowerFoundDepth")?.value) || 2.5),
            materialCable: document.getElementById("linearCommMaterialCable")?.value || "Медь",
            cableDepth: document.getElementById("linearCommCableDepth")?.value ? parseFloat(document.getElementById("linearCommCableDepth").value) : null,
            shootingWidth: parseFloat(document.getElementById("linearShootingWidth")?.value) || 50,
            scalePlanProfile: document.getElementById("linearProfileScale")?.value || "1:1000"
        },
        surveysInitiationDocuments: initDocs,
        constructionType: document.getElementById("constructionType").value,
        engineeringSurveyTimePeriod: document.getElementById("timePeriod").value.trim(),
        developers: developers,
        developer: developers[0] || null,
        technicalCustomers: technicalCustomers,
        technicalCustomer: technicalCustomers[0] || null,
        researchers: researchers,
        purposes: getListItems("purposesContainer"),
        tasks: getListItems("tasksContainer"),
        engineeringSurveyStage: document.getElementById("surveyStage").value,
        engineeringSurveyTypes: {
            basic: basicSurveys,
            special: []
        },
        technogenicImpacts: document.getElementById("technogenicImpacts").value.trim(),
        boundaries: {
            imageType: currentFormData.boundaries?.imageType || "png",
            imageData: currentFormData.boundaries?.imageData || "",
            imageComment: document.getElementById("imageComment").value.trim(),
            areas: !isLinear ? [{
                name: document.getElementById("coordAreaName").value.trim() || "Площадка изысканий №1",
                systemType: document.getElementById("coordSystemType").value,
                coordSysName: document.getElementById("coordSysName").value.trim() || "МСК-77",
                heightSysName: "Балтийская 1977",
                points: points
            }] : [],
            linearRoutes: isLinear ? [{
                name: document.getElementById("coordAreaName").value.trim() || "Основная трасса ПК 0+00 - ПК 48+00",
                systemType: document.getElementById("coordSystemType").value,
                coordSysName: document.getElementById("coordSysName").value.trim() || "МСК-77",
                heightSysName: "Балтийская 1977",
                startPoint: points.length >= 1 ? points[0] : { x: "55.4820", y: "37.2850" },
                middlePoints: points.length > 2 ? points.slice(1, -1) : [],
                finishPoint: points.length >= 2 ? points[points.length - 1] : (points.length === 1 ? points[0] : { x: "55.5240", y: "37.3390" })
            }] : []
        },
        dangerousProcesses: {
            processes: dangProcesses,
            additional: document.getElementById("dangProcessesAdditional").value.trim(),
            permafrost: document.getElementById("permafrostSoils").value,
            permafrostAdditional: document.getElementById("permafrostAdditional").value.trim(),
            specificSoils: specSoils,
            specificSoilsAdditional: document.getElementById("specificSoilsAdditional")?.value.trim() || ""
        },
        requirements: {
            scientificSupport: document.getElementById("reqScientificSupport").value.trim(),
            accuracySecurity: document.getElementById("reqAccuracySecurity").value.trim(),
            forecast: document.getElementById("reqForecast").value.trim(),
            suggestions: document.getElementById("reqSuggestions").value.trim(),
            insideControlQuality: document.getElementById("reqInsideControl").value.trim(),
            outsideControlQuality: document.getElementById("reqOutsideControl").value.trim(),
            outsideControl: {
                type: document.getElementById("reqOutsideControlType")?.value || "",
                description: document.getElementById("reqOutsideControl")?.value.trim() || "",
                representative: {
                    surname: document.getElementById("reqOutsideRepSurname")?.value.trim() || "",
                    name: document.getElementById("reqOutsideRepName")?.value.trim() || "",
                    patronymic: document.getElementById("reqOutsideRepPatronymic")?.value.trim() || "",
                    email: document.getElementById("reqOutsideRepEmail")?.value.trim() || ""
                },
                organization: {
                    fullName: document.getElementById("reqOutsideOrgFullName")?.value.trim() || "",
                    abbreviatedName: document.getElementById("reqOutsideOrgShortName")?.value.trim() || "",
                    inn: document.getElementById("reqOutsideOrgInn")?.value.trim() || "",
                    kpp: document.getElementById("reqOutsideOrgKpp")?.value.trim() || "",
                    ogrn: document.getElementById("reqOutsideOrgOgrn")?.value.trim() || "",
                    email: document.getElementById("reqOutsideOrgEmail")?.value.trim() || "",
                    regionCode: document.getElementById("reqOutsideOrgRegion")?.value || "77",
                    oktmoCode: document.getElementById("reqOutsideOrgOktmoCode")?.value.trim() || "",
                    oktmoName: document.getElementById("reqOutsideOrgOktmoName")?.value.trim() || "",
                    note: document.getElementById("reqOutsideOrgAddress")?.value.trim() || ""
                }
            },
            compositionOrderTransfer: document.getElementById("reqCompositionOrder").value.trim(),
            modelFormat: document.getElementById("reqModelFormat").value.trim(),
            usedNorms: getListItems("usedNormsContainer")
        },
        availableDocuments: availDocs
    };

    return data;
}

/**
 * Populates all form fields from a data dictionary.
 */
function populateForm(data, shouldSaveDraft = false) {
    if (!data) return;
    currentFormData = data;

    // Document & Requisites
    document.getElementById("docVersionNumber").value = data.versionNumber || 1;
    if (data.requisites) {
        document.getElementById("reqNumber").value = data.requisites.number || "";
        document.getElementById("reqDate").value = data.requisites.date || "";
        document.getElementById("reqSecurityLabel").value = data.requisites.securityLabel || "0";

        const authors = data.requisites.authors || [];
        const approver = authors.find(a =>
            a.individualEntrepreneur?.functionalRole === "Утверждено" ||
            a.representatives?.some(r => r.functionalRole === "Утверждено")
        ) || authors[0];
        if (approver?.type === "IndividualEntrepreneur" || approver?.individualEntrepreneur) {
            const ip = approver.individualEntrepreneur || approver;
            toggleAuthorEntityType("IndividualEntrepreneur");
            document.getElementById("authorOrgInn").value = ip.inn || "";
            document.getElementById("authorOrgOgrn").value = ip.ogrnip || "";
            document.getElementById("authorOrgNopriz").value = ip.noprizNumber || "Не требуется";
            document.getElementById("authorRegionCode").value = ip.regionCode || "77";
            if (document.getElementById("authorPostIndex")) {
                document.getElementById("authorPostIndex").value = ip.postIndex || (ip.note?.match(/\b(\d{6})\b/)?.[1] || "");
            }
            document.getElementById("authorOktmoCode").value = ip.oktmoCode || "45382000";
            document.getElementById("authorOktmoName").value = ip.oktmoName || "муниципальный округ Тверской";
            document.getElementById("authorAddressNote").value = ip.note || "";
            document.getElementById("authorRepSurname").value = ip.surname || "";
            document.getElementById("authorRepName").value = ip.name || "";
            document.getElementById("authorRepPatronymic").value = ip.patronymic || "";
            document.getElementById("authorRepPosition").value = "";
            document.getElementById("authorRepEmail").value = ip.email || "";
        } else {
            toggleAuthorEntityType("Organization");
            if (approver?.organization) {
                const org = approver.organization;
                document.getElementById("authorOrgFullName").value = org.fullName || "";
                document.getElementById("authorOrgShortName").value = org.abbreviatedName || "";
                document.getElementById("authorOrgInn").value = org.inn || "";
                document.getElementById("authorOrgKpp").value = org.kpp || "";
                document.getElementById("authorOrgOgrn").value = org.ogrn || "";
                document.getElementById("authorOrgNopriz").value = org.noprizNumber || "Не требуется";
                document.getElementById("authorRegionCode").value = org.regionCode || "77";
                document.getElementById("authorOktmoCode").value = org.oktmoCode || "45382000";
                document.getElementById("authorOktmoName").value = org.oktmoName || "муниципальный округ Тверской";
                document.getElementById("authorAddressNote").value = org.note || "";
            }

            const rep = approver?.representatives?.find(r => r.functionalRole === "Утверждено") || approver?.representatives?.[0];
            if (rep) {
                document.getElementById("authorRepSurname").value = rep.surname || "";
                document.getElementById("authorRepName").value = rep.name || "";
                document.getElementById("authorRepPatronymic").value = rep.patronymic || "";
                document.getElementById("authorRepPosition").value = rep.position || "";
                document.getElementById("authorRepEmail").value = rep.email || "";
            }
        }

        // Agreed authors
        const agreedContainer = document.getElementById("agreedAuthorsContainer");
        if (agreedContainer) {
            agreedContainer.querySelectorAll(".agreed-author-card").forEach(c => c.remove());
            const agreedList = authors.filter(a => a !== approver);
            agreedList.forEach(a => addAgreedAuthorCard(a));
            updateAgreedAuthorsNotice();
        }
    }

    // Object Info
    if (data.objectInfo) {
        const obj = data.objectInfo;
        const isLinear = obj.type === "linear";
        
        const radio = document.querySelector(`input[name="objType"][value="${isLinear ? 'linear' : 'areal'}"]`);
        if (radio) radio.checked = true;
        toggleObjectType(isLinear ? "linear" : "areal");

        document.getElementById("objStatus").value = obj.objectStatus || "Проектируемый";
        document.getElementById("objResponsibility").value = obj.responsibilityLevel || "нормальный";
        document.getElementById("objName").value = obj.name || "";
        document.getElementById("objRegionCode").value = obj.regionCode || "77";
        document.getElementById("objOktmoCode").value = obj.oktmoCode || "45382000";
        document.getElementById("objOktmoName").value = obj.oktmoName || "муниципальный округ Тверской";
        document.getElementById("objAddressNote").value = obj.note || "";
        document.getElementById("objCadastralDistrict").value = obj.cadastralDistrict || "";
        document.getElementById("objCadastralSite").value = obj.cadastralSite || "";

        // Common FunctionsClass & Features for both areal and linear
        const fClass = obj.functionsClass || (isLinear ? "08.01.001.001" : "02.01.001.001");
        document.getElementById("objFunctionsClass").value = fClass;
        document.getElementById("objFunctionsFeatures").value = obj.functionsFeatures || "";
        updateClassifierBadge(fClass);

        if (isLinear) {
            document.getElementById("linearSubType").value = obj.linearSubType || "AutomobileRoad";
            document.getElementById("linearLength").value = obj.length || 5.0;
            document.getElementById("linearShootingWidth").value = obj.shootingWidth || 50;
            document.getElementById("linearEmbankment").value = obj.embankmentHeight || 2.0;
            if (document.getElementById("linearSleepersMaterial") && obj.sleepersMaterial) document.getElementById("linearSleepersMaterial").value = obj.sleepersMaterial;
            if (document.getElementById("linearLayingMethod") && obj.layingMethod) document.getElementById("linearLayingMethod").value = obj.layingMethod;
            if (document.getElementById("linearMaterialPipe") && obj.materialPipe) document.getElementById("linearMaterialPipe").value = obj.materialPipe;
            if (document.getElementById("linearPipeDepth") && obj.pipeDepth) document.getElementById("linearPipeDepth").value = obj.pipeDepth;
            if (document.getElementById("linearPipeDiameter") && obj.pipeDiameter) document.getElementById("linearPipeDiameter").value = obj.pipeDiameter;
            if (document.getElementById("linearPressure") && obj.pressure) document.getElementById("linearPressure").value = obj.pressure;
            if (document.getElementById("linearPowerFoundType") && obj.foundationType) document.getElementById("linearPowerFoundType").value = obj.foundationType;
            if (document.getElementById("linearPowerFoundMaterial") && obj.foundationMaterial) document.getElementById("linearPowerFoundMaterial").value = obj.foundationMaterial;
            if (document.getElementById("linearPowerFoundDepth") && obj.foundationDepth) document.getElementById("linearPowerFoundDepth").value = obj.foundationDepth;
            if (document.getElementById("linearCommLayingMethod") && obj.layingMethod) document.getElementById("linearCommLayingMethod").value = obj.layingMethod;
            if (document.getElementById("linearCommMaterialCable") && obj.materialCable) document.getElementById("linearCommMaterialCable").value = obj.materialCable;
            if (document.getElementById("linearCommCableDepth") && obj.cableDepth) document.getElementById("linearCommCableDepth").value = obj.cableDepth;
            if (document.getElementById("linearBridgeFoundType") && obj.foundationType) document.getElementById("linearBridgeFoundType").value = obj.foundationType;
            if (document.getElementById("linearBridgeFoundMaterial") && obj.foundationMaterial) document.getElementById("linearBridgeFoundMaterial").value = obj.foundationMaterial;
            if (document.getElementById("linearBridgeFoundDepth") && obj.foundationDepth) document.getElementById("linearBridgeFoundDepth").value = obj.foundationDepth;
            document.getElementById("linearScale").value = obj.shootingScale || "1:1000";
            document.getElementById("linearProfileScale").value = obj.scalePlanProfile || "1:1000";
            document.getElementById("linearSectionRelief").value = obj.sectionRelief || "0,5";
            toggleLinearSubType();
        } else {
            document.getElementById("objDangerClass").value = obj.dangerousIndustrialObject || "Не относится к опасным производственным объектам";
            document.getElementById("objFireCategory").value = obj.fireDangerCategory || "Категория не устанавливается";
            document.getElementById("objPeopleStay").value = obj.peoplePermanentStay || "да";
            document.getElementById("objNumberFloors").value = obj.numberFloors || 2;
            document.getElementById("objWidth").value = obj.width || 36;
            document.getElementById("objLength").value = obj.length || 60;
            document.getElementById("objHeight").value = obj.height || 12;
            document.getElementById("objWeight").value = obj.approximateWeight || 3500;
            document.getElementById("objDesignFeatures").value = obj.designFeatures || "";

            if (obj.foundation) {
                document.getElementById("foundType").value = obj.foundation.type || "Столбчатый";
                document.getElementById("foundType")?.dispatchEvent(new Event("change"));
                document.getElementById("foundMaterial").value = obj.foundation.material || "Железобетон";
                document.getElementById("foundDepth").value = obj.foundation.depth || 2.5;
                document.getElementById("foundSize").value = obj.foundation.size || 2.5;
                document.getElementById("foundSoilLoad").value = obj.foundation.soilLoad || 200;
            }

            document.getElementById("siteWidth").value = obj.siteWidth || 100;
            document.getElementById("siteLength").value = obj.siteLength || 150;
            document.getElementById("shootingScale").value = obj.shootingScale || "1:500";
            document.getElementById("sectionRelief").value = obj.sectionRelief || "0,5";
        }
    }

    // Initiation & Period
    document.getElementById("constructionType").value = data.constructionType || "строительство";
    document.getElementById("timePeriod").value = data.engineeringSurveyTimePeriod || "";

    // Initiation Docs table
    const initTbody = document.querySelector("#initDocsTable tbody");
    initTbody.innerHTML = "";
    (data.surveysInitiationDocuments || []).forEach(d => addInitDocRow(d));
    if (initTbody.children.length === 0) addInitDocRow();

    // Developers
    const devContainer = document.getElementById("developersContainer");
    if (devContainer) {
        devContainer.innerHTML = "";
        const devs = data.developers || (data.developer ? [data.developer] : []);
        if (devs.length > 0) {
            devs.forEach((d, idx) => addDeveloperCard(d, idx > 0));
        } else {
            addDeveloperCard(null, false);
        }
    }

    // Technical Customers
    const tcContainer = document.getElementById("techCustomersContainer");
    if (tcContainer) {
        tcContainer.querySelectorAll(".tech-customer-card").forEach(c => c.remove());
        const tcs = data.technicalCustomers || (data.technicalCustomer && data.technicalCustomer.organization?.fullName ? [data.technicalCustomer] : []);
        tcs.forEach(tc => addTechCustomerCard(tc));
        updateTechCustNotice();
    }

    // Researchers
    const resContainer = document.getElementById("researchersContainer");
    if (resContainer) {
        resContainer.innerHTML = "";
        const resList = data.researchers || [];
        if (resList.length > 0) {
            resList.forEach((r, idx) => addResearcherCard(r, idx > 0));
        } else {
            addResearcherCard(null, false);
        }
    }

    // Purposes & Tasks & Stage
    document.getElementById("surveyStage").value = data.engineeringSurveyStage || "4";
    
    const purpContainer = document.getElementById("purposesContainer");
    purpContainer.innerHTML = "";
    (data.purposes || []).forEach(p => addListItem("purposesContainer", p));
    if (purpContainer.children.length === 0) {
        addListItem("purposesContainer", "Получение необходимых и достаточных данных для обоснования основных проектных решений");
    }

    const taskContainer = document.getElementById("tasksContainer");
    taskContainer.innerHTML = "";
    (data.tasks || []).forEach(t => addListItem("tasksContainer", t));
    if (taskContainer.children.length === 0) {
        addListItem("tasksContainer", "Комплексное изучение природных условий площадки строительства");
    }

    // Survey Types
    const surveyContainer = document.getElementById("basicSurveysList");
    surveyContainer.innerHTML = "";
    (data.engineeringSurveyTypes?.basic || []).forEach(s => addSurveyCard(s));
    if (surveyContainer.children.length === 0) {
        addSurveyCard(BASIC_SURVEY_DEFAULTS["1"]);
        addSurveyCard(BASIC_SURVEY_DEFAULTS["2"]);
        addSurveyCard(BASIC_SURVEY_DEFAULTS["3"]);
        addSurveyCard(BASIC_SURVEY_DEFAULTS["4"]);
    }

    // Boundaries & Coords
    if (data.boundaries) {
        document.getElementById("imageComment").value = data.boundaries.imageComment || "Схема границ участка проведения изысканий";
        if (data.boundaries.imageData) {
            setBoundaryImagePreview(data.boundaries.imageData, data.boundaries.imageType || "png");
        } else {
            clearBoundaryImagePreview();
        }

        const isLinear = (data.objectInfo?.type === "linear") || (Array.isArray(data.boundaries.linearRoutes) && data.boundaries.linearRoutes.length > 0 && (!data.boundaries.areas || data.boundaries.areas.length === 0));
        const pointsTbody = document.querySelector("#pointsTable tbody");
        pointsTbody.innerHTML = "";

        if (isLinear && data.boundaries.linearRoutes && data.boundaries.linearRoutes.length > 0) {
            const lr = data.boundaries.linearRoutes[0];
            document.getElementById("coordAreaName").value = lr.name || "Основная трасса ПК 0+00 - ПК 48+00";
            document.getElementById("coordSystemType").value = lr.systemType || "Regional";
            document.getElementById("coordSysName").value = lr.coordSysName || "МСК-77";

            if (lr.startPoint && (lr.startPoint.x || lr.startPoint.y)) {
                addPointRow(lr.startPoint.x, lr.startPoint.y);
            }
            if (Array.isArray(lr.middlePoints)) {
                lr.middlePoints.forEach(pt => addPointRow(pt.x, pt.y));
            }
            if (lr.finishPoint && (lr.finishPoint.x || lr.finishPoint.y)) {
                addPointRow(lr.finishPoint.x, lr.finishPoint.y);
            }
            if (pointsTbody.children.length === 0 && !lr) {
                addPointRow("55.4820", "37.2850");
                addPointRow("55.4950", "37.3010");
                addPointRow("55.5100", "37.3180");
                addPointRow("55.5240", "37.3390");
            }
        } else {
            const area = data.boundaries.areas?.[0];
            if (area) {
                document.getElementById("coordAreaName").value = area.name || "Площадка изысканий №1";
                document.getElementById("coordSystemType").value = area.systemType || "Regional";
                document.getElementById("coordSysName").value = area.coordSysName || "МСК-77";

                (area.points || []).forEach(pt => addPointRow(pt.x, pt.y));
            }
            if (pointsTbody.children.length === 0 && !area) {
                addPointRow("55.7512", "37.6184");
                addPointRow("55.7515", "37.6190");
                addPointRow("55.7508", "37.6195");
            }
        }
        renumberPoints();
    }

    // Dangerous Processes & Soils
    if (data.dangerousProcesses) {
        const d = data.dangerousProcesses;
        document.querySelectorAll('input[name="dangProcess"]').forEach(cb => {
            cb.checked = (d.processes || []).includes(cb.value);
        });
        document.getElementById("dangProcessesAdditional").value = d.additional || "";
        document.getElementById("permafrostSoils").value = d.permafrost || "нет";
        document.getElementById("permafrostAdditional").value = d.permafrostAdditional || "";
        document.querySelectorAll('input[name="specSoil"]').forEach(cb => {
            cb.checked = (d.specificSoils || []).includes(cb.value);
        });
        const specAddEl = document.getElementById("specificSoilsAdditional");
        if (specAddEl) specAddEl.value = d.specificSoilsAdditional || "";
    }

    document.getElementById("technogenicImpacts").value = data.technogenicImpacts || "";

    // Requirements
    if (data.requirements) {
        const r = data.requirements;
        document.getElementById("reqScientificSupport").value = r.scientificSupport || "Не требуется";
        document.getElementById("reqAccuracySecurity").value = r.accuracySecurity || "согласно СП 47.13330.2016";
        document.getElementById("reqForecast").value = r.forecast || "отсутствуют";
        document.getElementById("reqSuggestions").value = (r.suggestions !== undefined && r.suggestions !== "") ? r.suggestions : "-";
        document.getElementById("reqInsideControl").value = r.insideControlQuality || "осуществляется исполнителем инженерных изысканий";
        const oc = r.outsideControl || {};
        const ocType = oc.type || "";
        toggleOutsideControlType(ocType);
        document.getElementById("reqOutsideControl").value = oc.description || r.outsideControlQuality || "";
        const ocRep = oc.representative || {};
        if (document.getElementById("reqOutsideRepSurname")) document.getElementById("reqOutsideRepSurname").value = ocRep.surname || "";
        if (document.getElementById("reqOutsideRepName")) document.getElementById("reqOutsideRepName").value = ocRep.name || "";
        if (document.getElementById("reqOutsideRepPatronymic")) document.getElementById("reqOutsideRepPatronymic").value = ocRep.patronymic || "";
        if (document.getElementById("reqOutsideRepEmail")) document.getElementById("reqOutsideRepEmail").value = ocRep.email || "";
        const ocOrg = oc.organization || {};
        if (document.getElementById("reqOutsideOrgFullName")) document.getElementById("reqOutsideOrgFullName").value = ocOrg.fullName || "";
        if (document.getElementById("reqOutsideOrgShortName")) document.getElementById("reqOutsideOrgShortName").value = ocOrg.abbreviatedName || "";
        if (document.getElementById("reqOutsideOrgInn")) document.getElementById("reqOutsideOrgInn").value = ocOrg.inn || "";
        if (document.getElementById("reqOutsideOrgKpp")) document.getElementById("reqOutsideOrgKpp").value = ocOrg.kpp || "";
        if (document.getElementById("reqOutsideOrgOgrn")) document.getElementById("reqOutsideOrgOgrn").value = ocOrg.ogrn || "";
        if (document.getElementById("reqOutsideOrgEmail")) document.getElementById("reqOutsideOrgEmail").value = ocOrg.email || "";
        if (document.getElementById("reqOutsideOrgRegion")) document.getElementById("reqOutsideOrgRegion").value = ocOrg.regionCode || "77";
        if (document.getElementById("reqOutsideOrgOktmoCode")) document.getElementById("reqOutsideOrgOktmoCode").value = ocOrg.oktmoCode || "";
        if (document.getElementById("reqOutsideOrgOktmoName")) document.getElementById("reqOutsideOrgOktmoName").value = ocOrg.oktmoName || "";
        if (document.getElementById("reqOutsideOrgAddress")) document.getElementById("reqOutsideOrgAddress").value = ocOrg.note || "";
        document.getElementById("reqCompositionOrder").value = r.compositionOrderTransfer || "Технический отчет передается заказчику в 3-х печатных экземплярах и в электронном виде на CD-носителе (файлы в формате PDF/A).";
        document.getElementById("reqModelFormat").value = r.modelFormat || "не требуется";

        const normsContainer = document.getElementById("usedNormsContainer");
        normsContainer.innerHTML = "";
        (r.usedNorms || []).forEach(un => {
            const txt = typeof un === "string" ? un : (un.name + (un.details ? ` (${un.details})` : ""));
            addListItem("usedNormsContainer", txt);
        });
        if (normsContainer.children.length === 0) {
            addListItem("usedNormsContainer", "СП 47.13330.2016 Инженерные изыскания для строительства. Основные положения");
            addListItem("usedNormsContainer", "Градостроительный кодекс Российской Федерации № 190-ФЗ");
        }
    }

    // Available Docs table
    const availTbody = document.querySelector("#availDocsTable tbody");
    availTbody.innerHTML = "";
    (data.availableDocuments || []).forEach(d => addAvailDocRow(d));
    if (availTbody.children.length === 0) addAvailDocRow();

    if (shouldSaveDraft) {
        triggerAutoSaveAndValidate(true);
    } else {
        clearTimeout(validateTimeout);
        setValidationNeedsCheck();
    }
}

/**
 * Loads a preset from backend or local definitions.
 */
async function loadPreset(name, shouldSaveDraft = false) {
    if (typeof getPresetData === "function") {
        const data = getPresetData(name);
        populateForm(data, shouldSaveDraft);
        showToast(`Загружен типовой пример: ${name === 'linear' ? 'Линейный объект' : 'Площадной объект'}`);
        return;
    }
    try {
        const res = await fetch(`/api/preset/${name}`);
        const data = await res.json();
        populateForm(data, shouldSaveDraft);
        showToast(`Загружен типовой пример: ${name === 'linear' ? 'Линейный объект' : 'Площадной объект'}`);
    } catch (e) {
        console.warn("Failed to load preset from API, checking local data:", e);
        if (typeof getPresetData === "function") {
            populateForm(getPresetData(name), shouldSaveDraft);
        }
    }
}

/**
 * Resets form parameters to default areal preset.
 */
function resetToDefaults() {
    clearTimeout(validateTimeout);
    localStorage.removeItem("surveys_task_draft");
    loadPreset("areal", false);
    const notice = document.getElementById("autosaveStatus");
    if (notice) notice.textContent = "Значения по умолчанию";
    showToast("Введенные параметры сброшены к значениям по умолчанию", "success");
}

/**
 * Completely blanks all form inputs for starting from scratch.
 */
function resetToBlank() {
    localStorage.removeItem("surveys_task_draft");
    
    // Tab 1: Requisites
    document.getElementById("reqNumber").value = "";
    document.getElementById("reqDate").value = new Date().toISOString().split('T')[0];
    document.getElementById("reqSecurityLabel").value = "0";
    document.getElementById("docVersionNumber").value = "1";

    // Approver
    toggleAuthorEntityType("Organization");
    document.getElementById("authorOrgFullName").value = "";
    document.getElementById("authorOrgShortName").value = "";
    document.getElementById("authorOrgInn").value = "";
    document.getElementById("authorOrgKpp").value = "";
    document.getElementById("authorOrgOgrn").value = "";
    document.getElementById("authorOrgNopriz").value = "Не требуется";
    document.getElementById("authorRegionCode").value = "77";
    if (document.getElementById("authorPostIndex")) document.getElementById("authorPostIndex").value = "";
    document.getElementById("authorOktmoCode").value = "";
    document.getElementById("authorOktmoName").value = "";
    document.getElementById("authorAddressNote").value = "";
    document.getElementById("authorRepSurname").value = "";
    document.getElementById("authorRepName").value = "";
    document.getElementById("authorRepPatronymic").value = "";
    document.getElementById("authorRepPosition").value = "";
    document.getElementById("authorRepEmail").value = "";

    // Agreed authors
    const agreedContainer = document.getElementById("agreedAuthorsContainer");
    if (agreedContainer) {
        agreedContainer.querySelectorAll(".agreed-author-card").forEach(c => c.remove());
        updateAgreedAuthorsNotice();
    }

    // Tab 2: Object
    document.getElementById("objName").value = "";
    document.getElementById("objRegionCode").value = "77";
    document.getElementById("objOktmoCode").value = "";
    document.getElementById("objOktmoName").value = "";
    document.getElementById("objAddressNote").value = "";
    document.getElementById("objCadastralDistrict").value = "";
    document.getElementById("objCadastralSite").value = "";
    document.getElementById("objFunctionsClass").value = "";
    updateClassifierBadge("");
    document.getElementById("objFunctionsFeatures").value = "";
    document.getElementById("objDesignFeatures").value = "";
    if (document.getElementById("linearSubType")) document.getElementById("linearSubType").value = "AutomobileRoad";
    if (document.getElementById("linearLength")) document.getElementById("linearLength").value = "5.5";
    if (document.getElementById("linearShootingWidth")) document.getElementById("linearShootingWidth").value = "50";
    if (document.getElementById("linearEmbankment")) document.getElementById("linearEmbankment").value = "2.0";
    toggleLinearSubType();

    // Tab 3: Initiation Docs
    const initTbody = document.querySelector("#initDocsTable tbody");
    if (initTbody) {
        initTbody.innerHTML = "";
        addInitDocRow();
    }
    document.getElementById("timePeriod").value = "";

    // Tab 4: Actors
    const devContainer = document.getElementById("developersContainer");
    if (devContainer) {
        devContainer.innerHTML = "";
        addDeveloperCard(null, false);
    }
    const tcContainer = document.getElementById("techCustomersContainer");
    if (tcContainer) {
        tcContainer.querySelectorAll(".tech-customer-card").forEach(c => c.remove());
        updateTechCustNotice();
    }
    const resContainer = document.getElementById("researchersContainer");
    if (resContainer) {
        resContainer.innerHTML = "";
        addResearcherCard(null, false);
    }

    // Tab 5: Purposes & Tasks
    const purpContainer = document.getElementById("purposesContainer");
    if (purpContainer) {
        purpContainer.innerHTML = "";
        addListItem("purposesContainer", "");
    }

    const taskContainer = document.getElementById("tasksContainer");
    if (taskContainer) {
        taskContainer.innerHTML = "";
        addListItem("tasksContainer", "");
    }

    // Tab 6: Basic surveys
    const surveyContainer = document.getElementById("basicSurveysList");
    if (surveyContainer) {
        surveyContainer.innerHTML = "";
        addSurveyCard(BASIC_SURVEY_DEFAULTS["1"]);
    }

    // Tab 7: Boundaries
    clearBoundaryImagePreview();
    const pointsTbody = document.querySelector("#pointsTable tbody");
    if (pointsTbody) pointsTbody.innerHTML = "";

    // Tab 8: Natural processes
    document.querySelectorAll('input[name="dangProcess"]').forEach(cb => cb.checked = false);
    document.getElementById("dangProcessesAdditional").value = "";
    document.getElementById("permafrostSoils").value = "нет";
    document.getElementById("permafrostAdditional").value = "";
    document.querySelectorAll('input[name="specSoil"]').forEach(cb => cb.checked = false);
    const specAddEl = document.getElementById("specificSoilsAdditional");
    if (specAddEl) specAddEl.value = "";
    document.getElementById("technogenicImpacts").value = "";

    // Tab 9: Requirements
    document.getElementById("reqScientificSupport").value = "Не требуется";
    document.getElementById("reqAccuracySecurity").value = "";
    document.getElementById("reqForecast").value = "";
    document.getElementById("reqSuggestions").value = "";
    document.getElementById("reqInsideControl").value = "";
    toggleOutsideControlType("");
    document.getElementById("reqOutsideControl").value = "";
    ["reqOutsideRepSurname", "reqOutsideRepName", "reqOutsideRepPatronymic", "reqOutsideRepEmail",
     "reqOutsideOrgFullName", "reqOutsideOrgShortName", "reqOutsideOrgInn", "reqOutsideOrgKpp",
     "reqOutsideOrgOgrn", "reqOutsideOrgEmail", "reqOutsideOrgOktmoCode", "reqOutsideOrgOktmoName",
     "reqOutsideOrgAddress"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = "";
    });
    if (document.getElementById("reqOutsideOrgRegion")) document.getElementById("reqOutsideOrgRegion").value = "77";
    document.getElementById("reqCompositionOrder").value = "";
    document.getElementById("reqModelFormat").value = "не требуется";

    // Tab 10: Available documents
    const availTbody = document.querySelector("#availDocsTable tbody");
    if (availTbody) {
        availTbody.innerHTML = "";
        addAvailDocRow();
    }

    const notice = document.getElementById("autosaveStatus");
    if (notice) notice.textContent = "Форма очищена";
    showToast("Все поля формы очищены (черновик удален)", "info");
    clearTimeout(validateTimeout);
    setValidationNeedsCheck();
}

/**
 * Builds HTML option tags for region selects.
 */
function buildRegionOptionsHtml(selectedCode = "77") {
    const regions = dictionaries["tRegionCode"] || [];
    if (!regions.length) {
        return `<option value="${selectedCode}" selected>${selectedCode}</option>`;
    }
    return regions.map(r => `<option value="${r.value}" ${String(r.value) === String(selectedCode) ? 'selected' : ''}>${r.value} - ${r.label}</option>`).join('');
}

function updateAgreedAuthorsNotice() {
    const notice = document.getElementById("noAgreedAuthorsNotice");
    const cards = document.querySelectorAll("#agreedAuthorsContainer .agreed-author-card");
    if (notice) {
        notice.style.display = cards.length === 0 ? "block" : "none";
    }
    cards.forEach((c, idx) => {
        const num = c.querySelector(".card-item-num");
        if (num) num.textContent = `№${idx + 1}`;
    });
}

function updateTechCustNotice() {
    const notice = document.getElementById("noTechCustNotice");
    const cards = document.querySelectorAll("#techCustomersContainer .tech-customer-card");
    if (notice) {
        notice.style.display = cards.length === 0 ? "block" : "none";
    }
    cards.forEach((c, idx) => {
        const num = c.querySelector(".card-item-num");
        if (num) num.textContent = `№${idx + 1}`;
    });
}

function updateDevelopersRenumbering() {
    const cards = document.querySelectorAll("#developersContainer .developer-card");
    cards.forEach((c, idx) => {
        const num = c.querySelector(".card-item-num");
        if (num) num.textContent = cards.length > 1 ? `№${idx + 1}` : "";
    });
}

function updateResearchersRenumbering() {
    const cards = document.querySelectorAll("#researchersContainer .researcher-card");
    cards.forEach((c, idx) => {
        const num = c.querySelector(".card-item-num");
        if (num) num.textContent = cards.length > 1 ? `№${idx + 1}` : "";
    });
}

/**
 * Adds an agreed author card (FunctionalRole="Согласовано").
 */
function addAgreedAuthorCard(authorData = null) {
    const container = document.getElementById("agreedAuthorsContainer");
    if (!container) return null;

    const org = authorData?.organization || authorData || {};
    const rep = authorData?.representatives?.[0] || authorData?.representative || {};
    const regionCode = org.regionCode || "77";

    const card = document.createElement("div");
    card.className = "dynamic-card agreed-author-card";
    card.innerHTML = `
        <div class="dynamic-card-header">
            <div class="dynamic-card-title">
                <i class="fa-solid fa-signature"></i>
                <span>Согласующее лицо / организация <span class="card-item-num"></span></span>
            </div>
            <div class="dynamic-card-actions">
                <button type="button" class="btn btn-ghost btn-sm btn-delete-agreed-author" title="Удалить согласующее лицо">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        </div>
        <div class="dynamic-card-body">
            <h4 class="mb-2"><i class="fa-solid fa-building"></i> Организация</h4>
            <div class="grid-2">
                <div class="form-group">
                    <label>Полное наименование организации <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-org-fullname" placeholder='ООО "Согласующая организация"' value="${escapeHtml(org.fullName || '')}" required>
                </div>
                <div class="form-group">
                    <label>Сокращенное наименование</label>
                    <input type="text" class="form-control agreed-org-shortname" placeholder='ООО "Согласующий"' value="${escapeHtml(org.abbreviatedName || '')}">
                </div>
                <div class="form-group">
                    <label>ИНН <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-org-inn" placeholder="10 или 12 цифр" maxlength="12" value="${escapeHtml(org.inn || '')}" required>
                </div>
                <div class="form-group">
                    <label>КПП <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-org-kpp" placeholder="9 цифр" maxlength="9" value="${escapeHtml(org.kpp || '')}" required>
                </div>
                <div class="form-group">
                    <label>ОГРН <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-org-ogrn" placeholder="13 или 15 цифр" maxlength="15" value="${escapeHtml(org.ogrn || '')}" required>
                </div>
                <div class="form-group">
                    <label>Реестровый номер НОПРИЗ <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-org-nopriz" placeholder="И-018-000000000000-0000 или Не требуется" value="${escapeHtml(org.noprizNumber || 'Не требуется')}">
                </div>
            </div>

            <h4 class="mt-3 mb-2"><i class="fa-solid fa-map-location-dot"></i> Адрес организации</h4>
            <div class="grid-3">
                <div class="form-group">
                    <label>Субъект РФ <span class="req">*</span></label>
                    <select class="form-control region-select agreed-org-region" required>
                        ${buildRegionOptionsHtml(regionCode)}
                    </select>
                </div>
                <div class="form-group">
                    <label>Код ОКТМО <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-org-oktmo-code" placeholder="8 или 11 цифр" value="${escapeHtml(org.oktmoCode || '')}" required>
                </div>
                <div class="form-group">
                    <label>Муниципальное образование по ОКТМО <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-org-oktmo-name" placeholder="муниципальный округ Тверской" value="${escapeHtml(org.oktmoName || '')}" required>
                </div>
                <div class="form-group col-span-3">
                    <label>Адрес (местонахождение) <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-org-address" placeholder="125009, г. Москва, ул. Примерная, д. 1" value="${escapeHtml(org.note || '')}" required>
                </div>
            </div>

            <h4 class="mt-3 mb-2"><i class="fa-solid fa-user-check"></i> Представитель (подписант с ролью «Согласовано»)</h4>
            <div class="grid-3">
                <div class="form-group">
                    <label>Фамилия <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-rep-surname" placeholder="Иванов" value="${escapeHtml(rep.surname || '')}" required>
                </div>
                <div class="form-group">
                    <label>Имя <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-rep-name" placeholder="Иван" value="${escapeHtml(rep.name || '')}" required>
                </div>
                <div class="form-group">
                    <label>Отчество</label>
                    <input type="text" class="form-control agreed-rep-patronymic" placeholder="Иванович" value="${escapeHtml(rep.patronymic || '')}">
                </div>
                <div class="form-group">
                    <label>Должность <span class="req">*</span></label>
                    <input type="text" class="form-control agreed-rep-position" placeholder="Директор" value="${escapeHtml(rep.position || '')}" required>
                </div>
                <div class="form-group">
                    <label>Email</label>
                    <input type="email" class="form-control agreed-rep-email" placeholder="director@example.com" value="${escapeHtml(rep.email || '')}">
                </div>
            </div>
        </div>
    `;

    // Explicitly set DOM input properties to prevent any HTML entity/quote truncation issues
    if (org.fullName) card.querySelector(".agreed-org-fullname").value = org.fullName;
    if (org.abbreviatedName) card.querySelector(".agreed-org-shortname").value = org.abbreviatedName;
    if (org.inn) card.querySelector(".agreed-org-inn").value = org.inn;
    if (org.kpp) card.querySelector(".agreed-org-kpp").value = org.kpp;
    if (org.ogrn) card.querySelector(".agreed-org-ogrn").value = org.ogrn;
    if (org.noprizNumber) card.querySelector(".agreed-org-nopriz").value = org.noprizNumber;
    if (org.regionCode) card.querySelector(".agreed-org-region").value = org.regionCode;
    if (org.oktmoCode) card.querySelector(".agreed-org-oktmo-code").value = org.oktmoCode;
    if (org.oktmoName) card.querySelector(".agreed-org-oktmo-name").value = org.oktmoName;
    if (org.note) card.querySelector(".agreed-org-address").value = org.note;

    if (rep.surname) card.querySelector(".agreed-rep-surname").value = rep.surname;
    if (rep.name) card.querySelector(".agreed-rep-name").value = rep.name;
    if (rep.patronymic) card.querySelector(".agreed-rep-patronymic").value = rep.patronymic;
    if (rep.position) card.querySelector(".agreed-rep-position").value = rep.position;
    if (rep.email) card.querySelector(".agreed-rep-email").value = rep.email;

    card.querySelector(".btn-delete-agreed-author").addEventListener("click", () => {
        card.remove();
        updateAgreedAuthorsNotice();
        triggerAutoSaveAndValidate();
    });

    container.appendChild(card);
    updateAgreedAuthorsNotice();
    return card;
}

/**
 * Adds a developer card.
 */
function addDeveloperCard(devData = null, canDelete = true) {
    const container = document.getElementById("developersContainer");
    if (!container) return null;

    const isPerson = devData?.type === "Person" || Boolean(devData?.person);
    const p = devData?.person || {};
    const org = devData?.organization || (!isPerson ? (devData || {}) : {});
    const addrSrc = isPerson ? p : org;
    const regionCode = addrSrc.regionCode || "77";
    const postIndex = addrSrc.postIndex || (addrSrc.note?.match(/\b(\d{6})\b/)?.[1] || "");

    const card = document.createElement("div");
    card.className = "dynamic-card developer-card";
    card.innerHTML = `
        <div class="dynamic-card-header">
            <div class="dynamic-card-title">
                <i class="fa-solid fa-helmet-safety"></i>
                <span>Застройщик <span class="card-item-num"></span></span>
            </div>
            <div class="dynamic-card-actions">
                <button type="button" class="btn btn-outline btn-xs btn-copy-author-dev" title="Скопировать реквизиты утверждающего лица из Раздела 1">
                    <i class="fa-solid fa-file-import"></i> Из реквизитов
                </button>
                ${canDelete ? `
                <button type="button" class="btn btn-ghost btn-sm btn-delete-developer" title="Удалить застройщика">
                    <i class="fa-solid fa-trash-can"></i>
                </button>` : ''}
            </div>
        </div>
        <div class="dynamic-card-body">
            <div class="form-group mb-3">
                <label>Тип застройщика <span class="req">*</span></label>
                <select class="form-control dev-entity-type">
                    <option value="Organization"${!isPerson ? " selected" : ""}>Организация</option>
                    <option value="Person"${isPerson ? " selected" : ""}>ИП / частное лицо</option>
                </select>
            </div>
            <div class="grid-2 dev-org-fields" style="display:${isPerson ? "none" : "grid"};">
                <div class="form-group">
                    <label>Полное наименование организации <span class="req">*</span></label>
                    <input type="text" class="form-control dev-org-fullname" placeholder='ООО "Застройщик"' value="${escapeHtml(org.fullName || '')}" required>
                </div>
                <div class="form-group">
                    <label>Сокращенное наименование</label>
                    <input type="text" class="form-control dev-org-shortname" placeholder='ООО "Застройщик"' value="${escapeHtml(org.abbreviatedName || '')}">
                </div>
                <div class="form-group">
                    <label>ИНН <span class="req">*</span></label>
                    <input type="text" class="form-control dev-org-inn" placeholder="10 или 12 цифр" maxlength="12" value="${escapeHtml(org.inn || '')}" required>
                </div>
                <div class="form-group">
                    <label>КПП <span class="req">*</span></label>
                    <input type="text" class="form-control dev-org-kpp" placeholder="9 цифр" maxlength="9" value="${escapeHtml(org.kpp || '')}" required>
                </div>
                <div class="form-group">
                    <label>ОГРН <span class="req">*</span></label>
                    <input type="text" class="form-control dev-org-ogrn" placeholder="13 или 15 цифр" maxlength="15" value="${escapeHtml(org.ogrn || '')}" required>
                </div>
            </div>
            <div class="grid-3 dev-person-fields" style="display:${isPerson ? "grid" : "none"};">
                <div class="form-group">
                    <label>Фамилия <span class="req">*</span></label>
                    <input type="text" class="form-control dev-person-surname" placeholder="Иванов" value="${escapeHtml(p.surname || '')}">
                </div>
                <div class="form-group">
                    <label>Имя <span class="req">*</span></label>
                    <input type="text" class="form-control dev-person-name" placeholder="Иван" value="${escapeHtml(p.name || '')}">
                </div>
                <div class="form-group">
                    <label>Отчество</label>
                    <input type="text" class="form-control dev-person-patronymic" placeholder="Иванович" value="${escapeHtml(p.patronymic || '')}">
                </div>
            </div>
            <div class="grid-2 mt-2">
                <div class="form-group">
                    <label>Email</label>
                    <input type="email" class="form-control dev-org-email" placeholder="developer@example.com" value="${escapeHtml(addrSrc.email || '')}">
                </div>
                <div class="form-group dev-person-only" style="display:${isPerson ? "block" : "none"};">
                    <label>Почтовый индекс <span class="req">*</span></label>
                    <input type="text" class="form-control dev-person-postindex" placeholder="6 цифр (например 644000)" maxlength="6" value="${escapeHtml(postIndex)}">
                </div>
            </div>

            <h4 class="mt-3 mb-2 dev-address-header"><i class="fa-solid fa-map-location-dot"></i> ${isPerson ? "Почтовый адрес" : "Адрес организации"}</h4>
            <div class="grid-3">
                <div class="form-group">
                    <label>Субъект РФ <span class="req">*</span></label>
                    <select class="form-control region-select dev-org-region" required>
                        ${buildRegionOptionsHtml(regionCode)}
                    </select>
                </div>
                <div class="form-group">
                    <label>Код ОКТМО <span class="req">*</span></label>
                    <input type="text" class="form-control dev-org-oktmo-code" placeholder="8 или 11 цифр" value="${escapeHtml(addrSrc.oktmoCode || '')}" required>
                </div>
                <div class="form-group">
                    <label>Муниципальное образование по ОКТМО <span class="req">*</span></label>
                    <input type="text" class="form-control dev-org-oktmo-name" placeholder="муниципальный округ Тверской" value="${escapeHtml(addrSrc.oktmoName || '')}" required>
                </div>
                <div class="form-group col-span-3">
                    <label>Адрес (местонахождение) <span class="req">*</span></label>
                    <input type="text" class="form-control dev-org-address" placeholder="125009, г. Москва, ул. Примерная, д. 10" value="${escapeHtml(addrSrc.note || '')}" required>
                </div>
            </div>
        </div>
    `;

    const applyDevTypeUi = (typeVal) => {
        const personMode = typeVal === "Person";
        card.querySelector(".dev-org-fields").style.display = personMode ? "none" : "grid";
        card.querySelector(".dev-person-fields").style.display = personMode ? "grid" : "none";
        card.querySelector(".dev-person-only").style.display = personMode ? "block" : "none";
        const hdr = card.querySelector(".dev-address-header");
        if (hdr) hdr.innerHTML = `<i class="fa-solid fa-map-location-dot"></i> ${personMode ? "Почтовый адрес" : "Адрес организации"}`;
    };
    card.querySelector(".dev-entity-type")?.addEventListener("change", (e) => {
        applyDevTypeUi(e.target.value);
        triggerAutoSaveAndValidate();
    });

    if (!isPerson) {
        if (org.fullName) card.querySelector(".dev-org-fullname").value = org.fullName;
        if (org.abbreviatedName) card.querySelector(".dev-org-shortname").value = org.abbreviatedName;
        if (org.inn) card.querySelector(".dev-org-inn").value = org.inn;
        if (org.kpp) card.querySelector(".dev-org-kpp").value = org.kpp;
        if (org.ogrn) card.querySelector(".dev-org-ogrn").value = org.ogrn;
    } else {
        if (p.surname) card.querySelector(".dev-person-surname").value = p.surname;
        if (p.name) card.querySelector(".dev-person-name").value = p.name;
        if (p.patronymic) card.querySelector(".dev-person-patronymic").value = p.patronymic;
        if (postIndex) card.querySelector(".dev-person-postindex").value = postIndex;
    }
    if (addrSrc.email) card.querySelector(".dev-org-email").value = addrSrc.email;
    if (addrSrc.regionCode) card.querySelector(".dev-org-region").value = addrSrc.regionCode;
    if (addrSrc.oktmoCode) card.querySelector(".dev-org-oktmo-code").value = addrSrc.oktmoCode;
    if (addrSrc.oktmoName) card.querySelector(".dev-org-oktmo-name").value = addrSrc.oktmoName;
    if (addrSrc.note) card.querySelector(".dev-org-address").value = addrSrc.note;

    card.querySelector(".btn-copy-author-dev")?.addEventListener("click", () => {
        const author = getAuthorRequisites();
        fillOrgIntoCard(card, author, "developer");
        showToast("Данные утверждающей организации скопированы в застройщика", "success");
        triggerAutoSaveAndValidate();
    });

    if (canDelete) {
        card.querySelector(".btn-delete-developer")?.addEventListener("click", () => {
            card.remove();
            updateDevelopersRenumbering();
            triggerAutoSaveAndValidate();
        });
    }

    container.appendChild(card);
    updateDevelopersRenumbering();
    return card;
}

/**
 * Adds a technical customer card.
 */
function addTechCustomerCard(tcData = null) {
    const container = document.getElementById("techCustomersContainer");
    if (!container) return null;

    const org = tcData?.organization || tcData || {};
    const regionCode = org.regionCode || "77";

    const card = document.createElement("div");
    card.className = "dynamic-card tech-customer-card";
    card.innerHTML = `
        <div class="dynamic-card-header">
            <div class="dynamic-card-title">
                <i class="fa-solid fa-briefcase"></i>
                <span>Технический заказчик <span class="card-item-num"></span></span>
            </div>
            <div class="dynamic-card-actions">
                <button type="button" class="btn btn-outline btn-xs btn-copy-author-tc" title="Скопировать реквизиты утверждающей организации из Раздела 1">
                    <i class="fa-solid fa-file-import"></i> Из реквизитов
                </button>
                <button type="button" class="btn btn-ghost btn-sm btn-delete-tech-cust" title="Удалить технического заказчика">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        </div>
        <div class="dynamic-card-body">
            <div class="grid-2">
                <div class="form-group">
                    <label>Полное наименование организации <span class="req">*</span></label>
                    <input type="text" class="form-control tc-org-fullname" placeholder='ООО "Технический заказчик"' value="${escapeHtml(org.fullName || '')}" required>
                </div>
                <div class="form-group">
                    <label>Сокращенное наименование</label>
                    <input type="text" class="form-control tc-org-shortname" placeholder='ООО "Техзаказчик"' value="${escapeHtml(org.abbreviatedName || '')}">
                </div>
                <div class="form-group">
                    <label>ИНН <span class="req">*</span></label>
                    <input type="text" class="form-control tc-org-inn" placeholder="10 или 12 цифр" maxlength="12" value="${escapeHtml(org.inn || '')}" required>
                </div>
                <div class="form-group">
                    <label>КПП <span class="req">*</span></label>
                    <input type="text" class="form-control tc-org-kpp" placeholder="9 цифр" maxlength="9" value="${escapeHtml(org.kpp || '')}" required>
                </div>
                <div class="form-group">
                    <label>ОГРН <span class="req">*</span></label>
                    <input type="text" class="form-control tc-org-ogrn" placeholder="13 или 15 цифр" maxlength="15" value="${escapeHtml(org.ogrn || '')}" required>
                </div>
                <div class="form-group">
                    <label>Реестровый номер НОПРИЗ <span class="req">*</span></label>
                    <input type="text" class="form-control tc-org-nopriz" placeholder="И-025-000000000001-0001 или Не требуется" value="${escapeHtml(org.noprizNumber || 'Не требуется')}">
                </div>
                <div class="form-group col-span-2">
                    <label>Email</label>
                    <input type="email" class="form-control tc-org-email" placeholder="techcust@example.com" value="${escapeHtml(org.email || '')}">
                </div>
            </div>

            <h4 class="mt-3 mb-2"><i class="fa-solid fa-map-location-dot"></i> Адрес организации</h4>
            <div class="grid-3">
                <div class="form-group">
                    <label>Субъект РФ <span class="req">*</span></label>
                    <select class="form-control region-select tc-org-region" required>
                        ${buildRegionOptionsHtml(regionCode)}
                    </select>
                </div>
                <div class="form-group">
                    <label>Код ОКТМО <span class="req">*</span></label>
                    <input type="text" class="form-control tc-org-oktmo-code" placeholder="8 или 11 цифр" value="${escapeHtml(org.oktmoCode || '')}" required>
                </div>
                <div class="form-group">
                    <label>Муниципальное образование по ОКТМО <span class="req">*</span></label>
                    <input type="text" class="form-control tc-org-oktmo-name" placeholder="муниципальный округ Тверской" value="${escapeHtml(org.oktmoName || '')}" required>
                </div>
                <div class="form-group col-span-3">
                    <label>Адрес (местонахождение) <span class="req">*</span></label>
                    <input type="text" class="form-control tc-org-address" placeholder="125009, г. Москва, ул. Примерная, д. 1" value="${escapeHtml(org.note || '')}" required>
                </div>
            </div>
        </div>
    `;

    if (org.fullName) card.querySelector(".tc-org-fullname").value = org.fullName;
    if (org.abbreviatedName) card.querySelector(".tc-org-shortname").value = org.abbreviatedName;
    if (org.inn) card.querySelector(".tc-org-inn").value = org.inn;
    if (org.kpp) card.querySelector(".tc-org-kpp").value = org.kpp;
    if (org.ogrn) card.querySelector(".tc-org-ogrn").value = org.ogrn;
    if (org.noprizNumber) card.querySelector(".tc-org-nopriz").value = org.noprizNumber;
    if (org.email) card.querySelector(".tc-org-email").value = org.email;
    if (org.regionCode) card.querySelector(".tc-org-region").value = org.regionCode;
    if (org.oktmoCode) card.querySelector(".tc-org-oktmo-code").value = org.oktmoCode;
    if (org.oktmoName) card.querySelector(".tc-org-oktmo-name").value = org.oktmoName;
    if (org.note) card.querySelector(".tc-org-address").value = org.note;

    card.querySelector(".btn-copy-author-tc")?.addEventListener("click", () => {
        const author = getAuthorRequisites();
        fillOrgIntoCard(card, author, "techCustomer");
        showToast("Данные утверждающей организации скопированы в техзаказчика", "success");
        triggerAutoSaveAndValidate();
    });

    card.querySelector(".btn-delete-tech-cust").addEventListener("click", () => {
        card.remove();
        updateTechCustNotice();
        triggerAutoSaveAndValidate();
    });

    container.appendChild(card);
    updateTechCustNotice();
    return card;
}

/**
 * Adds a researcher card.
 */
function addResearcherCard(resData = null, canDelete = true) {
    const container = document.getElementById("researchersContainer");
    if (!container) return null;

    const org = resData?.organization || resData || {};
    const contract = resData?.contract || {};
    const regionCode = org.regionCode || "77";

    const card = document.createElement("div");
    card.className = "dynamic-card researcher-card";
    card.innerHTML = `
        <div class="dynamic-card-header">
            <div class="dynamic-card-title">
                <i class="fa-solid fa-compass-drafting"></i>
                <span>Исполнитель (изыскательская организация) <span class="card-item-num"></span></span>
            </div>
            <div class="dynamic-card-actions">
                <button type="button" class="btn btn-outline btn-xs btn-copy-agreed-res" title="Скопировать согласующую организацию из Раздела 1">
                    <i class="fa-solid fa-file-import"></i> Из согласующих
                </button>
                <button type="button" class="btn btn-outline btn-xs btn-copy-author-res" title="Скопировать утверждающую организацию из Раздела 1">
                    <i class="fa-solid fa-file-import"></i> Из реквизитов
                </button>
                ${canDelete ? `
                <button type="button" class="btn btn-ghost btn-sm btn-delete-researcher" title="Удалить исполнителя">
                    <i class="fa-solid fa-trash-can"></i>
                </button>` : ''}
            </div>
        </div>
        <div class="dynamic-card-body">
            <h4 class="mb-2"><i class="fa-solid fa-building"></i> Организация-исполнитель</h4>
            <div class="grid-2">
                <div class="form-group">
                    <label>Полное наименование организации <span class="req">*</span></label>
                    <input type="text" class="form-control res-org-fullname" placeholder='ООО "Изыскательская организация"' value="${escapeHtml(org.fullName || '')}" required>
                </div>
                <div class="form-group">
                    <label>Сокращенное наименование</label>
                    <input type="text" class="form-control res-org-shortname" placeholder='ООО "Изыскатель"' value="${escapeHtml(org.abbreviatedName || '')}">
                </div>
                <div class="form-group">
                    <label>ИНН <span class="req">*</span></label>
                    <input type="text" class="form-control res-org-inn" placeholder="10 или 12 цифр" maxlength="12" value="${escapeHtml(org.inn || '')}" required>
                </div>
                <div class="form-group">
                    <label>КПП <span class="req">*</span></label>
                    <input type="text" class="form-control res-org-kpp" placeholder="9 цифр" maxlength="9" value="${escapeHtml(org.kpp || '')}" required>
                </div>
                <div class="form-group">
                    <label>ОГРН <span class="req">*</span></label>
                    <input type="text" class="form-control res-org-ogrn" placeholder="13 или 15 цифр" maxlength="15" value="${escapeHtml(org.ogrn || '')}" required>
                </div>
                <div class="form-group">
                    <label>Реестровый номер НОПРИЗ <span class="req">*</span></label>
                    <input type="text" class="form-control res-org-nopriz" placeholder="И-018-000000000000-0000 или Не требуется" value="${escapeHtml(org.noprizNumber || '')}">
                </div>
                <div class="form-group col-span-2">
                    <label>Email (адрес электронной почты организации)</label>
                    <input type="email" class="form-control res-org-email" placeholder="info@example.com" value="${escapeHtml(org.email || '')}">
                </div>
            </div>

            <h4 class="mt-3 mb-2"><i class="fa-solid fa-file-contract"></i> Сведения о договоре</h4>
            <div class="grid-2">
                <div class="form-group">
                    <label>Номер договора <span class="req">*</span></label>
                    <input type="text" class="form-control res-contract-num" placeholder="№ 01-ИИ/2026" value="${escapeHtml(contract.number || '')}" required>
                </div>
                <div class="form-group">
                    <label>Дата договора <span class="req">*</span></label>
                    <input type="date" class="form-control res-contract-date" value="${escapeHtml(contract.date || '')}" required>
                </div>
                <div class="form-group col-span-2">
                    <label>Файл договора (для XML / CRC32)</label>
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                        <input type="file" class="res-contract-file-input" style="display:none;">
                        <button type="button" class="btn btn-outline btn-sm btn-attach-contract-file">
                            <i class="fa-solid fa-paperclip"></i> Прикрепить файл договора
                        </button>
                        <span class="res-contract-file-label text-muted" style="font-size:12px;">Файл не выбран (по умолчанию Договор.pdf)</span>
                        <button type="button" class="btn btn-ghost btn-xs btn-clear-contract-file" style="display:none;" title="Открепить файл">&times;</button>
                    </div>
                </div>
            </div>

            <h4 class="mt-3 mb-2"><i class="fa-solid fa-map-location-dot"></i> Адрес организации</h4>
            <div class="grid-3">
                <div class="form-group">
                    <label>Субъект РФ <span class="req">*</span></label>
                    <select class="form-control region-select res-org-region" required>
                        ${buildRegionOptionsHtml(regionCode)}
                    </select>
                </div>
                <div class="form-group">
                    <label>Код ОКТМО <span class="req">*</span></label>
                    <input type="text" class="form-control res-org-oktmo-code" placeholder="8 или 11 цифр" value="${escapeHtml(org.oktmoCode || '')}" required>
                </div>
                <div class="form-group">
                    <label>Муниципальное образование по ОКТМО <span class="req">*</span></label>
                    <input type="text" class="form-control res-org-oktmo-name" placeholder="муниципальный округ Тверской" value="${escapeHtml(org.oktmoName || '')}" required>
                </div>
                <div class="form-group col-span-3">
                    <label>Адрес (местонахождение) <span class="req">*</span></label>
                    <input type="text" class="form-control res-org-address" placeholder="125009, г. Москва, ул. Проектная, д. 12" value="${escapeHtml(org.note || '')}" required>
                </div>
            </div>
        </div>
    `;

    if (org.fullName) card.querySelector(".res-org-fullname").value = org.fullName;
    if (org.abbreviatedName) card.querySelector(".res-org-shortname").value = org.abbreviatedName;
    if (org.inn) card.querySelector(".res-org-inn").value = org.inn;
    if (org.kpp) card.querySelector(".res-org-kpp").value = org.kpp;
    if (org.ogrn) card.querySelector(".res-org-ogrn").value = org.ogrn;
    if (org.noprizNumber) card.querySelector(".res-org-nopriz").value = org.noprizNumber;
    if (org.email) card.querySelector(".res-org-email").value = org.email;
    if (contract.number) card.querySelector(".res-contract-num").value = contract.number;
    if (contract.date) card.querySelector(".res-contract-date").value = contract.date;
    const cFileLabel = card.querySelector(".res-contract-file-label");
    const cClearBtn = card.querySelector(".btn-clear-contract-file");
    const updateContractFileUI = (fObj) => {
        if (fObj && fObj.name) {
            card.dataset.contractFileName = fObj.name;
            card.dataset.contractFileFormat = fObj.format || "pdf";
            card.dataset.contractFileChecksum = fObj.checksum || "00000000";
            if (cFileLabel) cFileLabel.innerHTML = `<i class="fa-solid fa-file"></i> <b>${escapeHtml(fObj.name)}</b> (CRC32: <code>${escapeHtml(card.dataset.contractFileChecksum)}</code>)`;
            if (cClearBtn) cClearBtn.style.display = "inline-flex";
        } else {
            delete card.dataset.contractFileName;
            delete card.dataset.contractFileFormat;
            delete card.dataset.contractFileChecksum;
            if (cFileLabel) cFileLabel.textContent = "Файл не выбран (по умолчанию Договор.pdf)";
            if (cClearBtn) cClearBtn.style.display = "none";
        }
    };
    if (contract.file && contract.file.name) {
        updateContractFileUI(contract.file);
    }
    card._applyContractFileMeta = updateContractFileUI;
    const cFileInput = card.querySelector(".res-contract-file-input");
    card.querySelector(".btn-attach-contract-file")?.addEventListener("click", () => cFileInput?.click());
    cFileInput?.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const meta = await extractFileMetaWithCrc32(f);
        updateContractFileUI(meta);

        // Auto-sync contract file to matching row in Раздел 4 (Основания)
        const cNum = (card.querySelector(".res-contract-num")?.value || "").trim();
        let syncedInit = false;
        document.querySelectorAll("#initDocsTable tbody tr").forEach(tr => {
            const rowNum = (tr.querySelector(".doc-number")?.value || "").trim();
            const rowName = (tr.querySelector(".doc-name")?.value || "").toLowerCase();
            const hasRealFile = tr.dataset.fileChecksum && tr.dataset.fileChecksum !== "00000000";
            if (!hasRealFile && ((cNum && rowNum === cNum) || rowName.includes("договор"))) {
                tr._applyDocFileMeta?.(meta);
                syncedInit = true;
            }
        });

        triggerAutoSaveAndValidate();
        showToast(
            `Договор «${meta.name}» прикреплён (CRC32: ${meta.checksum})${syncedInit ? " и синхронизирован с разделом 4 (Основания)" : ""}`,
            "success"
        );
    });
    cClearBtn?.addEventListener("click", () => {
        if (cFileInput) cFileInput.value = "";
        updateContractFileUI(null);
        triggerAutoSaveAndValidate();
    });
    if (org.regionCode) card.querySelector(".res-org-region").value = org.regionCode;
    if (org.oktmoCode) card.querySelector(".res-org-oktmo-code").value = org.oktmoCode;
    if (org.oktmoName) card.querySelector(".res-org-oktmo-name").value = org.oktmoName;
    if (org.note) card.querySelector(".res-org-address").value = org.note;

    card.querySelector(".btn-copy-agreed-res")?.addEventListener("click", () => {
        const agreedList = getAgreedAuthorsList();
        if (agreedList.length > 0) {
            fillOrgIntoCard(card, agreedList[0].organization, "researcher");
            showToast("Данные согласующей организации скопированы в исполнителя", "success");
        } else {
            showToast("В Разделе 1 нет согласующих организаций. Копируем утверждающую организацию.", "warning");
            const author = getAuthorRequisites();
            fillOrgIntoCard(card, author, "researcher");
        }
        triggerAutoSaveAndValidate();
    });

    card.querySelector(".btn-copy-author-res")?.addEventListener("click", () => {
        const author = getAuthorRequisites();
        fillOrgIntoCard(card, author, "researcher");
        showToast("Данные утверждающей организации скопированы в исполнителя", "success");
        triggerAutoSaveAndValidate();
    });

    if (canDelete) {
        card.querySelector(".btn-delete-researcher")?.addEventListener("click", () => {
            card.remove();
            updateResearchersRenumbering();
            triggerAutoSaveAndValidate();
        });
    }

    container.appendChild(card);
    updateResearchersRenumbering();
    return card;
}

/**
 * Adds an initiation document row.
 */
function createDocRow(tableSelector, doc, defaultPrefix, namePlaceholder, authorPlaceholder) {
    const tbody = document.querySelector(`${tableSelector} tbody`);
    const tr = document.createElement("tr");
    tr.setAttribute("data-id", doc?.id || `${defaultPrefix}_${tbody.children.length + 1}`);

    const docTypes = dictionaries["tDocumentsTypeCode"] || [];
    let optionsHtml = "";
    docTypes.forEach(dt => {
        optionsHtml += `<option value="${dt.value}">${dt.label}</option>`;
    });

    const cleanLink = (doc?.webLink && !/^https?:\/\/example\.com/i.test(doc.webLink)) ? doc.webLink : "";
    tr.innerHTML = `
        <td>
            <select class="form-control doc-type">${optionsHtml}</select>
        </td>
        <td><input type="text" class="form-control doc-name" placeholder="${namePlaceholder}" value="${escapeHtml(doc?.name || '')}"></td>
        <td><input type="text" class="form-control doc-number" placeholder="Номер документа" value="${escapeHtml(doc?.number || '')}"></td>
        <td><input type="date" class="form-control doc-date" value="${escapeHtml(doc?.date || '')}"></td>
        <td><input type="text" class="form-control doc-author" placeholder="${authorPlaceholder}" value="${escapeHtml(doc?.authorNote || '')}"></td>
        <td>
            <div style="display:flex; flex-direction:column; gap:4px;">
                <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
                    <input type="file" class="doc-file-input" style="display:none;">
                    <button type="button" class="btn btn-outline btn-xs btn-attach-doc-file" title="Прикрепить файл и рассчитать CRC32">
                        <i class="fa-solid fa-paperclip"></i> Файл
                    </button>
                    <span class="doc-file-badge text-muted" style="font-size:11px; max-width:130px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"></span>
                    <button type="button" class="btn btn-ghost btn-xs btn-clear-doc-file" style="display:none; padding:0 4px;" title="Убрать файл">&times;</button>
                </div>
                <input type="text" class="form-control doc-weblink" style="font-size:11px; padding:3px 6px; height:auto;" placeholder="или ссылка https://..." value="${escapeHtml(cleanLink)}">
            </div>
        </td>
        <td class="text-center">
            <button type="button" class="btn btn-ghost btn-sm btn-delete-row" title="Удалить"><i class="fa-solid fa-trash-can"></i></button>
        </td>
    `;

    if (doc?.type) {
        tr.querySelector(".doc-type").value = doc.type;
    }

    const fileBadge = tr.querySelector(".doc-file-badge");
    const clearFileBtn = tr.querySelector(".btn-clear-doc-file");
    const fileInput = tr.querySelector(".doc-file-input");

    const updateDocFileUI = (fObj) => {
        if (fObj && fObj.name) {
            tr.dataset.fileName = fObj.name;
            tr.dataset.fileFormat = fObj.format || "pdf";
            tr.dataset.fileChecksum = fObj.checksum || "00000000";
            if (fileBadge) {
                fileBadge.textContent = `${fObj.name} (${tr.dataset.fileChecksum})`;
                fileBadge.title = `${fObj.name} • CRC32: ${tr.dataset.fileChecksum}`;
            }
            if (clearFileBtn) clearFileBtn.style.display = "inline-flex";
        } else {
            delete tr.dataset.fileName;
            delete tr.dataset.fileFormat;
            delete tr.dataset.fileChecksum;
            if (fileBadge) {
                fileBadge.textContent = "";
                fileBadge.title = "";
            }
            if (clearFileBtn) clearFileBtn.style.display = "none";
        }
    };

    if (doc?.file && doc.file.name) {
        updateDocFileUI(doc.file);
    }
    tr._applyDocFileMeta = updateDocFileUI;

    tr.querySelector(".btn-attach-doc-file")?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const meta = await extractFileMetaWithCrc32(f);
        updateDocFileUI(meta);

        // If this is an initiation contract document, auto-sync to Раздел 2 (Исполнители)
        let syncedRes = false;
        if (tbody.closest("#initDocsTable")) {
            const rowNum = (tr.querySelector(".doc-number")?.value || "").trim();
            const rowName = (tr.querySelector(".doc-name")?.value || "").toLowerCase();
            if (rowName.includes("договор") || rowNum) {
                document.querySelectorAll("#researchersContainer .actor-card").forEach(card => {
                    const cNum = (card.querySelector(".res-contract-num")?.value || "").trim();
                    const hasRealFile = card.dataset.contractFileChecksum && card.dataset.contractFileChecksum !== "00000000";
                    if (!hasRealFile && ((rowNum && cNum === rowNum) || rowName.includes("договор"))) {
                        card._applyContractFileMeta?.(meta);
                        syncedRes = true;
                    }
                });
            }
        }

        triggerAutoSaveAndValidate();
        showToast(
            `Файл «${meta.name}» прикреплён (CRC32: ${meta.checksum})${syncedRes ? " и синхронизирован с договором исполнителя (Раздел 2)" : ""}`,
            "success"
        );
    });
    clearFileBtn?.addEventListener("click", () => {
        if (fileInput) fileInput.value = "";
        updateDocFileUI(null);
        triggerAutoSaveAndValidate();
    });

    tr.querySelector(".btn-delete-row").addEventListener("click", () => {
        tr.remove();
        triggerAutoSaveAndValidate();
    });

    tbody.appendChild(tr);
}

/**
 * Adds an initiation document row.
 */
function addInitDocRow(doc = null) {
    createDocRow("#initDocsTable", doc, "doc_init", "Договор, ГПЗУ...", "Кем выдан");
}

/**
 * Adds an available document row.
 */
function addAvailDocRow(doc = null) {
    createDocRow("#availDocsTable", doc, "doc_avail", "ГПЗУ, архивный отчет...", "Орган власти / архив");
}

/**
 * Adds a basic survey type card.
 */
function addSurveyCard(survey = null) {
    const container = document.getElementById("basicSurveysList");
    const card = document.createElement("div");
    card.className = "survey-card";

    const surveyTypes = dictionaries["tBasicEngineeringSurveyType"] || [
        { value: "1", label: "Инженерно-геодезические изыскания" },
        { value: "2", label: "Инженерно-геологические изыскания" },
        { value: "3", label: "Инженерно-гидрометеорологические изыскания" },
        { value: "4", label: "Инженерно-экологические изыскания" },
        { value: "5", label: "Инженерно-геотехнические изыскания" }
    ];

    let opts = "";
    surveyTypes.forEach(st => {
        opts += `<option value="${st.value}">${st.label}</option>`;
    });

    const defaultType = survey?.type || "1";
    const tpl = BASIC_SURVEY_DEFAULTS[defaultType] || {
        purposes: ["Выполнение изысканий данного вида"],
        tasks: ["Полевые и камеральные исследования"],
        additionalRequirements: ""
    };

    const purps = (survey?.purposes && survey.purposes.length > 0) ? survey.purposes : tpl.purposes;
    const tasks = (survey?.tasks && survey.tasks.length > 0) ? survey.tasks : tpl.tasks;
    const addReq = (survey?.additionalRequirements !== undefined && survey?.additionalRequirements !== null) ? survey.additionalRequirements : (tpl.additionalRequirements || "");

    card.innerHTML = `
        <div class="survey-card-header">
            <div class="survey-card-title">
                <i class="fa-solid fa-layer-group"></i>
                <select class="form-control survey-type-select" style="font-weight:600;">${opts}</select>
            </div>
            <button type="button" class="btn btn-ghost btn-sm btn-delete-survey" title="Удалить вид изысканий">
                <i class="fa-solid fa-trash-can"></i>
            </button>
        </div>
        <div class="survey-card-body">
            <div>
                <label class="form-label">Цели изысканий данного вида:</label>
                <div class="survey-purp-container list-container mt-1">
                    ${purps.map(p => `
                        <div class="list-item">
                            <input type="text" class="list-item-input survey-purp-input" value="${p}">
                            <button type="button" class="btn btn-ghost btn-sm btn-del-item"><i class="fa-solid fa-xmark"></i></button>
                        </div>
                    `).join('')}
                </div>
                <button type="button" class="btn btn-sm btn-outline mt-2 btn-add-subpurp">+ Добавить цель</button>
            </div>

            <div class="mt-2">
                <label class="form-label">Задачи изысканий данного вида:</label>
                <div class="survey-task-container list-container mt-1">
                    ${tasks.map(t => `
                        <div class="list-item">
                            <input type="text" class="list-item-input survey-task-input" value="${t}">
                            <button type="button" class="btn btn-ghost btn-sm btn-del-item"><i class="fa-solid fa-xmark"></i></button>
                        </div>
                    `).join('')}
                </div>
                <button type="button" class="btn btn-sm btn-outline mt-2 btn-add-subtask">+ Добавить задачу</button>
            </div>

            <div class="mt-2">
                <label class="form-label">Дополнительные или особые требования:</label>
                <input type="text" class="form-control survey-add-req" placeholder="Особые требования к точности или составу работ..." value="${addReq}">
            </div>
        </div>
    `;

    const typeSelect = card.querySelector(".survey-type-select");
    if (survey?.type) {
        typeSelect.value = survey.type;
    }

    typeSelect.addEventListener("change", () => {
        const newType = typeSelect.value;
        const newTemplate = BASIC_SURVEY_DEFAULTS[newType];
        if (newTemplate) {
            const currentPurps = Array.from(card.querySelectorAll(".survey-purp-input")).map(i => i.value.trim()).filter(Boolean);
            const isGeneric = currentPurps.length <= 1 && (currentPurps.length === 0 || currentPurps[0].includes("изысканий") || currentPurps[0].includes("Создание") || currentPurps[0].includes("Установление") || currentPurps[0].includes("Изучение") || currentPurps[0].includes("Оценка"));
            if (isGeneric) {
                const purpCont = card.querySelector(".survey-purp-container");
                purpCont.innerHTML = (newTemplate.purposes || []).map(p => `
                    <div class="list-item">
                        <input type="text" class="list-item-input survey-purp-input" value="${p}">
                        <button type="button" class="btn btn-ghost btn-sm btn-del-item"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                `).join('');

                const taskCont = card.querySelector(".survey-task-container");
                taskCont.innerHTML = (newTemplate.tasks || []).map(t => `
                    <div class="list-item">
                        <input type="text" class="list-item-input survey-task-input" value="${t}">
                        <button type="button" class="btn btn-ghost btn-sm btn-del-item"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                `).join('');

                const reqInput = card.querySelector(".survey-add-req");
                if (!reqInput.value || reqInput.value.includes("СП") || reqInput.value.includes("Система координат")) {
                    reqInput.value = newTemplate.additionalRequirements || "";
                }
                initItemButtons();
            }
        }
        triggerAutoSaveAndValidate();
    });

    // Event listeners
    card.querySelector(".btn-delete-survey").addEventListener("click", () => {
        card.remove();
        triggerAutoSaveAndValidate();
    });

    const initItemButtons = () => {
        card.querySelectorAll(".btn-del-item").forEach(b => {
            b.onclick = () => {
                b.closest(".list-item").remove();
                triggerAutoSaveAndValidate();
            };
        });
    };
    initItemButtons();

    card.querySelector(".btn-add-subpurp").addEventListener("click", () => {
        const c = card.querySelector(".survey-purp-container");
        const div = document.createElement("div");
        div.className = "list-item";
        div.innerHTML = `
            <input type="text" class="list-item-input survey-purp-input" value="Новая цель изысканий">
            <button type="button" class="btn btn-ghost btn-sm btn-del-item"><i class="fa-solid fa-xmark"></i></button>
        `;
        c.appendChild(div);
        initItemButtons();
        triggerAutoSaveAndValidate();
    });

    card.querySelector(".btn-add-subtask").addEventListener("click", () => {
        const c = card.querySelector(".survey-task-container");
        const div = document.createElement("div");
        div.className = "list-item";
        div.innerHTML = `
            <input type="text" class="list-item-input survey-task-input" value="Новая задача изысканий">
            <button type="button" class="btn btn-ghost btn-sm btn-del-item"><i class="fa-solid fa-xmark"></i></button>
        `;
        c.appendChild(div);
        initItemButtons();
        triggerAutoSaveAndValidate();
    });

    container.appendChild(card);
}

/**
 * Adds a coordinate point row.
 */
function addPointRow(x = "", y = "") {
    const tbody = document.querySelector("#pointsTable tbody");
    const tr = document.createElement("tr");
    tr.innerHTML = `
        <td class="pt-num text-muted font-bold"></td>
        <td><input type="text" class="form-control pt-x" placeholder="55.7512" value="${x}"></td>
        <td><input type="text" class="form-control pt-y" placeholder="37.6184" value="${y}"></td>
        <td class="text-center">
            <button type="button" class="btn btn-ghost btn-sm btn-delete-row" title="Удалить"><i class="fa-solid fa-trash-can"></i></button>
        </td>
    `;
    tr.querySelector(".btn-delete-row").addEventListener("click", () => {
        tr.remove();
        renumberPoints();
        triggerAutoSaveAndValidate();
    });
    tbody.appendChild(tr);
    renumberPoints();
}

function renumberPoints() {
    const isLinear = document.querySelector('input[name="objType"]:checked')?.value === "linear";
    const rows = document.querySelectorAll("#pointsTable tbody tr");
    const total = rows.length;

    rows.forEach((tr, idx) => {
        const numEl = tr.querySelector(".pt-num");
        if (!numEl) return;
        if (!isLinear) {
            numEl.textContent = idx + 1;
        } else {
            if (total === 1) {
                numEl.textContent = "1 (Начало)";
            } else if (idx === 0) {
                numEl.textContent = "1 (Начало)";
            } else if (idx === total - 1) {
                numEl.textContent = `${idx + 1} (Конец)`;
            } else {
                numEl.textContent = `${idx + 1} (Промеж.)`;
            }
        }
    });
}

function parseCoordsLine(line) {
    let clean = line.trim();
    if (!clean) return null;

    // Check for semicolon delimiter (common with Russian comma decimals: "55,7512; 37,6184")
    if (clean.includes(";")) {
        const parts = clean.split(";").map(s => s.trim().replace(",", ".")).filter(Boolean);
        if (parts.length >= 3 && /^\d+$/.test(parts[0]) && !isNaN(parseFloat(parts[1])) && !isNaN(parseFloat(parts[2]))) {
            return { x: parts[1], y: parts[2] };
        }
        if (parts.length >= 2) {
            return { x: parts[0], y: parts[1] };
        }
    }

    // Check for tab delimiter ("55.7512\t37.6184" or "55,7512\t37,6184")
    if (clean.includes("\t")) {
        const parts = clean.split("\t").map(s => s.trim().replace(",", ".")).filter(Boolean);
        if (parts.length >= 3 && /^\d+$/.test(parts[0]) && !isNaN(parseFloat(parts[1])) && !isNaN(parseFloat(parts[2]))) {
            return { x: parts[1], y: parts[2] };
        }
        if (parts.length >= 2) {
            return { x: parts[0], y: parts[1] };
        }
    }

    // Check for comma delimiter with dot decimals: "55.7512, 37.6184"
    if (clean.includes(",")) {
        const commaCount = (clean.match(/,/g) || []).length;
        if (clean.includes(".") && commaCount === 1) {
            const parts = clean.split(",").map(s => s.trim()).filter(Boolean);
            if (parts.length >= 2) return { x: parts[0], y: parts[1] };
        }
    }

    // Regex number extractor supporting both dot and comma
    const matches = clean.match(/-?\d+(?:[.,]\d+)?/g);
    if (matches) {
        if (matches.length >= 3 && /^\d+$/.test(matches[0]) && matches[0].length <= 4 && (matches[1].includes(".") || matches[1].includes(",") || matches[1].length > 4)) {
            return { x: matches[1].replace(",", "."), y: matches[2].replace(",", ".") };
        }
        if (matches.length >= 2) {
            return { x: matches[0].replace(",", "."), y: matches[1].replace(",", ".") };
        }
    }
    return null;
}

function applyCoordsFromCsv() {
    const text = document.getElementById("coordsInputText").value.trim();
    if (!text) return;

    const tbody = document.querySelector("#pointsTable tbody");
    tbody.innerHTML = "";

    const lines = text.split("\n");
    lines.forEach(line => {
        const pt = parseCoordsLine(line);
        if (pt && pt.x && pt.y) {
            addPointRow(pt.x, pt.y);
        }
    });

    document.getElementById("coordsModal").classList.remove("show");
    showToast(`Загружено ${tbody.children.length} точек координат`);
    triggerAutoSaveAndValidate();
}

/**
 * Adds simple string item to list container (purposes, tasks, used norms).
 */
function addListItem(containerId, value = "") {
    const container = document.getElementById(containerId);
    const div = document.createElement("div");
    div.className = "list-item";
    div.innerHTML = `
        <input type="text" class="list-item-input" value="${value}" placeholder="Введите текст...">
        <button type="button" class="btn btn-ghost btn-sm btn-delete-item" title="Удалить"><i class="fa-solid fa-trash-can"></i></button>
    `;
    div.querySelector(".btn-delete-item").addEventListener("click", () => {
        div.remove();
        triggerAutoSaveAndValidate();
    });
    container.appendChild(div);
}

/**
 * Handles uploaded boundary image.
 */
function handleImageUpload(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        const base64Data = e.target.result.split(",")[1];
        let ext = file.name.split(".").pop().toLowerCase();
        if (ext === "jpeg") ext = "jpg";
        if (!["jpg", "png", "gif", "jpeg"].includes(ext)) ext = "png";

        if (!currentFormData.boundaries) currentFormData.boundaries = {};
        currentFormData.boundaries.imageData = base64Data;
        currentFormData.boundaries.imageType = ext;

        setBoundaryImagePreview(base64Data, ext);
        showToast("Изображение границы загружено и закодировано в Base64");
        triggerAutoSaveAndValidate();
    };
    reader.readAsDataURL(file);
}

function setBoundaryImagePreview(base64Data, type) {
    const img = document.getElementById("boundaryImagePreview");
    const placeholder = document.getElementById("noImagePlaceholder");
    if (base64Data) {
        img.src = `data:image/${type};base64,${base64Data}`;
        img.classList.add("loaded");
        if (placeholder) placeholder.style.display = "none";
    }
}

function clearBoundaryImagePreview() {
    const img = document.getElementById("boundaryImagePreview");
    const placeholder = document.getElementById("noImagePlaceholder");
    img.src = "";
    img.classList.remove("loaded");
    if (placeholder) placeholder.style.display = "block";
}

/**
 * Auto-save and status update.
 */
function triggerAutoSaveAndValidate(shouldSaveDraft = true) {
    setValidationNeedsCheck();

    const notice = document.getElementById("autosaveStatus");
    if (shouldSaveDraft && notice) notice.textContent = "Сохранение...";

    clearTimeout(validateTimeout);
    validateTimeout = setTimeout(() => {
        const data = collectFormData();
        if (shouldSaveDraft) {
            localStorage.setItem("surveys_task_draft", JSON.stringify(data));
            if (notice) notice.textContent = "Черновик сохранен";
        }
    }, 500);
}

function validateLocally(data) {
    const errs = [];

    // --- Раздел 1: Реквизиты документа ---
    if (!data.requisites?.date) {
        errs.push("Раздел 1 (Реквизиты): Не указана дата документа (Requisites/Date)");
    }
    if (!data.requisites?.number) {
        errs.push("Раздел 1 (Реквизиты): Не указан номер документа (Requisites/Number)");
    }

    const validateOrgRequisites = (org, sectionLabel, opts = {}) => {
        const inn = (org.inn || "").trim();
        const isIp = /^\d{12}$/.test(inn);
        if (!(org.fullName || "").trim()) {
            errs.push(`${sectionLabel}: Не указано полное наименование организации`);
        }
        if (!inn) {
            errs.push(`${sectionLabel}: Не указан ИНН`);
        } else if (!/^\d{10}$|^\d{12}$/.test(inn)) {
            errs.push(`${sectionLabel}: ИНН должен содержать ровно 10 или 12 цифр`);
        }
        const kpp = (org.kpp || "").trim();
        if (!isIp && !kpp) {
            errs.push(`${sectionLabel}: Не указан КПП`);
        } else if (kpp && !/^\d{9}$/.test(kpp)) {
            errs.push(`${sectionLabel}: КПП должен содержать ровно 9 цифр`);
        }
        const ogrn = (org.ogrn || "").trim();
        if (!ogrn) {
            errs.push(`${sectionLabel}: Не указан ОГРН`);
        } else if (!/^\d{13}$|^\d{15}$/.test(ogrn)) {
            errs.push(`${sectionLabel}: ОГРН должен содержать ровно 13 или 15 цифр`);
        }
        const nopriz = (org.noprizNumber || "").trim();
        if (opts.requireNopriz && !nopriz) {
            errs.push(`${sectionLabel}: Не указан реестровый номер НОПРИЗ (или «Не требуется»)`);
        } else if (nopriz && !/^(?:(?:П|И)-\d{3}-\d{12}-\d{4}|Не требуется)$/.test(nopriz)) {
            errs.push(`${sectionLabel}: Реестровый номер НОПРИЗ должен быть вида И-018-000000000000-0000 или «Не требуется»`);
        }
        if (!(org.regionCode || "").trim()) {
            errs.push(`${sectionLabel}: Не указан субъект РФ (код региона)`);
        }
        const oktmoCode = (org.oktmoCode || "").trim();
        if (!oktmoCode) {
            errs.push(`${sectionLabel}: Не указан код ОКТМО`);
        } else if (!/^\d{8}$|^\d{11}$/.test(oktmoCode)) {
            errs.push(`${sectionLabel}: Код ОКТМО должен содержать 8 или 11 цифр`);
        }
        if (!(org.oktmoName || "").trim()) {
            errs.push(`${sectionLabel}: Не указано муниципальное образование по ОКТМО`);
        }
        if (!(org.note || "").trim()) {
            errs.push(`${sectionLabel}: Не указан адрес (местонахождение)`);
        }
    };

    const authors = data.requisites?.authors || [];
    if (!authors.length) {
        errs.push("Раздел 1 (Реквизиты): Должен быть указан хотя бы один автор документа");
    } else {
        let approvedCount = 0;

        authors.forEach((author, idx) => {
            const prefix = authors.length > 1 ? `Автор №${idx + 1}` : "Автор документа";
            if (author.type === "IndividualEntrepreneur" || author.individualEntrepreneur) {
                const ip = author.individualEntrepreneur || author;
                const sec = `Раздел 1 (${prefix}, ИП)`;
                if (!(ip.surname || "").trim()) errs.push(`${sec}: Не указана фамилия ИП`);
                if (!(ip.name || "").trim()) errs.push(`${sec}: Не указано имя ИП`);
                const ogrnip = (ip.ogrnip || "").trim();
                if (!ogrnip) {
                    errs.push(`${sec}: Не указан ОГРНИП`);
                } else if (!/^\d{15}$/.test(ogrnip)) {
                    errs.push(`${sec}: ОГРНИП должен содержать ровно 15 цифр`);
                }
                const inn = (ip.inn || "").trim();
                if (inn && !/^\d{12}$/.test(inn)) {
                    errs.push(`${sec}: ИНН индивидуального предпринимателя должен содержать 12 цифр`);
                }
                const nopriz = (ip.noprizNumber || "").trim();
                if (!nopriz) {
                    errs.push(`${sec}: Не указан реестровый номер НОПРИЗ (или «Не требуется»)`);
                } else if (!/^(?:(?:П|И)-\d{3}-\d{12}-\d{4}|Не требуется)$/.test(nopriz)) {
                    errs.push(`${sec}: Реестровый номер НОПРИЗ должен быть вида И-018-000000000000-0000 или «Не требуется»`);
                }
                if (!(ip.regionCode || "").trim()) errs.push(`${sec}: Не указан субъект РФ (код региона)`);
                const postIdx = (ip.postIndex || "").trim() || (ip.note?.match(/\b(\d{6})\b/)?.[1] || "");
                if (!/^\d{6}$/.test(postIdx)) errs.push(`${sec}: Не указан почтовый индекс (6 цифр)`);
                const oktmoCode = (ip.oktmoCode || "").trim();
                if (!oktmoCode) errs.push(`${sec}: Не указан код ОКТМО`);
                else if (!/^\d{8}$|^\d{11}$/.test(oktmoCode)) errs.push(`${sec}: Код ОКТМО должен содержать 8 или 11 цифр`);
                if (!(ip.oktmoName || "").trim()) errs.push(`${sec}: Не указано муниципальное образование по ОКТМО`);
                if (!(ip.note || "").trim()) errs.push(`${sec}: Не указан адрес (местонахождение)`);
                if ((ip.functionalRole || "Утверждено") === "Утверждено") {
                    approvedCount++;
                }
                return;
            }
            const org = author.organization || {};
            validateOrgRequisites(org, `Раздел 1 (${prefix})`, { requireNopriz: true });

            const reps = author.representatives || [];
            if (!reps.length) {
                errs.push(`Раздел 1 (${prefix}): Должен быть указан представитель организации`);
            } else {
                reps.forEach((rep, rIdx) => {
                    const rPrefix = reps.length > 1 ? `Представитель №${rIdx + 1}` : "Представитель";
                    if (!rep.surname) errs.push(`Раздел 1 (${prefix}, ${rPrefix}): Не указана фамилия`);
                    if (!rep.name) errs.push(`Раздел 1 (${prefix}, ${rPrefix}): Не указано имя`);
                    if (!rep.position) errs.push(`Раздел 1 (${prefix}, ${rPrefix}): Не указана должность`);

                    if (rep.functionalRole === "Утверждено") {
                        approvedCount++;
                    }
                });
            }
        });

        if (approvedCount !== 1) {
            errs.push(`Раздел 1 (Реквизиты): По схеме XSD в документе должен быть ровно один представитель с ролью «Утверждено» (найдено: ${approvedCount})`);
        }
    }

    // --- Раздел 4: Заказчик и исполнители (Застройщик, Техзаказчик, Исполнители) ---
    const devs = data.developers || (data.developer ? [data.developer] : []);
    const tcs = data.technicalCustomers || (data.technicalCustomer && data.technicalCustomer.organization?.fullName ? [data.technicalCustomer] : []);

    if (devs.length === 0 && tcs.length === 0) {
        errs.push("Раздел 4 (Заказчик и исполнители): Должен быть указан хотя бы один Застройщик или Технический заказчик");
    }

    devs.forEach((d, idx) => {
        const prefix = devs.length > 1 ? `Застройщик №${idx + 1}` : "Застройщик";
        if (d.type === "Person" || d.person) {
            const p = d.person || d;
            const sec = `Раздел 4 (${prefix}, физ. лицо)`;
            if (!(p.surname || "").trim()) errs.push(`${sec}: Не указана фамилия`);
            if (!(p.name || "").trim()) errs.push(`${sec}: Не указано имя`);
            if (!(p.regionCode || "").trim()) errs.push(`${sec}: Не указан субъект РФ (код региона)`);
            const postIdx = (p.postIndex || "").trim() || (p.note?.match(/\b(\d{6})\b/)?.[1] || "");
            if (!/^\d{6}$/.test(postIdx)) errs.push(`${sec}: Не указан почтовый индекс (6 цифр)`);
            const oktmoCode = (p.oktmoCode || "").trim();
            if (!oktmoCode) errs.push(`${sec}: Не указан код ОКТМО`);
            else if (!/^\d{8}$|^\d{11}$/.test(oktmoCode)) errs.push(`${sec}: Код ОКТМО должен содержать 8 или 11 цифр`);
            if (!(p.oktmoName || "").trim()) errs.push(`${sec}: Не указано муниципальное образование по ОКТМО`);
            if (!(p.note || "").trim()) errs.push(`${sec}: Не указан почтовый адрес`);
            return;
        }
        const org = d.organization || d;
        validateOrgRequisites(org, `Раздел 4 (${prefix})`);
    });

    tcs.forEach((tc, idx) => {
        const org = tc.organization || tc;
        const prefix = tcs.length > 1 ? `Технический заказчик №${idx + 1}` : "Технический заказчик";
        validateOrgRequisites(org, `Раздел 4 (${prefix})`);
    });

    const researchers = data.researchers || [];
    if (!researchers.length) {
        errs.push("Раздел 4 (Заказчик и исполнители): Должен быть указан хотя бы один Исполнитель (изыскатель)");
    } else {
        researchers.forEach((r, idx) => {
            const prefix = researchers.length > 1 ? `Исполнитель №${idx + 1}` : "Исполнитель";
            const org = r.organization || {};
            validateOrgRequisites(org, `Раздел 4 (${prefix})`);
            if (!r.contract?.number) errs.push(`Раздел 4 (${prefix}): Не указан номер договора`);
            if (!r.contract?.date) errs.push(`Раздел 4 (${prefix}): Не указана дата договора`);
            if (r.contract?.number && (!r.contract?.file?.checksum || r.contract.file.checksum === "00000000")) {
                errs.push(`Раздел 4 (${prefix}): Не прикреплён PDF-файл договора (контрольная сумма CRC32 равна 00000000)`);
            }
        });
    }

    // --- Раздел 2: Сведения об объекте ---
    const obj = data.objectInfo || {};
    if (!obj.name) errs.push("Раздел 2 (Сведения об объекте): Не указано наименование объекта");
    if (!obj.note && !obj.city && !obj.street) {
        errs.push("Раздел 2 (Сведения об объекте): Не указан адрес или описание местоположения объекта");
    }
    if (!obj.regionCode) {
        errs.push("Раздел 2 (Сведения об объекте): Не указан код региона местоположения");
    }
    if (!(obj.oktmoCode || "").trim()) {
        errs.push("Раздел 2 (Сведения об объекте): Не указан код ОКТМО");
    } else if (!/^\d{8}$|^\d{11}$/.test(obj.oktmoCode.trim())) {
        errs.push("Раздел 2 (Сведения об объекте): Код ОКТМО должен содержать 8 или 11 цифр");
    }
    if (!(obj.oktmoName || "").trim()) {
        errs.push("Раздел 2 (Сведения об объекте): Не указано муниципальное образование по ОКТМО");
    }

    if (obj.type === "linear") {
        if (!obj.length || parseFloat(obj.length) <= 0) {
            errs.push("Раздел 2 (Линейный объект): Протяженность должна быть положительным числом (> 0)");
        }
    } else {
        if (!obj.functionsClass || !/^[0-9]{1,2}\.[0-9]{1,2}\.[0-9]{1,3}\.[0-9]{1,3}$/.test(obj.functionsClass)) {
            errs.push("Раздел 2 (Площадной объект): Назначение по классификатору должно быть в формате 4 чисел через точку (например, 02.01.001.001)");
        }
    }

    // --- Раздел 3: Основания и сроки ---
    const initDocs = data.surveysInitiationDocuments || [];
    if (!initDocs.length) {
        errs.push("Раздел 3 (Основания и сроки): Должен быть указан хотя бы один документ-основание");
    } else {
        initDocs.forEach((doc, idx) => {
            const prefix = `Документ-основание №${idx + 1}`;
            if (!doc.name) errs.push(`Раздел 3 (${prefix}): Не указано наименование документа`);
            if (!doc.number) errs.push(`Раздел 3 (${prefix}): Не указан номер документа`);
            if (!doc.date) errs.push(`Раздел 3 (${prefix}): Не указана дата документа`);
            if (!doc.file?.name && !doc.webLink && !doc.referenceToDocumentId) {
                errs.push(`Раздел 3 (${prefix}): Прикрепите файл или укажите ссылку (требуется по XSD для сдачи в экспертизу)`);
            }
        });
    }

    const availDocs = data.availableDocuments || [];
    if (!availDocs.length) {
        errs.push("Раздел 10 (Прилагаемые документы): Должен быть указан хотя бы один документ");
    } else {
        availDocs.forEach((doc, idx) => {
            const prefix = `Прилагаемый документ №${idx + 1}`;
            if (!doc.name) errs.push(`Раздел 10 (${prefix}): Не указано наименование документа`);
            if (!doc.file?.name && !doc.webLink && !doc.referenceToDocumentId) {
                errs.push(`Раздел 10 (${prefix}): Прикрепите файл или укажите ссылку (требуется по XSD для сдачи в экспертизу)`);
            }
        });
    }

    // --- Раздел 5: Цели и задачи ---
    const purposes = data.purposes || [];
    if (!purposes.length || !purposes.some(p => (typeof p === "string" ? p : p?.name || "").trim())) {
        errs.push("Раздел 5 (Цели и задачи): Не указана цель выполнения инженерных изысканий");
    }
    const tasks = data.tasks || [];
    if (!tasks.length || !tasks.some(t => (typeof t === "string" ? t : t?.name || "").trim())) {
        errs.push("Раздел 5 (Цели и задачи): Не указаны задачи выполнения инженерных изысканий");
    }

    // --- Раздел 6: Виды инженерных изысканий ---
    const basicSurveys = data.engineeringSurveyTypes?.basic || [];
    if (!basicSurveys.length) {
        errs.push("Раздел 6 (Виды изысканий): Должен быть выбран хотя бы один вид инженерных изысканий");
    }

    // --- Раздел 7: Сведения о границах участка / трассы ---
    if (obj.type !== "linear") {
        const area = data.boundaries?.areas?.[0] || {};
        const points = area.points || [];
        if (points.length < 3) {
            errs.push("Раздел 7 (Границы): Для площадных объектов необходимо указать как минимум 3 точки координат для замкнутого контура");
        }
    } else {
        const lr = data.boundaries?.linearRoutes?.[0] || {};
        let ptCount = 0;
        if (lr.startPoint?.x && lr.startPoint?.y) ptCount++;
        if (lr.finishPoint?.x && lr.finishPoint?.y) ptCount++;
        if (Array.isArray(lr.middlePoints)) {
            ptCount += lr.middlePoints.filter(m => m.x && m.y).length;
        }
        if (ptCount < 2) {
            errs.push("Раздел 7 (Границы): Для линейных объектов необходимо указать как минимум 2 точки трассы (начальную и конечную)");
        }
    }

    // --- Раздел 9: Требования к выполнению изысканий ---
    const reqs = data.requirements || {};
    if (!reqs.accuracySecurity || !reqs.accuracySecurity.trim()) {
        errs.push("Раздел 9 (Требования): Не заполнены требования к точности и обеспеченности данных");
    }
    if (!reqs.forecast || !reqs.forecast.trim()) {
        errs.push("Раздел 9 (Требования): Не заполнены требования к составлению прогноза изменения природных условий");
    }
    if (!reqs.suggestions || !reqs.suggestions.trim()) {
        errs.push("Раздел 9 (Требования): Не заполнены рекомендации по инженерной защите");
    }
    if (!reqs.insideControlQuality || !reqs.insideControlQuality.trim()) {
        errs.push("Раздел 9 (Требования): Не заполнен внутренний контроль качества");
    }
    const oc = reqs.outsideControl || {};
    if (oc.type && ["DeveloperControl", "TechnicalCustomerControl", "OutsideOrganizationControl"].includes(oc.type)) {
        const ocRep = oc.representative || {};
        const cyrRe = /^[а-яА-ЯёЁ\-\s]+$/;
        if (!(ocRep.surname || "").trim()) {
            errs.push("Раздел 9 (Внешний контроль качества): Не указана фамилия представителя");
        } else if (!cyrRe.test(ocRep.surname.trim())) {
            errs.push("Раздел 9 (Внешний контроль качества): Фамилия представителя должна быть указана кириллицей без точек");
        }
        if (!(ocRep.name || "").trim()) {
            errs.push("Раздел 9 (Внешний контроль качества): Не указано имя представителя");
        } else if (!cyrRe.test(ocRep.name.trim())) {
            errs.push("Раздел 9 (Внешний контроль качества): Имя представителя должно быть указано кириллицей без точек");
        }
        if ((ocRep.patronymic || "").trim() && !cyrRe.test(ocRep.patronymic.trim())) {
            errs.push("Раздел 9 (Внешний контроль качества): Отчество представителя должно быть указано кириллицей без точек");
        }
        if (oc.type === "OutsideOrganizationControl") {
            validateOrgRequisites(oc.organization || {}, "Раздел 9 (Внешний контроль качества, организация)");
        }
    }
    if (!reqs.compositionOrderTransfer || !reqs.compositionOrderTransfer.trim()) {
        errs.push("Раздел 9 (Требования): Не заполнен состав и порядок передачи материалов отчета");
    }

    return errs;
}

function setValidationNeedsCheck() {
    const badge = document.getElementById("validationBadge");
    if (badge) {
        badge.className = "status-badge status-needs-check";
        badge.innerHTML = '<i class="fa-solid fa-spell-check"></i> <span id="validationText">Проверить</span>';
        badge.title = "Внесены изменения. Нажмите, чтобы проверить правильность заполнения";
    }
    const tabStatus = document.getElementById("tabXmlStatus");
    if (tabStatus) {
        tabStatus.className = "status-pill status-pill-neutral";
        tabStatus.textContent = "Не проверен";
    }
}

function updateValidationBadge(isValid) {
    const badge = document.getElementById("validationBadge");
    const tabStatus = document.getElementById("tabXmlStatus");
    if (!badge) return;
    if (isValid) {
        badge.className = "status-badge status-valid";
        badge.innerHTML = '<i class="fa-solid fa-circle-check"></i> <span id="validationText">Ошибок нет</span>';
        badge.title = "Ошибок не обнаружено. Нажмите для повторной проверки";
        if (tabStatus) {
            tabStatus.className = "status-pill status-pill-success";
            tabStatus.textContent = "Ошибок нет";
        }
    } else {
        badge.className = "status-badge status-invalid";
        badge.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> <span id="validationText">Ошибок: ${validationErrors.length}</span>`;
        badge.title = `Обнаружено ошибок: ${validationErrors.length}. Нажмите для просмотра`;
        if (tabStatus) {
            tabStatus.className = "status-pill status-pill-danger";
            tabStatus.textContent = `Ошибок: ${validationErrors.length}`;
        }
    }
}

async function runValidation(data, isUserTriggered = false) {
    const badge = document.getElementById("validationBadge");
    if (badge) {
        badge.className = "status-badge status-checking";
        badge.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span id="validationText">Проверка...</span>';
    }

    let isValid = false;
    try {
        const res = await fetch("/api/validate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data)
        });
        if (res.ok) {
            const result = await res.json();
            if (!result.schemaUnavailable) {
                const localErrors = validateLocally(data);
                const mergedErrors = [...localErrors];
                (result.errors || []).forEach(msg => {
                    if (!mergedErrors.includes(msg)) mergedErrors.push(msg);
                });
                validationErrors = mergedErrors;
                isValid = mergedErrors.length === 0;
                updateValidationBadge(isValid);
                if (isUserTriggered) {
                    if (isValid) {
                        showToast("Проверка пройдена: ошибок нет", "success");
                    } else {
                        showToast(`Обнаружены ошибки (${validationErrors.length})`, "warning");
                        showErrorsModal();
                    }
                }
                return;
            }
        }
    } catch (e) {
        // Backend not reachable, fall back to local validation
    }

    const localErrors = validateLocally(data);
    validationErrors = localErrors;
    isValid = localErrors.length === 0;
    updateValidationBadge(isValid);
    if (isUserTriggered) {
        if (isValid) {
            showToast("Проверка пройдена: ошибок нет", "success");
        } else {
            showToast(`Обнаружены ошибки (${validationErrors.length})`, "warning");
            showErrorsModal();
        }
    }
}

function resolveErrorTarget(errText) {
    const txt = String(errText || "");
    const low = txt.toLowerCase();

    // Раздел 1 / Requisites
    if (/раздел 1\b|requisites/i.test(txt)) {
        const authorIdxM = txt.match(/Автор №(\d+)/i);
        const authorIdx = authorIdxM ? parseInt(authorIdxM[1], 10) : 1;
        if (authorIdx >= 2) {
            const cardIdx = authorIdx - 2;
            const agreedField = (cls) => ({ tabId: "tab-requisites", selector: `#agreedAuthorsContainer .agreed-author-card ${cls}`, index: cardIdx, fallback: "#agreedAuthorsContainer" });
            if (/инн/i.test(low)) return agreedField(".agreed-org-inn");
            if (/огрн/i.test(low)) return agreedField(".agreed-org-ogrn");
            if (/кпп/i.test(low)) return agreedField(".agreed-org-kpp");
            if (/ноприз/i.test(low)) return agreedField(".agreed-org-nopriz");
            if (/муниципальное образование/i.test(low)) return agreedField(".agreed-org-oktmo-name");
            if (/октмо/i.test(low)) return agreedField(".agreed-org-oktmo-code");
            if (/адрес/i.test(low)) return agreedField(".agreed-org-address");
            if (/регион|субъект/i.test(low)) return agreedField(".agreed-org-region");
            if (/наименование/i.test(low)) return agreedField(".agreed-org-fullname");
            if (/фамилия/i.test(low)) return agreedField(".agreed-rep-surname");
            if (/имя/i.test(low)) return agreedField(".agreed-rep-name");
            if (/должность/i.test(low)) return agreedField(".agreed-rep-position");
            return { tabId: "tab-requisites", selector: "#agreedAuthorsContainer .agreed-author-card", index: cardIdx, fallback: "#agreedAuthorsContainer" };
        }
        if (/почтовый индекс/i.test(low)) return { tabId: "tab-requisites", selector: "#authorPostIndex" };
        if (/ноприз/i.test(low)) return { tabId: "tab-requisites", selector: "#authorOrgNopriz" };
        if (/дата/i.test(low)) return { tabId: "tab-requisites", selector: "#reqDate" };
        if (/номер/i.test(low)) return { tabId: "tab-requisites", selector: "#reqNumber" };
        if (/инн/i.test(low)) return { tabId: "tab-requisites", selector: "#authorOrgInn" };
        if (/огрн/i.test(low)) return { tabId: "tab-requisites", selector: "#authorOrgOgrn" };
        if (/кпп/i.test(low)) return { tabId: "tab-requisites", selector: "#authorOrgKpp" };
        if (/муниципальное образование/i.test(low)) return { tabId: "tab-requisites", selector: "#authorOktmoName" };
        if (/октмо/i.test(low)) return { tabId: "tab-requisites", selector: "#authorOktmoCode" };
        if (/адрес/i.test(low)) return { tabId: "tab-requisites", selector: "#authorAddressNote" };
        if (/регион|субъект/i.test(low)) return { tabId: "tab-requisites", selector: "#authorRegionCode" };
        if (/наименование/i.test(low)) return { tabId: "tab-requisites", selector: "#authorOrgFullName" };
        if (/должность/i.test(low)) return { tabId: "tab-requisites", selector: "#authorRepPosition" };
        if (/имя/i.test(low)) return { tabId: "tab-requisites", selector: "#authorRepName" };
        if (/фамилия|утверждено|представитель/i.test(low)) return { tabId: "tab-requisites", selector: "#authorRepSurname" };
        return { tabId: "tab-requisites", selector: "#tab-requisites .card" };
    }

    // Раздел 4 / Заказчик и исполнители
    if (/раздел 4\b|застройщик|технический заказчик|исполнитель|developer|technicalcustomer|researcher/i.test(txt)) {
        const idxM = txt.match(/№(\d+)/);
        const cardIdx = idxM ? Math.max(0, parseInt(idxM[1], 10) - 1) : 0;
        if (/застройщик|developer/i.test(low)) {
            const devField = (cls) => ({ tabId: "tab-actors", selector: `#developersContainer .developer-card ${cls}`, index: cardIdx, fallback: "#developersContainer" });
            if (/почтовый индекс/i.test(low)) return devField(".dev-person-postindex");
            if (/фамилия/i.test(low)) return devField(".dev-person-surname");
            if (/имя/i.test(low)) return devField(".dev-person-name");
            if (/инн/i.test(low)) return devField(".dev-org-inn");
            if (/кпп/i.test(low)) return devField(".dev-org-kpp");
            if (/огрн/i.test(low)) return devField(".dev-org-ogrn");
            if (/муниципальное образование/i.test(low)) return devField(".dev-org-oktmo-name");
            if (/октмо/i.test(low)) return devField(".dev-org-oktmo-code");
            if (/регион|субъект/i.test(low)) return devField(".dev-org-region");
            if (/адрес/i.test(low)) return devField(".dev-org-address");
            if (/наименование/i.test(low)) return devField(".dev-org-fullname");
            return { tabId: "tab-actors", selector: "#developersContainer .developer-card", index: cardIdx, fallback: "#developersContainer" };
        }
        if (/технический заказчик|technicalcustomer/i.test(low)) {
            const tcField = (cls) => ({ tabId: "tab-actors", selector: `#techCustomersContainer .tech-customer-card ${cls}`, index: cardIdx, fallback: "#techCustomersContainer" });
            if (/инн/i.test(low)) return tcField(".tc-org-inn");
            if (/кпп/i.test(low)) return tcField(".tc-org-kpp");
            if (/огрн/i.test(low)) return tcField(".tc-org-ogrn");
            if (/ноприз/i.test(low)) return tcField(".tc-org-nopriz");
            if (/муниципальное образование/i.test(low)) return tcField(".tc-org-oktmo-name");
            if (/октмо/i.test(low)) return tcField(".tc-org-oktmo-code");
            if (/регион|субъект/i.test(low)) return tcField(".tc-org-region");
            if (/адрес/i.test(low)) return tcField(".tc-org-address");
            if (/наименование/i.test(low)) return tcField(".tc-org-fullname");
            return { tabId: "tab-actors", selector: "#techCustomersContainer .tech-customer-card", index: cardIdx, fallback: "#techCustomersContainer" };
        }
        const resField = (cls) => ({ tabId: "tab-actors", selector: `#researchersContainer .researcher-card ${cls}`, index: cardIdx, fallback: "#researchersContainer" });
        if (/pdf-файл договора|crc32/i.test(low)) return resField(".btn-attach-contract-file");
        if (/номер договора/i.test(low)) return resField(".res-contract-num");
        if (/дата договора/i.test(low)) return resField(".res-contract-date");
        if (/ноприз/i.test(low)) return resField(".res-org-nopriz");
        if (/инн/i.test(low)) return resField(".res-org-inn");
        if (/кпп/i.test(low)) return resField(".res-org-kpp");
        if (/огрн/i.test(low)) return resField(".res-org-ogrn");
        if (/муниципальное образование/i.test(low)) return resField(".res-org-oktmo-name");
        if (/октмо/i.test(low)) return resField(".res-org-oktmo-code");
        if (/регион|субъект/i.test(low)) return resField(".res-org-region");
        if (/адрес/i.test(low)) return resField(".res-org-address");
        if (/наименование/i.test(low)) return resField(".res-org-fullname");
        return { tabId: "tab-actors", selector: "#researchersContainer .researcher-card", index: cardIdx, fallback: "#researchersContainer" };
    }

    // Раздел 3 / Основания и сроки
    if (/раздел 3\b|основан|документ-основание|surveysinitiationdocuments/i.test(txt)) {
        const idxM = txt.match(/№(\d+)/);
        const rowIdx = idxM ? Math.max(0, parseInt(idxM[1], 10) - 1) : 0;
        if (/файл|ссылк/i.test(low)) {
            return { tabId: "tab-initiation", selector: "#initDocsTable tbody tr .btn-attach-doc-file", index: rowIdx, fallback: "#initDocsTable" };
        }
        return { tabId: "tab-initiation", selector: "#initDocsTable tbody tr", index: rowIdx, fallback: "#initDocsTable" };
    }

    // Раздел 10 / Прилагаемые документы
    if (/раздел 10\b|прилагаем|availabledocuments/i.test(txt)) {
        const idxM = txt.match(/№(\d+)/);
        const rowIdx = idxM ? Math.max(0, parseInt(idxM[1], 10) - 1) : 0;
        if (/файл|ссылк/i.test(low)) {
            return { tabId: "tab-documents", selector: "#availDocsTable tbody tr .btn-attach-doc-file", index: rowIdx, fallback: "#availDocsTable" };
        }
        return { tabId: "tab-documents", selector: "#availDocsTable tbody tr", index: rowIdx, fallback: "#availDocsTable" };
    }

    // Раздел 2 / Сведения об объекте
    if (/раздел 2\b|объект|objectinfo/i.test(txt)) {
        if (/наименование/i.test(low)) return { tabId: "tab-object", selector: "#objName" };
        if (/муниципальное образование/i.test(low)) return { tabId: "tab-object", selector: "#objOktmoName" };
        if (/октмо/i.test(low)) return { tabId: "tab-object", selector: "#objOktmoCode" };
        if (/регион|субъект/i.test(low)) return { tabId: "tab-object", selector: "#objRegionCode" };
        if (/адрес|местоположен/i.test(low)) return { tabId: "tab-object", selector: "#objAddressNote" };
        if (/протяженность/i.test(low)) return { tabId: "tab-object", selector: "#linearLength" };
        if (/классификатор|назначение/i.test(low)) return { tabId: "tab-object", selector: "#objFunctionsClass" };
        return { tabId: "tab-object", selector: "#objName" };
    }

    // Раздел 5 / Цели и задачи
    if (/раздел 5\b|цели и задачи|purposes|tasks/i.test(txt)) {
        if (/задач/i.test(low)) return { tabId: "tab-purposes", selector: "#tasksContainer" };
        return { tabId: "tab-purposes", selector: "#purposesContainer" };
    }

    // Раздел 6 / Виды изысканий
    if (/раздел 6\b|виды изысканий|engineeringsurveytypes/i.test(txt)) {
        return { tabId: "tab-surveys", selector: "#basicSurveysList" };
    }

    // Раздел 7 / Границы
    if (/раздел 7\b|границ|точ|boundaries/i.test(txt)) {
        return { tabId: "tab-boundaries", selector: "#pointsTable" };
    }

    // Раздел 8 / Природные условия
    if (/раздел 8\b|природн|опасн|dangerousnatural/i.test(txt)) {
        return { tabId: "tab-natural", selector: "#tab-natural .card" };
    }

    // Раздел 9 / Требования
    if (/раздел 9\b|требования|requirements/i.test(txt)) {
        if (/внешний контроль|outsidecontrol/i.test(low)) {
            if (/фамилия/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideRepSurname" };
            if (/имя/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideRepName" };
            if (/отчество/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideRepPatronymic" };
            if (/наименование/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideOrgFullName" };
            if (/инн/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideOrgInn" };
            if (/кпп/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideOrgKpp" };
            if (/огрн/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideOrgOgrn" };
            if (/муниципальное образование/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideOrgOktmoName" };
            if (/октмо/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideOrgOktmoCode" };
            if (/регион|субъект/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideOrgRegion" };
            if (/адрес/i.test(low)) return { tabId: "tab-requirements", selector: "#reqOutsideOrgAddress" };
            return { tabId: "tab-requirements", selector: "#reqOutsideControlType" };
        }
        if (/точности/i.test(low)) return { tabId: "tab-requirements", selector: "#reqAccuracySecurity" };
        if (/прогноз/i.test(low)) return { tabId: "tab-requirements", selector: "#reqForecast" };
        if (/рекомендации|защит/i.test(low)) return { tabId: "tab-requirements", selector: "#reqSuggestions" };
        if (/контроль/i.test(low)) return { tabId: "tab-requirements", selector: "#reqInsideControl" };
        if (/передач/i.test(low)) return { tabId: "tab-requirements", selector: "#reqCompositionOrder" };
        return { tabId: "tab-requirements", selector: "#tab-requirements .card" };
    }

    return null;
}

function navigateToErrorTarget(errText) {
    const target = resolveErrorTarget(errText);
    document.getElementById("errorsModal")?.classList.remove("show");
    if (!target) return;

    switchTab(target.tabId);

    setTimeout(() => {
        let el = null;
        if (target.selector) {
            const matches = document.querySelectorAll(target.selector);
            el = matches[target.index || 0] || matches[0] || null;
        }
        if (!el && target.fallback) {
            el = document.querySelector(target.fallback);
        }
        if (!el) {
            el = document.getElementById(target.tabId);
        }
        if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            el.classList.remove("error-highlight-pulse");
            void el.offsetWidth;
            el.classList.add("error-highlight-pulse");
            setTimeout(() => el.classList.remove("error-highlight-pulse"), 2600);
            if (typeof el.focus === "function" && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(el.tagName)) {
                el.focus({ preventScroll: true });
            }
        }
    }, 80);
}

function showErrorsModal(canForceDownload = false) {
    const list = document.getElementById("errorsModalList");
    list.innerHTML = "";
    validationErrors.forEach(err => {
        const li = document.createElement("li");
        const span = document.createElement("span");
        span.className = "error-msg-text";
        span.textContent = err;
        li.appendChild(span);

        const target = resolveErrorTarget(err);
        if (target) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-goto-error";
            btn.innerHTML = '<i class="fa-solid fa-arrow-right"></i> Перейти';
            btn.title = "Перейти к пункту с ошибкой";
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                navigateToErrorTarget(err);
            });
            li.appendChild(btn);
            li.addEventListener("click", () => navigateToErrorTarget(err));
        }

        list.appendChild(li);
    });
    const forceBtn = document.getElementById("btnForceDownloadXml");
    if (forceBtn) {
        forceBtn.style.display = validationErrors.length > 0 ? "inline-flex" : "none";
    }
    document.getElementById("errorsModal").classList.add("show");
}

/**
 * Exports XML (download or inspect). Works 100% offline & GitHub Pages.
 */
async function exportXml(download = false, forceDownload = false) {
    const data = collectFormData();

    // Check validation before downloading
    if (download && !forceDownload) {
        const localErrors = validateLocally(data);
        if (localErrors.length > 0) {
            validationErrors = localErrors;
            updateValidationBadge(false);
            showErrorsModal(true);
            showToast(`Обнаружены незаполненные обязательные поля (${localErrors.length})`, "warning");
            return null;
        }
    }

    try {
        let xml = "";
        if (typeof buildCanonicalXml === "function") {
            xml = buildCanonicalXml(data);
        } else {
            const res = await fetch("/api/export-xml", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            });
            const resData = await res.json();
            xml = resData.xml;
        }

        if (download) {
            const blob = new Blob([xml], { type: "application/xml;charset=utf-8" });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            const docNum = (data.requisites?.number || "ТЗ").replace(/[\/\\:*?"<>|]/g, "_");
            a.download = `ТЗ_${docNum}.xml`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            if (forceDownload && validationErrors.length > 0) {
                showToast("Файл XML скачан (с предупреждениями валидатора)", "warning");
            } else {
                showToast("Файл XML успешно скачан!", "success");
            }
        }
        return xml;
    } catch (e) {
        showToast(`Ошибка экспорта XML: ${e.message}`, "danger");
    }
}

/**
 * Imports XML from file. Works 100% offline & GitHub Pages.
 */
async function importXmlFile(file) {
    showToast("Импортирование XML файла...");

    try {
        const text = await file.text();
        let data = null;
        let errors = [];

        if (typeof parseXmlInBrowser === "function") {
            const res = parseXmlInBrowser(text);
            if (!res.success) {
                showToast(`Ошибка импорта: ${res.error}`, "danger");
                return;
            }
            data = res.data;
            errors = res.errors || [];
        } else {
            const formData = new FormData();
            formData.append("file", file);
            const res = await fetch("/api/import-xml", {
                method: "POST",
                body: formData
            });
            const result = await res.json();
            if (result.success) {
                data = result.data;
                errors = result.errors || [];
            } else {
                showToast(`Ошибка импорта: ${result.error}`, "danger");
                return;
            }
        }

        if (data) {
            populateForm(data);
            if (errors.length === 0) {
                showToast("XML успешно импортирован!", "success");
            } else {
                showToast(`XML импортирован с предупреждениями (${errors.length})`, "warning");
            }
        }
    } catch (e) {
        showToast(`Ошибка импорта XML: ${e.message}`, "danger");
    }
}

let pendingDocxMergeResult = null;

/**
 * Routes imported files based on extension (.xml vs 1-4 .docx).
 */
function handleImportedFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const xmlFiles = files.filter(f => /\.xml$/i.test(f.name));
    const aiExtraRe = /\.(doc|pdf|txt|md|rtf|csv|html?|xlsx|odt|png|jpe?g|webp)$/i;
    const tzFiles = files.filter(f => /\.docx$/i.test(f.name) || aiExtraRe.test(f.name));

    if (xmlFiles.length > 0 && tzFiles.length > 0) {
        showToast("Выберите либо один XML-файл, либо файлы ТЗ (.docx, .doc, .pdf и др.) отдельно.", "warning");
        return;
    }
    if (xmlFiles.length > 0) {
        if (xmlFiles.length > 1) {
            showToast("Для импорта XML используется первый выбранный файл.", "info");
        }
        importXmlFile(xmlFiles[0]);
        return;
    }
    if (tzFiles.length > 0) {
        importDocxFiles(tzFiles);
        return;
    }
    showToast("Неподдерживаемый формат. Используйте .xml, .docx или (с ИИ) .doc, .pdf, .xlsx, .rtf, .txt, .odt, .html, сканы", "warning");
}

/**
 * Imports 1..4 Word (.docx) or AI-supported (.doc, .pdf, .xlsx, .rtf, .txt, .odt, .html, images) files,
 * detects field discrepancies, and either shows a resolution modal or populates the form directly.
 */
async function importDocxFiles(fileList) {
    const allFiles = Array.from(fileList);
    const tzFiles = allFiles.filter(f => /\.(docx|doc|pdf|txt|md|rtf|csv|html?|xlsx|odt|png|jpe?g|webp)$/i.test(f.name));
    const hasExtraFormats = tzFiles.some(f => !/\.docx$/i.test(f.name));

    if (tzFiles.length === 0) {
        showToast("Выберите файлы ТЗ (.docx или с ИИ: .doc, .pdf, .xlsx, .rtf, .txt, .odt, сканы).", "warning");
        return;
    }
    if (tzFiles.length > 4) {
        showToast("Можно объединить не более 4 файлов за один раз — будут обработаны первые 4.", "warning");
    }

    try {
        const aiSettings = window.AIImporter ? window.AIImporter.loadSettings() : null;
        let result = null;
        if (hasExtraFormats && !(aiSettings && aiSettings.enabled && aiSettings.model)) {
            showToast("Для импорта .doc, .pdf, .xlsx, .rtf, .txt и сканов включите ИИ и выберите модель в «Настройках ИИ».", "warning");
            return;
        }
        let timerId = null;
        const progModal = document.getElementById("aiProgressModal");
        const progStep = document.getElementById("aiProgressStep");
        const progFill = document.getElementById("aiProgressFill");
        const progPct = document.getElementById("aiProgressPercent");
        const progTimer = document.getElementById("aiProgressTimer");
        let currentPct = 5;
        const startedAt = Date.now();

        const updateProgress = (pct, msg) => {
            currentPct = Math.max(currentPct, Math.min(100, pct));
            if (progStep && msg) progStep.textContent = msg;
            if (progFill) progFill.style.width = `${currentPct}%`;
            if (progPct) progPct.textContent = `${currentPct}%`;
        };
        const closeProgress = () => {
            if (timerId) { clearInterval(timerId); timerId = null; }
            if (progModal) progModal.style.display = "none";
        };

        if (aiSettings && aiSettings.enabled && aiSettings.model) {
            if (progModal) {
                updateProgress(5, `Подготовка файлов (${Math.min(tzFiles.length, 4)})...`);
                if (progTimer) progTimer.textContent = "00:00";
                progModal.style.display = "flex";
                timerId = setInterval(() => {
                    const sec = Math.floor((Date.now() - startedAt) / 1000);
                    const mm = String(Math.floor(sec / 60)).padStart(2, "0");
                    const ss = String(sec % 60).padStart(2, "0");
                    if (progTimer) progTimer.textContent = `${mm}:${ss}`;
                    if (currentPct >= 40 && currentPct < 78) {
                        updateProgress(currentPct + 1, null);
                    }
                }, 1000);
            }

            try {
                const fn = window.AIImporter.parseFilesWithAI || window.AIImporter.parseDocxWithAI;
                result = await fn(tzFiles.slice(0, 4), aiSettings, updateProgress);
                updateProgress(90, "Дополнение реквизитов из ЕГРЮЛ...");
            } catch (aiErr) {
                console.warn("AI import failed:", aiErr);
                closeProgress();
                if (hasExtraFormats) {
                    showToast(`Ошибка ИИ при разборе файла: ${aiErr.message}`, "danger");
                    return;
                }
                showToast(`Ошибка ИИ (${aiErr.message}). Переключаюсь на локальный парсер .docx...`, "warning");
            }
        }
        if (!result) {
            if (typeof window.parseMultipleDocxFiles !== "function") {
                closeProgress();
                showToast("Модуль разбора Word (.docx) не загружен.", "danger");
                return;
            }
            showToast(`Разбор Word-файлов (${Math.min(tzFiles.length, 4)})...`, "info");
            result = await window.parseMultipleDocxFiles(tzFiles.slice(0, 4));
        }
        const { merged, discrepancies, loadedFiles } = result;

        let egrulRes = null;
        if (location.protocol.startsWith("http")) {
            updateProgress(92, "Загрузка реквизитов и адресов из ЕГРЮЛ...");
            egrulRes = await enrichMergedWithEgrul(merged);
        }

        updateProgress(100, "Заполнение формы...");
        closeProgress();

        if (discrepancies && discrepancies.length > 0) {
            pendingDocxMergeResult = result;
            showDiscrepanciesModal(result);
            if (egrulRes?.warningMsg) showToast(egrulRes.warningMsg, "warning");
        } else {
            populateForm(merged, true);
            if (egrulRes?.warningMsg) {
                showToast(`Импорт завершён, но ${egrulRes.warningMsg}`, "warning");
            } else {
                showToast(`Успешно импортировано (${loadedFiles.length} файл(а)) без разночтений!`, "success");
            }
        }
    } catch (e) {
        const pm = document.getElementById("aiProgressModal");
        if (pm) pm.style.display = "none";
        console.error("DOCX import error:", e);
        showToast(`Ошибка импорта Word: ${e.message}`, "danger");
    }
}

function showDiscrepanciesModal(result) {
    const modal = document.getElementById("discrepanciesModal");
    const summaryEl = document.getElementById("discrepanciesLoadedSummary");
    const listEl = document.getElementById("discrepanciesList");
    if (!modal || !summaryEl || !listEl) return;

    summaryEl.innerHTML = `<div style="width:100%; font-weight:600; margin-bottom:4px;">Загружено файлов: ${result.loadedFiles.length}</div>` +
        result.loadedFiles.map(f => `<span class="discrepancy-file-badge"><i class="fa-solid fa-file-word"></i> ${escapeHtml(f.surveyLabel)}: ${escapeHtml(f.fileName)}</span>`).join("");

    listEl.innerHTML = "";
    result.discrepancies.forEach((disc, dIdx) => {
        const card = document.createElement("div");
        card.className = "discrepancy-card";

        const title = document.createElement("div");
        title.className = "discrepancy-card-title";
        title.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> <span>${escapeHtml(disc.fieldLabel)}</span>`;
        card.appendChild(title);

        const optsWrap = document.createElement("div");
        optsWrap.className = "discrepancy-options";

        disc.options.forEach((opt, oIdx) => {
            const label = document.createElement("label");
            label.className = "discrepancy-option";

            const radio = document.createElement("input");
            radio.type = "radio";
            radio.name = `disc_field_${dIdx}`;
            radio.value = String(oIdx);
            radio.checked = (oIdx === disc.selectedIndex);
            radio.addEventListener("change", () => {
                disc.selectedIndex = oIdx;
            });

            const body = document.createElement("div");
            body.className = "discrepancy-option-body";

            const valDiv = document.createElement("div");
            valDiv.textContent = opt.label;
            if (opt.isMerged) valDiv.style.fontWeight = "600";

            const srcDiv = document.createElement("div");
            srcDiv.className = "discrepancy-sources";
            opt.sources.forEach(s => {
                const tag = document.createElement("span");
                tag.className = "discrepancy-source-tag";
                tag.textContent = s;
                srcDiv.appendChild(tag);
            });

            body.appendChild(valDiv);
            body.appendChild(srcDiv);
            label.appendChild(radio);
            label.appendChild(body);
            optsWrap.appendChild(label);
        });

        card.appendChild(optsWrap);
        listEl.appendChild(card);
    });

    modal.classList.add("show");
}

/**
 * Displays official document preview in modal.
 * Uses pure JS HTML renderer (future-proof replacement for deprecated browser XSLTProcessor)
 * with backend API fallback.
 */
async function showOfficialPreview() {
    const data = collectFormData();
    const modal = document.getElementById("previewModal");
    const iframe = document.getElementById("previewIframe");

    modal.classList.add("show");
    iframe.srcdoc = "<div style='padding:40px; font-family:sans-serif; text-align:center;'>Формирование печатной формы...</div>";

    try {
        let xmlString = "";
        if (typeof buildCanonicalXml === "function") {
            xmlString = buildCanonicalXml(data);
        } else {
            const resXml = await fetch("/api/export-xml", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            });
            const jsonXml = await resXml.json();
            xmlString = jsonXml.xml;
        }

        // 1. Pure client-side HTML renderer (offline-ready, does not trigger XSLTProcessor deprecation)
        if (typeof window.renderOfficialPreviewHtml === "function") {
            const html = window.renderOfficialPreviewHtml(xmlString);
            if (html && html.trim()) {
                iframe.srcdoc = formatPreviewHtml(html);
                return;
            }
        }

        // 2. Backend fallback (if Python/Flask server is running)
        try {
            const res = await fetch("/api/preview-html", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            });
            if (res.ok) {
                const html = await res.text();
                iframe.srcdoc = formatPreviewHtml(html);
                return;
            }
        } catch (_) {}

        throw new Error("Не удалось сформировать печатную форму предпросмотра.");
    } catch (e) {
        iframe.srcdoc = `<div style='color:red; font-family:sans-serif; padding:40px; line-height:1.6;'>
            <h3>Ошибка формирования предпросмотра</h3>
            <p>${escapeHtml(e.message)}</p>
        </div>`;
    }
}

/**
 * Injects responsive styling for the official preview document.
 */
function formatPreviewHtml(rawHtml) {
    if (!rawHtml) return "";
    const previewStyles = `
<style id="preview-enhancement-styles">
    @media screen {
        html {
            background-color: #525659;
            padding: 24px 12px;
            box-sizing: border-box;
            min-height: 100%;
        }
        body {
            background-color: #ffffff !important;
            box-shadow: 0 4px 24px rgba(0, 0, 0, 0.35) !important;
            border-radius: 3px !important;
            padding: 40px 50px !important;
            margin: 0 auto !important;
            max-width: 960px !important;
            width: 100% !important;
            box-sizing: border-box !important;
        }
    }
    @media print {
        html, body {
            background: #ffffff !important;
            box-shadow: none !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
        }
    }
</style>
`;
    if (rawHtml.includes("</head>")) {
        return rawHtml.replace("</head>", previewStyles + "</head>");
    }
    return previewStyles + rawHtml;
}

/**
 * Updates raw XML syntax viewer on Tab 11.
 */
async function updateRawXmlViewer() {
    const viewer = document.getElementById("rawXmlViewer");
    viewer.textContent = "Генерация XML...";
    try {
        const xml = await exportXml(false);
        if (xml) {
            viewer.textContent = xml;
        }
    } catch (e) {
        viewer.textContent = `Ошибка: ${e.message}`;
    }
}

/**
 * Helper to show toast messages.
 */
function showToast(message, type = "info") {
    const toast = document.getElementById("toastNotification");
    if (!toast) return;

    let icon = '<i class="fa-solid fa-circle-info"></i>';
    if (type === "success") icon = '<i class="fa-solid fa-circle-check" style="color:#22c55e;"></i>';
    if (type === "danger") icon = '<i class="fa-solid fa-triangle-exclamation" style="color:#ef4444;"></i>';
    if (type === "warning") icon = '<i class="fa-solid fa-circle-exclamation" style="color:#f59e0b;"></i>';

    toast.innerHTML = `${icon} <span>${message}</span>`;
    toast.className = "toast show";

    setTimeout(() => {
        toast.className = "toast";
    }, 3500);
}

/**
 * Extracts author (утверждающая организация / лицо) requisites from Tab 1.
 */
function getAuthorRequisites() {
    const entityType = document.getElementById("authorEntityType")?.value || "Organization";
    const note = document.getElementById("authorAddressNote")?.value.trim() || "";
    const postIndex = document.getElementById("authorPostIndex")?.value.trim() || (note.match(/\b(\d{6})\b/)?.[1] || "");
    return {
        entityType,
        fullName: document.getElementById("authorOrgFullName")?.value.trim() || "",
        abbreviatedName: document.getElementById("authorOrgShortName")?.value.trim() || "",
        inn: document.getElementById("authorOrgInn")?.value.trim() || "",
        kpp: document.getElementById("authorOrgKpp")?.value.trim() || "",
        ogrn: document.getElementById("authorOrgOgrn")?.value.trim() || "",
        noprizNumber: document.getElementById("authorOrgNopriz")?.value.trim() || "Не требуется",
        regionCode: document.getElementById("authorRegionCode")?.value || "77",
        postIndex,
        oktmoCode: document.getElementById("authorOktmoCode")?.value.trim() || "45382000",
        oktmoName: document.getElementById("authorOktmoName")?.value.trim() || "муниципальный округ Тверской",
        note,
        surname: document.getElementById("authorRepSurname")?.value.trim() || "",
        name: document.getElementById("authorRepName")?.value.trim() || "",
        patronymic: document.getElementById("authorRepPatronymic")?.value.trim() || "",
        email: document.getElementById("authorRepEmail")?.value.trim() || ""
    };
}

/**
 * Extracts list of agreed authors (согласующие организации) from Tab 1.
 */
function getAgreedAuthorsList() {
    const list = [];
    document.querySelectorAll("#agreedAuthorsContainer .agreed-author-card").forEach(card => {
        list.push({
            organization: {
                fullName: card.querySelector(".agreed-org-fullname")?.value.trim() || "",
                abbreviatedName: card.querySelector(".agreed-org-shortname")?.value.trim() || "",
                inn: card.querySelector(".agreed-org-inn")?.value.trim() || "",
                kpp: card.querySelector(".agreed-org-kpp")?.value.trim() || "",
                ogrn: card.querySelector(".agreed-org-ogrn")?.value.trim() || "",
                noprizNumber: card.querySelector(".agreed-org-nopriz")?.value.trim() || "Не требуется",
                email: card.querySelector(".agreed-rep-email")?.value.trim() || "",
                regionCode: card.querySelector(".agreed-org-region")?.value || "77",
                oktmoCode: card.querySelector(".agreed-org-oktmo-code")?.value.trim() || "45382000",
                oktmoName: card.querySelector(".agreed-org-oktmo-name")?.value.trim() || "муниципальный округ Тверской",
                note: card.querySelector(".agreed-org-address")?.value.trim() || ""
            },
            representative: {
                functionalRole: "Согласовано",
                surname: card.querySelector(".agreed-rep-surname")?.value.trim() || "",
                name: card.querySelector(".agreed-rep-name")?.value.trim() || "",
                patronymic: card.querySelector(".agreed-rep-patronymic")?.value.trim() || "",
                position: card.querySelector(".agreed-rep-position")?.value.trim() || "",
                email: card.querySelector(".agreed-rep-email")?.value.trim() || ""
            }
        });
    });
    return list;
}

/**
 * Fills organization data into a specific actor card.
 */
function fillOrgIntoCard(card, data, type) {
    if (!card || !data) return;
    if (type === "developer") {
        const typeSel = card.querySelector(".dev-entity-type");
        if (data.entityType === "IndividualEntrepreneur" || data.entityType === "Person") {
            if (typeSel && typeSel.value !== "Person") {
                typeSel.value = "Person";
                typeSel.dispatchEvent(new Event("change"));
            }
            if (data.surname !== undefined) card.querySelector(".dev-person-surname").value = data.surname;
            if (data.name !== undefined) card.querySelector(".dev-person-name").value = data.name;
            if (data.patronymic !== undefined) card.querySelector(".dev-person-patronymic").value = data.patronymic;
            if (data.postIndex !== undefined) card.querySelector(".dev-person-postindex").value = data.postIndex;
        } else {
            if (typeSel && typeSel.value !== "Organization") {
                typeSel.value = "Organization";
                typeSel.dispatchEvent(new Event("change"));
            }
            if (data.fullName !== undefined) card.querySelector(".dev-org-fullname").value = data.fullName;
            if (data.abbreviatedName !== undefined) card.querySelector(".dev-org-shortname").value = data.abbreviatedName;
            if (data.inn !== undefined) card.querySelector(".dev-org-inn").value = data.inn;
            if (data.kpp !== undefined) card.querySelector(".dev-org-kpp").value = data.kpp;
            if (data.ogrn !== undefined) card.querySelector(".dev-org-ogrn").value = data.ogrn;
        }
        if (data.email !== undefined) card.querySelector(".dev-org-email").value = data.email;
        if (data.regionCode !== undefined) card.querySelector(".dev-org-region").value = data.regionCode;
        if (data.oktmoCode !== undefined) card.querySelector(".dev-org-oktmo-code").value = data.oktmoCode;
        if (data.oktmoName !== undefined) card.querySelector(".dev-org-oktmo-name").value = data.oktmoName;
        if (data.note !== undefined) card.querySelector(".dev-org-address").value = data.note;
    } else if (type === "techCustomer") {
        if (data.fullName !== undefined) card.querySelector(".tc-org-fullname").value = data.fullName;
        if (data.abbreviatedName !== undefined) card.querySelector(".tc-org-shortname").value = data.abbreviatedName;
        if (data.inn !== undefined) card.querySelector(".tc-org-inn").value = data.inn;
        if (data.kpp !== undefined) card.querySelector(".tc-org-kpp").value = data.kpp;
        if (data.ogrn !== undefined) card.querySelector(".tc-org-ogrn").value = data.ogrn;
        if (data.noprizNumber !== undefined) card.querySelector(".tc-org-nopriz").value = data.noprizNumber;
        if (data.email !== undefined) card.querySelector(".tc-org-email").value = data.email;
        if (data.regionCode !== undefined) card.querySelector(".tc-org-region").value = data.regionCode;
        if (data.oktmoCode !== undefined) card.querySelector(".tc-org-oktmo-code").value = data.oktmoCode;
        if (data.oktmoName !== undefined) card.querySelector(".tc-org-oktmo-name").value = data.oktmoName;
        if (data.note !== undefined) card.querySelector(".tc-org-address").value = data.note;
    } else if (type === "researcher") {
        if (data.fullName !== undefined && card.querySelector(".res-org-fullname")) card.querySelector(".res-org-fullname").value = data.fullName;
        if (data.abbreviatedName !== undefined && card.querySelector(".res-org-shortname")) card.querySelector(".res-org-shortname").value = data.abbreviatedName;
        if (data.noprizNumber !== undefined && card.querySelector(".res-org-nopriz")) card.querySelector(".res-org-nopriz").value = data.noprizNumber;
        if (data.inn !== undefined && card.querySelector(".res-org-inn")) card.querySelector(".res-org-inn").value = data.inn;
        if (data.kpp !== undefined && card.querySelector(".res-org-kpp")) card.querySelector(".res-org-kpp").value = data.kpp;
        if (data.ogrn !== undefined && card.querySelector(".res-org-ogrn")) card.querySelector(".res-org-ogrn").value = data.ogrn;
        if (data.email !== undefined && card.querySelector(".res-org-email")) card.querySelector(".res-org-email").value = data.email;
        if (data.regionCode !== undefined && card.querySelector(".res-org-region")) card.querySelector(".res-org-region").value = data.regionCode;
        if (data.oktmoCode !== undefined && card.querySelector(".res-org-oktmo-code")) card.querySelector(".res-org-oktmo-code").value = data.oktmoCode;
        if (data.oktmoName !== undefined && card.querySelector(".res-org-oktmo-name")) card.querySelector(".res-org-oktmo-name").value = data.oktmoName;
        if (data.note !== undefined && card.querySelector(".res-org-address")) card.querySelector(".res-org-address").value = data.note;
    }
}

/**
 * Initializes transfer buttons in Tab 4 toolbar.
 */
function initTransferActions() {
    // 1. Transfer to Developer
    document.getElementById("btnTransferToDeveloper")?.addEventListener("click", () => {
        const author = getAuthorRequisites();
        let devCard = document.querySelector("#developersContainer .developer-card");
        if (!devCard) {
            addDeveloperCard(null, false);
            devCard = document.querySelector("#developersContainer .developer-card");
        }
        fillOrgIntoCard(devCard, author, "developer");
        showToast("Реквизиты утверждающей организации успешно перенесены в блок «Застройщик»", "success");
        triggerAutoSaveAndValidate();
    });

    // 2. Transfer to Tech Customer
    document.getElementById("btnTransferToTechCustomer")?.addEventListener("click", () => {
        const author = getAuthorRequisites();
        let tcCard = document.querySelector("#techCustomersContainer .tech-customer-card");
        if (!tcCard) {
            addTechCustomerCard(null);
            tcCard = document.querySelector("#techCustomersContainer .tech-customer-card");
        }
        fillOrgIntoCard(tcCard, author, "techCustomer");
        showToast("Реквизиты утверждающей организации успешно перенесены в блок «Технический заказчик»", "success");
        triggerAutoSaveAndValidate();
    });

    // 3. Transfer to Researcher
    document.getElementById("btnTransferToResearcher")?.addEventListener("click", () => {
        const agreedList = getAgreedAuthorsList();
        let resCard = document.querySelector("#researchersContainer .researcher-card");
        if (!resCard) {
            addResearcherCard(null, false);
            resCard = document.querySelector("#researchersContainer .researcher-card");
        }
        if (agreedList.length > 0) {
            fillOrgIntoCard(resCard, agreedList[0].organization, "researcher");
            showToast("Сведения о согласующей организации успешно перенесены в блок «Исполнитель»", "success");
        } else {
            const author = getAuthorRequisites();
            fillOrgIntoCard(resCard, author, "researcher");
            showToast("Согласующие организации не найдены; реквизиты утверждающей организации перенесены в «Исполнитель»", "info");
        }
        triggerAutoSaveAndValidate();
    });

    // 4. Transfer All
    document.getElementById("btnTransferAll")?.addEventListener("click", () => {
        const author = getAuthorRequisites();
        let devCard = document.querySelector("#developersContainer .developer-card");
        if (!devCard) {
            addDeveloperCard(null, false);
            devCard = document.querySelector("#developersContainer .developer-card");
        }
        fillOrgIntoCard(devCard, author, "developer");

        const agreedList = getAgreedAuthorsList();
        let resCard = document.querySelector("#researchersContainer .researcher-card");
        if (!resCard) {
            addResearcherCard(null, false);
            resCard = document.querySelector("#researchersContainer .researcher-card");
        }
        if (agreedList.length > 0) {
            fillOrgIntoCard(resCard, agreedList[0].organization, "researcher");
            showToast("Утверждающая организация перенесена в Застройщика, согласующая — в Исполнителя", "success");
        } else {
            fillOrgIntoCard(resCard, author, "researcher");
            showToast("Реквизиты перенесены в Заказчика и Исполнителя", "success");
        }
        triggerAutoSaveAndValidate();
    });
}

/**
 * Updates the description badge under objFunctionsClass.
 */
function updateClassifierBadge(code) {
    const descText = document.getElementById("classifierSelectedText");
    const descBadge = document.getElementById("classifierSelectedDesc");
    if (!descText) return;

    const list = window.OKS_FUNCTIONS_CLASSIFIER || [];
    const item = list.find(c => c.code === code);
    if (item) {
        descText.textContent = `${item.code} — ${item.name}`;
        if (descBadge) descBadge.style.display = "flex";
    } else if (code) {
        descText.textContent = `${code} (пользовательский код)`;
        if (descBadge) descBadge.style.display = "flex";
    } else {
        if (descBadge) descBadge.style.display = "none";
    }
}

/**
 * Initializes the interactive OKS functional classifier dropdown and search.
 */
function initClassifier() {
    const input = document.getElementById("objFunctionsClass");
    const toggleBtn = document.getElementById("btnToggleClassifier");
    const dropdown = document.getElementById("classifierDropdown");
    const searchInput = document.getElementById("classifierSearchInput");
    const clearBtn = document.getElementById("btnClearClassifierSearch");
    const closeBtn = document.getElementById("btnCloseClassifier");
    const resultsList = document.getElementById("classifierResultsList");
    const countText = document.getElementById("classifierCountText");
    const filterPills = document.querySelectorAll("#classifierFilters .filter-pill");

    if (!input || !toggleBtn || !dropdown || !resultsList) return;

    let activeFilter = "all";

    function getNoun(number, one, two, five) {
        let n = Math.abs(number);
        n %= 100;
        if (n >= 5 && n <= 20) return five;
        n %= 10;
        if (n === 1) return one;
        if (n >= 2 && n <= 4) return two;
        return five;
    }

    function renderResults(filterQuery = "") {
        const list = window.OKS_FUNCTIONS_CLASSIFIER || [];
        const query = filterQuery.trim().toLowerCase();
        
        let filtered = list.filter(item => {
            // Apply category filter
            if (activeFilter === "areal" && item.type !== "areal") return false;
            if (activeFilter === "linear" && item.type !== "linear") return false;
            if (activeFilter !== "all" && activeFilter !== "areal" && activeFilter !== "linear") {
                if (!item.code.startsWith(activeFilter)) return false;
            }
            // Apply text query
            if (!query) return true;
            return item.code.toLowerCase().includes(query) ||
                   item.name.toLowerCase().includes(query) ||
                   (item.section && item.section.toLowerCase().includes(query));
        });

        resultsList.innerHTML = "";
        if (countText) {
            countText.textContent = `Найдено: ${filtered.length} ${getNoun(filtered.length, "объект", "объекта", "объектов")}`;
        }

        if (filtered.length === 0) {
            resultsList.innerHTML = `<div style="padding:20px; text-align:center; color:#94a3b8; font-size:13px;">Ничего не найдено по запросу "${filterQuery}"</div>`;
            return;
        }

        const currentVal = input.value.trim();

        filtered.forEach(item => {
            const div = document.createElement("div");
            div.className = "classifier-item" + (item.code === currentVal ? " selected" : "");
            
            // Highlight matching text
            let codeHtml = item.code;
            let nameHtml = item.name;
            if (query) {
                const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, "gi");
                codeHtml = item.code.replace(regex, '<span class="classifier-highlight">$1</span>');
                nameHtml = item.name.replace(regex, '<span class="classifier-highlight">$1</span>');
            }

            const typeLabel = item.type === "linear" ? "Линейный" : "Площадной";

            div.innerHTML = `
                <div class="classifier-item-header">
                    <span class="classifier-item-code">${codeHtml}</span>
                    <span class="classifier-item-type">${typeLabel}</span>
                </div>
                <div class="classifier-item-name">${nameHtml}</div>
                <div class="classifier-item-section">${item.section || ''}</div>
            `;

            div.addEventListener("click", () => {
                input.value = item.code;
                updateClassifierBadge(item.code);
                dropdown.style.display = "none";
                triggerAutoSaveAndValidate();
            });

            resultsList.appendChild(div);
        });
    }

    function openDropdown() {
        dropdown.style.display = "flex";
        renderResults(searchInput ? searchInput.value : "");
        setTimeout(() => searchInput?.focus(), 50);
    }

    function closeDropdown() {
        dropdown.style.display = "none";
    }

    toggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (dropdown.style.display === "none" || !dropdown.style.display) {
            openDropdown();
        } else {
            closeDropdown();
        }
    });

    closeBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        closeDropdown();
    });

    clearBtn?.addEventListener("click", () => {
        if (searchInput) searchInput.value = "";
        renderResults("");
        searchInput?.focus();
    });

    searchInput?.addEventListener("input", (e) => {
        renderResults(e.target.value);
    });

    filterPills.forEach(pill => {
        pill.addEventListener("click", () => {
            filterPills.forEach(p => p.classList.remove("active"));
            pill.classList.add("active");
            activeFilter = pill.getAttribute("data-filter") || "all";
            renderResults(searchInput ? searchInput.value : "");
        });
    });

    // Close on click outside
    document.addEventListener("click", (e) => {
        const wrapper = document.getElementById("classifierWrapper");
        if (wrapper && !wrapper.contains(e.target)) {
            closeDropdown();
        }
    });

    input.addEventListener("input", () => {
        updateClassifierBadge(input.value.trim());
    });

    // Initial badge update
    if (input.value) {
        updateClassifierBadge(input.value.trim());
    }
}

function initAiSettingsModal() {
    if (!window.AIImporter) return;
    const modal = document.getElementById("aiSettingsModal");
    const btnOpen = document.getElementById("btnAiSettings");
    const btnClose = document.getElementById("btnCloseAiSettings");
    const btnCancel = document.getElementById("btnCancelAiSettings");
    const btnSave = document.getElementById("btnSaveAiSettings");
    const btnCheck = document.getElementById("btnCheckAiModels");

    const chkEnabled = document.getElementById("aiEnabledCheckbox");
    const selProvider = document.getElementById("aiProviderSelect");
    const customUrlGroup = document.getElementById("aiCustomUrlGroup");
    const inpCustomUrl = document.getElementById("aiCustomUrlInput");
    const inpApiKey = document.getElementById("aiApiKeyInput");
    const selModel = document.getElementById("aiModelSelect");
    const inpManualModel = document.getElementById("aiManualModelInput");
    const btnLoadTxt = document.getElementById("btnLoadAiTxt");
    const inpTxtFile = document.getElementById("aiTxtFileInput");
    const statusEl = document.getElementById("aiModelStatus");

    if (!modal || !btnOpen) return;

    function updateProviderUI() {
        const prov = window.AIImporter.PROVIDERS[selProvider.value];
        customUrlGroup.style.display = prov && prov.needsCustomUrl ? "block" : "none";
        if (prov) inpApiKey.placeholder = prov.placeholderKey || "";
    }

    function openModal() {
        const s = window.AIImporter.loadSettings();
        chkEnabled.checked = s.enabled;
        selProvider.value = s.provider;
        inpCustomUrl.value = s.customBaseUrl || "";
        inpApiKey.value = s.apiKey || "";
        statusEl.textContent = "";
        statusEl.style.color = "var(--text-muted)";
        if (s.model) {
            selModel.innerHTML = `<option value="${escapeHtml(s.model)}">${escapeHtml(s.model)}</option>`;
            selModel.value = s.model;
            if (inpManualModel) inpManualModel.value = s.model;
        } else if (inpManualModel) {
            inpManualModel.value = "";
        }
        updateProviderUI();
        modal.style.display = "flex";
    }

    selModel?.addEventListener("change", () => {
        if (inpManualModel && selModel.value) inpManualModel.value = selModel.value;
    });

    btnLoadTxt?.addEventListener("click", () => inpTxtFile?.click());
    inpTxtFile?.addEventListener("change", async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const txt = await f.text();
        const lines = txt.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith("#"));
        let srv = "", key = "", mod = "", kv = false;
        lines.forEach(ln => {
            const m = ln.match(/^([a-zA-Zа-яА-Я0-9_\-\s]+?)\s*[:=]\s*(.+)$/);
            if (m) {
                const k = m[1].toLowerCase();
                const v = m[2].trim().replace(/^['"]|['"]$/g, "");
                if (/server|url|base_url|endpoint|сервер|адрес/.test(k)) { srv = v; kv = true; }
                else if (/key|token|api_key|apikey|ключ|токен/.test(k)) { key = v; kv = true; }
                else if (/model|модель/.test(k)) { mod = v; kv = true; }
            }
        });
        if (!kv) {
            if (lines[0]) srv = lines[0];
            if (lines[1]) key = lines[1];
            if (lines[2]) mod = lines[2];
        }
        if (srv) {
            const low = srv.toLowerCase();
            if (low.includes("generativelanguage.googleapis.com")) selProvider.value = "gemini";
            else if (low.includes("api.openai.com")) selProvider.value = "openai";
            else if (low.includes("api.deepseek.com")) selProvider.value = "deepseek";
            else if (low.includes("openrouter.ai")) selProvider.value = "openrouter";
            else if (low.includes("anthropic.com")) selProvider.value = "anthropic";
            else {
                selProvider.value = "custom";
                inpCustomUrl.value = srv;
            }
            updateProviderUI();
        }
        if (key) inpApiKey.value = key;
        if (mod) {
            selModel.innerHTML = `<option value="${escapeHtml(mod)}">${escapeHtml(mod)}</option>`;
            selModel.value = mod;
            if (inpManualModel) inpManualModel.value = mod;
        }
        chkEnabled.checked = true;
        statusEl.textContent = `Загружено из ${f.name}`;
        statusEl.style.color = "var(--success, #16a34a)";
        e.target.value = "";
    });

    function closeModal() {
        modal.style.display = "none";
    }

    btnOpen.addEventListener("click", openModal);
    btnClose?.addEventListener("click", closeModal);
    btnCancel?.addEventListener("click", closeModal);
    selProvider?.addEventListener("change", updateProviderUI);

    btnCheck?.addEventListener("click", async () => {
        statusEl.textContent = "Проверка ключа и загрузка моделей...";
        statusEl.style.color = "var(--text-muted)";
        btnCheck.disabled = true;
        const res = await window.AIImporter.fetchAvailableModels(
            selProvider.value,
            inpApiKey.value,
            inpCustomUrl.value
        );
        btnCheck.disabled = false;

        if (!res.ok) {
            statusEl.textContent = `Ошибка: ${res.error}`;
            statusEl.style.color = "var(--danger, #dc2626)";
            return;
        }
        if (res.models.length === 0) {
            statusEl.textContent = "Ключ принят, но список моделей пуст.";
            statusEl.style.color = "var(--warning, #d97706)";
            return;
        }

        const prevModel = selModel.value;
        selModel.innerHTML = res.models
            .map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`)
            .join("");
        if (prevModel && res.models.some(m => m.id === prevModel)) {
            selModel.value = prevModel;
        }
        statusEl.textContent = `Успешно! Найдено моделей: ${res.models.length}`;
        statusEl.style.color = "var(--success, #16a34a)";
    });

    btnSave?.addEventListener("click", () => {
        const chosenModel = (inpManualModel?.value || "").trim() || selModel.value;
        const settings = {
            enabled: chkEnabled.checked,
            provider: selProvider.value,
            apiKey: inpApiKey.value.trim(),
            model: chosenModel,
            customBaseUrl: inpCustomUrl.value.trim()
        };
        window.AIImporter.saveSettings(settings);
        closeModal();
        showToast(
            settings.enabled
                ? `ИИ-импорт включён (${settings.provider}${settings.model ? ": " + settings.model : ""})`
                : "Настройки ИИ сохранены (ИИ-импорт выключен).",
            "success"
        );
    });
}

function toggleOutsideControlType(val) {
    const sel = document.getElementById("reqOutsideControlType");
    if (sel && val !== undefined) sel.value = val;
    const cur = sel ? sel.value : (val || "");
    const details = document.getElementById("outsideControlDetails");
    const orgBlock = document.getElementById("outsideControlOrgBlock");
    if (details) details.style.display = cur ? "block" : "none";
    if (orgBlock) orgBlock.style.display = cur === "OutsideOrganizationControl" ? "block" : "none";
}

function toggleAuthorEntityType(val) {
    const sel = document.getElementById("authorEntityType");
    if (sel && val) sel.value = val;
    const isIp = (sel?.value || val) === "IndividualEntrepreneur";

    document.querySelectorAll(".author-org-only").forEach(el => {
        el.style.display = isIp ? "none" : "";
    });
    document.querySelectorAll(".author-ip-only").forEach(el => {
        el.style.display = isIp ? "" : "none";
    });
    const innLabel = document.getElementById("authorOrgInnLabel");
    if (innLabel) innLabel.innerHTML = isIp ? "ИНН (12 цифр)" : 'ИНН <span class="req">*</span>';
    const innInput = document.getElementById("authorOrgInn");
    if (innInput) innInput.placeholder = isIp ? "12 цифр (необязательно)" : "10 или 12 цифр";

    const ogrnLabel = document.getElementById("authorOrgOgrnLabel");
    if (ogrnLabel) ogrnLabel.innerHTML = isIp ? 'ОГРНИП <span class="req">*</span>' : 'ОГРН <span class="req">*</span>';
    const ogrnInput = document.getElementById("authorOrgOgrn");
    if (ogrnInput) ogrnInput.placeholder = isIp ? "15 цифр" : "13 или 15 цифр";

    const addrHdr = document.getElementById("authorAddressHeader");
    if (addrHdr) addrHdr.innerHTML = `<i class="fa-solid fa-map-location-dot"></i> ${isIp ? "Почтовый адрес ИП" : "Адрес организации"}`;

    const repHdr = document.getElementById("authorRepHeader");
    if (repHdr) repHdr.innerHTML = `<i class="fa-solid fa-user-check"></i> ${isIp ? "ФИО индивидуального предпринимателя" : "Представитель (подписант)"}`;
}

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("authorEntityType")?.addEventListener("change", (e) => {
        toggleAuthorEntityType(e.target.value);
        triggerAutoSaveAndValidate();
    });
    toggleAuthorEntityType(document.getElementById("authorEntityType")?.value || "Organization");
    document.getElementById("reqOutsideControlType")?.addEventListener("change", (e) => {
        toggleOutsideControlType(e.target.value);
        triggerAutoSaveAndValidate();
    });
    toggleOutsideControlType(document.getElementById("reqOutsideControlType")?.value || "");
    initAiSettingsModal();
    initEgrulButtons();
});

async function fetchEgrulByQuery(query, region = "") {
    const raw = String(query || "").trim();
    if (!raw || raw.length < 3) return null;
    const digits = raw.replace(/\D/g, "");
    const q = (/^\d+$/.test(raw) && [10, 12, 13, 15].includes(digits.length)) ? digits : raw;
    try {
        const url = `/api/egrul?query=${encodeURIComponent(q)}&region=${encodeURIComponent(region || "")}`;
        const resp = await fetch(url);
        if (!resp.ok) return null;
        const json = await resp.json();
        return json.ok ? json.data : null;
    } catch (e) {
        return null;
    }
}

async function enrichOrgAndRepFromEgrul(org, rep, fallbackRegion = "", cache = new Map()) {
    if (!org) return false;
    const query = (org.inn || org.ogrn || org.abbreviatedName || org.fullName || "").trim();
    if (!query || /"Заказчик"|"Изыскатель"/.test(query)) return false;

    const hasStreetAddr = (s) => /\d{6}|(?:^|[\s,])(?:ул|улица|пр|проспект|пер|переулок|д|дом|бул|шоссе|наб|пл|кв|оф|пом)\.?/i.test(s || "");
    const needsAddr = !org.note || (!hasStreetAddr(org.note));
    const needsRepName = rep && (!rep.surname || /^Директор$/i.test(rep.surname) || !rep.name || /^[А-ЯЁ]\.?$/.test(rep.name));
    const needsData = !org.inn || !org.kpp || !org.ogrn || !org.fullName || needsAddr || needsRepName;
    if (!needsData) return false;

    const reg = org.regionCode || fallbackRegion || "";
    const cacheKey = `${query}|${reg}`;
    let info = cache.get(cacheKey);
    if (info === undefined) {
        info = await fetchEgrulByQuery(query, reg);
        cache.set(cacheKey, info);
    }
    if (!info) return false;

    const isAbbrevFullName = !org.fullName || /"Заказчик"|"Изыскатель"/.test(org.fullName) || /^(?:ООО|АО|ПАО|ЗАО|ОАО|ГУП|МУП|ИП)\b/i.test(org.fullName.trim());
    const formatLegalFullName = (s) => String(s || "")
        .replace(/^ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ\b/, "Общество с ограниченной ответственностью")
        .replace(/^АКЦИОНЕРНОЕ ОБЩЕСТВО\b/, "Акционерное общество")
        .replace(/^ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО\b/, "Публичное акционерное общество");

    let changed = false;
    if (!org.inn && info.inn) { org.inn = info.inn; changed = true; }
    if (!org.kpp && info.kpp) { org.kpp = info.kpp; changed = true; }
    if (!org.ogrn && info.ogrn) { org.ogrn = info.ogrn; changed = true; }
    if (isAbbrevFullName && info.fullName) { org.fullName = formatLegalFullName(info.fullName); changed = true; }
    if (!org.abbreviatedName && info.name) { org.abbreviatedName = info.name; changed = true; }
    if (!org.regionCode && info.regionCode) { org.regionCode = info.regionCode; changed = true; }
    if (info.address && (!org.note || (!hasStreetAddr(org.note) && (hasStreetAddr(info.address) || info.address.length > org.note.length)))) {
        org.note = info.address;
        changed = true;
    }
    if (info.addressSource === "region_only" && info.addressDebug) {
        org._egrulDebug = info.addressDebug;
    }
    if (!org.postIndex && info.postIndex) { org.postIndex = info.postIndex; }

    if (rep && info.directorSurname) {
        const wasInvalidSurname = !rep.surname || /^Директор$/i.test(rep.surname);
        if (wasInvalidSurname) {
            rep.surname = info.directorSurname;
            if (info.directorName) rep.name = info.directorName;
            if (info.directorPatronymic) rep.patronymic = info.directorPatronymic;
            changed = true;
        } else if (rep.surname.toLowerCase() === info.directorSurname.toLowerCase()) {
            if ((!rep.name || /^[А-ЯЁ]\.?$/.test(rep.name)) && info.directorName) {
                rep.name = info.directorName;
                changed = true;
            }
            if ((!rep.patronymic || /^[А-ЯЁ]\.?$/.test(rep.patronymic)) && info.directorPatronymic) {
                rep.patronymic = info.directorPatronymic;
                changed = true;
            }
        }
        if ((!rep.position || rep.position === "Директор") && info.directorPosition) {
            rep.position = info.directorPosition;
        }
    }
    return changed;
}

async function enrichMergedWithEgrul(merged) {
    if (!merged) return;
    const fallbackRegion = merged.objectInfo?.regionCode || "";
    const cache = new Map();
    let updated = false;

    const authors = merged.requisites?.authors || [];
    for (const a of authors) {
        const rep = a.representatives?.[0] || null;
        if (await enrichOrgAndRepFromEgrul(a.organization, rep, fallbackRegion, cache)) {
            updated = true;
        }
    }

    for (const d of (merged.developers || [])) {
        if (await enrichOrgAndRepFromEgrul(d.organization || d, null, fallbackRegion, cache)) {
            updated = true;
        }
    }

    for (const tc of (merged.technicalCustomers || [])) {
        if (await enrichOrgAndRepFromEgrul(tc.organization || tc, null, fallbackRegion, cache)) {
            updated = true;
        }
    }

    for (const r of (merged.researchers || [])) {
        if (await enrichOrgAndRepFromEgrul(r.organization || r, null, fallbackRegion, cache)) {
            updated = true;
        }
    }

    const dbgList = [...cache.values()].filter(v => v && v.addressSource === "region_only" && v.addressDebug).map(v => v.addressDebug);
    const warningMsg = dbgList.length > 0
        ? `ФНС/ЕГРЮЛ не отдала улицу (${dbgList[0]}).`
        : "";
    return { updated, warningMsg };
}

function initEgrulButtons() {
    const btnAuthor = document.getElementById("btnEgrulAuthor");
    if (!btnAuthor) return;

    btnAuthor.addEventListener("click", async () => {
        if (!location.protocol.startsWith("http")) {
            showToast("Поиск в ЕГРЮЛ доступен при запуске через сервер (start.bat).", "warning");
            return;
        }
        const innEl = document.getElementById("authorOrgInn");
        const ogrnEl = document.getElementById("authorOrgOgrn");
        const shortEl = document.getElementById("authorOrgShortName");
        const fullEl = document.getElementById("authorOrgFullName");
        const regionEl = document.getElementById("authorRegionCode");

        const query = (innEl?.value || ogrnEl?.value || shortEl?.value || fullEl?.value || "").trim();
        if (!query) {
            showToast("Введите ИНН, ОГРН или наименование организации для поиска в ЕГРЮЛ.", "warning");
            return;
        }

        btnAuthor.disabled = true;
        showToast("Запрос в ЕГРЮЛ...", "info");
        const info = await fetchEgrulByQuery(query, regionEl?.value || "");
        btnAuthor.disabled = false;

        if (!info) {
            showToast("Организация не найдена в ЕГРЮЛ (проверьте ИНН/название и подключение к интернету).", "warning");
            return;
        }

        if (fullEl && info.fullName) fullEl.value = info.fullName;
        if (shortEl && info.name) shortEl.value = info.name;
        if (innEl && info.inn) innEl.value = info.inn;
        const kppEl = document.getElementById("authorOrgKpp");
        if (kppEl && info.kpp) kppEl.value = info.kpp;
        if (ogrnEl && info.ogrn) ogrnEl.value = info.ogrn;
        if (regionEl && info.regionCode) regionEl.value = info.regionCode;

        const addrEl = document.getElementById("authorAddressNote");
        if (addrEl && info.address && (!addrEl.value.trim() || /\d{6}|(?:ул|улица|пр|пер|д|дом|оф|пом)\.?/i.test(info.address) || (info.address.length > addrEl.value.trim().length && info.addressSource !== "region_only"))) {
            addrEl.value = info.address;
        }

        const surEl = document.getElementById("authorRepSurname");
        const nameEl = document.getElementById("authorRepName");
        const patEl = document.getElementById("authorRepPatronymic");
        const posEl = document.getElementById("authorRepPosition");
        if (surEl && (!surEl.value.trim() || /^Директор$/i.test(surEl.value.trim())) && info.directorSurname) {
            surEl.value = info.directorSurname;
            if (nameEl && info.directorName) nameEl.value = info.directorName;
            if (patEl && info.directorPatronymic) patEl.value = info.directorPatronymic;
        }
        if (posEl && info.directorPosition && (!posEl.value.trim() || posEl.value.trim() === "Директор")) {
            posEl.value = info.directorPosition;
        }
        if (info.addressSource === "region_only") {
            const dbg = info.addressDebug ? ` [${info.addressDebug}]` : "";
            console.warn("EGRUL region_only addressDebug:", info.addressDebug);
            showToast(`Данные «${info.name || info.fullName}» загружены (ФНС отдала только регион без улицы${dbg}).`, "warning");
        } else {
            showToast(`Данные «${info.name || info.fullName}» загружены из ЕГРЮЛ.`, "success");
        }
    });
}

const _CRC32_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
            c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        }
        tbl[i] = c >>> 0;
    }
    return tbl;
})();

async function extractFileMetaWithCrc32(file) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
        crc = _CRC32_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    const checksum = ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).toUpperCase().padStart(8, "0");
    const extMatch = (file.name || "").match(/\.([A-Za-z0-9]{1,4})$/);
    const format = (extMatch ? extMatch[1] : "pdf").toLowerCase().slice(0, 4);
    return {
        name: file.name,
        format,
        checksum
    };
}
