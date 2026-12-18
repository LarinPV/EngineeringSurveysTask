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

СТРОГО БЕЗ СВОИХ ДОПОЛНЕНИЙ И ПРЕДПОЛОЖЕНИЙ:
- Извлекай ТОЛЬКО факты, цифры, адреса и требования, которые прямо написаны в текстах исходных ТЗ.
- НИЧЕГО не додумывай от себя и не вставляй служебные пометки вроде «Уточнено по разночтениям» или предположения; если сведений нет в тексте — оставляй "" или [].
- Если в одном из ТЗ (например, ИГМИ) указан полный юридический адрес заказчика или исполнителя (с индексом, улицей, домом), обязательно перенеси его целиком в customer.address / researcher.address.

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
  "designFeatures": "описание конструктивных особенностей, габаритов, площади участка, этажности, нагрузок и фундамента строго из ТЗ",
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
    "entityType": "org | ip | person (укажи ip для ИП или person для физлица, иначе org)",
    "fullName": "полное наименование заказчика (застройщика) или ФИО ИП/физлица",
    "abbreviatedName": "сокращенное наименование, например ООО \"Заказчик\" или ИП Иванов И.И.",
    "inn": "ИНН (10 цифр для юрлица, 12 цифр для ИП) или ''",
    "kpp": "КПП (9 цифр для юрлица, для ИП/физлица пусто '')",
    "ogrn": "ОГРН (13 цифр для юрлица, для ИП пусто '')",
    "ogrnip": "ОГРНИП (15 цифр для ИП) или ''",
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
    "modelFormat": "требования к информационной модели (BIM/ИМ) из ТЗ, если явно указаны, иначе 'не требуется'",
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

    async function callProviderChat(settings, promptText, imageParts = []) {
        const { provider: providerId, apiKey, model, customBaseUrl } = settings;
        const provider = PROVIDERS[providerId];
        if (!provider) throw new Error("Неизвестный провайдер ИИ.");
        if (!model) throw new Error("Не выбрана модель ИИ.");
        const key = String(apiKey || "").trim();

        if (providerId === "gemini") {
            const url = `${provider.defaultBaseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
            const parts = [{ text: promptText }];
            imageParts.forEach(img => {
                parts.push({ inline_data: { mime_type: img.mimeType, data: img.base64 } });
            });
            const resp = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: [{ parts }],
                    generationConfig: { temperature: 0.1, maxOutputTokens: 8192, responseMimeType: "application/json" }
                })
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) throw new Error(data.error?.message || `Gemini HTTP ${resp.status}`);
            return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        }

        if (providerId === "anthropic") {
            const url = `${provider.defaultBaseUrl}/messages`;
            const content = imageParts.length
                ? [
                    ...imageParts.map(img => ({
                        type: "image",
                        source: { type: "base64", media_type: img.mimeType, data: img.base64 }
                    })),
                    { type: "text", text: promptText }
                ]
                : promptText;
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
                    messages: [{ role: "user", content }]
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

        const userContent = imageParts.length
            ? [
                { type: "text", text: promptText },
                ...imageParts.map(img => ({
                    type: "image_url",
                    image_url: { url: `data:${img.mimeType};base64,${img.base64}` }
                }))
            ]
            : promptText;

        const resp = await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers,
            body: JSON.stringify({
                model,
                temperature: 0.1,
                max_tokens: 8192,
                messages: [
                    { role: "system", content: "Ты эксперт по инженерным изысканиям и XML-схеме Минстроя РФ. Отвечай ТОЛЬКО валидным JSON без markdown и пояснений." },
                    { role: "user", content: userContent }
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

    async function loadPdfJsInBrowser() {
        if (global.pdfjsLib) return global.pdfjsLib;
        await new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
            s.onload = resolve;
            s.onerror = () => reject(new Error("Не удалось загрузить pdf.js для чтения PDF в браузере."));
            document.head.appendChild(s);
        });
        global.pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        return global.pdfjsLib;
    }

    async function extractPdfText(file) {
        const buf = await file.arrayBuffer();
        if (location.protocol.startsWith("http")) {
            try {
                const resp = await fetch("/api/extract-pdf", {
                    method: "POST",
                    headers: { "Content-Type": "application/pdf" },
                    body: buf
                });
                if (resp.ok) {
                    const data = await resp.json().catch(() => ({}));
                    if (data.ok && data.text) {
                        return { fileName: file.name, text: data.text, bestImage: null };
                    }
                }
            } catch (e) {
                console.warn("Server /api/extract-pdf unavailable, falling back to browser pdf.js:", e);
            }
        }
        const pdfjsLib = await loadPdfJsInBrowser();
        const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
        const pages = [];
        for (let i = 1; i <= doc.numPages; i++) {
            const page = await doc.getPage(i);
            const content = await page.getTextContent();
            const str = content.items.map(it => it.str).join(" ").replace(/\s+/g, " ").trim();
            if (str) pages.push(str);
        }
        const text = pages.join("\n\n");
        if (!text) {
            throw new Error(`В файле ${file.name} не найден текстовый слой (возможно, это скан — загрузите страницу как PNG/JPG или распознайте PDF).`);
        }
        return { fileName: file.name, text, bestImage: null };
    }

    async function extractLegacyDocText(file) {
        const buf = await file.arrayBuffer();
        if (location.protocol.startsWith("http")) {
            try {
                const resp = await fetch("/api/extract-doc", {
                    method: "POST",
                    headers: { "Content-Type": "application/msword" },
                    body: buf
                });
                if (resp.ok) {
                    const data = await resp.json().catch(() => ({}));
                    if (data.ok && data.text) {
                        return { fileName: file.name, text: data.text, bestImage: null };
                    }
                }
            } catch (e) {
                console.warn("Server /api/extract-doc unavailable, falling back to browser .doc scanner:", e);
            }
        }
        const reRun = /[А-Яа-яЁёA-Za-z0-9][А-Яа-яЁёA-Za-z0-9\s.,:;!?"'«»()\-–—/№%]{12,}/g;
        const chunks = [];
        const u16 = new TextDecoder("utf-16le").decode(buf);
        const m16 = u16.match(reRun) || [];
        m16.forEach(s => {
            const clean = s.replace(/\s+/g, " ").trim();
            if (clean.length >= 12) chunks.push(clean);
        });
        if (chunks.join("").length < 200) {
            const cp = new TextDecoder("windows-1251").decode(buf);
            const mcp = cp.match(reRun) || [];
            mcp.forEach(s => {
                const clean = s.replace(/\s+/g, " ").trim();
                if (clean.length >= 12 && !chunks.includes(clean)) chunks.push(clean);
            });
        }
        const text = chunks.join("\n").trim();
        if (!text) {
            throw new Error(`Не удалось извлечь текст из ${file.name}. Пересохраните файл в .docx.`);
        }
        return { fileName: file.name, text, bestImage: null };
    }

    async function extractPlainTextSmart(file) {
        const buf = await file.arrayBuffer();
        let text = new TextDecoder("utf-8").decode(buf);
        if ((text.match(/\uFFFD/g) || []).length > 3) {
            try {
                text = new TextDecoder("windows-1251").decode(buf);
            } catch (e) {}
        }
        return text;
    }

    function extractRtfText(rawRtf) {
        const cp1251 = new TextDecoder("windows-1251");
        let s = rawRtf
            .replace(/\{\\\*\\[^}]*\}/g, " ")
            .replace(/\\(?:fonttbl|colortbl|stylesheet|info|pict|object)[^}]*\}/g, " ")
            .replace(/\\par\b|\\line\b/g, "\n")
            .replace(/\\tab\b/g, "\t")
            .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => cp1251.decode(new Uint8Array([parseInt(hex, 16)])))
            .replace(/\\u(-?\d+)\??/g, (_, code) => {
                const n = parseInt(code, 10);
                return String.fromCharCode(n < 0 ? n + 65536 : n);
            })
            .replace(/\\[a-zA-Z]+-?\d*\s?/g, "")
            .replace(/[{}]/g, "");
        return s.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    }

    function extractHtmlText(rawHtml) {
        const doc = new DOMParser().parseFromString(rawHtml, "text/html");
        doc.querySelectorAll("script, style").forEach(el => el.remove());
        return (doc.body?.innerText || doc.body?.textContent || "").replace(/\s+\n/g, "\n").trim();
    }

    async function unzipXmlEntries(arrayBuffer, filterFn) {
        const bytes = new Uint8Array(arrayBuffer);
        const view = new DataView(arrayBuffer);
        let eocdOffset = -1;
        for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
            if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
                eocdOffset = i;
                break;
            }
        }
        if (eocdOffset === -1) throw new Error("Некорректный ZIP-архив.");
        const totalEntries = view.getUint16(eocdOffset + 10, true);
        let offset = view.getUint32(eocdOffset + 16, true);
        const decoder = new TextDecoder("utf-8");
        const out = {};

        for (let idx = 0; idx < totalEntries; idx++) {
            if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) break;
            const method = view.getUint16(offset + 10, true);
            const compSize = view.getUint32(offset + 20, true);
            const nameLen = view.getUint16(offset + 28, true);
            const extraLen = view.getUint16(offset + 30, true);
            const commLen = view.getUint16(offset + 32, true);
            const localOff = view.getUint32(offset + 42, true);
            const fileName = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
            offset += 46 + nameLen + extraLen + commLen;

            if (!filterFn(fileName)) continue;
            const lhNameLen = view.getUint16(localOff + 26, true);
            const lhExtraLen = view.getUint16(localOff + 28, true);
            const dataStart = localOff + 30 + lhNameLen + lhExtraLen;
            const rawSlice = bytes.subarray(dataStart, dataStart + compSize);
            let u8;
            if (method === 0) {
                u8 = rawSlice;
            } else if (method === 8 && typeof DecompressionStream !== "undefined") {
                const ds = new DecompressionStream("deflate-raw");
                const stream = new Blob([rawSlice]).stream().pipeThrough(ds);
                u8 = new Uint8Array(await new Response(stream).arrayBuffer());
            } else {
                continue;
            }
            out[fileName] = decoder.decode(u8);
        }
        return out;
    }

    async function extractXlsxOrOdtText(file, ext) {
        const buf = await file.arrayBuffer();
        const parser = new DOMParser();
        if (ext === "odt") {
            const entries = await unzipXmlEntries(buf, n => n === "content.xml");
            const xml = entries["content.xml"] || "";
            const doc = parser.parseFromString(xml, "application/xml");
            const lines = [];
            doc.querySelectorAll("p, h, table-row").forEach(el => {
                const t = (el.textContent || "").replace(/\s+/g, " ").trim();
                if (t) lines.push(t);
            });
            return lines.join("\n");
        }
        const entries = await unzipXmlEntries(buf, n => n === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/i.test(n));
        const shared = [];
        if (entries["xl/sharedStrings.xml"]) {
            const sDoc = parser.parseFromString(entries["xl/sharedStrings.xml"], "application/xml");
            sDoc.querySelectorAll("si").forEach(si => shared.push((si.textContent || "").trim()));
        }
        const rowsOut = [];
        Object.keys(entries).filter(k => k.startsWith("xl/worksheets/")).sort().forEach(k => {
            const doc = parser.parseFromString(entries[k], "application/xml");
            doc.querySelectorAll("row").forEach(row => {
                const cells = [];
                row.querySelectorAll("c").forEach(c => {
                    const tAttr = c.getAttribute("t");
                    const vEl = c.querySelector("v, is");
                    if (!vEl) return;
                    let val = (vEl.textContent || "").trim();
                    if (tAttr === "s" && /^\d+$/.test(val)) {
                        val = shared[parseInt(val, 10)] || val;
                    }
                    if (val) cells.push(val);
                });
                if (cells.length) rowsOut.push(cells.join(" | "));
            });
        });
        return rowsOut.join("\n");
    }

    async function fileToImagePart(file, ext) {
        const buf = await file.arrayBuffer();
        const u8 = new Uint8Array(buf);
        let bin = "";
        for (let i = 0; i < u8.length; i += 0x8000) {
            bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
        }
        const mime = ext === "png" ? "image/png" : (ext === "webp" ? "image/webp" : "image/jpeg");
        return { mimeType: mime, base64: btoa(bin) };
    }

    async function parseFilesWithAI(fileList, settings, onProgress = null) {
        const report = (pct, msg) => {
            if (typeof onProgress === "function") onProgress(pct, msg);
        };
        const filesArr = Array.from(fileList || []);
        const docxFiles = filesArr.filter(f => /\.docx$/i.test(f.name));
        const otherFiles = filesArr.filter(f => !/\.docx$/i.test(f.name));

        const extracted = [];
        const imageParts = [];

        report(12, `Извлечение текста из файлов (${filesArr.length})...`);
        if (docxFiles.length > 0) {
            if (typeof global.extractRawTextFromDocxFiles !== "function") {
                throw new Error("Функция извлечения текста из .docx недоступна.");
            }
            const docxRes = await global.extractRawTextFromDocxFiles(docxFiles);
            extracted.push(...docxRes);
        }

        for (let i = 0; i < otherFiles.length; i++) {
            const f = otherFiles[i];
            report(15 + Math.round(((i + 1) / Math.max(otherFiles.length, 1)) * 15), `Чтение файла ${f.name}...`);
            const ext = (f.name.split(".").pop() || "").toLowerCase();
            if (ext === "pdf") {
                extracted.push(await extractPdfText(f));
            } else if (ext === "doc") {
                extracted.push(await extractLegacyDocText(f));
            } else if (["txt", "md", "csv", "json"].includes(ext)) {
                const text = await extractPlainTextSmart(f);
                extracted.push({ fileName: f.name, text, bestImage: null });
            } else if (ext === "rtf") {
                const raw = await extractPlainTextSmart(f);
                extracted.push({ fileName: f.name, text: extractRtfText(raw), bestImage: null });
            } else if (ext === "html" || ext === "htm") {
                const raw = await extractPlainTextSmart(f);
                extracted.push({ fileName: f.name, text: extractHtmlText(raw), bestImage: null });
            } else if (ext === "xlsx" || ext === "odt") {
                const text = await extractXlsxOrOdtText(f, ext);
                extracted.push({ fileName: f.name, text, bestImage: null });
            } else if (["png", "jpg", "jpeg", "webp"].includes(ext)) {
                const imgPart = await fileToImagePart(f, ext);
                imageParts.push(imgPart);
                extracted.push({
                    fileName: f.name,
                    text: `[Приложено изображение-скан документа: ${f.name}. Распознай текст с изображения.]`,
                    bestImage: { ext: ext === "jpeg" ? "jpg" : ext, base64: imgPart.base64, size: f.size }
                });
            }
        }

        if (extracted.length === 0) {
            throw new Error("Нет подходящих файлов для разбора ИИ.");
        }

        const perFileLimit = extracted.length > 1 ? 30000 : 80000;
        const combinedText = extracted
            .map((item, idx) => `=== ФАЙЛ ${idx + 1}: ${item.fileName} ===\n${item.text.slice(0, perFileLimit)}`)
            .join("\n\n");

        const prompt = buildExtractionPrompt(combinedText);
        report(40, `Анализ документов через ИИ (${settings.model})...`);
        const rawReply = await callProviderChat(settings, prompt, imageParts);
        report(82, "Обработка ответа ИИ и сборка структуры ТЗ...");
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
        const custInn = (custRaw.inn || "").trim();
        const custKpp = (custRaw.kpp || "").trim();
        const custOgrn = (custRaw.ogrn || "").trim();
        const custOgrnip = (custRaw.ogrnip || (custOgrn.length === 15 ? custOgrn : "")).trim();
        const custName = (custRaw.fullName || custRaw.abbreviatedName || "").trim();
        const isCustomerIp = custRaw.entityType === "ip" || /^(?:ИП|Индивидуальный\s+предприниматель)\b/i.test(custName) || (/^\d{12}$/.test(custInn) && !custKpp) || Boolean(custOgrnip);
        const isCustomerPerson = custRaw.entityType === "person";
        const customer = {
            fullName: custRaw.fullName || custRaw.abbreviatedName || "",
            abbreviatedName: custRaw.abbreviatedName || custRaw.fullName || "",
            inn: custInn,
            kpp: custKpp,
            ogrn: custOgrn,
            noprizNumber: "Не требуется",
            regionCode,
            oktmoCode: defOktmoCode,
            oktmoName: defOktmoName,
            note: custRaw.address || ""
        };
        const normalizeAiRep = (raw, functionalRole) => {
            let surname = String(raw?.repSurname || raw?.surname || "").trim();
            let name = String(raw?.repName || raw?.repFirstName || raw?.firstName || raw?.name || "").trim();
            let patronymic = String(raw?.repPatronymic || raw?.patronymic || "").trim();
            const position = String(raw?.repPosition || raw?.position || "Директор").trim();
            if (surname && (!name || /\s/.test(surname))) {
                const mInitFirst = surname.match(/^([А-ЯЁ])\.?\s*([А-ЯЁ])\.?\s+([А-ЯЁ][а-яёА-ЯЁ\-]{1,})$/);
                const mSurFirst = surname.match(/^([А-ЯЁ][а-яёА-ЯЁ\-]{1,})\s+([А-ЯЁ])\.?\s*([А-ЯЁ])?\.?$/);
                const mFull = surname.match(/^([А-ЯЁ][а-яёА-ЯЁ\-]{1,})\s+([А-ЯЁ][а-яё\-]{1,})(?:\s+([А-ЯЁ][а-яё\-]{1,}))?$/);
                if (mInitFirst) {
                    surname = mInitFirst[3];
                    if (!name) name = mInitFirst[1] + ".";
                    if (!patronymic) patronymic = mInitFirst[2] + ".";
                } else if (mSurFirst) {
                    surname = mSurFirst[1];
                    if (!name) name = mSurFirst[2] + ".";
                    if (!patronymic && mSurFirst[3]) patronymic = mSurFirst[3] + ".";
                } else if (mFull) {
                    surname = mFull[1];
                    if (!name) name = mFull[2];
                    if (!patronymic && mFull[3]) patronymic = mFull[3];
                }
            }
            return { functionalRole, surname, name, patronymic, position };
        };
        const customerRep = normalizeAiRep(custRaw, "Утверждено");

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
            ...normalizeAiRep(resRaw, "Согласовано"),
            email: resRaw.email || ""
        };

        const custPostIndex = (custRaw.address || "").match(/\b(\d{6})\b/)?.[1] || "";
        const approverAuthor = (isCustomerIp || isCustomerPerson)
            ? {
                type: "IndividualEntrepreneur",
                individualEntrepreneur: {
                    functionalRole: "Утверждено",
                    noprizNumber: "Не требуется",
                    surname: customerRep.surname,
                    name: customerRep.name,
                    patronymic: customerRep.patronymic,
                    ogrnip: custOgrnip,
                    inn: custInn,
                    regionCode,
                    postIndex: custPostIndex,
                    oktmoCode: defOktmoCode,
                    oktmoName: defOktmoName,
                    note: custRaw.address || "",
                    email: custRaw.email || ""
                }
            }
            : { type: "Organization", organization: customer, representatives: [customerRep] };
        const developerEntry = (isCustomerIp || isCustomerPerson)
            ? {
                type: "Person",
                person: {
                    surname: customerRep.surname,
                    name: customerRep.name,
                    patronymic: customerRep.patronymic,
                    regionCode,
                    postIndex: custPostIndex,
                    oktmoCode: defOktmoCode,
                    oktmoName: defOktmoName,
                    note: custRaw.address || "",
                    email: custRaw.email || ""
                }
            }
            : { type: "Organization", organization: customer };
        const authors = [approverAuthor];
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
            developers: [developerEntry],
            technicalCustomers: [],
            researchers: [{
                organization: researcher,
                contract: { number: contractNumber, date: contractDate }
            }],
            purposes: Array.isArray(aiData.purposes) && aiData.purposes.length ? aiData.purposes : (basicSurveys[0]?.purposes || []),
            tasks: Array.isArray(aiData.tasks) && aiData.tasks.length ? aiData.tasks : (basicSurveys[0]?.tasks || []),
            engineeringSurveyStage: aiData.stage === "6" ? "6" : "4",
            engineeringSurveyTypes: { basic: basicSurveys, special: [] },
            technogenicImpacts: aiData.technogenicImpacts || "уточняются при проведении инженерных изысканий",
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
                additional: aiData.dangerousProcessesAdditional || "уточняются при проведении инженерных изысканий",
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
                modelFormat: reqRaw.modelFormat || "не требуется",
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
        parseFilesWithAI,
        parseDocxWithAI: parseFilesWithAI
    };
})(window);
