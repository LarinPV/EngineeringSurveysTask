/**
 * AI Importer & Model Checker for Engineering Surveys Task (.docx -> TZ JSON)
 * Supports OpenAI, Google Gemini, DeepSeek, OpenRouter, Anthropic, and Custom OpenAI-compatible APIs.
 */
(function (global) {
    "use strict";

    const STORAGE_KEY = "tz_ai_settings_v1";

    const PROVIDERS = {
        openai: {
            id: "openai",
            name: "OpenAI (GPT)",
            defaultBaseUrl: "https://api.openai.com/v1",
            needsCustomUrl: false,
            placeholderKey: "sk-..."
        },
        gemini: {
            id: "gemini",
            name: "Google Gemini",
            defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
            needsCustomUrl: false,
            placeholderKey: "AIza..."
        },
        deepseek: {
            id: "deepseek",
            name: "DeepSeek",
            defaultBaseUrl: "https://api.deepseek.com/v1",
            needsCustomUrl: false,
            placeholderKey: "sk-..."
        },
        openrouter: {
            id: "openrouter",
            name: "OpenRouter",
            defaultBaseUrl: "https://openrouter.ai/api/v1",
            needsCustomUrl: false,
            placeholderKey: "sk-or-..."
        },
        anthropic: {
            id: "anthropic",
            name: "Anthropic (Claude)",
            defaultBaseUrl: "https://api.anthropic.com/v1",
            needsCustomUrl: false,
            placeholderKey: "sk-ant-..."
        },
        custom: {
            id: "custom",
            name: "Свой OpenAI-совместимый URL (Ollama / Proxy)",
            defaultBaseUrl: "http://localhost:11434/v1",
            needsCustomUrl: true,
            placeholderKey: "необязательно для локальных"
        }
    };

    function loadSettings() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                return {
                    enabled: Boolean(parsed.enabled),
                    provider: parsed.provider && PROVIDERS[parsed.provider] ? parsed.provider : "openai",
                    apiKey: parsed.apiKey || "",
                    model: parsed.model || "",
                    customBaseUrl: parsed.customBaseUrl || PROVIDERS.custom.defaultBaseUrl
                };
            }
        } catch (e) {
            console.warn("Failed to load AI settings:", e);
        }
        return {
            enabled: false,
            provider: "openai",
            apiKey: "",
            model: "",
            customBaseUrl: PROVIDERS.custom.defaultBaseUrl
        };
    }

    function saveSettings(settings) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        } catch (e) {
            console.warn("Failed to save AI settings:", e);
        }
    }

    function normalizeBaseUrl(url) {
        return String(url || "").trim().replace(/\/+$/, "");
    }

    async function fetchAvailableModels(providerId, apiKey, customBaseUrl) {
        const provider = PROVIDERS[providerId];
        if (!provider) {
            return { ok: false, error: "Неизвестный провайдер." };
        }
        const key = String(apiKey || "").trim();
        if (!key && providerId !== "custom") {
            return { ok: false, error: "Введите API-ключ для проверки моделей." };
        }

        try {
            if (providerId === "gemini") {
                const url = `${provider.defaultBaseUrl}/models?key=${encodeURIComponent(key)}`;
                const resp = await fetch(url);
                const data = await resp.json().catch(() => ({}));
                if (!resp.ok) {
                    return { ok: false, error: data.error?.message || `HTTP ${resp.status}` };
                }
                const models = (data.models || [])
                    .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
                    .map(m => ({
                        id: (m.name || "").replace(/^models\//, ""),
                        name: m.displayName || (m.name || "").replace(/^models\//, "")
                    }))
                    .filter(m => m.id);
                return { ok: true, models };
            }

            if (providerId === "anthropic") {
                const url = `${provider.defaultBaseUrl}/models`;
                const resp = await fetch(url, {
                    headers: {
                        "x-api-key": key,
                        "anthropic-version": "2023-06-01",
                        "anthropic-dangerous-direct-browser-access": "true"
                    }
                });
                const data = await resp.json().catch(() => ({}));
                if (!resp.ok) {
                    return { ok: false, error: data.error?.message || `HTTP ${resp.status}` };
                }
                const models = (data.data || []).map(m => ({
                    id: m.id,
                    name: m.display_name || m.id
                }));
                return { ok: true, models };
            }

            // OpenAI, DeepSeek, OpenRouter, Custom OpenAI-compatible
            const baseUrl = providerId === "custom"
                ? normalizeBaseUrl(customBaseUrl || provider.defaultBaseUrl)
                : provider.defaultBaseUrl;
            const headers = {};
            if (key) {
                headers["Authorization"] = `Bearer ${key}`;
            }
            const resp = await fetch(`${baseUrl}/models`, { headers });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) {
                return { ok: false, error: data.error?.message || `HTTP ${resp.status}` };
            }
            let models = (data.data || []).map(m => ({
                id: m.id,
                name: m.name || m.id
            }));

            if (providerId === "openai") {
                const filtered = models.filter(m => /^(gpt-|o1|o3|o4|chatgpt-)/i.test(m.id));
                if (filtered.length > 0) models = filtered;
            }

            models.sort((a, b) => a.id.localeCompare(b.id));
            return { ok: true, models };
        } catch (e) {
            return { ok: false, error: `Ошибка сети: ${e.message}` };
        }
    }

    function buildExtractionPrompt(filesText) {
        return `Ты — ведущий эксперт по российским инженерным изысканиям (СП 47.13330.2016, ПП РФ № 87) и XML-схеме Минстроя РФ (EngineeringSurveysTask-01-00.xsd, версия 01.00).
Тебе переданы полные тексты 1–4 файлов Word (.docx) с техническими заданиями (ТЗ) на разные виды инженерных изысканий по одному объекту.
Твоя задача: глубоко проанализировать ВСЕ документы, объединить их в единое максимально подробное ТЗ, выявить возможные разночтения между файлами и вернуть СТРОГИЙ валидный JSON (без markdown-обёрток и комментариев).

СХЕМА JSON И ДОПУСТИМЫЕ ЗНАЧЕНИЯ:
{
  "docNumber": "номер ТЗ или договора (без '№'), например 20-10/2026-ИИ",
  "docDate": "YYYY-MM-DD (если в ТЗ указан только год 2026 — поставь текущую/договорную дату YYYY-MM-DD)",
  "objectName": "полное наименование объекта строительства без лишних кавычек",
  "constructionType": "строго одно из: строительство | реконструкция | капитальный ремонт | снос объектов капитального строительства",
  "objectKind": "areal (площадной) | linear (линейный)",
  "linearSubType": "для linear одно из: AutomobileRoad | Railway | Pipeline | PowerLine | CommunicationLine | Bridge",
  "regionCode": "двузначный код субъекта РФ (например 55 для Омской обл., 77 для Москвы, 50 для МО)",
  "address": "ТОЛЬКО географический адрес/местоположение объекта и кадастровый номер (НЕ вставляй сюда текст про 384-ФЗ!)",
  "cadastralSite": "кадастровый номер участка вида XX:XX:XXXXXXX:XX или ''",
  "responsibilityLevel": "строго одно из: повышенный | нормальный | пониженный",
  "functionsClass": "код классификатора (например 01.06.001.001 торговые, 01.02.001.001 жилые, 01.08.001.001 офисы, 04.09.001.001 производственные, 05.01.001.001 склады, 08.01.001.001 автодороги, 09.02.001.001 газопроводы)",
  "functionsFeatures": "функциональное назначение и особенности (например Торговый комплекс (ОКОФ ...), не относится к ОТИ)",
  "dangerousIndustrialObject": "Не относится к опасным производственным объектам (или класс ОПО если относится)",
  "fireDangerCategory": "строго одно из: Категория не устанавливается | А | Б | В | Г | Д",
  "peoplePermanentStay": "строго: да | нет",
  "designFeatures": "развёрнутое описание конструктивных особенностей, габаритов, площади участка, этажности, нагрузок, фундамента и примечаний о разночтениях",
  "width": 20.0,
  "length": 40.0,
  "height": 12.0,
  "numberFloors": 2,
  "approximateWeight": 3500,
  "foundation": {
    "type": "одно из: Свайный | Плитный | Ленточный | Столбчатый",
    "material": "одно из: Железобетон | Бетон | Металл | Дерево",
    "size": 8.0,
    "depth": 2.0,
    "soilLoad": 300
  },
  "siteWidth": 70.0,
  "siteLength": 110.0,
  "shootingWidth": 50.0,
  "shootingScale": "1:500 | 1:1000 | 1:2000 | 1:5000",
  "sectionRelief": "0,5 | 1,0 | 0,25",
  "stage": "4 (1 этап / ПД) | 6 (2 этапа / ПД+РД)",
  "timePeriod": "ТОЛЬКО срок выполнения работ по договору (без пунктов про корректировку программы!)",
  "contractNumber": "номер договора-основания (или Б/Н)",
  "contractDate": "YYYY-MM-DD",
  "customer": {
    "fullName": "полное наименование заказчика (застройщика)",
    "abbreviatedName": "сокращенное наименование, например ООО \"Заказчик\"",
    "inn": "ИНН (10/12 цифр) или ''",
    "kpp": "КПП (9 цифр) или ''",
    "ogrn": "ОГРН (13/15 цифр) или ''",
    "address": "юридический адрес заказчика (если указан в ТЗ; НЕ подставляй сюда адрес стройплощадки!) или ''",
    "repSurname": "ТОЛЬКО фамилия подписанта от заказчика (например Иванов, НИКОГДА не пиши 'Директор'!)",
    "repName": "Имя или инициал с точкой (Д.)",
    "repPatronymic": "Отчество или инициал с точкой (А.)",
    "repPosition": "Должность (например Директор)"
  },
  "researcher": {
    "fullName": "полное наименование исполнителя изысканий",
    "abbreviatedName": "сокращенное наименование исполнителя",
    "inn": "ИНН (10/12 цифр) или ''",
    "kpp": "КПП (9 цифр) или ''",
    "ogrn": "ОГРН (13/15 цифр) или ''",
    "address": "юридический адрес исполнителя или ''",
    "noprizNumber": "реестровый номер НОПРИЗ или ''",
    "email": "email исполнителя или ''",
    "repSurname": "ТОЛЬКО фамилия подписанта от исполнителя (например Петров)",
    "repName": "Имя или инициал с точкой",
    "repPatronymic": "Отчество или инициал с точкой",
    "repPosition": "Должность"
  },
  "purposes": ["общая цель 1", "общая цель 2"],
  "tasks": ["общая задача 1", "общая задача 2"],
  "surveys": [
    {
      "type": "1 (ИГДИ) | 2 (ИГИ) | 3 (ИГМИ) | 4 (ИЭИ) | 5 (ИГТИ)",
      "purposes": ["конкретная цель именно этого вида изысканий"],
      "tasks": ["конкретные задачи и виды работ из раздела ТЗ по этому виду изысканий"],
      "additionalRequirements": "подробный состав и объёмы работ (масштаб, глубина скважин, число проб, расчётные характеристики)"
    }
  ],
  "coordSysName": "МСК-55 (или другая система координат из ТЗ)",
  "heightSysName": "Балтийская 1977",
  "dangerousProcesses": ["подтопление", "пучение", "затопление", "карст", "оползни", "обвалы", "сели", "переработка берегов", "термокарст"],
  "dangerousProcessesAdditional": "климатические/инженерно-геологические особенности из ТЗ",
  "permafrost": "да | нет",
  "specificSoils": ["просадочные", "набухающие", "засоленные", "органические", "техногенные"],
  "technogenicImpacts": "сведения о техногенных воздействиях",
  "requirements": {
    "scientificSupport": "Не требуется (или описание при наличии)",
    "accuracySecurity": "требования к точности и обеспеченности изысканий",
    "forecast": "требования к прогнозу изменений природных условий и опасных процессов",
    "suggestions": "требования к выводам, предложениям и инженерной защите",
    "insideControlQuality": "порядок внутреннего контроля качества",
    "compositionOrderTransfer": "состав, формат, число экземпляров (бумага/электронный вид) и порядок передачи отчётной документации",
    "modelFormat": "PDF / DWG (или указанный в ТЗ формат)",
    "usedNorms": ["СП 47.13330.2016", "СП 22.13330.2016", "...все упомянутые в файлах СП, ГОСТ, СанПиН"]
  },
  "availableDocuments": [
    { "name": "наименование исходного документа из ТЗ", "number": "Б/Н или номер", "authorNote": "Заказчик" }
  ],
  "discrepancies": [
    {
      "fieldLabel": "название параметра с разночтением (например Пожарная опасность)",
      "variants": [
        { "fileName": "имя файла 1", "value": "значение в файле 1" },
        { "fileName": "имя файла 2", "value": "значение в файле 2" }
      ]
    }
  ]
}

ТЕКСТ ДОКУМЕНТОВ:
${filesText}`;
    }

    async function callProviderChat(settings, promptText) {
        const { provider: providerId, apiKey, model, customBaseUrl } = settings;
        const provider = PROVIDERS[providerId];
        if (!provider) throw new Error("Неизвестный провайдер ИИ.");
        if (!model) throw new Error("Не выбрана модель ИИ.");
        const key = String(apiKey || "").trim();

        if (providerId === "gemini") {
            const url = `${provider.defaultBaseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
            const resp = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: promptText }] }],
                    generationConfig: { temperature: 0.1, maxOutputTokens: 8192, responseMimeType: "application/json" }
                })
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) throw new Error(data.error?.message || `Gemini HTTP ${resp.status}`);
            return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        }

        if (providerId === "anthropic") {
            const url = `${provider.defaultBaseUrl}/messages`;
            const resp = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-api-key": key,
                    "anthropic-version": "2023-06-01",
                    "anthropic-dangerous-direct-browser-access": "true"
                },
                body: JSON.stringify({
                    model,
                    max_tokens: 8192,
                    temperature: 0.1,
                    messages: [{ role: "user", content: promptText }]
                })
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) throw new Error(data.error?.message || `Anthropic HTTP ${resp.status}`);
            return data.content?.[0]?.text || "";
        }

        // OpenAI-compatible
        const baseUrl = providerId === "custom"
            ? normalizeBaseUrl(customBaseUrl || provider.defaultBaseUrl)
            : provider.defaultBaseUrl;
        const headers = { "Content-Type": "application/json" };
        if (key) headers["Authorization"] = `Bearer ${key}`;

        const resp = await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers,
            body: JSON.stringify({
                model,
                temperature: 0.1,
                max_tokens: 8192,
                messages: [
                    { role: "system", content: "Ты эксперт по инженерным изысканиям и XML-схеме Минстроя РФ. Отвечай ТОЛЬКО валидным JSON без markdown и пояснений." },
                    { role: "user", content: promptText }
                ]
            })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(data.error?.message || `API HTTP ${resp.status}`);
        return data.choices?.[0]?.message?.content || "";
    }

    function extractJsonFromText(text) {
        const cleaned = String(text || "").trim()
            .replace(/^```(?:json)?\s*/i, "")
            .replace(/\s*```$/i, "")
            .trim();
        const firstBrace = cleaned.indexOf("{");
        const lastBrace = cleaned.lastIndexOf("}");
        if (firstBrace !== -1 && lastBrace > firstBrace) {
            return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        }
        return JSON.parse(cleaned);
    }

    async function parseDocxWithAI(fileList, settings) {
        if (typeof global.extractRawTextFromDocxFiles !== "function") {
            throw new Error("Функция извлечения текста из .docx недоступна.");
        }
        const extracted = await global.extractRawTextFromDocxFiles(fileList);
        const perFileLimit = extracted.length > 1 ? 30000 : 80000;
        const combinedText = extracted
            .map((item, idx) => `=== ФАЙЛ ${idx + 1}: ${item.fileName} ===\n${item.text.slice(0, perFileLimit)}`)
            .join("\n\n");

        const prompt = buildExtractionPrompt(combinedText);
        const rawReply = await callProviderChat(settings, prompt);
        const aiData = extractJsonFromText(rawReply);

        const regionCode = String(aiData.regionCode || "77").padStart(2, "0");
        const defOktmoCode = regionCode === "55" ? "52701000001" : "45382000";
        const defOktmoName = regionCode === "55" ? "г Омск" : "муниципальный округ Тверской";
        const docDate = aiData.docDate || new Date().toISOString().split("T")[0];
        const docNumber = aiData.docNumber || "ТЗ-01/ИИ";
        const contractDate = aiData.contractDate || docDate;
        const contractNumber = aiData.contractNumber || docNumber;
        const isLinear = aiData.objectKind === "linear";

        const custRaw = aiData.customer || {};
        const customer = {
            fullName: custRaw.fullName || custRaw.abbreviatedName || "",
            abbreviatedName: custRaw.abbreviatedName || custRaw.fullName || "",
            inn: custRaw.inn || "",
            kpp: custRaw.kpp || "",
            ogrn: custRaw.ogrn || "",
            noprizNumber: "Не требуется",
            regionCode,
            oktmoCode: defOktmoCode,
            oktmoName: defOktmoName,
            note: custRaw.address || ""
        };
        const customerRep = {
            functionalRole: "Утверждено",
            surname: custRaw.repSurname || "",
            name: custRaw.repName || "",
            patronymic: custRaw.repPatronymic || "",
            position: custRaw.repPosition || "Директор"
        };

        const resRaw = aiData.researcher || {};
        const researcher = {
            fullName: resRaw.fullName || resRaw.abbreviatedName || "",
            abbreviatedName: resRaw.abbreviatedName || resRaw.fullName || "",
            inn: resRaw.inn || "",
            kpp: resRaw.kpp || "",
            ogrn: resRaw.ogrn || "",
            noprizNumber: resRaw.noprizNumber || "",
            email: resRaw.email || "",
            regionCode,
            oktmoCode: defOktmoCode,
            oktmoName: defOktmoName,
            note: resRaw.address || ""
        };
        const researcherRep = {
            functionalRole: "Согласовано",
            surname: resRaw.repSurname || "",
            name: resRaw.repName || "",
            patronymic: resRaw.repPatronymic || "",
            position: resRaw.repPosition || "Директор",
            email: resRaw.email || ""
        };

        const authors = [{ type: "Organization", organization: customer, representatives: [customerRep] }];
        if (researcher.fullName || researcher.inn || researcherRep.surname) {
            authors.push({ type: "Organization", organization: researcher, representatives: [researcherRep] });
        }

        const cadSite = aiData.cadastralSite || "";
        const cadDist = cadSite ? cadSite.split(":").slice(0, 3).join(":") : "";

        let basicSurveys = [];
        if (Array.isArray(aiData.surveys) && aiData.surveys.length > 0) {
            basicSurveys = aiData.surveys.map(s => ({
                type: String(s.type || "1"),
                purposes: Array.isArray(s.purposes) && s.purposes.length ? s.purposes : ["Выполнение инженерных изысканий"],
                tasks: Array.isArray(s.tasks) && s.tasks.length ? s.tasks : ["Полевые и камеральные работы согласно требованиям СП"],
                additionalRequirements: String(s.additionalRequirements || "").replace(/\s*\.?\s*нет$/i, ".").replace(/^\.+/, "").trim()
            }));
        } else {
            const surveyTypes = Array.isArray(aiData.surveyTypes) && aiData.surveyTypes.length ? aiData.surveyTypes : ["1"];
            basicSurveys = surveyTypes.map(t => ({
                type: String(t),
                purposes: Array.isArray(aiData.purposes) && aiData.purposes.length ? aiData.purposes : ["Выполнение инженерных изысканий"],
                tasks: Array.isArray(aiData.tasks) && aiData.tasks.length ? aiData.tasks : ["Полевые и камеральные работы согласно требованиям СП"],
                additionalRequirements: ""
            }));
        }

        const bestImgObj = extracted
            .map(item => item.bestImage)
            .filter(Boolean)
            .sort((a, b) => (b.size || 0) - (a.size || 0))[0] || null;

        const coordSys = aiData.coordSysName || (regionCode === "55" ? "МСК-55" : "МСК-77");
        const heightSys = aiData.heightSysName || "Балтийская 1977";
        const foundRaw = aiData.foundation || {};
        const reqRaw = aiData.requirements || {};

        const availDocs = Array.isArray(aiData.availableDocuments) && aiData.availableDocuments.length > 0
            ? aiData.availableDocuments.map((d, idx) => ({
                id: `doc_avail_${idx + 1}`,
                type: "01.99",
                name: d.name || "Исходный документ",
                number: d.number || "Б/Н",
                date: contractDate,
                authorNote: d.authorNote || customer.abbreviatedName || customer.fullName || "Заказчик"
            }))
            : [{
                id: "doc_avail_1",
                type: "01.99",
                name: "Схема расположения границ участка изысканий (Ситуационный план)",
                number: "Б/Н",
                date: contractDate,
                authorNote: customer.abbreviatedName || customer.fullName || "Заказчик"
            }];

        const merged = {
            versionNumber: 1,
            requisites: {
                date: docDate,
                number: docNumber,
                securityLabel: "0",
                authors
            },
            objectInfo: {
                type: isLinear ? "linear" : "areal",
                linearSubType: aiData.linearSubType || "AutomobileRoad",
                objectStatus: "Проектируемый",
                name: aiData.objectName || "Объект капитального строительства",
                regionCode,
                oktmoCode: defOktmoCode,
                oktmoName: defOktmoName,
                note: aiData.address || "",
                cadastralDistrict: cadDist,
                cadastralSite: cadSite,
                responsibilityLevel: aiData.responsibilityLevel || "нормальный",
                functionsClass: aiData.functionsClass || (isLinear ? "08.01.001.001" : "02.01.001.001"),
                functionsFeatures: aiData.functionsFeatures || aiData.objectName || "",
                dangerousIndustrialObject: aiData.dangerousIndustrialObject || "Не относится к опасным производственным объектам",
                fireDangerCategory: aiData.fireDangerCategory || "Категория не устанавливается",
                peoplePermanentStay: aiData.peoplePermanentStay || "да",
                designFeatures: aiData.designFeatures || "Согласно проектной документации",
                width: Number(aiData.width) || 20,
                length: Number(aiData.length) || (isLinear ? 5.0 : 40),
                height: Number(aiData.height) || 12,
                numberFloors: Number(aiData.numberFloors) || 1,
                approximateWeight: Number(aiData.approximateWeight) || 3500,
                foundation: {
                    type: foundRaw.type || "Свайный",
                    material: foundRaw.material || "Железобетон",
                    size: Number(foundRaw.size) || 8,
                    depth: Number(foundRaw.depth) || 2,
                    soilLoad: Number(foundRaw.soilLoad) || 200
                },
                siteWidth: Number(aiData.siteWidth) || 50,
                siteLength: Number(aiData.siteLength) || 100,
                shootingWidth: Number(aiData.shootingWidth) || 50,
                shootingScale: aiData.shootingScale || (isLinear ? "1:1000" : "1:500"),
                scalePlanProfile: aiData.shootingScale || "1:1000",
                sectionRelief: aiData.sectionRelief || "0,5"
            },
            surveysInitiationDocuments: [{
                id: "doc_init_1",
                type: "01.99",
                name: "Договор на выполнение инженерных изысканий",
                number: contractNumber,
                date: contractDate,
                authorNote: customer.abbreviatedName || customer.fullName
            }],
            constructionType: aiData.constructionType || "строительство",
            engineeringSurveyTimePeriod: aiData.timePeriod || "Согласно календарному графику договора",
            developers: [{ organization: customer }],
            technicalCustomers: [],
            researchers: [{
                organization: researcher,
                contract: { number: contractNumber, date: contractDate }
            }],
            purposes: Array.isArray(aiData.purposes) && aiData.purposes.length ? aiData.purposes : (basicSurveys[0]?.purposes || []),
            tasks: Array.isArray(aiData.tasks) && aiData.tasks.length ? aiData.tasks : (basicSurveys[0]?.tasks || []),
            engineeringSurveyStage: aiData.stage === "6" ? "6" : "4",
            engineeringSurveyTypes: { basic: basicSurveys, special: [] },
            technogenicImpacts: aiData.technogenicImpacts || "Согласно данным ТЗ на инженерные изыскания",
            boundaries: {
                imageType: bestImgObj ? bestImgObj.ext : "png",
                imageData: bestImgObj ? bestImgObj.base64 : "",
                imageComment: `Схема расположения границ (${aiData.objectName || "объект"})`,
                areas: !isLinear ? [{
                    name: cadSite ? `Участок ${cadSite} (уточнить координаты контура)` : "Площадка изысканий №1",
                    systemType: "Regional",
                    coordSysName: coordSys,
                    heightSysName: heightSys,
                    points: []
                }] : [],
                linearRoutes: isLinear ? [{
                    name: "Основная трасса (уточнить координаты)",
                    systemType: "Regional",
                    coordSysName: coordSys,
                    heightSysName: heightSys,
                    startPoint: { x: "", y: "" },
                    middlePoints: [],
                    finishPoint: { x: "", y: "" }
                }] : []
            },
            dangerousProcesses: {
                processes: Array.isArray(aiData.dangerousProcesses) && aiData.dangerousProcesses.length ? aiData.dangerousProcesses : ["подтопление"],
                additional: aiData.dangerousProcessesAdditional || "",
                permafrost: aiData.permafrost === "да" ? "да" : "нет",
                specificSoils: Array.isArray(aiData.specificSoils) ? aiData.specificSoils : [],
                specificSoilsAdditional: ""
            },
            requirements: {
                scientificSupport: reqRaw.scientificSupport || "Не требуется",
                accuracySecurity: reqRaw.accuracySecurity || "В соответствии с требованиями СП 47.13330.2016",
                forecast: reqRaw.forecast || "Согласно СП 47.13330.2016",
                suggestions: reqRaw.suggestions || "Выводы предоставить в разделе Заключение технического отчета",
                insideControlQuality: reqRaw.insideControlQuality || "Осуществляется исполнителем инженерных изысканий",
                compositionOrderTransfer: reqRaw.compositionOrderTransfer || "В соответствии с условиями договора и СП 47.13330.2016",
                modelFormat: reqRaw.modelFormat || "PDF / DWG",
                usedNorms: Array.isArray(reqRaw.usedNorms)
                    ? reqRaw.usedNorms
                        .filter(n => /(?:СП|ГОСТ|СанПиН|СНиП|РД|ВСН|ТСН|Федеральный\s+закон|Постановление|Приказ|Инструкция|ПУЭ|МДС|НПБ|№\s*\d)/i.test(String(n || "")))
                        .map(n => ({ name: String(n).trim(), details: "" }))
                    : []
            },
            availableDocuments: availDocs
        };

        const aiDiscrepancies = Array.isArray(aiData.discrepancies)
            ? aiData.discrepancies
                .filter(d => d && d.fieldLabel && Array.isArray(d.variants) && d.variants.length > 1)
                .map((d, idx) => ({
                    fieldKey: `ai_disc_${idx}`,
                    fieldLabel: d.fieldLabel,
                    options: d.variants.map(v => ({
                        value: String(v.value || ""),
                        sources: [String(v.fileName || "Документ")]
                    })),
                    selectedIndex: 0
                }))
            : [];

        return {
            merged,
            discrepancies: aiDiscrepancies,
            loadedFiles: extracted.map(f => ({ fileName: f.fileName, surveyLabel: "ИИ-разбор" })),
            usedAI: true
        };
    }

    global.AIImporter = {
        PROVIDERS,
        loadSettings,
        saveSettings,
        fetchAvailableModels,
        parseDocxWithAI
    };
})(window);
