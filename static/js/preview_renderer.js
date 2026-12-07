/**
 * Pure JavaScript HTML renderer for EngineeringSurveysTask-01-00 XML documents.
 * Reproduces the official Minstroy XSLT stylesheet (EngineeringSurveysTask-01-00.xsl)
 * completely in JS without invoking deprecated browser native XSLTProcessor.
 */
(function (global) {
    "use strict";

    const SURVEY_TYPE_MAP = {
        "06.01": "Инженерно-геодезические изыскания",
        "1": "Инженерно-геодезические изыскания",
        "06.02": "Инженерно-геологические изыскания",
        "2": "Инженерно-геологические изыскания",
        "06.03": "Инженерно-гидрометеорологические изыскания",
        "3": "Инженерно-гидрометеорологические изыскания",
        "06.04": "Инженерно-экологические изыскания",
        "4": "Инженерно-экологические изыскания",
        "06.05": "Инженерно-геотехнические изыскания",
        "5": "Инженерно-геотехнические изыскания",
        "06.06": "Геотехнические исследования",
        "6": "Геотехнические исследования",
        "06.07": "Обследования состояния грунтов оснований зданий и сооружений, их строительных конструкций",
        "7": "Обследования состояния грунтов оснований зданий и сооружений, их строительных конструкций",
        "06.08": "Поиск и разведка подземных вод для целей водоснабжения",
        "8": "Поиск и разведка подземных вод для целей водоснабжения",
        "06.09": "Локальный мониторинг компонентов окружающей среды",
        "9": "Локальный мониторинг компонентов окружающей среды",
        "06.10": "Разведка грунтовых строительных материалов",
        "10": "Разведка грунтовых строительных материалов",
        "06.11": "Локальные обследования загрязнения грунтов и грунтовых вод",
        "11": "Локальные обследования загрязнения грунтов и грунтовых вод"
    };

    const FUNCTIONAL_ROLE_MAP = {
        "1": "РАЗРАБОТКА",
        "2": "НОРМОКОНТРОЛЬ",
        "3": "СОГЛАСОВАНО",
        "4": "УТВЕРЖДЕНО"
    };

    const STAGE_MAP = {
        "1": "Территориальное планирование - Инженерные изыскания для подготовки документов территориального планирования",
        "2": "Планировка территории - Инженерные изыскания для подготовки документации по планировке территории",
        "3": "Выбор площадки (трассы) - Инженерные изыскания для выбора площадки (трассы)",
        "4": "1 этап - Инженерные изыскания для архитектурно-строительного проектирования при подготовке проектной документации объектов капитального строительства (1 этап)",
        "5": "2 этап - Инженерные изыскания для архитектурно-строительного проектирования при подготовке проектной документации объектов капитального строительства (2 этап)",
        "6": "В 2 этапа - Инженерные изыскания для архитектурно-строительного проектирования при подготовке проектной документации объектов капитального строительства (1+2 этап)",
        "7": "Строительство - Инженерные изыскания при строительстве зданий и сооружений",
        "8": "Реконструкция - Инженерные изыскания при реконструкции зданий и сооружений"
    };

    const SECURITY_LABEL_MAP = {
        "0": "",
        "1": "Конфиденциально",
        "2": "Коммерческая тайна",
        "3": "Данный материал запрещается размножать, передавать другим организациям и лицам для целей, не предусмотренных настоящим документом",
        "4": "Для служебного пользования"
    };

    const REGION_MAP = {
        "1": "Республика Адыгея (Адыгея)", "01": "Республика Адыгея (Адыгея)",
        "2": "Республика Башкортостан", "02": "Республика Башкортостан",
        "3": "Республика Бурятия", "03": "Республика Бурятия",
        "4": "Республика Алтай", "04": "Республика Алтай",
        "5": "Республика Дагестан", "05": "Республика Дагестан",
        "6": "Республика Ингушетия", "06": "Республика Ингушетия",
        "7": "Кабардино-Балкарская Республика", "07": "Кабардино-Балкарская Республика",
        "8": "Республика Калмыкия", "08": "Республика Калмыкия",
        "9": "Карачаево-Черкесская Республика", "09": "Карачаево-Черкесская Республика",
        "10": "Республика Карелия", "11": "Республика Коми", "12": "Республика Марий Эл",
        "13": "Республика Мордовия", "14": "Республика Саха (Якутия)",
        "15": "Республика Северная Осетия-Алания", "16": "Республика Татарстан (Татарстан)",
        "17": "Республика Тыва", "18": "Удмуртская Республика", "19": "Республика Хакасия",
        "20": "Чеченская Республика", "21": "Чувашская Республика-Чувашия",
        "22": "Алтайский край", "23": "Краснодарский край", "24": "Красноярский край",
        "25": "Приморский край", "26": "Ставропольский край", "27": "Хабаровский край",
        "28": "Амурская область", "29": "Архангельская область", "30": "Астраханская область",
        "31": "Белгородская область", "32": "Брянская область", "33": "Владимирская область",
        "34": "Волгоградская область", "35": "Вологодская область", "36": "Воронежская область",
        "37": "Ивановская область", "38": "Иркутская область", "39": "Калининградская область",
        "40": "Калужская область", "41": "Камчатский край", "42": "Кемеровская область - Кузбасс",
        "43": "Кировская область", "44": "Костромская область", "45": "Курганская область",
        "46": "Курская область", "47": "Ленинградская область", "48": "Липецкая область",
        "49": "Магаданская область", "50": "Московская область", "51": "Мурманская область",
        "52": "Нижегородская область", "53": "Новгородская область", "54": "Новосибирская область",
        "55": "Омская область", "56": "Оренбургская область", "57": "Орловская область",
        "58": "Пензенская область", "59": "Пермский край", "60": "Псковская область",
        "61": "Ростовская область", "62": "Рязанская область", "63": "Самарская область",
        "64": "Саратовская область", "65": "Сахалинская область", "66": "Свердловская область",
        "67": "Смоленская область", "68": "Тамбовская область", "69": "Тверская область",
        "70": "Томская область", "71": "Тульская область", "72": "Тюменская область",
        "73": "Ульяновская область", "74": "Челябинская область", "75": "Забайкальский край",
        "76": "Ярославская область", "77": "Москва", "78": "Санкт-Петербург",
        "79": "Еврейская автономная область", "80": "Донецкая Народная Республика",
        "81": "Луганская Народная Республика", "83": "Ненецкий автономный округ",
        "84": "Херсонская область", "85": "Запорожская область",
        "86": "Ханты-Мансийский автономный округ - Югра", "87": "Чукотский автономный округ",
        "89": "Ямало-Ненецкий автономный округ", "91": "Республика Крым", "92": "Севастополь"
    };

    function esc(str) {
        if (str == null) return "";
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function directChildren(parent, tagName) {
        if (!parent) return [];
        const res = [];
        for (let i = 0; i < parent.children.length; i++) {
            const ch = parent.children[i];
            if (!tagName || ch.localName === tagName || ch.nodeName === tagName) {
                res.push(ch);
            }
        }
        return res;
    }

    function child(parent, tagName) {
        if (!parent) return null;
        for (let i = 0; i < parent.children.length; i++) {
            const ch = parent.children[i];
            if (ch.localName === tagName || ch.nodeName === tagName) {
                return ch;
            }
        }
        return null;
    }

    function text(parent, tagName) {
        if (!parent) return "";
        const el = tagName ? child(parent, tagName) : parent;
        return el && el.textContent ? el.textContent.trim() : "";
    }

    function findAll(root, tagName) {
        if (!root) return [];
        return Array.from(root.getElementsByTagName(tagName));
    }

    function formatDate(val) {
        if (!val) return "";
        const s = String(val).trim();
        if (s.length >= 10 && s[4] === "-" && s[7] === "-") {
            return `${s.substring(8, 10)}.${s.substring(5, 7)}.${s.substring(0, 4)}`;
        }
        return s;
    }

    function renderParagraphs(val) {
        if (!val) return '<p class="justify"></p>';
        return String(val)
            .split(/\r?\n/)
            .map(line => `<p class="justify">${esc(line)}</p>`)
            .join("");
    }

    function renderTableElement(tableEl) {
        let html = "<table>";
        for (let i = 0; i < tableEl.children.length; i++) {
            const sec = tableEl.children[i];
            const name = sec.localName || sec.nodeName;
            if (name === "Head") {
                html += "<thead>";
                directChildren(sec, "Row").forEach(row => {
                    const align = row.getAttribute("Align");
                    html += `<tr class="center"${align ? ` align="${esc(align)}"` : ""}>`;
                    directChildren(row, "Cell").forEach(cell => {
                        html += renderCell(cell, true);
                    });
                    html += "</tr>";
                });
                html += "</thead>";
            } else if (name === "Body" || name === "Foot") {
                const tag = name === "Body" ? "tbody" : "tfoot";
                html += `<${tag}>`;
                directChildren(sec, "Row").forEach(row => {
                    const align = row.getAttribute("Align");
                    html += `<tr${align ? ` align="${esc(align)}"` : ""}>`;
                    directChildren(row, "Cell").forEach(cell => {
                        html += renderCell(cell, false);
                    });
                    html += "</tr>";
                });
                html += `</${tag}>`;
            }
        }
        html += "</table>";
        return html;
    }

    function renderCell(cell, isHead) {
        const tag = isHead ? "th" : "td";
        let attrs = ` width="10%"`;
        const cs = cell.getAttribute("Colspan");
        const rs = cell.getAttribute("Rowspan");
        const al = cell.getAttribute("Align");
        if (cs) attrs += ` colspan="${esc(cs)}"`;
        if (rs) attrs += ` rowspan="${esc(rs)}"`;
        if (al) attrs += ` align="${esc(al)}"`;
        return `<${tag}${attrs}>${esc(cell.textContent ? cell.textContent.trim() : "")}</${tag}>`;
    }

    function renderTextBlockInner(tbEl) {
        if (!tbEl) return "";
        let html = "";
        const title = tbEl.getAttribute("Title");
        if (title) html += `<h5>${esc(title)}</h5>`;

        let hasStructured = false;
        for (let i = 0; i < tbEl.children.length; i++) {
            const ch = tbEl.children[i];
            const name = ch.localName || ch.nodeName;
            if (name === "Text") {
                hasStructured = true;
                html += renderParagraphs(ch.textContent ? ch.textContent.trim() : "");
            } else if (name === "SubTitle") {
                hasStructured = true;
                html += `<h5>${esc(ch.textContent ? ch.textContent.trim() : "")}:</h5>`;
            } else if (name === "Table") {
                hasStructured = true;
                html += renderTableElement(ch);
            }
        }
        if (!hasStructured && tbEl.textContent && tbEl.textContent.trim()) {
            html += renderParagraphs(tbEl.textContent.trim());
        }
        return html;
    }

    function renderTextBlockInTable(tbEl) {
        if (!tbEl) return "";
        return `<table><tr><td>${renderTextBlockInner(tbEl)}</td></tr></table>`;
    }

    function renderAddress(addrEl) {
        if (!addrEl) return "";
        const rusAddrs = [];
        for (let i = 0; i < addrEl.children.length; i++) {
            const ch = addrEl.children[i];
            if (ch.localName === "RussianAddress" || ch.localName === "RussianPostAddress") {
                rusAddrs.push(ch);
            }
        }
        if (rusAddrs.length > 0) {
            return rusAddrs.map(ra => {
                const parts = [];
                const postIndex = text(ra, "PostIndex");
                const regionCode = text(ra, "RegionCode");
                const oktmoName = text(ra, "OKTMOName");
                const oktmoCode = text(ra, "OKTMOCode");

                let prefix = "";
                if (postIndex) prefix += `${esc(postIndex)}, `;
                if (regionCode && regionCode !== "00") {
                    const regLabel = REGION_MAP[regionCode] || REGION_MAP[String(parseInt(regionCode, 10))] || regionCode;
                    prefix += `${esc(regLabel)}, `;
                }
                if (oktmoName || oktmoCode) {
                    prefix += `${esc(oktmoName)} (Код ОКТМО: ${esc(oktmoCode)})`;
                }

                const tailFields = ["District", "City", "Settlement", "Street", "Building", "Room", "Note"]
                    .map(f => text(ra, f))
                    .filter(Boolean)
                    .map(esc);

                if (tailFields.length > 0) {
                    return prefix ? `${prefix}, ${tailFields.join(", ")}` : tailFields.join(", ");
                }
                return prefix;
            }).join("; ");
        }

        const sea = text(addrEl, "SeaRussianAddress");
        if (sea) return esc(sea);

        const foreign = child(addrEl, "ForeignAddress");
        if (foreign) {
            return `${esc(text(foreign, "Country"))}, ${esc(text(foreign, "Note"))}`;
        }
        return "";
    }

    function renderOrganization(orgEl, showType = false) {
        if (!orgEl) return "";
        const rafp = text(orgEl, "RAFP");
        const ogrn = text(orgEl, "OGRN");
        const abbr = text(orgEl, "AbbreviatedName");
        const email = text(orgEl, "Email");
        const nopriz = orgEl.getAttribute("NOPRIZNumber");

        let html = "<table>";
        if (showType) {
            const label = rafp
                ? "Представительство (филиал) иностранного юридического лица:"
                : (ogrn ? "Юридическое лицо:" : "");
            if (label) {
                html += `<tr><td colspan="2"><b>${label}</b></td></tr>`;
            }
        }
        html += `<tr><td style="width:25%">Полное наименование:</td><td>${esc(text(orgEl, "FullName"))}</td></tr>`;
        if (abbr) html += `<tr><td>Сокращенное наименование:</td><td>${esc(abbr)}</td></tr>`;
        if (ogrn) html += `<tr><td>ОГРН:</td><td>${esc(ogrn)}</td></tr>`;
        if (rafp) html += `<tr><td title="Номер записи об аккредитации в РАФП">Номер записи об аккредитации в РАФП:</td><td>${esc(rafp)}</td></tr>`;
        html += `<tr><td>ИНН:</td><td>${esc(text(orgEl, "INN"))}</td></tr>`;
        html += `<tr><td>КПП:</td><td>${esc(text(orgEl, "KPP"))}</td></tr>`;
        html += `<tr><td>Адрес:</td><td>${renderAddress(child(orgEl, "Address"))}</td></tr>`;
        if (email) html += `<tr><td>Адрес электронной почты:</td><td>${esc(email)}</td></tr>`;
        if (nopriz) {
            html += `<tr><td>Реестровый номер единого реестра о членах саморегулируемых организаций в области инженерных изысканий, архитектурно-строительного проектирования, строительства, реконструкции, капитального ремонта, сноса объектов капитального строительства: </td><td>${esc(nopriz)}</td></tr>`;
        }
        html += "</table>";
        return html;
    }

    function renderIndividualEntrepreneur(ieEl, showType = false) {
        if (!ieEl) return "";
        const pat = text(ieEl, "Patronymic");
        const ogrnip = text(ieEl, "OGRNIP");
        const inn = text(ieEl, "INN");
        const email = text(ieEl, "Email");
        const nopriz = ieEl.getAttribute("NOPRIZNumber");

        let html = "<table>";
        if (showType) html += `<tr><td colspan="2"><b>Индивидуальный предприниматель:</b></td></tr>`;
        html += `<tr><td style="width:25%">Фамилия:</td><td>${esc(text(ieEl, "Surname"))}</td></tr>`;
        html += `<tr><td>Имя:</td><td>${esc(text(ieEl, "Name"))}</td></tr>`;
        if (pat) html += `<tr><td>Отчество:</td><td>${esc(pat)}</td></tr>`;
        if (ogrnip) html += `<tr><td>ОГРНИП:</td><td>${esc(ogrnip)}</td></tr>`;
        if (inn) html += `<tr><td>ИНН:</td><td>${esc(inn)}</td></tr>`;
        html += `<tr><td>Почтовый адрес:</td><td>${renderAddress(child(ieEl, "PostAddress"))}</td></tr>`;
        if (email) html += `<tr><td>Адрес электронной почты:</td><td>${esc(email)}</td></tr>`;
        if (nopriz) {
            html += `<tr><td>Реестровый номер единого реестра о членах СРО: </td><td>${esc(nopriz)}</td></tr>`;
        }
        html += "</table>";
        return html;
    }

    function renderPerson(personEl, showType = false) {
        if (!personEl) return "";
        const pat = text(personEl, "Patronymic");
        const snils = text(personEl, "SNILS");
        const postAddr = child(personEl, "PostAddress");
        const email = text(personEl, "Email");

        let html = "<table>";
        if (showType) html += `<tr><td colspan="2"><b>Физическое лицо:</b></td></tr>`;
        html += `<tr><td style="width:25%">Фамилия:</td><td>${esc(text(personEl, "Surname"))}</td></tr>`;
        html += `<tr><td>Имя:</td><td>${esc(text(personEl, "Name"))}</td></tr>`;
        if (pat) html += `<tr><td>Отчество:</td><td>${esc(pat)}</td></tr>`;
        if (snils) html += `<tr><td>СНИЛС:</td><td>${esc(snils)}</td></tr>`;
        if (postAddr) html += `<tr><td>Почтовый адрес:</td><td>${renderAddress(postAddr)}</td></tr>`;
        if (email) html += `<tr><td>Адрес электронной почты:</td><td>${esc(email)}</td></tr>`;
        html += "</table>";
        return html;
    }

    function renderEntity(el, showType = false) {
        if (!el) return "";
        const name = el.localName || el.nodeName;
        if (name === "Organization") return renderOrganization(el, showType);
        if (name === "IndividualEntrepreneur") return renderIndividualEntrepreneur(el, showType);
        if (name === "Person") return renderPerson(el, showType);
        return "";
    }

    function renderDocumentInfoSummary(docEl) {
        if (!docEl) return "";
        const docName = text(docEl, "Name");
        const changes = text(docEl, "Changes");
        const date = formatDate(text(docEl, "Date"));
        const number = text(docEl, "Number");
        const author = child(docEl, "Author");
        const authorNote = text(docEl, "AuthorNote");

        let html = esc(docName);
        if (changes) html += ` (${esc(changes)}) `;
        html += ` от ${esc(date)} № ${esc(number)}, `;
        if (author) {
            html += renderOrganization(child(author, "Organization"), true);
            html += renderIndividualEntrepreneur(child(author, "IndividualEntrepreneur"), true);
            html += renderPerson(child(author, "Person"), true);
        }
        if (authorNote) html += esc(authorNote);
        return html;
    }

    function renderDocumentFilesRow(docEl, pos, docsById) {
        const files = directChildren(docEl, "File");
        const refId = text(docEl, "ReferenceToDocumentId");
        const webLink = text(docEl, "WebLink");
        const docId = docEl.getAttribute("Id") || "";

        if (files.length > 0) {
            let totalRows = 0;
            files.forEach(f => {
                totalRows += 1 + directChildren(f, "SignFile").length;
            });
            let rowsHtml = "";
            files.forEach((f, fIdx) => {
                const signFiles = directChildren(f, "SignFile");
                const rowspanAttr = totalRows > 1 ? ` rowspan="${totalRows}"` : "";
                rowsHtml += "<tr>";
                if (fIdx === 0) {
                    rowsHtml += `<td${rowspanAttr}>${pos}. </td>`;
                    rowsHtml += `<td${rowspanAttr}><a name="${esc(docId)}"></a>${renderDocumentInfoSummary(docEl)}</td>`;
                }
                rowsHtml += `<td>${esc(text(f, "Name"))}.${esc(text(f, "Format"))}</td>`;
                rowsHtml += `<td class="center">${esc(text(f, "Checksum"))}</td>`;
                rowsHtml += "</tr>";
                signFiles.forEach(sf => {
                    rowsHtml += `<tr><td class="italic">${esc(text(sf, "Name"))}.${esc(text(sf, "Format"))}</td><td class="center italic">${esc(text(sf, "Checksum"))}</td></tr>`;
                });
            });
            return rowsHtml;
        }

        const anchor = `<a name="${esc(docId)}"></a>`;
        const summary = renderDocumentInfoSummary(docEl);

        if (refId) {
            const refDoc = docsById[refId];
            let refHtml = " Содержится в составе документа: <br/>";
            if (refDoc) {
                refHtml += `<a class="italic" href="#${esc(refDoc.getAttribute("Id") || "")}">${esc(text(refDoc, "Name"))} от ${esc(formatDate(text(refDoc, "Date")))} № ${esc(text(refDoc, "Number"))}</a>`;
            } else {
                refHtml += `<span class="italic">${esc(refId)}</span>`;
            }
            return `<tr><td>${pos}.</td><td>${anchor}${summary}</td><td colspan="2">${refHtml}</td></tr>`;
        }

        if (webLink) {
            return `<tr><td>${pos}.</td><td>${anchor}${summary}</td><td colspan="2"> Документ опубликован:<br/><a target="_blank" href="${esc(webLink)}">${esc(webLink)}</a></td></tr>`;
        }

        return `<tr><td>${pos}.</td><td>${anchor}${summary}</td><td colspan="2" class="italic" style="color: #666;">Без прикрепленного файла</td></tr>`;
    }

    function renderPlanSize(psEl) {
        if (!psEl) return "";
        const w = text(psEl, "Width");
        const l = text(psEl, "Length");
        const h = text(psEl, "Height");
        return `${esc(w)} (Ш) * ${esc(l)} (Д)${h ? ` * ${esc(h)} (В)` : ""}`;
    }

    function renderPlacement(plcEl) {
        if (!plcEl) return "";
        const cadAreas = child(plcEl, "CadastralAreas");
        const districts = cadAreas ? directChildren(cadAreas, "CadastralDistrict") : [];
        const sites = cadAreas ? directChildren(cadAreas, "CadastralSite") : [];

        let html = `<table><tr><td width="35%">Адрес:</td><td width="65%">${renderAddress(child(plcEl, "Address"))}</td></tr>`;
        if (districts.length > 0) {
            html += `<tr><td width="35%">Кадастровые кварталы:</td><td width="65%">${districts.map(d => `${esc(d.textContent.trim())}<br/>`).join("")}</td></tr>`;
        }
        if (sites.length > 0) {
            html += `<tr><td width="35%">Кадастровые участки:</td><td width="65%">${sites.map(s => `${esc(s.textContent.trim())}<br/>`).join("")}</td></tr>`;
        }
        html += "</table>";
        return html;
    }

    function renderFoundation(fEl) {
        if (!fEl) return "";
        const types = directChildren(fEl, "Type").map(t => esc(t.textContent.trim())).filter(Boolean);
        const singleMat = text(fEl, "SingleMaterial");
        const combMatEl = child(fEl, "CombinedMaterial");
        const loadEl = child(fEl, "Load");

        let html = `<p>Сведения о фундаменте:</p>`;
        html += `<p>Тип Фундамента: ${types.join(", ")}</p>`;
        if (singleMat) {
            html += `<p>Материал Фундамента: ${esc(singleMat)}</p>`;
        }
        if (combMatEl) {
            const mats = directChildren(combMatEl, "Material").map(m => esc(m.textContent.trim())).filter(Boolean);
            html += `<p>Материалы Фундамента (комбинированный): ${mats.join(", ")}</p>`;
        }
        html += `<p>Размер: ${esc(text(fEl, "Size"))}</p>`;
        html += `<p>Сведения о сечении свай, мм: ${esc(text(fEl, "PilesCross"))}</p>`;
        html += `<p>Глубина заложения фундамента, м: ${esc(text(fEl, "Depth"))}</p>`;
        html += `<p>Сведения о нагрузке на фундамент:</p>`;
        html += `<p>Нагрузка на одну сваю (куст свай), кН: ${esc(loadEl ? text(loadEl, "PileLoad") : "")}</p>`;
        html += `<p>Нагрузка на 1 погонный метр длины ленточного фундамента, кН/м2: ${esc(loadEl ? text(loadEl, "StripLoad") : "")}</p>`;
        html += `<p>Предполагаемая нагрузка на грунты, кН/м2: ${esc(loadEl ? text(loadEl, "SoilLoad") : "")}</p>`;
        return html;
    }

    function renderLinearSubtype(linOks) {
        const lp = child(linOks, "LinePower");
        if (lp) {
            const types = directChildren(lp, "FoundationType").map(t => esc(t.textContent.trim())).join(", ");
            const mat = text(lp, "FoundationMaterial");
            const comb = child(lp, "CombinedFoundationMaterial");
            let html = `<h3>Линия электропередачи</h3><p>Тип Фундамента: ${types}</p>`;
            if (mat) html += `<p>Материал Фундамента: ${esc(mat)}</p>`;
            if (comb) html += `<p>Материалы Фундамента (комбинированный): ${directChildren(comb, "Material").map(m => esc(m.textContent.trim())).join(", ")}</p>`;
            html += `<p>Глубина заложения фундамента, м: ${esc(text(lp, "FoundationDepth"))}</p>`;
            return html;
        }
        const lc = child(linOks, "LineCommunication");
        if (lc) {
            const types = directChildren(lc, "FoundationType").map(t => esc(t.textContent.trim())).join(", ");
            const mat = text(lc, "FoundationMaterial");
            const comb = child(lc, "CombinedFoundationMaterial");
            let html = `<h3>Линия связи</h3><p>Способ прокладки: ${esc(text(lc, "LayingMethod"))}</p>`;
            html += `<p>Материал кабеля: ${esc(text(lc, "MaterialCable"))}</p>`;
            html += `<p>Глубина заложения кабеля, м: ${esc(text(lc, "CableDepth"))}</p>`;
            html += `<p>Тип Фундамента: ${types}</p>`;
            if (mat) html += `<p>Материал Фундамента: ${esc(mat)}</p>`;
            if (comb) html += `<p>Материалы Фундамента (комбинированный): ${directChildren(comb, "Material").map(m => esc(m.textContent.trim())).join(", ")}</p>`;
            html += `<p>Глубина заложения фундамента, м: ${esc(text(lc, "FoundationDepth"))}</p>`;
            return html;
        }
        const pl = child(linOks, "Pipeline");
        if (pl) {
            return `<h3>Трубопровод</h3>` +
                `<p>Способ прокладки: ${esc(text(pl, "LayingMethod"))}</p>` +
                `<p>Материал труб: ${esc(text(pl, "MaterialPipe"))}</p>` +
                `<p>Глубина заложения трубы, м: ${esc(text(pl, "PipeDepth"))}</p>` +
                `<p>Диаметр труб Dу, мм: ${esc(text(pl, "PipeDiameter"))}</p>` +
                `<p>Давление Pу, МПа: ${esc(text(pl, "Pressure"))}</p>`;
        }
        const ar = child(linOks, "AutomobileRoad");
        if (ar) {
            return `<h3>Автомобильная дорога</h3><p>Высота насыпи, м: ${esc(text(ar, "EmbankmentHeight"))}</p>`;
        }
        const lr = child(linOks, "LineRailway");
        if (lr) {
            return `<h3>Железнодорожная линия</h3><p>Высота насыпи, м: ${esc(text(lr, "EmbankmentHeight"))}</p><p>Материал шпал: ${esc(text(lr, "SleepersMaterial"))}</p>`;
        }
        const br = child(linOks, "Bridge");
        if (br) {
            const types = directChildren(br, "FoundationType").map(t => esc(t.textContent.trim())).join(", ");
            const mat = text(br, "FoundationMaterial");
            const comb = child(br, "CombinedFoundationMaterial");
            let html = `<h3>Мост</h3><p>Тип Фундамента: ${types}</p>`;
            if (mat) html += `<p>Материал Фундамента: ${esc(mat)}</p>`;
            if (comb) html += `<p>Материалы Фундамента (комбинированный): ${directChildren(comb, "Material").map(m => esc(m.textContent.trim())).join(", ")}</p>`;
            html += `<p>Глубина заложения фундамента, м: ${esc(text(br, "FoundationDepth"))}</p>`;
            return html;
        }
        return "";
    }

    function renderOKS(oksEl) {
        if (!oksEl) return "";
        const arOks = child(oksEl, "ArealOKS");
        const linOks = child(oksEl, "LinearOKS");
        const titleName = text(oksEl, "Name") || text(arOks, "Name") || text(linOks, "Name");

        let html = `<h3>Объект капитального строительства: ${esc(titleName)}</h3>`;
        html += `<p>Идентификатор объекта: ${esc(oksEl.getAttribute("ObjectID") || "")}</p>`;
        html += `<p>Статус объекта: ${esc(oksEl.getAttribute("ObjectStatus") || "")}</p>`;

        if (arOks) {
            html += `<p>Местоположение объекта:</p>${renderPlacement(child(arOks, "Placement") || child(oksEl, "Placement"))}`;
            html += `<p>Код классификатора функционального назначения объектов капитального строительства: ${esc(text(arOks, "FunctionsClass"))}</p>`;
            html += `<p>Уровень ответственности: ${esc(text(arOks, "ResponsibilityLevel"))}</p>`;
            html += `<p>Сведения о классе энергетической эффективности (в случае, если присвоение класса энергетической эффективности объекту капитального строительства является обязательным в соответствии с законодательством Российской Федерации об энергосбережении) и о повышении энергетической эффективности: ${esc(text(arOks, "EnergyEfficiency"))}</p>`;
            html += `<p>Класс опасности опасного производственного объекта: ${esc(text(arOks, "DangerousIndustrialObject"))}</p>`;
            html += `<p>Категория пожарной и взрывопожарной опасности: ${esc(text(arOks, "FireDangerCategory"))}</p>`;
            html += `<p>Принадлежность к объектам транспортной инфраструктуры и к другим объектам, функционально-технологические особенности которых влияют на их безопасность: ${renderParagraphs(text(arOks, "FunctionsFeatures"))}</p>`;
            html += `<p>Сведения о наличии помещений с постоянным пребыванием людей:</p>${renderParagraphs(text(arOks, "PeoplePermanentStay"))}`;
            html += `<p>Конструктивные особенности:</p>${renderTextBlockInTable(child(arOks, "DesignFeatures"))}`;
            html += `<br/><p>Размеры по генплану: ${renderPlanSize(child(arOks, "PlanSize"))}</p>`;
            html += `<p>Общая высота, м: ${esc(text(arOks, "OverallHeight"))}</p>`;
            html += `<p>Количество этажей: ${esc(text(arOks, "NumberFloors"))}</p>`;
            html += `<p>Глубина подвального помещения: ${esc(text(arOks, "Basement"))}</p>`;
            html += `<p>Ориентировочная масса, Т: ${esc(text(arOks, "ApproximateWeight"))}</p><br/>`;
            html += renderFoundation(child(arOks, "Foundation")) + "<br/>";
            const pit = child(arOks, "FoundationPit");
            if (pit) {
                html += `<p>Сведения о котловане:</p><p>Глубина котлована (м): ${esc(text(pit, "Depth"))}</p><p>Ограждение котлована: ${esc(text(pit, "Fence"))}</p>`;
            }
            html += `<p>Глубина ведения земляных работ (м): ${esc(text(arOks, "EarthworksDepth"))}</p>`;
            html += `<p>Сведения о глубине сжимаемой толщи грунтов (м): ${esc(text(arOks, "CompressibleSoilThickness"))}</p>`;
            html += `<p>Сведения о конструкциях, расположенных ниже основного фундамента: </p>${renderTextBlockInTable(child(arOks, "StructuresBelowFoundation"))}`;
            html += `<p>Предполагаемые статические и динамические нагрузки: </p>${renderTextBlockInTable(child(arOks, "Loads"))}`;
            html += `<p>Допустимая осадка проектируемых зданий и сооружений, см: ${esc(text(arOks, "PermissibleDraft"))}</p>`;
        }

        if (linOks) {
            html += `<p>Местоположение объекта:</p>${renderPlacement(child(linOks, "Placement") || child(oksEl, "Placement"))}`;
            html += `<p>Код классификатора функционального назначения объектов капитального строительства: ${esc(text(linOks, "FunctionsClass"))}</p>`;
            html += `<p>Уровень ответственности: ${esc(text(linOks, "ResponsibilityLevel"))}</p>`;
            html += `<p>Протяженность: ${esc(text(linOks, "Length"))}</p>`;
            html += renderLinearSubtype(linOks);
        }

        return html;
    }

    function renderComplexObject(coEl) {
        if (!coEl) return "";
        const parts = child(coEl, "ObjectParts");
        const subCo = parts ? directChildren(parts, "ComplexObject") : [];
        const subOks = parts ? directChildren(parts, "OKS") : [];

        let html = `<table><tr><td>`;
        html += `<h3>Сложный (составной) объект: ${esc(text(coEl, "Name"))}</h3>`;
        html += `<p>Идентификатор объекта: ${esc(coEl.getAttribute("ObjectID") || "")}</p>`;
        html += `<p>Статус объекта: ${esc(coEl.getAttribute("ObjectStatus") || "")}</p>`;
        html += `<p>Местоположение объекта:</p>${renderPlacement(child(coEl, "Placement"))}`;
        html += `<p>Код классификатора функционального назначения объектов капитального строительства: ${esc(text(coEl, "FunctionsClass"))}</p>`;
        html += `<p>Уровень ответственности: ${esc(text(coEl, "ResponsibilityLevel"))}</p>`;
        html += `<p>Класс опасности опасного производственного объекта: ${esc(text(coEl, "DangerousIndustrialObject"))}</p>`;
        html += `<p>Принадлежность к объектам транспортной инфраструктуры и к другим объектам, функционально-технологические особенности которых влияют на их безопасность: ${renderParagraphs(text(coEl, "FunctionsFeatures"))}</p>`;
        html += `<br/><p>В состав объекта входят: </p><br/>`;
        subCo.forEach(c => { html += renderComplexObject(c); });
        subOks.forEach((o, idx) => {
            html += renderOKS(o);
            if (idx < subOks.length - 1) html += "<hr/>";
        });
        html += `</td></tr></table>`;
        return html;
    }

    function resolveCoordAndHeightSystem(node) {
        const chs = child(node, "CoordinateAndHeightSystem");
        if (!chs) return { coorSystem: "", heightSystem: "" };
        const intl = child(chs, "International");
        if (intl) return { coorSystem: `Международная - ${intl.getAttribute("Name") || ""}`, heightSystem: intl.getAttribute("HeightSystem") || "" };
        const st = child(chs, "State");
        if (st) return { coorSystem: `Государственная - ${st.getAttribute("Name") || ""}`, heightSystem: st.getAttribute("HeightSystem") || "" };
        const reg = child(chs, "Regional");
        if (reg) return { coorSystem: `Местная - ${reg.getAttribute("Name") || ""}`, heightSystem: reg.getAttribute("HeightSystem") || "" };
        const loc = child(chs, "Local");
        if (loc) return { coorSystem: `Локальная - ${loc.getAttribute("Name") || ""}`, heightSystem: loc.getAttribute("HeightSystem") || "" };
        return { coorSystem: "", heightSystem: "" };
    }

    function renderOfficialPreviewHtml(xmlString) {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlString, "application/xml");
        const parseErr = xmlDoc.querySelector("parsererror");
        if (parseErr) {
            throw new Error("Ошибка в структуре XML: " + parseErr.textContent);
        }

        const doc = xmlDoc.documentElement;
        if (!doc || doc.localName !== "Document") {
            throw new Error("Корневой элемент Document не найден.");
        }

        // Index DocumentInfo by @Id for references
        const docsById = {};
        findAll(doc, "DocumentInfo").forEach(d => {
            const id = d.getAttribute("Id");
            if (id) docsById[id] = d;
        });

        const req = child(doc, "Requisites");
        const content = child(doc, "Content");
        const docNumber = text(req, "Number");
        const docDate = text(req, "Date");
        const docVersion = doc.getAttribute("VersionNumber") || "1";
        const secCode = text(req, "SecurityLabel");
        const secText = SECURITY_LABEL_MAP[secCode] || "";

        // 1. TitleSection
        let approvedHtml = `<p><b>УТВЕРЖДЕНО:</b></p><br/>`;
        const authorsEl = child(req, "Authors");
        if (authorsEl) {
            directChildren(authorsEl, "Author").forEach(author => {
                const org = child(author, "Organization");
                const reps = child(author, "Representatives");
                if (reps) {
                    directChildren(reps, "Representative").forEach(rep => {
                        if (rep.getAttribute("FunctionalRole") === "Утверждено") {
                            approvedHtml += `<p>${esc(text(rep, "Position"))}</p>`;
                            approvedHtml += `<p>${esc(text(org, "FullName"))}</p>`;
                            approvedHtml += `<p><b><i>${esc(text(rep, "Surname"))}</i> <i>${esc(text(rep, "Name"))}</i> ${esc(text(rep, "Patronymic"))}</b></p>`;
                        }
                    });
                }
                const ie = child(author, "IndividualEntrepreneur");
                if (ie && ie.getAttribute("FunctionalRole") === "Утверждено") {
                    approvedHtml += `<p class="upper">индивидуальный предприниматель</p><p class="upper">ОГРНИП: ${esc(text(ie, "OGRNIP"))}</p>`;
                    approvedHtml += `<p><b><i>${esc(text(ie, "Surname"))}</i> <i>${esc(text(ie, "Name"))}</i> ${esc(text(ie, "Patronymic"))}</b></p>`;
                }
                const person = child(author, "Person");
                if (person && person.getAttribute("FunctionalRole") === "Утверждено") {
                    approvedHtml += `<p class="upper">физическое лицо</p><p class="upper">СНИЛС: ${esc(text(person, "SNILS"))}</p>`;
                    approvedHtml += `<p><b><i>${esc(text(person, "Surname"))}</i> <i>${esc(text(person, "Name"))}</i> ${esc(text(person, "Patronymic"))}</b></p>`;
                }
            });
        }

        const basicSurveys = findAll(doc, "BasicEngineeringSurvey");
        const specialSurveys = findAll(doc, "SpecialEngineeringSurvey");
        const otherSurveys = findAll(doc, "OtherEngineeringSurvey");
        const surveyTypesEl = child(content, "EngineeringSurveyTypes");
        const allSurveys = surveyTypesEl
            ? Array.from(surveyTypesEl.children).filter(c => ["BasicEngineeringSurvey", "SpecialEngineeringSurvey", "OtherEngineeringSurvey"].includes(c.localName))
            : [...basicSurveys, ...specialSurveys];

        const surveyNamesList = allSurveys
            .filter(s => s.localName === "BasicEngineeringSurvey" || s.localName === "SpecialEngineeringSurvey")
            .map(s => {
                const code = text(s, s.localName === "BasicEngineeringSurvey" ? "BasicEngineeringSurveyType" : "SpecialEngineeringSurveyType");
                return SURVEY_TYPE_MAP[code] || code;
            })
            .filter(Boolean);

        const objInfo = child(content, "ObjectInfo");
        const firstOks = child(objInfo, "OKS") || child(objInfo, "ComplexObject");
        const objectTitleName = text(firstOks, "Name") || text(child(firstOks, "ArealOKS"), "Name") || text(child(firstOks, "LinearOKS"), "Name");
        const stageCode = text(content, "EngineeringSurveyStage");
        const stageText = STAGE_MAP[stageCode] || stageCode;

        let html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<title>${esc(docNumber)}</title>
<style type="text/css">
body { font-family: "Times New Roman", Times, serif; font-size: 15px; width: 800px; margin: 2em auto; text-align: left; }
table { border-collapse: collapse; margin: 0.5em 0; width: 100%; }
td, th { border: 1px solid black; padding: 0.2em 0.4em; }
thead tr, tfoot tr { font-weight: bold; text-align: center; color: #444; }
td a { display: block; }
td.title { border: 1px dashed black; text-align: center; padding: 1em; }
td.borderdot { border: 1px dashed black; }
.not-border { border: 0; }
p { padding: 0.2em 0; margin: auto; color: black; }
p.border { border: 1px solid #bbb; padding: 0.4em; margin: 0.4em 0; }
p.under-text { border-top: 1px solid #bbb; color: #555; padding: 0; margin: 0; }
b { color: #444; }
h1 { font-size: 18px; font-weight: bold; text-align: center; padding: 0.5em; margin-top: 2em; }
h2 { font-size: 17px; font-weight: bold; text-align: left; padding: 0.5em; margin-top: 2em; }
h3 { font-size: 16px; font-weight: bold; text-align: left; padding: 0.5em; margin-top: 1em; }
h4 { font-size: 15px; font-weight: bold; text-align: left; }
h5 { font-size: 15px; font-weight: bold; margin: 1em 0em; text-align: center; color: #333; }
.bckgr { background-color: #ddd; }
.upper { text-transform: uppercase; }
.lower { text-transform: lowercase; }
.margin-top-small { margin-top: 1em; }
.margin-bottom-small { margin-bottom: 2em; }
a { color: black; text-decoration: none; }
.clear { margin-bottom: 0; margin-top: 3em; padding: 0; }
.left { text-align: left; }
.right { text-align: right; }
.justify { text-align: justify; }
.center { text-align: center; }
.bold { font-weight: bold; color: #444; }
.under { text-decoration: underline; }
.italic { font-style: italic; }
img { max-width: 100%; margin: 0.5em 0; }
i { padding-right: 5px; font-style: normal; }
</style>
</head>
<body>`;

        html += `<table>
            <tr><td colspan="2" class="not-border"><br/></td></tr>
            <tr valign="top">
                <td class="not-border" width="50%">${approvedHtml}</td>
                <td class="justify not-border"><p class="upper">${esc(secText)}</p></td>
            </tr>
            <tr><td colspan="2" class="not-border"><br/></td></tr>
            <tr>
                <td class="title" colspan="2">
                    <h1 class="upper">Задание на выполнение инженерных изысканий</h1>
                    ${surveyNamesList.length ? `<h1 class="lower">( ${esc(surveyNamesList.join(", "))} )</h1>` : ""}
                    ${docNumber ? `<h2 class="center">№ ${esc(docNumber)}</h2>` : ""}
                    <h2 class="center upper clear">${esc(objectTitleName)}</h2>
                    <p class="under-text">наименование объекта капитального строительства (далее - объект)</p>
                    <h2 class="center clear">${child(objInfo, "LinearObject") ? "линейный" : (child(objInfo, "ArealObject") ? "площадной" : "")}</h2>
                    <p class="under-text">вид объекта</p>
                    <h2 class="center clear">${esc(text(content, "ConstructionType"))}</h2>
                    <p class="under-text">вид градостроительной деятельности</p>
                    <h2 class="center clear"><p>${esc(stageText)}</p></h2>
                    <p class="under-text">этап изысканий</p>
                    <br/><br/>
                    <p class="right upper">Версия документа: <b>${esc(docVersion)}</b></p>
                </td>
            </tr>
        </table>
        <p class="center">${esc(docDate.substring(0, 4))}</p>`;

        // 2. Modifications
        const versionsEl = child(doc, "Versions");
        html += `<a name="chMod"></a><h2 class="bckgr upper center">Сведения о внесении изменений<br/>в задание на выполнение инженерных изысканий</h2>`;
        if (versionsEl) {
            const verList = directChildren(versionsEl, "Version").sort((a, b) => Number(a.getAttribute("VersionNumber") || 0) - Number(b.getAttribute("VersionNumber") || 0));
            html += `<table><thead>
                <tr><td colspan="2" width="40%">Предыдущие версии документа</td><td rowspan="2" width="60%">Сведения о внесенных изменениях</td></tr>
                <tr><td width="20%">Порядковый номер версии</td><td width="20%">Контрольная сумма файла версии документа</td></tr>
            </thead><tbody>`;
            verList.forEach(v => {
                html += `<tr><td class="center">${esc(v.getAttribute("VersionNumber") || "")}</td><td class="center">${esc(v.getAttribute("Checksum") || "")}</td><td>${renderParagraphs(text(v, "Modification") || text(v, "ChangesDescription"))}</td></tr>`;
            });
            html += `</tbody></table>`;
        } else {
            html += `<p>Изменения в документ не вносились.</p>`;
        }

        // 3. Authors (лист согласования)
        html += `<a name="chAuthors"></a><h2 class="bckgr upper center">лист согласования задания на проведение изысканий</h2>`;
        let hasAgreed = false;
        if (authorsEl) {
            directChildren(authorsEl, "Author").forEach(author => {
                const org = child(author, "Organization");
                const repsEl = child(author, "Representatives");
                const nonApprovedReps = repsEl
                    ? directChildren(repsEl, "Representative").filter(r => r.getAttribute("FunctionalRole") !== "Утверждено")
                    : [];
                const ie = child(author, "IndividualEntrepreneur");
                const ieNonApp = ie && ie.getAttribute("FunctionalRole") !== "Утверждено";
                const per = child(author, "Person");
                const perNonApp = per && per.getAttribute("FunctionalRole") !== "Утверждено";

                if (org && nonApprovedReps.length > 0) {
                    hasAgreed = true;
                    const orgTypeLabel = text(org, "RAFP")
                        ? "Представительство (филиал) иностранного юридического лица"
                        : (text(org, "OGRN") ? "Юридическое лицо" : "");
                    html += `<p class="center bold margin-top-small upper">${orgTypeLabel}</p>`;
                    html += renderOrganization(org, false);
                    nonApprovedReps.forEach(rep => {
                        const roleRaw = rep.getAttribute("FunctionalRole") || "";
                        const roleLabel = FUNCTIONAL_ROLE_MAP[roleRaw] || roleRaw.toUpperCase();
                        html += `<b>${esc(roleLabel)}:</b>`;
                        html += `<table>
                            <tr><td style="width:25%">Должность:</td><td>${esc(text(rep, "Position"))}</td></tr>
                            <tr><td>Фамилия:</td><td>${esc(text(rep, "Surname"))}</td></tr>
                            <tr><td>Имя:</td><td>${esc(text(rep, "Name"))}</td></tr>
                            ${text(rep, "Patronymic") ? `<tr><td>Отчество:</td><td>${esc(text(rep, "Patronymic"))}</td></tr>` : ""}
                            ${text(rep, "Email") ? `<tr><td>Адрес электронной почты:</td><td>${esc(text(rep, "Email"))}</td></tr>` : ""}
                        </table>`;
                    });
                }
                if (ieNonApp) {
                    hasAgreed = true;
                    const roleRaw = ie.getAttribute("FunctionalRole") || "";
                    const roleLabel = FUNCTIONAL_ROLE_MAP[roleRaw] || roleRaw.toUpperCase();
                    html += `<p class="center bold margin-top-small upper">Индивидуальный предприниматель</p><b>${esc(roleLabel)}:</b>${renderIndividualEntrepreneur(ie, false)}`;
                }
                if (perNonApp) {
                    hasAgreed = true;
                    const roleRaw = per.getAttribute("FunctionalRole") || "";
                    const roleLabel = FUNCTIONAL_ROLE_MAP[roleRaw] || roleRaw.toUpperCase();
                    html += `<p class="center bold margin-top-small upper">Физическое лицо</p><b>${esc(roleLabel)}:</b>${renderPerson(per, false)}`;
                }
            });
        }
        if (!hasAgreed) {
            html += `<p>Согласование не требуется или сведения не представлены.</p>`;
        }

        // 4. ChaptersSection
        html += `<h2 class="bckgr upper center">Состав задания на выполнение инженерных изысканий</h2>
        <table id="chapterstable">
            <tr class="bold center"><td width="5%">№ <nobr>п/п</nobr></td><td>Наименование раздела</td></tr>
            <tr><td> </td><td><a href="#chMod">Сведения о внесении изменений в задание на выполнение инженерных изысканий</a></td></tr>
            <tr><td> </td><td><a href="#chAuthors">Сведения о лице, подготовившем задание на выполнение инженерных изысканий</a></td></tr>
            <tr><td>1.</td><td><a href="#ch1">Сведения об объекте</a></td></tr>
            <tr><td>2.</td><td><a href="#ch2">Документы-основание для выполнения работ</a></td></tr>
            <tr><td>2.1.</td><td><a href="#ch2-1">Сведения о сроках выполнения работ по инженерным изысканиям, проектирования и эксплуатации объект</a></td></tr>
            <tr><td>3.</td><td><a href="#ch3">Застройщик</a></td></tr>
            <tr><td>4.</td><td><a href="#ch4">Технический заказчик</a></td></tr>
            <tr><td>5.</td><td><a href="#ch5">Сведения о лица, заключивших договор на выполнение инженерных изысканий</a></td></tr>
            <tr><td>6.</td><td><a href="#ch6">Цели инженерных изысканий</a></td></tr>
            <tr><td>7.</td><td><a href="#ch7">Задачи инженерных изысканий</a></td></tr>
            <tr><td>8.</td><td><a href="#ch8">Виды необходимых изысканий</a></td></tr>
            <tr><td>9.</td><td><a href="#ch9">Предполагаемые техногенные воздействия объекта на окружающую среду</a></td></tr>
            <tr><td>10.</td><td><a href="#ch10">Описание экологической обстановки</a></td></tr>
            <tr><td>11.</td><td><a href="#ch11">Данные о границах площадки (площадок) и (или) трассы (трасс) линейного сооружения (точки ее начала и окончания, протяженность)</a></td></tr>
            <tr><td>12.</td><td><a href="#ch12">Наличие предполагаемых опасных природных процессов и явлений, многолетнемерзлых и специфических грунтов на территории расположения объекта</a></td></tr>
            <tr><td>13.</td><td><a href="#ch13">Требования к выполнению изысканий</a></td></tr>
            <tr><td>14.</td><td><a href="#ch14">Документы, прилагаемые к заданию на выполнение инженерных изысканий</a></td></tr>
        </table>`;

        // 5. ObjectInfo (#ch1)
        html += `<a name="ch1"></a><h2 class="bckgr upper center">Сведения об объекте</h2>`;
        if (objInfo) {
            const arObj = child(objInfo, "ArealObject");
            if (arObj) {
                html += `<p>Вид объекта: площадной</p>`;
                html += `<p>Размеры площадки по генплану: ${renderPlanSize(child(arObj, "PlanSize"))}</p>`;
                html += `<p>Масштаб съемки: ${esc(text(arObj, "ShootingScale"))}</p>`;
                html += `<p>Сечение рельефа, м: ${esc(text(arObj, "SectionRelief"))}</p>`;
                if (child(arObj, "AdditionalRequirements")) {
                    html += `<p>Дополнительные или особые требования:</p>${renderTextBlockInTable(child(arObj, "AdditionalRequirements"))}`;
                }
            }
            const linObj = child(objInfo, "LinearObject");
            if (linObj) {
                html += `<p>Вид объекта: линейный</p>`;
                html += `<p>Протяженность: ${esc(text(linObj, "Length"))}</p>`;
                html += `<p>Ширина полосы съемки, м: ${esc(text(linObj, "ShootingWidth"))}</p>`;
                html += `<p>Масштаб съемки: ${esc(text(linObj, "ShootingScale"))}</p>`;
                html += `<p>Масштаб плана профиля: ${esc(text(linObj, "ScalePlanProfile"))}</p>`;
                html += `<p>Сечение рельефа, м: ${esc(text(linObj, "SectionRelief"))}</p>`;
                if (child(linObj, "AdditionalRequirements")) {
                    html += `<p>Дополнительные или особые требования:</p>${renderTextBlockInTable(child(linObj, "AdditionalRequirements"))}`;
                }
            }
            directChildren(objInfo, "OKS").forEach(o => { html += renderOKS(o); });
            directChildren(objInfo, "ComplexObject").forEach(c => { html += renderComplexObject(c); });
        }

        // 6. DecisionDocuments (#ch2)
        const initDocsEl = child(content, "SurveysInitiationDocuments");
        const initDocs = initDocsEl ? directChildren(initDocsEl, "DocumentInfo") : [];
        html += `<a name="ch2"></a><h3 class="bckgr upper">2. Документы-основание для выполнения работ</h3><table>`;
        if (initDocs.length > 0) {
            html += `<thead><tr><th width="5%">№ п/п</th><th width="65%">Наименование и реквизиты документа</th><th width="25%">Наименование<br/>файла документа<br/>(подписи к файлу) / Ссылка</th><th>Контрольная сумма файла</th></tr></thead>`;
        }
        html += `<tbody>${initDocs.map((d, idx) => renderDocumentFilesRow(d, idx + 1, docsById)).join("")}</tbody></table>`;

        // 2.1 EngineeringSurveyTimePeriod
        html += `<a name="ch2-1"></a><h3 class="bckgr upper">2.1. Сведения о сроках выполнения работ по инженерным изысканиям, проектирования и эксплуатации объекта</h3>`;
        html += renderParagraphs(text(content, "EngineeringSurveyTimePeriod"));

        // 7. Developers (#ch3)
        const devNodes = directChildren(content, "Developer");
        html += `<a name="ch3"></a><h3 class="bckgr upper">3. Застройщик</h3>`;
        if (devNodes.length > 0) {
            devNodes.forEach(dev => {
                Array.from(dev.children).forEach(ch => { html += renderEntity(ch, true); });
            });
        } else {
            html += `<table><tr><td>Отсутствует</td></tr></table>`;
        }

        // 8. TechnicalCustomer (#ch4)
        const tcNodes = directChildren(content, "TechnicalCustomer");
        html += `<a name="ch4"></a><h3 class="bckgr upper">4. Технический заказчик</h3>`;
        if (tcNodes.length > 0) {
            tcNodes.forEach(tc => {
                Array.from(tc.children).forEach(ch => { html += renderEntity(ch, true); });
            });
        } else {
            html += `<table><tr><td>Отсутствует</td></tr></table>`;
        }

        // 9. Researchers (#ch5)
        const resEl = child(content, "Researchers");
        const researchers = resEl ? directChildren(resEl, "Researcher") : [];
        html += `<a name="ch5"></a><h3 class="bckgr upper">5. Сведения о лицах, заключивших договор на выполнение инженерных изысканий</h3>`;
        if (researchers.length === 0) {
            html += `<p>Сведения не представлены.</p>`;
        } else {
            researchers.forEach((r, idx) => {
                const cNode = child(r, "Contract");
                const cNum = cNode ? text(cNode, "Number") : "";
                const cDate = formatDate(cNode ? text(cNode, "Date") : text(r, "Date"));
                html += `<p>${idx + 1}. Договор № ${esc(cNum)} от ${esc(cDate)}</p>`;
                html += renderOrganization(child(r, "Organization"), false);
                html += renderIndividualEntrepreneur(child(r, "IndividualEntrepreneur"), false);
            });
        }

        // 10. Purposes (#ch6)
        const purpEl = child(content, "Purposes");
        const genPurposes = purpEl ? directChildren(purpEl, "Purpose") : [];
        html += `<a name="ch6"></a><h3 class="bckgr upper">6. Цели инженерных изысканий</h3>`;
        if (genPurposes.length === 0) {
            html += `<p>Цели изысканий не указаны.</p>`;
        } else {
            html += `<p class="italic bold center">Общие цели</p>`;
            genPurposes.forEach((p, idx) => { html += `<p>${idx + 1}. ${esc(p.textContent.trim())}</p>`; });
        }
        allSurveys.forEach(s => {
            const sp = child(s, "Purposes");
            if (!sp) return;
            const list = directChildren(sp, "Purpose");
            if (!list.length) return;
            const label = s.localName === "OtherEngineeringSurvey"
                ? text(s, "OtherEngineeringSurveyType")
                : (SURVEY_TYPE_MAP[text(s, s.localName === "BasicEngineeringSurvey" ? "BasicEngineeringSurveyType" : "SpecialEngineeringSurveyType")] || "");
            html += `<p class="italic bold center">${esc(label)}</p>`;
            list.forEach((p, idx) => { html += `<p>${idx + 1}. ${esc(p.textContent.trim())}</p>`; });
        });

        // 11. Tasks (#ch7)
        const tasksEl = child(content, "Tasks");
        const genTasks = tasksEl ? directChildren(tasksEl, "Task") : [];
        html += `<a name="ch7"></a><h3 class="bckgr upper">7. Задачи инженерных изысканий</h3>`;
        if (genTasks.length === 0) {
            html += `<p>Задачи изысканий не указаны.</p>`;
        } else {
            html += `<p class="italic bold center">Общие задачи</p>`;
            genTasks.forEach((t, idx) => { html += `<p>${idx + 1}. ${esc(t.textContent.trim())}</p>`; });
        }
        allSurveys.forEach(s => {
            const st = child(s, "Tasks");
            if (!st) return;
            const list = directChildren(st, "Task");
            if (!list.length) return;
            const label = s.localName === "OtherEngineeringSurvey"
                ? text(s, "OtherEngineeringSurveyType")
                : (SURVEY_TYPE_MAP[text(s, s.localName === "BasicEngineeringSurvey" ? "BasicEngineeringSurveyType" : "SpecialEngineeringSurveyType")] || "");
            html += `<p class="italic bold center">${esc(label)}</p>`;
            list.forEach((t, idx) => { html += `<p>${idx + 1}. ${esc(t.textContent.trim())}</p>`; });
        });

        // 12. EngineeringSurveyTypes (#ch8)
        html += `<a name="ch8"></a><h3 class="bckgr upper">8. Виды необходимых изысканий</h3>`;
        html += `<h3 class="bckgr upper">Основные виды инженерных изысканий</h3>`;
        if (basicSurveys.length === 0) {
            html += `<p>Основные виды изысканий не требуются.</p>`;
        } else {
            basicSurveys.forEach(b => {
                const label = SURVEY_TYPE_MAP[text(b, "BasicEngineeringSurveyType")] || "";
                html += `<h3>${esc(label)}</h3>`;
                html += renderTextBlockInTable(child(b, "AdditionalRequirements"));
                const auth = child(b, "EngineeringSurveyAuthors");
                if (auth && findAll(auth, "Author").length) {
                    html += `<h3>Сведения о предполагаемых исполнителях изысканий </h3>`;
                    findAll(auth, "Author").forEach(a => {
                        Array.from(a.children).forEach(ch => { html += renderEntity(ch, false); });
                    });
                }
                html += `<br/><br/>`;
            });
        }
        html += `<h3 class="bckgr upper">Специальные виды инженерных изысканий</h3>`;
        if (specialSurveys.length === 0) {
            html += `<p>Специальные виды изысканий не требуются.</p>`;
        } else {
            specialSurveys.forEach(s => {
                const label = SURVEY_TYPE_MAP[text(s, "SpecialEngineeringSurveyType")] || "";
                html += `<h3>${esc(label)}</h3>`;
                html += renderTextBlockInTable(child(s, "AdditionalRequirements"));
                html += `<br/><br/>`;
            });
        }
        html += `<h3 class="bckgr upper">Иные виды инженерных изысканий</h3>`;
        if (otherSurveys.length === 0) {
            html += `<p>Иные виды изысканий не требуются.</p>`;
        } else {
            otherSurveys.forEach(o => {
                html += `<h3>${esc(text(o, "OtherEngineeringSurveyType"))}</h3>`;
                html += renderTextBlockInTable(child(o, "AdditionalRequirements"));
                html += `<br/><br/>`;
            });
        }

        // 13. TechnogenicImpacts (#ch9)
        html += `<a name="ch9"></a><h3 class="bckgr upper">9. Предполагаемые техногенные воздействия объекта на окружающую среду</h3>`;
        const techEl = child(content, "TechnogenicImpacts");
        if (techEl) html += renderTextBlockInner(techEl);

        // 14. Ecology (#ch10)
        const ecolEl = child(content, "Ecology");
        html += `<a name="ch10"></a><h3 class="bckgr upper">10. Описание экологической обстановки</h3>`;
        if (ecolEl) {
            const fields = [
                ["ExistingPollutionSources", "Существующие источники загрязнения окружающей среды на рассматриваемой территории"],
                ["PlannedPollutionSources", "Проектируемые источники загрязнения окружающей среды"],
                ["PossibleAccident", "Место и тип возможной аварии"],
                ["LandWithdraw", "Границы и площадь изъятия земель разной категории"],
                ["WaterSource", "Место предполагаемого забора воды из поверхностных источников"],
                ["WaterRelease", "Место проектируемого сброса сточных вод"]
            ];
            fields.forEach(([tag, heading]) => {
                const node = child(ecolEl, tag);
                if (node) html += `<h3>${heading}</h3>${renderTextBlockInner(node)}<br/>`;
            });
        }

        // 15. BoundariesArealLinear (#ch11)
        const boundsEl = child(content, "BoundariesArealLinear");
        html += `<a name="ch11"></a><h3 class="bckgr upper">11. Данные о границах площадки (площадок) и (или) трассы (трасс) линейного сооружения (точки ее начала и окончания, протяженность)</h3>`;
        if (boundsEl) {
            const imgsEl = child(boundsEl, "AreasImages");
            if (imgsEl) {
                html += `<h3>Схемы площадок (трасс)</h3>`;
                directChildren(imgsEl, "Image").forEach(img => {
                    const imgType = img.getAttribute("Type") || "png";
                    const imgData = text(img, "ImageData");
                    const comment = text(img, "Comment");
                    html += `<p align="center"><img src="data:image/${esc(imgType)};base64,${esc(imgData)}"/>${comment ? esc(comment) : ""}</p><br/>`;
                });
            }
            const areasEl = child(boundsEl, "Areas");
            if (areasEl) {
                html += `<h3>Описание площадок</h3>`;
                directChildren(areasEl, "Area").forEach(ar => {
                    const sys = resolveCoordAndHeightSystem(ar);
                    html += `<h3>${esc(ar.getAttribute("Name") || "")}</h3>`;
                    html += `<p>Система координат: ${esc(sys.coorSystem)}</p><p>Система высот: ${esc(sys.heightSystem)}</p>`;
                    const pts = directChildren(ar, "Point");
                    if (pts.length) {
                        html += `<p>Характерные точки площадки (участка)</p><table><thead><tr><th width="20%">№ п/п</th><th width="40%">Координата X</th><th width="40%">Координата Y</th></tr></thead>`;
                        pts.forEach((pt, idx) => {
                            html += `<tr><td class="center" style="width: 20%;">${idx + 1}. </td><td class="center" style="width: 40%;">${esc(pt.getAttribute("CoordinateX") || "")}</td><td class="center" style="width: 40%;">${esc(pt.getAttribute("CoordinateY") || "")}</td></tr>`;
                        });
                        html += `</table>`;
                    }
                });
                html += `<br/>`;
            }
            const routesEl = child(boundsEl, "LinearRoutes");
            if (routesEl) {
                html += `<h3>Трассы линейного сооружения</h3>`;
                directChildren(routesEl, "LinearRoute").forEach(lr => {
                    const sys = resolveCoordAndHeightSystem(lr);
                    const sp = child(lr, "StartPoint");
                    const mps = directChildren(lr, "MiddlePoint");
                    const fp = child(lr, "FinishPoint");
                    html += `<h3>${esc(lr.getAttribute("Name") || "")}</h3>`;
                    html += `<p>Система координат: ${esc(sys.coorSystem)}</p><p>Система высот: ${esc(sys.heightSystem)}</p>`;
                    html += `<p>Характерные точки трассы (маршрута)</p><table><thead><tr><th width="20%">№ п/п</th><th width="40%">Координата X</th><th width="40%">Координата Y</th></tr></thead>`;
                    html += `<tr><td class="center" colspan="3">Начальная точка трассы (маршрута)</td></tr>`;
                    html += `<tr><td class="center" style="width: 20%;"> </td><td class="center" style="width: 40%;">${esc(sp ? sp.getAttribute("CoordinateX") : "")}</td><td class="center" style="width: 40%;">${esc(sp ? sp.getAttribute("CoordinateY") : "")}</td></tr>`;
                    if (mps.length) {
                        html += `<tr><td class="center" colspan="3">Промежуточные точки трассы (маршрута)</td></tr>`;
                        mps.forEach((mp, idx) => {
                            html += `<tr><td class="center" style="width: 20%;">${idx + 1}. </td><td class="center" style="width: 40%;">${esc(mp.getAttribute("CoordinateX") || "")}</td><td class="center" style="width: 40%;">${esc(mp.getAttribute("CoordinateY") || "")}</td></tr>`;
                        });
                    }
                    html += `<tr><td class="center" colspan="3">Конечная точка трассы (маршрута)</td></tr>`;
                    html += `<tr><td class="center" style="width: 20%;"> </td><td class="center" style="width: 40%;">${esc(fp ? fp.getAttribute("CoordinateX") : "")}</td><td class="center" style="width: 40%;">${esc(fp ? fp.getAttribute("CoordinateY") : "")}</td></tr>`;
                    html += `</table>`;
                });
                html += `<br/>`;
            }
            if (child(boundsEl, "ProjectedPlanningMarks")) {
                html += `<h3>Сведения о проектируемых планировочных отметках</h3>${renderTextBlockInTable(child(boundsEl, "ProjectedPlanningMarks"))}`;
            }
            if (child(boundsEl, "AreaOutWorks")) {
                html += `<h3>Сведения о работах за границей землеотвода, площади работ</h3>${renderTextBlockInTable(child(boundsEl, "AreaOutWorks"))}`;
            }
        }

        // 16. DangerousNaturalProcesses (#ch12)
        const dangEl = child(content, "DangerousNaturalProcessesSoils") || child(content, "DangerousNaturalProcesses");
        html += `<a name="ch12"></a><h3 class="bckgr upper">12. Наличие предполагаемых опасных природных процессов и явлений, многолетнемерзлых и специфических грунтов на территории расположения объекта</h3>`;
        if (dangEl) {
            const procParent = child(dangEl, "DangerousNaturalProcesses");
            if (procParent) {
                const procs = directChildren(procParent, "Process").map(p => esc(p.textContent.trim())).filter(Boolean);
                html += `<h3>Сведения об опасных природных процессах и явлениях</h3><p>На площадке изысканий предполагается наличие: ${procs.join(", ")}</p>`;
                const dAdd = child(dangEl, "DangerousNaturalProcessesAdditional");
                if (dAdd) html += renderTextBlockInTable(dAdd);
            }
            const perm = text(dangEl, "PermafrostSoils");
            if (perm) {
                html += `<h3>Сведения об наличии многолетнемерзлых грунтов</h3>`;
                if (perm === "да") html += `<p>На площадке изысканий предполагается наличие многолетнемерзлых грунтов.</p>`;
                else if (perm === "нет") html += `<p>На площадке изысканий не предполагается наличие многолетнемерзлых грунтов.</p>`;
                const pAdd = child(dangEl, "PermafrostSoilsAdditional");
                if (pAdd) html += renderTextBlockInTable(pAdd);
            }
            const soilsParent = child(dangEl, "SpecificSoils");
            if (soilsParent) {
                const soils = directChildren(soilsParent, "Soil").map(s => esc(s.textContent.trim())).filter(Boolean);
                html += `<h3>Сведения о наличии специфических грунтов</h3><p>На площадке изысканий предполагается наличие следующих специфических грунтов: ${soils.join(", ")}</p>`;
                const sAdd = child(dangEl, "SpecificSoilsAdditional");
                if (sAdd) html += renderTextBlockInTable(sAdd);
            }
        }

        // 17. Requirements (#ch13)
        const reqsEl = child(content, "Requirements");
        html += `<a name="ch13"></a><h3 class="bckgr upper">13. Требования к выполнению изысканий</h3>`;
        if (reqsEl) {
            const sci = child(reqsEl, "ScientificSupport");
            if (sci) html += `<h3>Требование о необходимости научного сопровождения инженерных изысканий (для объектов повышенного уровня ответственности, а также для объектов нормального уровня ответственности, строительство которых планируется на территории со сложными природными и техногенными условиями) и проведения дополнительных исследований, не предусмотренных требованиями нормативных документов (НД) обязательного применения (в случае, если такое требование предъявляется)</h3>${renderTextBlockInner(sci)}<br/>`;

            const acc = child(reqsEl, "AccuracySecurity");
            if (acc) html += `<h3>Требования к точности и обеспеченности необходимых данных и характеристик при инженерных изысканиях, превышающие предусмотренные требованиями НД обязательного применения (в случае, если такие требования предъявляются)</h3>${renderTextBlockInner(acc)}<br/>`;

            const fcst = child(reqsEl, "ForecastChangesNaturalConditions");
            if (fcst) html += `<h3>Требования к составлению прогноза изменения природных условий</h3>${renderTextBlockInner(fcst)}<br/>`;

            const sugg = child(reqsEl, "SuggestionsRecommendation");
            if (sugg) html += `<h3>Требования о подготовке предложений и рекомендаций для принятия решений по организации инженерной защиты территории, зданий и сооружений от опасных природных процессов и техногенных воздействий и устранению или ослаблению их влияния</h3>${renderTextBlockInner(sugg)}<br/>`;

            const cq = child(reqsEl, "ControlQuality");
            if (cq) {
                html += `<h3>Требования по обеспечению контроля качества при выполнении инженерных изысканий</h3>`;
                const icq = child(cq, "InsideControlQuality");
                if (icq) html += `<p class="center bold italic">Требования по обеспечению внутреннего контроля качества при выполнении инженерных изысканий</p>${renderTextBlockInner(icq)}<br/>`;
                const ocq = child(cq, "OutsideControlQuality");
                if (ocq) {
                    html += `<p class="center bold italic">Требования по обеспечению внешнего контроля качества при выполнении инженерных изысканий</p>`;
                    const desc = child(ocq, "Description");
                    if (desc) html += renderTextBlockInner(desc) + "<br/>";
                }
                html += `<br/>`;
            }

            const comp = child(reqsEl, "CompositionOrderTransfer");
            if (comp) html += `<h3>Требования к составу, форме и формату предоставления результатов инженерных изысканий, порядку их передачи заказчику</h3>${renderTextBlockInner(comp)}<br/>`;

            const arch = child(reqsEl, "ArchivalMaterials");
            if (arch) {
                const archDocs = directChildren(arch, "DocumentInfo");
                html += `<h3>Перечень передаваемых заказчиком во временное пользование исполнителю инженерных изысканий, результатов ранее выполненных инженерных изысканий и исследований, данных о наблюдавшихся на территории инженерных изысканий осложнениях в процессе строительства и эксплуатации сооружений, в том числе деформациях и аварийных ситуациях</h3><table>`;
                if (archDocs.some(d => directChildren(d, "File").length > 0)) {
                    html += `<thead><tr><th width="5%">№ п/п</th><th width="65%">Наименование и реквизиты документа</th><th width="25%">Наименование<br/>файла документа<br/>(подписи к файлу)</th><th>Контрольная сумма файла</th></tr></thead>`;
                }
                html += `<tbody>${archDocs.map((d, idx) => renderDocumentFilesRow(d, idx + 1, docsById)).join("")}</tbody></table><br/>`;
            }

            const mf = child(reqsEl, "ModelFormat");
            if (mf) html += `<h3>Требования к форме предоставления результатов инженерных изысканий, позволяющей осуществлять их использование при формировании и ведении информационной модели (при необходимости)</h3>${renderTextBlockInner(mf)}<br/>`;

            const normsEl = child(reqsEl, "UsedNorms");
            if (normsEl) {
                const norms = directChildren(normsEl, "UsedNorm");
                html += `<h3>Перечень нормативных правовых актов, НД, в соответствии с требованиями которых необходимо выполнять инженерные изыскания</h3>`;
                if (!norms.length) {
                    html += `<p>Не регламентируется.</p>`;
                } else {
                    norms.forEach((n, idx) => { html += `<p>${idx + 1}. ${esc(n.textContent.trim())}</p>`; });
                }
                html += `<br/>`;
            }
        }

        // 18. AvailableDocuments (#ch14)
        const availEl = child(content, "AvailableDocuments");
        const availDocs = availEl ? directChildren(availEl, "DocumentInfo") : [];
        html += `<a name="ch14"></a><h3 class="bckgr upper">14. Документы, прилагаемые к заданию на выполнение инженерных изысканий</h3><table>`;
        if (availDocs.length > 0) {
            html += `<thead><tr><th width="5%">№ п/п</th><th width="65%">Наименование и реквизиты документа</th><th width="25%">Наименование<br/>файла документа<br/>(подписи к файлу) / Ссылка</th><th>Контрольная сумма файла</th></tr></thead>`;
        }
        html += `<tbody>${availDocs.map((d, idx) => renderDocumentFilesRow(d, idx + 1, docsById)).join("")}</tbody></table>`;

        html += `</body></html>`;
        return html;
    }

    global.renderOfficialPreviewHtml = renderOfficialPreviewHtml;
})(window);
