/**
 * Pure JavaScript Word (.docx) Flexible Multi-File Importer & Discrepancy Detector.
 * Works 100% client-side (GitHub Pages & offline) using native DecompressionStream('deflate-raw').
 * Handles different TЗ layouts (2-col/3-col tables, top header tables, paragraph sections, SDT blocks,
 * areal and linear objects, 1 to 4 .docx files).
 */
(function (global) {
    "use strict";

    const MONTH_MAP = {
        "января": "01", "февраля": "02", "марта": "03", "апреля": "04",
        "мая": "05", "июня": "06", "июля": "07", "августа": "08",
        "сентября": "09", "октября": "10", "ноября": "11", "декабря": "12"
    };

    const SURVEY_SHORT_LABEL = {
        "1": "ИГДИ (Геодезия)",
        "2": "ИГИ (Геология)",
        "3": "ИГМИ (Гидрометео)",
        "4": "ИЭИ (Экология)",
        "5": "ИГТИ (Геотехника)"
    };

    /**
     * Minimal pure-JS ZIP reader for .docx files using native DecompressionStream.
     */
    async function unzipDocx(arrayBuffer) {
        const bytes = new Uint8Array(arrayBuffer);
        const view = new DataView(arrayBuffer);

        let eocdOffset = -1;
        for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
            if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
                eocdOffset = i;
                break;
            }
        }
        if (eocdOffset === -1) {
            throw new Error("Файл не является корректным архивом .docx (не найден ZIP EOCD).");
        }

        const totalEntries = view.getUint16(eocdOffset + 10, true);
        const cdOffset = view.getUint32(eocdOffset + 16, true);

        const decoder = new TextDecoder("utf-8");
        let offset = cdOffset;
        let documentXml = "";
        const mediaImages = [];

        for (let idx = 0; idx < totalEntries; idx++) {
            if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) {
                break;
            }
            const method = view.getUint16(offset + 10, true);
            const compSize = view.getUint32(offset + 20, true);
            const nameLen = view.getUint16(offset + 28, true);
            const extraLen = view.getUint16(offset + 30, true);
            const commentLen = view.getUint16(offset + 32, true);
            const localHeaderOffset = view.getUint32(offset + 42, true);

            const entryName = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
            offset += 46 + nameLen + extraLen + commentLen;

            const isDocXml = entryName === "word/document.xml";
            const isMediaImg = entryName.startsWith("word/media/") && /\.(png|jpe?g|gif)$/i.test(entryName);
            if (!isDocXml && !isMediaImg) continue;

            if (localHeaderOffset + 30 > bytes.length || view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
                continue;
            }
            const lNameLen = view.getUint16(localHeaderOffset + 26, true);
            const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
            const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
            const compressedSlice = bytes.subarray(dataStart, dataStart + compSize);

            let rawBytes;
            if (method === 0) {
                rawBytes = compressedSlice;
            } else if (method === 8) {
                if (typeof DecompressionStream === "undefined") {
                    throw new Error("Браузер не поддерживает DecompressionStream('deflate-raw').");
                }
                const ds = new DecompressionStream("deflate-raw");
                const decompressed = await new Response(new Blob([compressedSlice]).stream().pipeThrough(ds)).arrayBuffer();
                rawBytes = new Uint8Array(decompressed);
            } else {
                continue;
            }

            if (isDocXml) {
                documentXml = decoder.decode(rawBytes);
            } else if (isMediaImg) {
                let ext = entryName.split(".").pop().toLowerCase();
                if (ext === "jpg") ext = "jpeg";
                mediaImages.push({
                    filename: entryName.split("/").pop(),
                    ext,
                    size: rawBytes.length,
                    base64: uint8ToBase64(rawBytes)
                });
            }
        }

        if (!documentXml) {
            throw new Error("Внутри файла .docx не найден word/document.xml.");
        }

        mediaImages.sort((a, b) => b.size - a.size);
        return { documentXml, bestImage: mediaImages[0] || null };
    }

    function uint8ToBase64(u8) {
        let binary = "";
        const chunk = 0x8000;
        for (let i = 0; i < u8.length; i += chunk) {
            binary += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
        }
        return btoa(binary);
    }

    /**
     * Parses word/document.xml into ordered paragraphs, top header text, and tables.
     * Supports SDT content controls (<w:sdt>) and borderless УТВЕРЖДАЮ/СОГЛАСОВАНО header tables.
     */
    function parseWordXml(xmlText) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(xmlText, "application/xml");
        const body = doc.getElementsByTagNameNS("*", "body")[0] || doc.documentElement;

        function extractParagraphText(pEl) {
            let out = "";
            const walk = (node) => {
                if (node.nodeType !== 1) return;
                const ln = node.localName;
                if (ln === "t" || ln === "delText") {
                    out += node.textContent || "";
                } else if (ln === "tab") {
                    out += " ";
                } else if (ln === "br" || ln === "cr") {
                    out += "\n";
                } else {
                    for (let i = 0; i < node.childNodes.length; i++) {
                        walk(node.childNodes[i]);
                    }
                }
            };
            walk(pEl);
            return out.replace(/\u00A0/g, " ").trim();
        }

        function collectCellParagraphs(tcEl) {
            const pTexts = [];
            const walkCell = (node) => {
                if (node.nodeType !== 1) return;
                if (node.localName === "p") {
                    const t = extractParagraphText(node);
                    if (t) pTexts.push(t);
                    return;
                }
                if (node.localName === "tbl") {
                    // Extract nested table lines flattened
                    for (let r = 0; r < node.children.length; r++) {
                        if (node.children[r].localName === "tr") {
                            const rowParts = [];
                            for (let c = 0; c < node.children[r].children.length; c++) {
                                if (node.children[r].children[c].localName === "tc") {
                                    const sub = collectCellParagraphs(node.children[r].children[c]);
                                    if (sub) rowParts.push(sub);
                                }
                            }
                            if (rowParts.length) pTexts.push(rowParts.join(": "));
                        }
                    }
                    return;
                }
                for (let i = 0; i < node.children.length; i++) {
                    walkCell(node.children[i]);
                }
            };
            walkCell(tcEl);
            return pTexts.join("\n");
        }

        function parseTable(tblEl) {
            const rows = [];
            const walkRows = (node) => {
                for (let i = 0; i < node.children.length; i++) {
                    const ch = node.children[i];
                    if (ch.localName === "tr") {
                        const cells = [];
                        for (let c = 0; c < ch.children.length; c++) {
                            if (ch.children[c].localName === "tc") {
                                cells.push(collectCellParagraphs(ch.children[c]));
                            }
                        }
                        if (cells.some(Boolean)) rows.push(cells);
                    } else if (ch.localName === "sdt" || ch.localName === "sdtContent") {
                        walkRows(ch);
                    }
                }
            };
            walkRows(tblEl);
            return rows;
        }

        const headerParagraphs = [];
        const allParagraphs = [];
        const headerTableColumns = [];
        const tables = [];
        let seenMainTable = false;

        const walkBody = (container) => {
            for (let i = 0; i < container.children.length; i++) {
                const el = container.children[i];
                if (el.localName === "p") {
                    const txt = extractParagraphText(el);
                    if (txt) {
                        allParagraphs.push(txt);
                        if (!seenMainTable) headerParagraphs.push(txt);
                    }
                } else if (el.localName === "tbl") {
                    const rows = parseTable(el);
                    if (!rows.length) continue;

                    const flatText = rows.flat().join("\n");
                    const isApprovalTable = !seenMainTable && rows.length <= 4 && /УТВЕРЖД|СОГЛАСОВ/i.test(flatText);
                    if (isApprovalTable) {
                        // Collect left & right columns separately so customer vs researcher stay distinct
                        const maxCols = Math.max(...rows.map(r => r.length));
                        for (let col = 0; col < maxCols; col++) {
                            const colText = rows.map(r => r[col] || "").filter(Boolean).join("\n");
                            if (colText) {
                                headerTableColumns.push(colText);
                                headerParagraphs.push(colText);
                            }
                        }
                    } else {
                        if (rows.length >= 3) seenMainTable = true;
                        tables.push(rows);
                    }
                } else if (el.localName === "sdt" || el.localName === "sdtContent") {
                    walkBody(el);
                }
            }
        };

        walkBody(body);
        return { headerParagraphs, headerTableColumns, allParagraphs, tables };
    }

    function parseRussianDate(str) {
        if (!str) return "";
        let m = str.match(/(\d{2})\.(\d{2})\.(\d{4})/);
        if (m) return `${m[3]}-${m[2]}-${m[1]}`;
        m = str.match(/[«"]?(\d{1,2})[»"]?\s+([а-яё]+)\s+(\d{4})/i);
        if (m) {
            const mon = MONTH_MAP[m[2].toLowerCase()];
            if (mon) return `${m[3]}-${mon}-${m[1].padStart(2, "0")}`;
        }
        return "";
    }

    function detectRegionCode(text) {
        if (!text) return "";
        const regions = (global.SCHEMA_DICTIONARIES && global.SCHEMA_DICTIONARIES.tRegionCode) || [];
        const lower = text.toLowerCase();
        for (const r of regions) {
            const lbl = (r.label || "").toLowerCase();
            if (!lbl) continue;
            const shortLbl = lbl.replace(/\s*\(.*?\)/g, "").trim();
            if (shortLbl.length >= 4 && lower.includes(shortLbl)) {
                return r.value;
            }
        }
        return "";
    }

    function extractOrgBlock(rawText, fallbackName = "") {
        const res = {
            fullName: "",
            abbreviatedName: "",
            inn: "",
            kpp: "",
            ogrn: "",
            noprizNumber: "",
            postIndex: "",
            regionCode: "",
            note: "",
            email: ""
        };
        const txt = (rawText || "").replace(/\u00A0/g, " ").trim();
        if (!txt) {
            if (fallbackName) res.abbreviatedName = res.fullName = fallbackName;
            return res;
        }

        const orgMatch = txt.match(/((?:ООО|АО|ПАО|ЗАО|ОАО|НАО|ГУП|МУП|ФГУП|ФГБУ|ГКУ|МКУ|ИП|Общество с ограниченной ответственностью|Акционерное общество)\s*[«"][^»"\n]+[»"]?(?:\s*[«"][^»"\n]+[»"])?)/i);
        if (orgMatch) {
            res.abbreviatedName = orgMatch[1].replace(/[«»]/g, '"').replace(/\s+/g, " ").trim();
            res.fullName = res.abbreviatedName;
            if (/^ООО\s+/i.test(res.fullName)) {
                res.fullName = res.fullName.replace(/^ООО\s+/i, "Общество с ограниченной ответственностью ");
            } else if (/^АО\s+/i.test(res.fullName)) {
                res.fullName = res.fullName.replace(/^АО\s+/i, "Акционерное общество ");
            }
        } else {
            const firstLine = txt.split("\n")[0].replace(/^(?:Заказчик|Исполнитель|Подрядчик|Застройщик)\s*[:\-]?\s*/i, "").trim();
            if (firstLine && !/^(?:ИНН|КПП|ОГРН|Юридический|Фактический|Тел|E-?mail)/i.test(firstLine)) {
                res.abbreviatedName = firstLine.replace(/[«»]/g, '"').replace(/\.$/, "");
                res.fullName = res.abbreviatedName;
            }
        }

        const innKppM = txt.match(/ИНН\s*\/\s*КПП[:\s]*(\d{10,12})\s*\/\s*(\d{9})/i);
        if (innKppM) {
            res.inn = innKppM[1];
            res.kpp = innKppM[2];
        }

        const innM = txt.match(/ИНН(?:\s*\/\s*КПП)?[:\s№]*(\d{10,12})/i);
        if (innM && !res.inn) res.inn = innM[1];

        const kppM = txt.match(/КПП[:\s№]*(\d{9})/i);
        if (kppM && !res.kpp) res.kpp = kppM[1];

        const ogrnM = txt.match(/ОГРН(?:ИП)?[:\s№]*(\d{13,15})/i);
        if (ogrnM) res.ogrn = ogrnM[1];

        const noprizM = txt.match(/(?:НОПРИЗ|СРО|реестров\w*\s+номер)[^:\n]*[:\s]*([А-ЯA-Z0-9\-]{6,})/i);
        if (noprizM) res.noprizNumber = noprizM[1].trim();

        const emailM = txt.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
        if (emailM) res.email = emailM[0];

        const addrM = txt.match(/(?:Юридический\s+адрес|Место\s+нахождения|Местонахождение|Адрес)[:\s]*([^\n]+)/i);
        if (addrM) {
            res.note = addrM[1].replace(/,?\s*(?:ИНН|КПП|ОГРН).*$/i, "").trim().replace(/,$/, "");
        } else {
            const idxM = txt.match(/(\d{6},\s*[^\n]+)/);
            if (idxM) res.note = idxM[1].replace(/,?\s*(?:ИНН|КПП|ОГРН).*$/i, "").trim();
        }

        const postM = (res.note || txt).match(/\b(\d{6})\b/);
        if (postM) res.postIndex = postM[1];

        res.regionCode = detectRegionCode(res.note || txt);
        return res;
    }

    const NON_SURNAME_RE = /^(?:Директор|Директора|Генеральный|Заместитель|Руководитель|Главный|Начальник|Инженер|Управляющий|Президент|Председатель|Утверждаю|Согласовано|Согласованно|Общество|Акционерное|Техническое|Задание|Подпись|Печать|Российская|Федерация|Омская|Московская|Область|Город|Заказчик|Исполнитель|Подрядчик|Застройщик|М\.П\.)$/i;

    function normalizeNamePart(word) {
        const w = (word || "").trim();
        if (!w) return "";
        if (/^[А-ЯЁ\-]+$/.test(w) && w.length > 2) {
            return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
        }
        return w;
    }

    function parseFioLine(str) {
        if (!str) return null;
        const clean = str.replace(/\u00A0/g, " ").replace(/[_/\\|]+/g, " ");

        // Pattern 1: И.О. Фамилия (optional second dot, e.g. "И.О. Иванов" or "И.О Иванов")
        const reInitFirst = /(?:^|[^А-ЯЁа-яёA-Za-z])([А-ЯЁ])\.\s*([А-ЯЁ])\.?\s+([А-ЯЁ][а-яёА-ЯЁ\-]{1,})(?=$|[^А-ЯЁа-яё])/g;
        let m;
        while ((m = reInitFirst.exec(clean)) !== null) {
            const sur = normalizeNamePart(m[3]);
            if (!NON_SURNAME_RE.test(sur)) {
                return { surname: sur, name: m[1] + ".", patronymic: m[2] + "." };
            }
        }

        // Pattern 2: Фамилия И.О. (optional second dot)
        const reSurFirst = /(?:^|[^А-ЯЁа-яёA-Za-z])([А-ЯЁ][а-яёА-ЯЁ\-]{1,})\s+([А-ЯЁ])\.\s*([А-ЯЁ])\.?(?=$|[^А-ЯЁа-яё])/g;
        while ((m = reSurFirst.exec(clean)) !== null) {
            const sur = normalizeNamePart(m[1]);
            if (!NON_SURNAME_RE.test(sur)) {
                return { surname: sur, name: m[2] + ".", patronymic: m[3] + "." };
            }
        }

        // Pattern 3: Имя Отчество Фамилия (e.g. "Иван Иванович Иванов")
        const reNamePatSur = /(?:^|[^А-ЯЁа-яёA-Za-z])([А-ЯЁ][а-яё]{2,})\s+([А-ЯЁ][а-яё]{3,}(?:вич|вна|ич|на))\s+([А-ЯЁ][а-яёА-ЯЁ\-]{2,})(?=$|[^А-ЯЁа-яё])/g;
        while ((m = reNamePatSur.exec(clean)) !== null) {
            const sur = normalizeNamePart(m[3]);
            if (!NON_SURNAME_RE.test(sur) && !NON_SURNAME_RE.test(m[1])) {
                return { surname: sur, name: normalizeNamePart(m[1]), patronymic: normalizeNamePart(m[2]) };
            }
        }

        // Pattern 4: Full FIO: Фамилия Имя Отчество
        const reFull = /(?:^|[^А-ЯЁа-яёA-Za-z])([А-ЯЁ][а-яёА-ЯЁ\-]{2,})\s+([А-ЯЁ][а-яё]{2,})\s+([А-ЯЁ][а-яё]{3,})(?=$|[^А-ЯЁа-яё])/g;
        while ((m = reFull.exec(clean)) !== null) {
            const sur = normalizeNamePart(m[1]);
            if (!NON_SURNAME_RE.test(sur)) {
                return { surname: sur, name: normalizeNamePart(m[2]), patronymic: normalizeNamePart(m[3]) };
            }
        }

        // Pattern 5: Single initial (И. Фамилия or Фамилия И.)
        const reOneInitFirst = /(?:^|[^А-ЯЁа-яёA-Za-z])([А-ЯЁ])\.\s*([А-ЯЁ][а-яёА-ЯЁ\-]{2,})(?=$|[^А-ЯЁа-яё])/g;
        while ((m = reOneInitFirst.exec(clean)) !== null) {
            const sur = normalizeNamePart(m[2]);
            if (!NON_SURNAME_RE.test(sur)) {
                return { surname: sur, name: m[1] + ".", patronymic: "" };
            }
        }
        const reOneInitLast = /(?:^|[^А-ЯЁа-яёA-Za-z])([А-ЯЁ][а-яёА-ЯЁ\-]{2,})\s+([А-ЯЁ])\.(?=$|[^А-ЯЁа-яё])/g;
        while ((m = reOneInitLast.exec(clean)) !== null) {
            const sur = normalizeNamePart(m[1]);
            if (!NON_SURNAME_RE.test(sur)) {
                return { surname: sur, name: m[2] + ".", patronymic: "" };
            }
        }
        return null;
    }

    function extractPositionLine(str) {
        if (!str) return "Директор";
        const m = str.match(/(Генеральный\s+директор|И\.?\s*о\.?\s+(?:генерального\s+)?директора|Заместитель\s+(?:генерального\s+)?директора|Главный\s+инженер(?:\s+проекта)?|Начальник\s+[^\n,]{3,35}|Руководитель\s+[^\n,]{3,35}|Управляющий|Президент|Директор)/i);
        if (m) {
            const p = m[1].replace(/\s+/g, " ").trim();
            return p.charAt(0).toUpperCase() + p.slice(1);
        }
        return "Директор";
    }

    /**
     * Detects primary (and optionally secondary) survey types from filename, title, and content.
     */
    function detectSurveyTypes(headerText, fileName, tables) {
        const titleBlock = (headerText.match(/ТЕХНИЧЕСКОЕ ЗАДАНИЕ[\s\S]{0,400}/i) || [headerText])[0];
        const detectFromStr = (str) => {
            const found = [];
            if (/инженерно-геодезическ|топографо-геодезическ|топографическ\w*\s+съ[её]мк|игди/i.test(str)) found.push("1");
            if (/инженерно-геологическ|(?:^|[^а-яё])иги(?=$|[^а-яё])/i.test(str)) found.push("2");
            if (/инженерно-гидрометеорологическ|(?:^|[^а-яё])игми(?=$|[^а-яё])|гидрометеорологическ/i.test(str)) found.push("3");
            if (/инженерно-экологическ|(?:^|[^а-яё])иэи(?=$|[^а-яё])/i.test(str)) found.push("4");
            if (/инженерно-геотехническ|(?:^|[^а-яё])игти(?=$|[^а-яё])/i.test(str)) found.push("5");
            return found;
        };

        const fromTitle = detectFromStr(titleBlock);
        if (fromTitle.length >= 1) return fromTitle;

        const fromFile = detectFromStr(fileName);
        if (fromFile.length >= 1) return fromFile;

        const fromKeys = detectFromStr(tables.flat().map(r => r[1] || r[0] || "").join("\n"));
        if (fromKeys.length >= 1) return fromKeys;

        return ["1"];
    }

    function detectLinearObjectInfo(text) {
        const lower = text.toLowerCase();
        const isExplicitLinear = /линейн\w+\s+объект|линейн\w+\s+сооружен|протяженност\w+\s+трасс|ширина\s+полосы\s+съ[её]мк/i.test(lower);
        const hasBuildingParams = /этажност|количество\s+этажей|размеры\s+(?:здания|в\s+плане)|фундамент/i.test(lower);
        const linearKeywords = /автомобильн\w+\s+дорог|газопровод|нефтепровод|трубопровод|теплотрасс|линия\s+электропередач|(?:^|[^а-яё])лэп(?=$|[^а-яё])|линия\s+связи|волс|железнодорожн|мостов\w+\s+переход/i.test(lower);

        const isLinear = isExplicitLinear || (linearKeywords && !hasBuildingParams);
        let subType = "AutomobileRoad";
        if (/трубопровод|газопровод|нефтепровод|водопровод|канализац|теплосет|теплотрасс/i.test(lower)) subType = "Pipeline";
        else if (/электропередач|(?:^|[^а-яё])лэп(?=$|[^а-яё])|вл\s+\d|кл\s+\d/i.test(lower)) subType = "LinePower";
        else if (/связ|волс|кабель\s+связи/i.test(lower)) subType = "LineCommunication";
        else if (/железнодорож|ж\/д\s+путь/i.test(lower)) subType = "LineRailway";
        else if (/мост|путепровод|эстакад/i.test(lower)) subType = "Bridge";

        let lengthKm = "";
        const lenKmM = lower.match(/протяженност\w*[^0-9]{0,20}(\d+(?:[.,]\d+)?)\s*км/);
        const lenMM = lower.match(/протяженност\w*[^0-9]{0,20}(\d+(?:[.,]\d+)?)\s*м(?=$|[^а-яё])/);
        if (lenKmM) lengthKm = parseFloat(lenKmM[1].replace(",", "."));
        else if (lenMM) lengthKm = parseFloat((parseFloat(lenMM[1].replace(",", ".")) / 1000).toFixed(3));

        let shootingWidth = "";
        const swM = lower.match(/ширина\s+полосы[^0-9]{0,20}(\d+(?:[.,]\d+)?)\s*м/);
        if (swM) shootingWidth = parseFloat(swM[1].replace(",", "."));

        return { isLinear, subType, lengthKm, shootingWidth };
    }

    /**
     * Converts paragraph-only sections (for TЗ without tables) into pseudo [key, val] rows.
     */
    function extractParagraphKeyValues(paragraphs) {
        const rows = [];
        let currentKey = "";
        let currentVals = [];
        const flush = () => {
            if (currentKey && currentVals.length) {
                rows.push([currentKey, currentVals.join("\n")]);
            }
            currentKey = "";
            currentVals = [];
        };

        const headingRe = /^(?:\d+(?:\.\d+)?\.?\s+)?(Наименование объекта|Местоположение|Адрес|Основание|Вид строительства|Вид градостроительной|Заказчик|Исполнитель|Сведения о заказчике|Сведения об исполнителе|Цели|Задачи|Этапы|Сведения об объекте|Характеристика объекта|Идентификационные сведения|Требования к отчет|Перечень нормативных|Контроль качества|Сроки выполнения|Прогноз)/i;

        paragraphs.forEach(p => {
            // Pattern "Key: Value" in one line
            const inlineM = p.match(/^([^:\n]{4,70}):\s+(.+)$/);
            if (inlineM && headingRe.test(inlineM[1])) {
                flush();
                rows.push([inlineM[1].trim(), inlineM[2].trim()]);
                return;
            }
            if (headingRe.test(p) && p.length < 160) {
                flush();
                currentKey = p.replace(/^\d+(?:\.\d+)?\.?\s*/, "").trim();
            } else if (currentKey) {
                currentVals.push(p);
            }
        });
        flush();
        return rows;
    }

    /**
     * Extracts structured TЗ fields from a single parsed .docx file.
     */
    function extractSingleDocxTz(parsedDoc, fileName, bestImage) {
        const headerText = parsedDoc.headerParagraphs.join("\n");
        const allText = headerText + "\n" + parsedDoc.allParagraphs.join("\n") + "\n" + parsedDoc.tables.flat(2).join("\n");
        const detectedTypes = detectSurveyTypes(headerText, fileName, parsedDoc.tables);
        const primaryType = detectedTypes[0];

        const item = {
            fileName,
            surveyType: primaryType,
            detectedTypes,
            surveyLabel: SURVEY_SHORT_LABEL[primaryType] || fileName,
            bestImage,
            objectTypeGuess: "areal",
            linearSubType: "AutomobileRoad",
            linearLength: "",
            shootingWidth: "",
            objectName: "",
            addressNote: "",
            regionCode: "",
            cadastralSite: "",
            cadastralDistrict: "",
            contractNumber: "",
            contractDate: "",
            constructionType: "",
            customer: null,
            customerRep: null,
            researcher: null,
            researcherRep: null,
            stage: "",
            responsibilityLevel: "",
            fireDangerRaw: "",
            fireDangerCategory: "",
            peoplePermanentStay: "",
            dangerousIndustrialObject: "",
            functionsFeatures: "",
            width: "",
            length: "",
            height: "",
            numberFloors: "",
            foundationType: "",
            foundationSize: "",
            foundationDepth: "",
            soilLoad: "",
            designFeatures: "",
            shootingScale: "",
            sectionRelief: "",
            coordSysName: "",
            heightSysName: "",
            purposes: [],
            tasks: [],
            surveyAdditional: "",
            forecast: "",
            insideControlQuality: "",
            suggestions: "",
            compositionOrderTransfer: "",
            usedNorms: [],
            timePeriod: "",
            dangerousProcesses: [],
            dangerousProcessesAdditional: "",
            specificSoils: [],
            permafrost: "нет",
            permafrostAdditional: ""
        };

        // Detect linear vs areal from whole document text
        const linInfo = detectLinearObjectInfo(allText);
        if (linInfo.isLinear) {
            item.objectTypeGuess = "linear";
            item.linearSubType = linInfo.subType;
            if (linInfo.lengthKm) item.linearLength = linInfo.lengthKm;
            if (linInfo.shootingWidth) item.shootingWidth = linInfo.shootingWidth;
        }

        // Header object name fallback
        const hdrObjM = headerText.match(/по объекту:\s*[«"]?([^»"\n]+)[»"]?/i);
        if (hdrObjM) item.objectName = hdrObjM[1].trim();

        // Parse header signatories from headerTableColumns (if 2-col table) or headerParagraphs
        if (parsedDoc.headerTableColumns.length >= 2) {
            const col0 = parsedDoc.headerTableColumns[0];
            const col1 = parsedDoc.headerTableColumns[1];
            const appCol = /УТВЕРЖД/i.test(col0) ? col0 : (/УТВЕРЖД/i.test(col1) ? col1 : col0);
            const agrCol = appCol === col0 ? col1 : col0;
            const cOrg = extractOrgBlock(appCol);
            if (cOrg.fullName) item.customer = cOrg;
            const rOrg = extractOrgBlock(agrCol);
            if (rOrg.fullName) item.researcher = rOrg;
            const cFio = parseFioLine(appCol);
            if (cFio) item.customerRep = { ...cFio, position: extractPositionLine(appCol), functionalRole: "Утверждено" };
            const rFio = parseFioLine(agrCol);
            if (rFio) item.researcherRep = { ...rFio, position: extractPositionLine(agrCol), functionalRole: "Согласовано" };
        } else {
            const tzIdx = parsedDoc.headerParagraphs.findIndex(p => /ТЕХНИЧЕСКОЕ ЗАДАНИЕ/i.test(p));
            const endHdr = tzIdx !== -1 ? tzIdx : parsedDoc.headerParagraphs.length;
            const hdrSlice = parsedDoc.headerParagraphs.slice(0, endHdr).join("\n");
            const orgsInHdr = hdrSlice.match(/(?:ООО|АО|ПАО|ЗАО|ОАО|ГУП|МУП|ФГБУ|ГКУ)\s*[«"][^»"\n]+[»"]?(?:\s*[«"][^»"\n]+[»"])?/gi) || [];
            if (orgsInHdr[0]) item.customer = extractOrgBlock(orgsInHdr[0]);
            if (orgsInHdr[1]) item.researcher = extractOrgBlock(orgsInHdr[1]);

            const fiosInHdr = [];
            parsedDoc.headerParagraphs.slice(0, endHdr).forEach(p => {
                const fio = parseFioLine(p);
                if (fio) fiosInHdr.push(fio);
            });
            if (fiosInHdr[0]) item.customerRep = { ...fiosInHdr[0], position: "Директор", functionalRole: "Утверждено" };
            if (fiosInHdr[1]) item.researcherRep = { ...fiosInHdr[1], position: "Директор", functionalRole: "Согласовано" };
        }

        // Combine table rows + paragraph-based key-values (fallback if document has no main table or mixed layout)
        const allKeyValRows = [];
        parsedDoc.tables.forEach(rows => {
            rows.forEach(cells => {
                if (cells.length < 2) return;
                const firstCell = cells[0].trim();
                const hasIndexCol = cells.length >= 3 && (firstCell === "" || /^\d+(?:\.\d+)?\.?$/.test(firstCell));
                const key = (hasIndexCol ? cells[1] : cells[0]).replace(/\s+/g, " ").trim();
                const val = (hasIndexCol ? cells.slice(2).join("\n") : cells.slice(1).join("\n")).trim();
                if (key && val) allKeyValRows.push([key, val]);
            });
        });

        if (allKeyValRows.length < 4) {
            const paraRows = extractParagraphKeyValues(parsedDoc.allParagraphs);
            allKeyValRows.push(...paraRows);
        }

        // Process extracted rows flexibly
        allKeyValRows.forEach(([key, val]) => {
            const kLower = key.toLowerCase();
            if (/^перечень основных данных|^содержание основных данных|^основные данные$/i.test(val)) return;

            if (/наименование объекта|название объекта|объект капитального/i.test(kLower) && !/вид и наименование/i.test(kLower)) {
                item.objectName = val.replace(/^[«"]|[»"]$/g, "").trim();
            } else if (/местоположение|адрес\s+объекта|район\s+(?:работ|проведения|проектирования)/i.test(kLower) && !/идентификационные\s+признаки|384-фз/i.test(val)) {
                item.addressNote = val.replace(/\s+/g, " ").trim();
                const reg = detectRegionCode(val);
                if (reg) item.regionCode = reg;
                const cadM = val.match(/(\d{2}:\d{2}:\d{6,7}):(\d+)/);
                if (cadM) {
                    item.cadastralDistrict = cadM[1];
                    item.cadastralSite = `${cadM[1]}:${cadM[2]}`;
                }
            } else if (/основание\s+для|договор|контракт/i.test(kLower)) {
                const numM = val.match(/№\s*([^\s,;]+(?:\s*[^\s,;]+)?)(?=\s+от|\s*$|\s*,)/i);
                if (numM) item.contractNumber = numM[1].trim();
                const dt = parseRussianDate(val);
                if (dt) item.contractDate = dt;
            } else if (/вид\s+строительства|вид\s+градостроительной|характер\s+строительства/i.test(kLower)) {
                if (/реконструкц/i.test(val)) item.constructionType = "реконструкция";
                else if (/капитал/i.test(val)) item.constructionType = "капитальный ремонт";
                else if (/снос/i.test(val)) item.constructionType = "снос объектов капитального строительства";
                else item.constructionType = "строительство";
            } else if (/сведения\s+о\s+заказчике|^заказчик|^застройщик|технический\s+заказчик/i.test(kLower)) {
                const parsedCust = extractOrgBlock(val);
                item.customer = { ...(item.customer || {}), ...Object.fromEntries(Object.entries(parsedCust).filter(([, v]) => v)) };
            } else if (/сведения\s+о[б]?\s+исполнителе|^исполнитель|^подрядчик/i.test(kLower)) {
                const parsedRes = extractOrgBlock(val);
                item.researcher = { ...(item.researcher || {}), ...Object.fromEntries(Object.entries(parsedRes).filter(([, v]) => v)) };
            } else if (/срок[аи]|продолжительност|период\s+выполнения/i.test(kLower)) {
                item.timePeriod = val;
            } else if (/^этап|стади[яи]\s+(?:проектирования|изысканий)/i.test(kLower)) {
                if (/2\s*этап|двух\s*этап|два\s*этап/i.test(val)) item.stage = "6";
                else if (/1\s*этап|один\s*этап/i.test(val)) item.stage = "4";
            } else if (/идентификационные\s+сведения\s+об\s+объекте|вид\s+и\s+наименование\s+планируемого|характеристика\s+объекта|384-фз/i.test(kLower)) {
                const naznM = val.match(/назначение:\s*([^\n]+)/i);
                if (naznM) item.functionsFeatures = naznM[1].replace(/\.$/, "").trim();

                const fireM = val.match(/пожарная[^:\n]*:\s*([^\n]+)/i);
                if (fireM) {
                    item.fireDangerRaw = fireM[1].replace(/\.$/, "").trim();
                    if (/не\s*взрывопожароопас|определяется при проектировании/i.test(item.fireDangerRaw)) {
                        item.fireDangerCategory = "Категория не устанавливается";
                    } else if (/пожароопас/i.test(item.fireDangerRaw)) {
                        item.fireDangerCategory = "В";
                    }
                }

                const pplM = val.match(/постоянным\s+пребыванием\s+людей:\s*([^\n]+)/i);
                if (pplM) item.peoplePermanentStay = /нет|отсутств/i.test(pplM[1]) ? "нет" : "да";

                const opoM = val.match(/опасным\s+производственным\s+объект\w*:\s*([^\n]+)/i);
                if (opoM) {
                    item.dangerousIndustrialObject = /не\s+относ/i.test(opoM[1])
                        ? "Не относится к опасным производственным объектам"
                        : opoM[1].trim();
                }

                const respM = val.match(/уровень\s+ответственности[^:\n]*:\s*([^\n]+)/i);
                if (respM) {
                    if (/повышен/i.test(respM[1])) item.responsibilityLevel = "повышенный";
                    else if (/понижен/i.test(respM[1])) item.responsibilityLevel = "пониженный";
                    else item.responsibilityLevel = "нормальный";
                }

                const cadM = val.match(/(\d{2}:\d{2}:\d{6,7}):(\d+)/);
                if (cadM && !item.cadastralSite) {
                    item.cadastralDistrict = cadM[1];
                    item.cadastralSite = `${cadM[1]}:${cadM[2]}`;
                }
                if (/климатическ|снегов|ветров|гололед|промерзан/i.test(val)) {
                    item.dangerousProcessesAdditional = val;
                }
            } else if (/сведения\s+о\s+проектируемом|технико-экономические|тэп|геометрические\s+параметры|конструктивн/i.test(kLower)) {
                const dimM = val.match(/(\d+(?:[.,]\d+)?)\s*[xх×]\s*(\d+(?:[.,]\d+)?)/i);
                if (dimM) {
                    item.width = parseFloat(dimM[1].replace(",", "."));
                    item.length = parseFloat(dimM[2].replace(",", "."));
                }
                const flM = val.match(/(\d+)\s*(?:этаж|эт\.)/i);
                if (flM) item.numberFloors = parseInt(flM[1], 10);
                const hM = val.match(/высота[^0-9]{0,15}(\d+(?:[.,]\d+)?)\s*м/i);
                if (hM) item.height = parseFloat(hM[1].replace(",", "."));

                if (/свай/i.test(val)) item.foundationType = "Свайный";
                else if (/плит/i.test(val)) item.foundationType = "Плитный";
                else if (/ленточ/i.test(val)) item.foundationType = "Ленточный";
                else if (/столб/i.test(val)) item.foundationType = "Столбчатый";

                const pileLenM = val.match(/длина\s+свай[^0-9\n]{0,20}(\d+(?:[.,]\d+)?)/i);
                if (pileLenM) item.foundationSize = parseFloat(pileLenM[1].replace(",", "."));
                const depthM = val.match(/глубина\s+заложения[^\d\n]{0,40}(\d+(?:[.,]\d+)?)\s*м/i)
                    || val.match(/глубина[^\d\n.;]{0,20}(\d+(?:[.,]\d+)?)\s*м/i);
                if (depthM) item.foundationDepth = parseFloat(depthM[1].replace(",", "."));
                const loadM = val.match(/(\d+(?:[.,]\d+)?)\s*(тн|т(?=$|[^а-яё])|тс|кн|кпа)/i);
                if (loadM) {
                    let num = parseFloat(loadM[1].replace(",", "."));
                    if (/^(тн|т|тс)$/i.test(loadM[2])) {
                        num = Math.round(num * 9.80665);
                    }
                    item.soilLoad = num;
                }

                item.designFeatures = (item.designFeatures ? item.designFeatures + "\n" : "") + val;
            } else if (/^цели/i.test(kLower)) {
                const lines = joinBrokenLines(val.split("\n"));
                let mode = "purposes";
                lines.forEach(line => {
                    if (/^задач(?:а|и|ей)(?=$|[^а-яё])(?:\s+(?:[а-яё\-]+\s+){0,4}изысканий)?\s*(?:является\s*[,:-]?|[:\-])/i.test(line)) {
                        mode = "tasks";
                        const cleaned = line
                            .replace(/^задач(?:а|и|ей)(?=$|[^а-яё])(?:\s+(?:[а-яё\-]+\s+){0,4}изысканий)?\s*(?:является\s*[,:-]?|[:\-])\s*/i, "")
                            .trim();
                        if (cleaned) item.tasks.push(cleaned);
                    } else if (/^цел[ьи]\s*(?:изысканий)?\s*[:\-]/i.test(line)) {
                        mode = "purposes";
                        const cleaned = line.replace(/^цел[ьи]\s*(?:изысканий)?\s*[:\-]\s*/i, "").trim();
                        if (cleaned) item.purposes.push(cleaned);
                    } else if (mode === "tasks") {
                        item.tasks.push(line);
                    } else {
                        item.purposes.push(line);
                    }
                });
            } else if (/^задачи/i.test(kLower)) {
                const lines = joinBrokenLines(val.split("\n"));
                item.tasks.push(...lines);
            } else if (/^(?:инженерно-(?:геодезическ|геологическ|гидрометеорологическ|экологическ|геотехническ)|состав\s+работ|виды\s+(?:и\s+объемы\s+)?работ)/i.test(kLower) && !/документ|требован|отчет/i.test(kLower)) {
                const scaleM = val.match(/1\s*:\s*(500|1000|2000|5000|10000|200|100|50)/);
                if (scaleM) item.shootingScale = `1:${scaleM[1]}`;
                const relM = val.match(/сечением\s+рельефа\s*(\d+(?:[.,]\d+)?)/i);
                if (relM) item.sectionRelief = relM[1].replace(".", ",");
                const csM = val.match(/(МСК-\d+|ГСК-2011)/i);
                if (csM) item.coordSysName = csM[1].toUpperCase();
                if (/балтийская/i.test(val)) item.heightSysName = "Балтийская 1977";

                const rawLines = val.split("\n").map(s => s.replace(/^[\d.]+\s+/, "").trim()).filter(s => s && !/^состав\s+работ:?$/i.test(s));
                const lines = joinBrokenLines(rawLines).filter(s => s.length > 10);
                if (lines.length) item.tasks.push(...lines);
                item.surveyAdditional = (item.surveyAdditional ? item.surveyAdditional + "\n" : "") + val;
            } else if (/перечень\s+нормативных|нормативн\w+\s+документ|нтд/i.test(kLower)) {
                const lines = val.split(/\n|;/)
                    .map(s => s.replace(/^[•\-–*\s]+/, "").trim())
                    .filter(s => s.length > 3 && /(?:СП|ГОСТ|СанПиН|СНиП|РД|ВСН|ТСН|Федеральный\s+закон|Постановление|Приказ|Инструкция|ПУЭ|МДС|НПБ|ГК\s+РФ|№\s*\d)/i.test(s));
                item.usedNorms.push(...lines);
            } else if (/контрол[яь]\s+качества/i.test(kLower)) {
                item.insideControlQuality = val;
            } else if (/прогноз|оценке\s+опасности|опасных\s+процесс/i.test(kLower)) {
                item.forecast = val;
            } else if (/предложений\s+и\s+рекомендаций|инженерной\s+защит/i.test(kLower)) {
                item.suggestions = val;
            } else if (/требования\s+к\s+отч[её]т|требования\s+к\s+материалам|составу,\s*срокам|форм\w+\s+предоставления/i.test(kLower)) {
                item.compositionOrderTransfer = val;
                if (/срокам/i.test(kLower) && /договор|график/i.test(val)) {
                    item.timePeriod = val.trim();
                }
            } else if (/особые\s+требования|дополнительные\s+требования/i.test(kLower)) {
                const trimmedVal = val.trim();
                if (trimmedVal && !/^(?:нет|отсутств\w*|не\s+требуются|не\s+предъявляются)\.?$/i.test(trimmedVal)) {
                    item.surveyAdditional = (item.surveyAdditional ? item.surveyAdditional + "\n" : "") + trimmedVal;
                }
            } else if (/прочие\s+требования/i.test(kLower)) {
                if (/сроки/i.test(val) && !item.timePeriod) {
                    const timeLines = val.split(/\n|(?=\d+\.\d+\s)/).filter(l => /сроки/i.test(l));
                    const picked = (timeLines[0] || val).replace(/^\d+(?:\.\d+)*\.?\s+/, "").trim();
                    if (picked) item.timePeriod = picked;
                }
            }
        });

        // Also scan full text for dangerous processes, specific soils, permafrost, norms
        const processMatchers = [
            ["затопление", /затоплени/i],
            ["подтопление", /подтоплени/i],
            ["карст", /карст(?!олог)/i],
            ["оползни", /оползн/i],
            ["пучение", /пучени|сезонн\w+\s+промерз/i],
            ["обвалы", /обвал/i],
            ["сели", /(?:^|[^а-яё])сел(?:и|ей|ями)(?=$|[^а-яё])/i],
            ["переработка берегов", /переработк\w+\s+берег/i],
            ["термокарст", /термокарст/i]
        ];
        processMatchers.forEach(([val, re]) => {
            if (re.test(allText) && !item.dangerousProcesses.includes(val)) {
                item.dangerousProcesses.push(val);
            }
        });
        if (/многолетнемерзл\w+[^\n]{0,30}(?:да|присутств|распростран|встреч)/i.test(allText)) {
            item.permafrost = "да";
        }
        const soilMatchers = [
            ["просадочные", /просадочн/i],
            ["набухающие", /набухающ/i],
            ["засоленные", /засоленн/i],
            ["органические", /заторфован|торф|(?:^|[^а-яё])ил(?:а|у|ы|ом|е|ов)?(?=$|[^а-яё])|органическ\w+\s+грунт/i],
            ["техногенные", /насыпн\w+\s+грунт|техногенн\w+\s+грунт/i]
        ];
        soilMatchers.forEach(([val, re]) => {
            if (re.test(allText) && !item.specificSoils.includes(val)) {
                item.specificSoils.push(val);
            }
        });

        // Fallback: collect norm codes mentioned in text if no dedicated norms table row existed
        if (item.usedNorms.length === 0) {
            const normMatches = allText.match(/(?:СП|ГОСТ(?:\s+Р)?|СанПиН|СНиП)\s+[\d.\-]+/g) || [];
            item.usedNorms = [...new Set(normMatches)];
        } else {
            item.usedNorms = [...new Set(item.usedNorms)];
        }

        return item;
    }

    function joinBrokenLines(lines) {
        const res = [];
        for (const raw of lines) {
            const line = raw.trim();
            if (!line) continue;
            if (res.length > 0) {
                const prev = res[res.length - 1];
                const prevEnded = /[.;!?]$/.test(prev);
                const startsNew = /^(?:\d+(?:\.\d+)*[.)]\s|[-•–*]\s|(?:задач(?:а|и|ей)|цел(?:ь|и|ью))(?=$|[^а-яё]))/i.test(line);
                if (!prevEnded && !startsNew) {
                    res[res.length - 1] = prev + " " + line;
                    continue;
                }
            }
            res.push(line);
        }
        return res;
    }

    function normalizeForCompare(str) {
        return String(str || "")
            .toLowerCase()
            .replace(/[«»"'.,:;()\-–—]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    /**
     * Merges 1..4 extracted TЗ objects and collects any field discrepancies across files.
     */
    function mergeDocxTzs(items) {
        const discrepancies = [];

        function checkField(fieldKey, fieldLabel, extractor, { allowMerge = false } = {}) {
            const variantsMap = new Map();
            items.forEach(it => {
                const val = extractor(it);
                if (!val) return;
                const norm = normalizeForCompare(val);
                if (!norm) return;
                if (!variantsMap.has(norm)) {
                    variantsMap.set(norm, { value: val, sources: [it.surveyLabel] });
                } else {
                    const existing = variantsMap.get(norm);
                    if (val.length > existing.value.length) existing.value = val;
                    if (!existing.sources.includes(it.surveyLabel)) existing.sources.push(it.surveyLabel);
                }
            });

            const variants = Array.from(variantsMap.values());
            if (variants.length === 0) return "";
            if (variants.length === 1) return variants[0].value;

            const options = variants.map(v => ({
                value: v.value,
                label: v.value,
                sources: v.sources
            }));

            if (allowMerge) {
                const combined = variants.map(v => `[${v.sources.join(", ")}]: ${v.value}`).join("\n");
                options.push({
                    value: combined,
                    label: "Объединить все варианты (включить сведения из всех файлов)",
                    sources: ["Все файлы"],
                    isMerged: true
                });
            }

            let defaultIdx = 0;
            if (allowMerge) {
                defaultIdx = options.length - 1;
            } else {
                let bestLen = -1;
                variants.forEach((v, i) => {
                    if (v.value.length > bestLen) {
                        bestLen = v.value.length;
                        defaultIdx = i;
                    }
                });
            }

            discrepancies.push({
                fieldKey,
                fieldLabel,
                options,
                selectedIndex: defaultIdx
            });

            return options[defaultIdx].value;
        }

        const objectTypeLabel = checkField("objectType", "Тип объекта капитального строительства", it => it.objectTypeGuess === "linear" ? "Линейный объект" : "Площадной объект");
        const isLinear = objectTypeLabel === "Линейный объект";

        const objectName = checkField("objectName", "Наименование объекта", it => it.objectName);
        const addressNote = checkField("addressNote", "Местоположение (адрес) объекта", it => it.addressNote);
        const cadastralSite = checkField("cadastralSite", "Кадастровый номер участка", it => it.cadastralSite);
        const contractNumber = checkField("contractNumber", "Номер договора (основания)", it => it.contractNumber);
        const contractDate = checkField("contractDate", "Дата договора (основания)", it => it.contractDate);
        const constructionType = checkField("constructionType", "Вид градостроительной деятельности", it => it.constructionType);
        const customerName = checkField("customerName", "Заказчик (утверждающая организация)", it => it.customer?.abbreviatedName || it.customer?.fullName || "");
        const researcherName = checkField("researcherName", "Исполнитель (изыскательская организация)", it => it.researcher?.abbreviatedName || it.researcher?.fullName || "");
        const stage = checkField("stage", "Этапы выполнения изысканий", it => it.stage ? (it.stage === "6" ? "В 2 этапа (1+2)" : "1 этап") : "");
        const timePeriod = checkField("timePeriod", "Сроки выполнения работ", it => it.timePeriod);
        const responsibilityLevel = checkField("responsibilityLevel", "Уровень ответственности сооружения", it => it.responsibilityLevel);
        const fireDangerRaw = checkField("fireDangerRaw", "Пожарная и взрывопожарная опасность", it => it.fireDangerRaw);
        const peoplePermanentStay = checkField("peoplePermanentStay", "Постоянное пребывание людей", it => it.peoplePermanentStay);
        const dangerousIndustrialObject = checkField("dangerousIndustrialObject", "Принадлежность к ОПО", it => it.dangerousIndustrialObject);
        const compositionOrderTransfer = checkField("compositionOrderTransfer", "Требования к отчетной документации и порядку передачи", it => it.compositionOrderTransfer, { allowMerge: true });

        const pickFirst = (fn) => items.map(fn).find(Boolean) || "";
        const regionCode = pickFirst(it => it.regionCode) || pickFirst(it => it.customer?.regionCode) || "77";
        const defOktmoCode = regionCode === "55" ? "52701000001" : "45382000";
        const defOktmoName = regionCode === "55" ? "г Омск" : "муниципальный округ Тверской";

        const customer = {
            fullName: pickFirst(it => it.customer?.fullName) || customerName || 'Общество с ограниченной ответственностью "Заказчик"',
            abbreviatedName: customerName || pickFirst(it => it.customer?.abbreviatedName) || "",
            inn: pickFirst(it => it.customer?.inn) || "",
            kpp: pickFirst(it => it.customer?.kpp) || "",
            ogrn: pickFirst(it => it.customer?.ogrn) || "",
            noprizNumber: "Не требуется",
            regionCode: pickFirst(it => it.customer?.regionCode) || regionCode,
            postIndex: pickFirst(it => it.customer?.postIndex) || "",
            oktmoCode: defOktmoCode,
            oktmoName: defOktmoName,
            note: pickFirst(it => it.customer?.note) || ""
        };
        const customerRep = items.map(it => it.customerRep).find(Boolean) || {
            functionalRole: "Утверждено",
            surname: "",
            name: "",
            patronymic: "",
            position: "Директор"
        };

        const researcher = {
            fullName: pickFirst(it => it.researcher?.fullName) || researcherName || 'Общество с ограниченной ответственностью "Изыскатель"',
            abbreviatedName: researcherName || pickFirst(it => it.researcher?.abbreviatedName) || "",
            inn: pickFirst(it => it.researcher?.inn) || "",
            kpp: pickFirst(it => it.researcher?.kpp) || "",
            ogrn: pickFirst(it => it.researcher?.ogrn) || "",
            noprizNumber: pickFirst(it => it.researcher?.noprizNumber) || "",
            email: pickFirst(it => it.researcher?.email) || "",
            regionCode: pickFirst(it => it.researcher?.regionCode) || regionCode,
            postIndex: pickFirst(it => it.researcher?.postIndex) || "",
            oktmoCode: defOktmoCode,
            oktmoName: defOktmoName,
            note: pickFirst(it => it.researcher?.note) || ""
        };
        const researcherRep = items.map(it => it.researcherRep).find(Boolean);

        const authors = [{
            type: "Organization",
            organization: customer,
            representatives: [customerRep]
        }];
        if (researcherRep && researcher.fullName) {
            authors.push({
                type: "Organization",
                organization: researcher,
                representatives: [researcherRep]
            });
        }

        const cadSite = cadastralSite || pickFirst(it => it.cadastralSite);
        const cadDist = pickFirst(it => it.cadastralDistrict) || (cadSite ? cadSite.split(":").slice(0, 3).join(":") : "");

        const featText = (pickFirst(it => it.functionsFeatures) + " " + objectName).toLowerCase();
        let functionsClass = isLinear ? "08.01.001.001" : "02.01.001.001";
        if (isLinear) {
            if (/газопровод/i.test(featText)) functionsClass = "09.02.001.001";
            else if (/нефтепровод/i.test(featText)) functionsClass = "09.01.001.001";
            else if (/водопровод|водовод/i.test(featText)) functionsClass = "09.03.001.001";
            else if (/канализац/i.test(featText)) functionsClass = "09.04.001.001";
            else if (/тепло/i.test(featText)) functionsClass = "09.05.001.001";
            else if (/лэп|вл\s/i.test(featText)) functionsClass = "09.06.001.001";
            else if (/связ|волс/i.test(featText)) functionsClass = "09.07.001.001";
            else if (/железн/i.test(featText)) functionsClass = "08.02.001.001";
            else if (/мост|путепровод/i.test(featText)) functionsClass = "08.01.003.001";
        } else {
            if (/торгов|магазин|рынок|молл|трц/i.test(featText)) functionsClass = "01.06.001.001";
            else if (/жилой|мкд|квартир/i.test(featText)) functionsClass = "01.02.001.001";
            else if (/школ|лицей|гимназ/i.test(featText)) functionsClass = "01.04.002.001";
            else if (/сад|дошкольн/i.test(featText)) functionsClass = "01.04.003.001";
            else if (/склад|логист/i.test(featText)) functionsClass = "05.01.001.001";
            else if (/офис|административ|делов/i.test(featText)) functionsClass = "01.08.001.001";
            else if (/производств|цех|завод/i.test(featText)) functionsClass = "04.09.001.001";
        }

        const fireCat = /пожароопас/i.test(fireDangerRaw) && !/не\s*взрыво|определяется/i.test(fireDangerRaw)
            ? "В"
            : "Категория не устанавливается";

        const basicSurveys = [];
        const seenTypes = new Set();
        items.forEach(it => {
            const typesToAdd = (items.length === 1 && it.detectedTypes.length > 1) ? it.detectedTypes : [it.surveyType];
            typesToAdd.forEach(t => {
                if (seenTypes.has(t)) return;
                seenTypes.add(t);
                const cleanPurposes = [];
                const extraTasks = [];
                it.purposes.forEach(p => {
                    const pt = p.trim();
                    if (/^задач(?:а|и|ей)(?=$|[^а-яё])/i.test(pt)) {
                        const cl = pt.replace(/^задач(?:а|и|ей)(?=$|[^а-яё])(?:\s+(?:[а-яё\-]+\s+){0,4}изысканий)?\s*(?:является\s*[,:-]?|[:\-])?\s*/i, "").trim();
                        if (cl) extraTasks.push(cl);
                    } else if (pt) {
                        cleanPurposes.push(pt);
                    }
                });
                const mergedTasks = joinBrokenLines([...extraTasks, ...it.tasks]);
                basicSurveys.push({
                    type: t,
                    purposes: cleanPurposes.length ? cleanPurposes : [`Выполнение ${SURVEY_SHORT_LABEL[t] || "изысканий"}`],
                    tasks: mergedTasks.length ? mergedTasks : ["Полевые и камеральные работы согласно требованиям СП"],
                    additionalRequirements: it.surveyAdditional || ""
                });
            });
        });

        const allNorms = [];
        const normSeen = new Set();
        items.forEach(it => {
            it.usedNorms.forEach(n => {
                const k = normalizeForCompare(n);
                if (!normSeen.has(k)) {
                    normSeen.add(k);
                    allNorms.push({ name: n, details: "" });
                }
            });
        });

        const allImages = items.filter(it => it.bestImage).map(it => ({ ...it.bestImage, source: it.surveyLabel }));
        const bestImgObj = allImages.sort((a, b) => b.size - a.size)[0] || null;
        const coordSys = pickFirst(it => it.coordSysName) || (regionCode === "55" ? "МСК-55" : "МСК-77");
        const heightSys = pickFirst(it => it.heightSysName) || "Балтийская 1977";

        const allProcesses = [...new Set(items.flatMap(it => it.dangerousProcesses))];
        const allSoils = [...new Set(items.flatMap(it => it.specificSoils))];

        const merged = {
            versionNumber: 1,
            requisites: {
                date: contractDate || new Date().toISOString().split("T")[0],
                number: contractNumber || "ТЗ-01/ИИ",
                securityLabel: "0",
                authors
            },
            objectInfo: {
                type: isLinear ? "linear" : "areal",
                linearSubType: pickFirst(it => it.linearSubType) || "AutomobileRoad",
                objectStatus: "Проектируемый",
                name: objectName || "Объект капитального строительства",
                regionCode,
                oktmoCode: defOktmoCode,
                oktmoName: defOktmoName,
                note: addressNote || "",
                cadastralDistrict: cadDist,
                cadastralSite: cadSite,
                responsibilityLevel: responsibilityLevel || "нормальный",
                functionsClass,
                functionsFeatures: pickFirst(it => it.functionsFeatures) || objectName,
                dangerousIndustrialObject: dangerousIndustrialObject || "Не относится к опасным производственным объектам",
                fireDangerCategory: fireCat,
                peoplePermanentStay: peoplePermanentStay || "да",
                designFeatures: items.map(it => it.designFeatures).filter(Boolean).join("\n") || "Согласно проектной документации",
                width: pickFirst(it => it.width) || 20,
                length: isLinear ? (pickFirst(it => it.linearLength) || 5.0) : (pickFirst(it => it.length) || 40),
                height: pickFirst(it => it.height) || 12,
                numberFloors: pickFirst(it => it.numberFloors) || 1,
                approximateWeight: 3500,
                foundation: {
                    type: pickFirst(it => it.foundationType) || "Свайный",
                    material: "Железобетон",
                    size: pickFirst(it => it.foundationSize) || 6,
                    depth: pickFirst(it => it.foundationDepth) || 2,
                    soilLoad: pickFirst(it => it.soilLoad) || 200
                },
                siteWidth: 50,
                siteLength: 100,
                shootingWidth: pickFirst(it => it.shootingWidth) || 50,
                shootingScale: pickFirst(it => it.shootingScale) || (isLinear ? "1:1000" : "1:500"),
                scalePlanProfile: pickFirst(it => it.shootingScale) || "1:1000",
                sectionRelief: pickFirst(it => it.sectionRelief) || "0,5"
            },
            surveysInitiationDocuments: [{
                id: "doc_init_1",
                type: "01.99",
                name: "Договор на выполнение инженерных изысканий",
                number: contractNumber || "Б/Н",
                date: contractDate || new Date().toISOString().split("T")[0],
                authorNote: customer.abbreviatedName || customer.fullName
            }],
            constructionType: constructionType || "строительство",
            engineeringSurveyTimePeriod: timePeriod || "Согласно календарному графику договора",
            developers: [{ organization: customer }],
            technicalCustomers: [],
            researchers: [{
                organization: researcher,
                contract: {
                    number: contractNumber || "Б/Н",
                    date: contractDate || new Date().toISOString().split("T")[0]
                }
            }],
            purposes: [...new Set(basicSurveys.flatMap(s => s.purposes).filter(Boolean))],
            tasks: [...new Set(basicSurveys.flatMap(s => s.tasks).filter(Boolean))],
            engineeringSurveyStage: stage && stage.includes("2") ? "6" : "4",
            engineeringSurveyTypes: {
                basic: basicSurveys,
                special: []
            },
            technogenicImpacts: "уточняются при проведении инженерных изысканий",
            boundaries: {
                imageType: bestImgObj ? bestImgObj.ext : "png",
                imageData: bestImgObj ? bestImgObj.base64 : "",
                imageComment: `Схема расположения границ (${objectName || "объект"})`,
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
                processes: allProcesses.length ? allProcesses : ["подтопление"],
                additional: "уточняются при проведении инженерных изысканий",
                permafrost: items.some(it => it.permafrost === "да") ? "да" : "нет",
                specificSoils: allSoils,
                specificSoilsAdditional: ""
            },
            requirements: {
                scientificSupport: "Не требуется",
                accuracySecurity: "В соответствии с требованиями СП 47.13330.2016",
                forecast: [...new Set(items.map(it => it.forecast).filter(Boolean))].join("; ") || "Согласно СП 47.13330.2016",
                suggestions: [...new Set(items.map(it => it.suggestions).filter(Boolean))].join("; ") || "Выводы предоставить в разделе Заключение технического отчета",
                insideControlQuality: [...new Set(items.map(it => it.insideControlQuality).filter(Boolean))].join("; ") || "Осуществляется исполнителем инженерных изысканий",
                compositionOrderTransfer: compositionOrderTransfer || "В соответствии с условиями договора и СП 47.13330.2016",
                modelFormat: "не требуется",
                usedNorms: allNorms
            },
            availableDocuments: [{
                id: "doc_avail_1",
                type: "03.99",
                name: "Схема расположения границ участка изысканий (Ситуационный план)",
                number: "Б/Н",
                date: contractDate || new Date().toISOString().split("T")[0],
                authorNote: customer.abbreviatedName || customer.fullName
            }]
        };

        return { merged, discrepancies, loadedFiles: items.map(i => ({ fileName: i.fileName, surveyLabel: i.surveyLabel })) };
    }

    /**
     * Applies user-resolved discrepancy choices onto the merged data object.
     */
    function applyDiscrepancyChoices(merged, discrepancies) {
        discrepancies.forEach(d => {
            const chosen = d.options[d.selectedIndex]?.value;
            if (chosen === undefined) return;

            switch (d.fieldKey) {
                case "objectType":
                    merged.objectInfo.type = chosen === "Линейный объект" ? "linear" : "areal";
                    break;
                case "objectName":
                    merged.objectInfo.name = chosen;
                    break;
                case "addressNote":
                    merged.objectInfo.note = chosen;
                    break;
                case "cadastralSite":
                    merged.objectInfo.cadastralSite = chosen;
                    merged.objectInfo.cadastralDistrict = chosen.split(":").slice(0, 3).join(":");
                    break;
                case "contractNumber":
                    merged.requisites.number = chosen;
                    if (merged.surveysInitiationDocuments[0]) merged.surveysInitiationDocuments[0].number = chosen;
                    if (merged.researchers[0]) merged.researchers[0].contract.number = chosen;
                    break;
                case "contractDate":
                    merged.requisites.date = chosen;
                    if (merged.surveysInitiationDocuments[0]) merged.surveysInitiationDocuments[0].date = chosen;
                    if (merged.researchers[0]) merged.researchers[0].contract.date = chosen;
                    break;
                case "constructionType":
                    merged.constructionType = chosen;
                    break;
                case "customerName":
                    if (merged.requisites.authors[0]?.organization) {
                        merged.requisites.authors[0].organization.abbreviatedName = chosen;
                        merged.requisites.authors[0].organization.fullName = chosen;
                    }
                    if (merged.developers[0]?.organization) {
                        merged.developers[0].organization.abbreviatedName = chosen;
                        merged.developers[0].organization.fullName = chosen;
                    }
                    break;
                case "researcherName":
                    if (merged.researchers[0]?.organization) {
                        merged.researchers[0].organization.abbreviatedName = chosen;
                        merged.researchers[0].organization.fullName = chosen;
                    }
                    if (merged.requisites.authors[1]?.organization) {
                        merged.requisites.authors[1].organization.abbreviatedName = chosen;
                        merged.requisites.authors[1].organization.fullName = chosen;
                    }
                    break;
                case "stage":
                    merged.engineeringSurveyStage = chosen.includes("2") ? "6" : "4";
                    break;
                case "timePeriod":
                    merged.engineeringSurveyTimePeriod = chosen;
                    break;
                case "responsibilityLevel":
                    merged.objectInfo.responsibilityLevel = chosen;
                    break;
                case "fireDangerRaw":
                    merged.objectInfo.fireDangerCategory = (/пожароопас/i.test(chosen) && !/не\s*взрыво|определяется/i.test(chosen))
                        ? "В"
                        : "Категория не устанавливается";
                    break;
                case "peoplePermanentStay":
                    merged.objectInfo.peoplePermanentStay = chosen;
                    break;
                case "dangerousIndustrialObject":
                    merged.objectInfo.dangerousIndustrialObject = chosen;
                    break;
                case "compositionOrderTransfer":
                    merged.requirements.compositionOrderTransfer = chosen;
                    break;
                default:
                    break;
            }
        });
        return merged;
    }

    async function parseMultipleDocxFiles(fileList) {
        const files = Array.from(fileList).slice(0, 4);
        const extracted = [];
        for (const f of files) {
            const buf = await f.arrayBuffer();
            const { documentXml, bestImage } = await unzipDocx(buf);
            const parsedDoc = parseWordXml(documentXml);
            extracted.push(extractSingleDocxTz(parsedDoc, f.name, bestImage));
        }
        return mergeDocxTzs(extracted);
    }

    async function extractRawTextFromDocxFiles(fileList) {
        const files = Array.from(fileList).slice(0, 4);
        const results = [];
        for (const f of files) {
            const buf = await f.arrayBuffer();
            const { documentXml, bestImage } = await unzipDocx(buf);
            const parsedDoc = parseWordXml(documentXml);
            const hdrCols = (parsedDoc.headerTableColumns || []).join("\n---\n");
            const tableText = (parsedDoc.tables || [])
                .map(tbl => tbl.map(row => row.join(" | ")).join("\n"))
                .join("\n\n");
            const paraText = (parsedDoc.allParagraphs || []).join("\n");
            results.push({
                fileName: f.name,
                bestImage: bestImage || null,
                text: [hdrCols, paraText, tableText].filter(Boolean).join("\n\n")
            });
        }
        return results;
    }

    global.extractRawTextFromDocxFiles = extractRawTextFromDocxFiles;
    global.parseMultipleDocxFiles = parseMultipleDocxFiles;
    global.applyDiscrepancyChoices = applyDiscrepancyChoices;
})(window);
