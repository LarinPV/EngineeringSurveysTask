/**
 * Pure JavaScript XML Builder for Engineering Surveys Task (Задание на выполнение инженерных изысканий).
 * Strictly compliant with EngineeringSurveysTask-01-00.xsd (Version 01.00, TypeCode 05.01).
 * Works 100% offline and on GitHub Pages.
 */

const DEFAULT_DUMMY_PNG = 
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk" +
    "YAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

function escapeXml(unsafe) {
    if (unsafe === null || unsafe === undefined) return "";
    return String(unsafe)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function buildXmlTextBlock(tagName, textValue, indent = "            ") {
    const val = textValue ? String(textValue).trim() : "Не предъявляются";
    return `${indent}<${tagName}>\n${indent}    <Text>${escapeXml(val)}</Text>\n${indent}</${tagName}>`;
}

function buildXmlRussianAddress(addr, indent = "                    ") {
    const region = addr.regionCode || "77";
    const oktmoCode = addr.oktmoCode || "45382000";
    const oktmoName = addr.oktmoName || "муниципальный округ Тверской";
    const note = addr.note || addr.addressNote || "125009, г. Москва, ул. Примерная, д. 1";

    return `${indent}<RussianAddress>\n` +
           `${indent}    <RegionCode>${escapeXml(region)}</RegionCode>\n` +
           `${indent}    <OKTMOCode>${escapeXml(oktmoCode)}</OKTMOCode>\n` +
           `${indent}    <OKTMOName>${escapeXml(oktmoName)}</OKTMOName>\n` +
           `${indent}    <Note>${escapeXml(note)}</Note>\n` +
           `${indent}</RussianAddress>`;
}

function extractPostIndexFromAddr(addr) {
    const raw = (addr.postIndex || "").trim();
    if (/^\d{6}$/.test(raw)) return raw;
    const m = (addr.note || addr.addressNote || "").match(/\b(\d{6})\b/);
    return m ? m[1] : "101000";
}

function buildXmlRussianPostAddress(addr, indent = "                    ") {
    const region = addr.regionCode || "77";
    const postIndex = extractPostIndexFromAddr(addr);
    const oktmoCode = addr.oktmoCode || "45382000";
    const oktmoName = addr.oktmoName || "муниципальный округ Тверской";
    let xml = `${indent}<RussianPostAddress>\n` +
              `${indent}    <RegionCode>${escapeXml(region)}</RegionCode>\n` +
              `${indent}    <PostIndex>${escapeXml(postIndex)}</PostIndex>\n` +
              `${indent}    <OKTMOCode>${escapeXml(oktmoCode)}</OKTMOCode>\n` +
              `${indent}    <OKTMOName>${escapeXml(oktmoName)}</OKTMOName>\n`;
    if (addr.note) {
        xml += `${indent}    <Note>${escapeXml(addr.note)}</Note>\n`;
    } else if (addr.city || addr.street || addr.building) {
        if (addr.district) xml += `${indent}    <District>${escapeXml(addr.district)}</District>\n`;
        if (addr.city) xml += `${indent}    <City>${escapeXml(addr.city)}</City>\n`;
        if (addr.settlement) xml += `${indent}    <Settlement>${escapeXml(addr.settlement)}</Settlement>\n`;
        if (addr.street) xml += `${indent}    <Street>${escapeXml(addr.street)}</Street>\n`;
        if (addr.building) xml += `${indent}    <Building>${escapeXml(addr.building)}</Building>\n`;
        if (addr.room) xml += `${indent}    <Room>${escapeXml(addr.room)}</Room>\n`;
    } else {
        xml += `${indent}    <Note>${escapeXml("Россия, регион " + region)}</Note>\n`;
    }
    xml += `${indent}</RussianPostAddress>`;
    return xml;
}

function buildXmlIndividualEntrepreneur(ip, defaultRole = "Утверждено", indent = "                ") {
    const role = ip.functionalRole || defaultRole;
    const nopriz = ip.noprizNumber || "Не требуется";
    let xml = `${indent}<IndividualEntrepreneur FunctionalRole="${escapeXml(role)}" NOPRIZNumber="${escapeXml(nopriz)}">\n` +
              `${indent}    <Surname>${escapeXml(ip.surname || "Иванов")}</Surname>\n` +
              `${indent}    <Name>${escapeXml(ip.name || "Иван")}</Name>\n`;
    if (ip.patronymic) {
        xml += `${indent}    <Patronymic>${escapeXml(ip.patronymic)}</Patronymic>\n`;
    }
    xml += `${indent}    <OGRNIP>${escapeXml(ip.ogrnip || "304770000000001")}</OGRNIP>\n`;
    if (ip.inn) {
        xml += `${indent}    <INN>${escapeXml(ip.inn)}</INN>\n`;
    }
    xml += `${indent}    <PostAddress>\n` +
           buildXmlRussianPostAddress(ip, indent + "        ") + "\n" +
           `${indent}    </PostAddress>\n`;
    if (ip.email) {
        xml += `${indent}    <Email>${escapeXml(ip.email)}</Email>\n`;
    }
    xml += `${indent}</IndividualEntrepreneur>`;
    return xml;
}

function buildXmlPerson(p, indent = "            ") {
    let xml = `${indent}<Person>\n` +
              `${indent}    <Surname>${escapeXml(p.surname || "Иванов")}</Surname>\n` +
              `${indent}    <Name>${escapeXml(p.name || "Иван")}</Name>\n`;
    if (p.patronymic) {
        xml += `${indent}    <Patronymic>${escapeXml(p.patronymic)}</Patronymic>\n`;
    }
    xml += `${indent}    <PostAddress>\n` +
           buildXmlRussianPostAddress(p, indent + "        ") + "\n" +
           `${indent}    </PostAddress>\n`;
    if (p.email) {
        xml += `${indent}    <Email>${escapeXml(p.email)}</Email>\n`;
    }
    xml += `${indent}</Person>`;
    return xml;
}

function buildXmlOrganization(org, isNopriz = false, indent = "                ") {
    const noprizAttr = isNopriz ? ` NOPRIZNumber="${escapeXml(org.noprizNumber || 'Не требуется')}"` : "";
    const fullName = org.fullName || 'Общество с ограниченной ответственностью "Заказчик"';
    const ogrn = org.ogrn || "1027700000000";
    const inn = org.inn || "7701000000";
    const kpp = org.kpp || "770101001";

    let xml = `${indent}<Organization${noprizAttr}>\n` +
              `${indent}    <FullName>${escapeXml(fullName)}</FullName>\n`;
    
    if (org.abbreviatedName) {
        xml += `${indent}    <AbbreviatedName>${escapeXml(org.abbreviatedName)}</AbbreviatedName>\n`;
    }

    xml += `${indent}    <OGRN>${escapeXml(ogrn)}</OGRN>\n` +
           `${indent}    <INN>${escapeXml(inn)}</INN>\n` +
           `${indent}    <KPP>${escapeXml(kpp)}</KPP>\n` +
           `${indent}    <Address>\n` +
           buildXmlRussianAddress(org, indent + "        ") + "\n" +
           `${indent}    </Address>\n`;

    if (org.email) {
        xml += `${indent}    <Email>${escapeXml(org.email)}</Email>\n`;
    }

    xml += `${indent}</Organization>`;
    return xml;
}

function stripFileExtension(name, fmt) {
    if (!name) return name;
    const trimmed = String(name).trim();
    if (fmt) {
        const suffix = "." + String(fmt).trim().replace(/^\./, "");
        if (trimmed.toLowerCase().endsWith(suffix.toLowerCase())) {
            return trimmed.slice(0, -suffix.length);
        }
    }
    return trimmed.replace(/\.[a-zA-Z0-9]{1,5}$/, "");
}

function buildXmlDocumentInfo(doc, defaultId = "doc_1", indent = "            ") {

    const docId = doc.id || defaultId;
    const docType = doc.type || "01.01";
    const name = doc.name || "Документ-основание";
    const number = doc.number || "Б/Н";
    const date = doc.date || "2026-01-01";
    const authorNote = doc.authorNote || "Заказчик";
    const rawWebLink = (doc.webLink || "").trim();
    const webLink = (rawWebLink && rawWebLink !== "-" && rawWebLink !== "—" && !/^https?:\/\/example\.com/i.test(rawWebLink)) ? rawWebLink : "";

    let xml = `${indent}<DocumentInfo Id="${escapeXml(docId)}" Type="${escapeXml(docType)}">\n` +
              `${indent}    <Name>${escapeXml(name)}</Name>\n` +
              `${indent}    <Number>${escapeXml(number)}</Number>\n` +
              `${indent}    <Date>${escapeXml(date)}</Date>\n` +
              `${indent}    <AuthorNote>${escapeXml(authorNote)}</AuthorNote>\n`;

    if (doc.changes) {
        xml += `${indent}    <Changes>${escapeXml(doc.changes)}</Changes>\n`;
    }

    if (doc.file && doc.file.name) {
        const fmt = doc.file.format || "pdf";
        const fname = stripFileExtension(doc.file.name, fmt);
        xml += `${indent}    <File>\n` +
               `${indent}        <Name>${escapeXml(fname)}</Name>\n` +
               `${indent}        <Format>${escapeXml(fmt)}</Format>\n` +
               (doc.file.relativePath ? `${indent}        <RelativePath>${escapeXml(doc.file.relativePath)}</RelativePath>\n` : "") +
               `${indent}        <Checksum>${escapeXml(doc.file.checksum || "00000000")}</Checksum>\n` +
               `${indent}    </File>\n`;
    } else if (doc.referenceToDocumentId) {
        xml += `${indent}    <ReferenceToDocumentId>${escapeXml(doc.referenceToDocumentId)}</ReferenceToDocumentId>\n`;
    } else if (webLink) {
        xml += `${indent}    <WebLink>${escapeXml(webLink)}</WebLink>\n`;
    }

    xml += `${indent}</DocumentInfo>`;
    return xml;
}

/**
 * Builds the complete canonical XML string from the data dictionary.
 */
function syncNoprizByInnOgrn(data) {
    const noprizMap = {};
    const collect = (org) => {
        if (!org || typeof org !== "object") return;
        const np = (org.noprizNumber || "").trim();
        if (np && np !== "Не требуется" && np !== "-") {
            if (org.inn) noprizMap[`inn:${org.inn.trim()}`] = np;
            if (org.ogrn) noprizMap[`ogrn:${org.ogrn.trim()}`] = np;
        }
    };
    const apply = (org) => {
        if (!org || typeof org !== "object") return;
        const np = (org.noprizNumber || "").trim();
        if (!np || np === "Не требуется" || np === "-") {
            const found = (org.inn && noprizMap[`inn:${org.inn.trim()}`]) ||
                          (org.ogrn && noprizMap[`ogrn:${org.ogrn.trim()}`]);
            if (found) org.noprizNumber = found;
        }
    };
    const req = data.requisites || {};
    const content = data.content || {};
    (req.authors || []).forEach(a => collect(a.organization));
    (content.researchers || []).forEach(r => collect(r.organization));
    (content.basicSurveys || []).forEach(s => (s.engineeringSurveyAuthors || []).forEach(a => collect(a.organization)));
    (req.authors || []).forEach(a => apply(a.organization));
    (content.researchers || []).forEach(r => apply(r.organization));
    (content.basicSurveys || []).forEach(s => (s.engineeringSurveyAuthors || []).forEach(a => apply(a.organization)));
}

function buildCanonicalXml(data) {
    syncNoprizByInnOgrn(data);
    const req = data.requisites || {};
    const obj = data.objectInfo || {};
    const isLinear = obj.type === "linear";

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<Document TypeCode="05.01" VersionNumber="${data.versionNumber || 1}">\n`;

    // 1. REQUISITES
    xml += `    <Requisites>\n`;
    xml += `        <Date>${escapeXml(req.date || '2026-10-08')}</Date>\n`;
    xml += `        <Number>${escapeXml(req.number || 'ТЗ-01/ИИ')}</Number>\n`;
    xml += `        <Authors>\n`;

    const authorsList = req.authors && req.authors.length ? req.authors : [{
        organization: {
            fullName: 'Общество с ограниченной ответственностью "Технический заказчик"',
            abbreviatedName: 'ООО "Техзаказчик"',
            ogrn: "1027700000000",
            inn: "7701000000",
            kpp: "770101001",
            noprizNumber: "Не требуется",
            regionCode: "77",
            oktmoCode: "45382000",
            oktmoName: "муниципальный округ Тверской",
            note: "125009, г. Москва, ул. Строителей, д. 1"
        },
        representatives: [{
            functionalRole: "Утверждено",
            surname: "Иванов",
            name: "Иван",
            patronymic: "Иванович",
            position: "Генеральный директор"
        }]
    }];

    authorsList.forEach((a, idx) => {
        xml += `            <Author>\n`;
        if (a.type === "IndividualEntrepreneur" || a.individualEntrepreneur) {
            const ip = a.individualEntrepreneur || a;
            xml += buildXmlIndividualEntrepreneur(ip, idx === 0 ? "Утверждено" : "Согласовано", "                ") + "\n";
        } else {
            const authorOrg = a.organization || {};
            xml += buildXmlOrganization(authorOrg, true, "                ") + "\n";
            xml += `                <Representatives>\n`;
            const reps = a.representatives && a.representatives.length ? a.representatives : [{
                functionalRole: idx === 0 ? "Утверждено" : "Согласовано",
                surname: "Иванов",
                name: "Иван",
                position: "Руководитель"
            }];
            reps.forEach(rep => {
                const role = rep.functionalRole || (idx === 0 ? "Утверждено" : "Согласовано");
                xml += `                    <Representative FunctionalRole="${escapeXml(role)}">\n`;
                xml += `                        <Surname>${escapeXml(rep.surname || 'Иванов')}</Surname>\n`;
                xml += `                        <Name>${escapeXml(rep.name || 'Иван')}</Name>\n`;
                if (rep.patronymic) {
                    xml += `                        <Patronymic>${escapeXml(rep.patronymic)}</Patronymic>\n`;
                }
                xml += `                        <Position>${escapeXml(rep.position || 'Руководитель')}</Position>\n`;
                if (rep.email) {
                    xml += `                        <Email>${escapeXml(rep.email)}</Email>\n`;
                }
                xml += `                    </Representative>\n`;
            });
            xml += `                </Representatives>\n`;
        }
        xml += `            </Author>\n`;
    });
    xml += `        </Authors>\n`;
    xml += `        <SecurityLabel>${escapeXml(req.securityLabel || '0')}</SecurityLabel>\n`;
    xml += `    </Requisites>\n`;

    // 1.1 VERSIONS (optional)
    if (data.versions && data.versions.length) {
        xml += `    <Versions>\n`;
        data.versions.forEach(v => {
            const verNum = v.versionNumber || 1;
            const cs = v.checksum || '00000000';
            const sv = v.schemaVersion || '01.00';
            xml += `        <Version VersionNumber="${escapeXml(verNum)}" Checksum="${escapeXml(cs)}" SchemaVersion="${escapeXml(sv)}">\n`;
            const mod = v.modification || v.changesDescription;
            if (mod) {
                xml += `            <Modification>${escapeXml(mod)}</Modification>\n`;
            }
            xml += `        </Version>\n`;
        });
        xml += `    </Versions>\n`;
    }

    // 2. CONTENT
    xml += `    <Content SchemaVersion="01.00">\n`;

    // 2.1 ObjectInfo
    xml += `        <ObjectInfo>\n`;
    xml += `            <OKS ObjectID="${escapeXml(obj.objectId || 'id_oks_1')}" ObjectStatus="${escapeXml(obj.objectStatus || 'Проектируемый')}">\n`;

    if (isLinear) {
        xml += `                <LinearOKS>\n`;
        xml += `                    <Name>${escapeXml(obj.name || 'Линейный объект капитального строительства')}</Name>\n`;
        xml += `                    <Placement>\n`;
        xml += `                        <Address>\n`;
        xml += buildXmlRussianAddress(obj, "                            ") + "\n";
        xml += `                        </Address>\n`;

        if (obj.cadastralDistrict || obj.cadastralSite) {
            xml += `                        <CadastralAreas>\n`;
            if (obj.cadastralDistrict) {
                xml += `                            <CadastralDistrict>${escapeXml(obj.cadastralDistrict)}</CadastralDistrict>\n`;
            }
            if (obj.cadastralSite) {
                xml += `                            <CadastralSite>${escapeXml(obj.cadastralSite)}</CadastralSite>\n`;
            }
            xml += `                        </CadastralAreas>\n`;
        }
        xml += `                    </Placement>\n`;
        xml += `                    <Length>${parseFloat(obj.length || 5.0).toFixed(2)}</Length>\n`;
        xml += `                    <ResponsibilityLevel>${escapeXml(obj.responsibilityLevel || 'нормальный')}</ResponsibilityLevel>\n`;
        xml += `                    <FunctionsClass>${escapeXml(obj.functionsClass || '02.01.001.001')}</FunctionsClass>\n`;

        const subType = obj.linearSubType || "AutomobileRoad";
        if (subType === "Pipeline") {
            xml += `                    <Pipeline>\n`;
            xml += `                        <LayingMethod>${escapeXml(obj.layingMethod || 'Подземные')}</LayingMethod>\n`;
            xml += `                        <MaterialPipe>${escapeXml(obj.materialPipe || 'Металл')}</MaterialPipe>\n`;
            if (obj.pipeDepth) xml += `                        <PipeDepth>${parseFloat(obj.pipeDepth).toFixed(1)}</PipeDepth>\n`;
            if (obj.pipeDiameter) xml += `                        <PipeDiameter>${parseFloat(obj.pipeDiameter).toFixed(0)}</PipeDiameter>\n`;
            if (obj.pressure) xml += `                        <Pressure>${parseFloat(obj.pressure).toFixed(2)}</Pressure>\n`;
            xml += `                    </Pipeline>\n`;
        } else if (subType === "LinePower") {
            xml += `                    <LinePower>\n`;
            xml += `                        <FoundationType>${escapeXml(obj.foundationType || 'Столбчатый')}</FoundationType>\n`;
            xml += `                        <FoundationMaterial>${escapeXml(obj.foundationMaterial || 'Железобетон')}</FoundationMaterial>\n`;
            xml += `                        <FoundationDepth>${parseFloat(obj.foundationDepth || 2.5).toFixed(1)}</FoundationDepth>\n`;
            xml += `                    </LinePower>\n`;
        } else if (subType === "LineCommunication") {
            xml += `                    <LineCommunication>\n`;
            xml += `                        <LayingMethod>${escapeXml(obj.layingMethod || 'Подземные')}</LayingMethod>\n`;
            xml += `                        <MaterialCable>${escapeXml(obj.materialCable || 'Медь')}</MaterialCable>\n`;
            if (obj.cableDepth) xml += `                        <CableDepth>${parseFloat(obj.cableDepth).toFixed(1)}</CableDepth>\n`;
            xml += `                    </LineCommunication>\n`;
        } else if (subType === "LineRailway") {
            xml += `                    <LineRailway>\n`;
            xml += `                        <EmbankmentHeight>${parseFloat(obj.embankmentHeight || 2.0).toFixed(1)}</EmbankmentHeight>\n`;
            xml += `                        <SleepersMaterial>${escapeXml(obj.sleepersMaterial || 'Железобетон')}</SleepersMaterial>\n`;
            xml += `                    </LineRailway>\n`;
        } else if (subType === "Bridge") {
            xml += `                    <Bridge>\n`;
            xml += `                        <FoundationType>${escapeXml(obj.foundationType || 'Свайный')}</FoundationType>\n`;
            xml += `                        <FoundationMaterial>${escapeXml(obj.foundationMaterial || 'Железобетон')}</FoundationMaterial>\n`;
            xml += `                        <FoundationDepth>${parseFloat(obj.foundationDepth || 12.0).toFixed(1)}</FoundationDepth>\n`;
            xml += `                    </Bridge>\n`;
        } else {
            xml += `                    <AutomobileRoad>\n`;
            xml += `                        <EmbankmentHeight>${parseFloat(obj.embankmentHeight || 2.0).toFixed(1)}</EmbankmentHeight>\n`;
            xml += `                    </AutomobileRoad>\n`;
        }
        xml += `                </LinearOKS>\n`;
        xml += `            </OKS>\n`;

        // LinearObject
        xml += `            <LinearObject>\n`;
        xml += `                <Length>${parseFloat(obj.length || 5.0).toFixed(2)}</Length>\n`;
        xml += `                <ShootingWidth>${parseFloat(obj.shootingWidth || 50).toFixed(1)}</ShootingWidth>\n`;
        xml += `                <ShootingScale>${escapeXml(obj.shootingScale || '1:1000')}</ShootingScale>\n`;
        xml += `                <ScalePlanProfile>${escapeXml(obj.scalePlanProfile || '1:1000')}</ScalePlanProfile>\n`;
        xml += `                <SectionRelief>${escapeXml(obj.sectionRelief || '0,5')}</SectionRelief>\n`;
        xml += `            </LinearObject>\n`;

    } else {
        // Areal OKS
        xml += `                <ArealOKS>\n`;
        xml += `                    <Name>${escapeXml(obj.name || 'Производственно-складской комплекс')}</Name>\n`;
        xml += `                    <Placement>\n`;
        xml += `                        <Address>\n`;
        xml += buildXmlRussianAddress(obj, "                            ") + "\n";
        xml += `                        </Address>\n`;

        if (obj.cadastralDistrict || obj.cadastralSite) {
            xml += `                        <CadastralAreas>\n`;
            if (obj.cadastralDistrict) {
                xml += `                            <CadastralDistrict>${escapeXml(obj.cadastralDistrict)}</CadastralDistrict>\n`;
            }
            if (obj.cadastralSite) {
                xml += `                            <CadastralSite>${escapeXml(obj.cadastralSite)}</CadastralSite>\n`;
            }
            xml += `                        </CadastralAreas>\n`;
        }
        xml += `                    </Placement>\n`;
        xml += `                    <ResponsibilityLevel>${escapeXml(obj.responsibilityLevel || 'нормальный')}</ResponsibilityLevel>\n`;
        xml += `                    <FunctionsClass>${escapeXml(obj.functionsClass || '02.01.001.001')}</FunctionsClass>\n`;
        xml += `                    <FunctionsFeatures>${escapeXml(obj.functionsFeatures || 'Складские и логистические комплексы общего назначения')}</FunctionsFeatures>\n`;
        xml += `                    <DangerousIndustrialObject>${escapeXml(obj.dangerousIndustrialObject || 'Не относится к опасным производственным объектам')}</DangerousIndustrialObject>\n`;
        xml += `                    <FireDangerCategory>${escapeXml(obj.fireDangerCategory || 'Категория не устанавливается')}</FireDangerCategory>\n`;
        xml += `                    <PeoplePermanentStay>${escapeXml(obj.peoplePermanentStay || 'да')}</PeoplePermanentStay>\n`;
        xml += buildXmlTextBlock("DesignFeatures", obj.designFeatures || "Каркасное двухэтажное здание из металлоконструкций", "                    ") + "\n";
        
        xml += `                    <PlanSize>\n`;
        xml += `                        <Width>${parseFloat(obj.width || 36).toFixed(1)}</Width>\n`;
        xml += `                        <Length>${parseFloat(obj.length || 60).toFixed(1)}</Length>\n`;
        xml += `                        <Height>${parseFloat(obj.height || 12).toFixed(1)}</Height>\n`;
        xml += `                    </PlanSize>\n`;
        xml += `                    <OverallHeight>${parseFloat(obj.height || 12).toFixed(1)}</OverallHeight>\n`;
        xml += `                    <NumberFloors>${parseInt(obj.numberFloors || 2)}</NumberFloors>\n`;
        xml += `                    <ApproximateWeight>${parseFloat(obj.approximateWeight || 3500).toFixed(0)}</ApproximateWeight>\n`;

        const found = obj.foundation || {};
        xml += `                    <Foundation>\n`;
        xml += `                        <Type>${escapeXml(found.type || 'Столбчатый')}</Type>\n`;
        xml += `                        <SingleMaterial>${escapeXml(found.material || 'Железобетон')}</SingleMaterial>\n`;
        xml += `                        <Size>${parseFloat(found.size || 2.5).toFixed(1)}</Size>\n`;
        xml += `                        <Depth>${parseFloat(found.depth || 2.5).toFixed(1)}</Depth>\n`;
        xml += `                        <Load>\n`;
        const isPile = (found.type || '').toLowerCase().includes('свайн') || (found.pileLoad && !found.soilLoad);
        if (isPile && (found.pileLoad || found.soilLoad)) {
            xml += `                            <PileLoad>${parseFloat(found.pileLoad || found.soilLoad || 2942).toFixed(0)}</PileLoad>\n`;
        } else {
            xml += `                            <SoilLoad>${parseFloat(found.soilLoad || 200).toFixed(0)}</SoilLoad>\n`;
        }
        xml += `                        </Load>\n`;
        xml += `                    </Foundation>\n`;
        xml += `                </ArealOKS>\n`;
        xml += `            </OKS>\n`;

        // ArealObject
        xml += `            <ArealObject>\n`;
        xml += `                <PlanSize>\n`;
        xml += `                    <Width>${parseFloat(obj.siteWidth || 100).toFixed(1)}</Width>\n`;
        xml += `                    <Length>${parseFloat(obj.siteLength || 150).toFixed(1)}</Length>\n`;
        xml += `                </PlanSize>\n`;
        xml += `                <ShootingScale>${escapeXml(obj.shootingScale || '1:500')}</ShootingScale>\n`;
        xml += `                <SectionRelief>${escapeXml(obj.sectionRelief || '0,5')}</SectionRelief>\n`;
        xml += `            </ArealObject>\n`;
    }

    xml += `        </ObjectInfo>\n`;

    // 2.2 SurveysInitiationDocuments
    xml += `        <SurveysInitiationDocuments>\n`;
    const initDocs = data.surveysInitiationDocuments || [];
    if (initDocs.length === 0) {
        xml += buildXmlDocumentInfo({ name: "Договор на выполнение инженерных изысканий", number: "1-ПИР", date: "2026-09-01" }, "doc_init_1", "            ") + "\n";
    } else {
        initDocs.forEach((d, i) => {
            xml += buildXmlDocumentInfo(d, `doc_init_${i + 1}`, "            ") + "\n";
        });
    }
    xml += `        </SurveysInitiationDocuments>\n`;

    // 2.3 ConstructionType
    xml += `        <ConstructionType>${escapeXml(data.constructionType || 'строительство')}</ConstructionType>\n`;

    // 2.4 EngineeringSurveyTimePeriod
    if (data.engineeringSurveyTimePeriod) {
        xml += `        <EngineeringSurveyTimePeriod>${escapeXml(data.engineeringSurveyTimePeriod)}</EngineeringSurveyTimePeriod>\n`;
    }

    // 2.5 Developers and/or TechnicalCustomers (choice minOccurs=1 maxOccurs=unbounded)
    let devs = data.developers;
    if (!devs && data.developer) devs = [data.developer];
    let tcs = data.technicalCustomers;
    if (!tcs && data.technicalCustomer && data.technicalCustomer.organization?.fullName) tcs = [data.technicalCustomer];

    if ((!devs || devs.length === 0) && (!tcs || tcs.length === 0)) {
        devs = [{ organization: {
            fullName: 'Общество с ограниченной ответственностью "Застройщик"',
            abbreviatedName: 'ООО "Застройщик"',
            ogrn: "1027700000001",
            inn: "7702000000",
            kpp: "770201001",
            regionCode: "77",
            oktmoCode: "45382000",
            oktmoName: "муниципальный округ Тверской",
            note: "125009, г. Москва, ул. Застройщиков, д. 10"
        }}];
    }

    if (devs && devs.length) {
        devs.forEach(d => {
            if (d.type === "Person" || d.person) {
                const p = d.person || d;
                if (p && (p.surname || p.name)) {
                    xml += `        <Developer>\n`;
                    xml += buildXmlPerson(p, "            ") + "\n";
                    xml += `        </Developer>\n`;
                }
            } else {
                const org = d.organization || d;
                if (org && org.fullName) {
                    xml += `        <Developer>\n`;
                    xml += buildXmlOrganization(org, false, "            ") + "\n";
                    xml += `        </Developer>\n`;
                }
            }
        });
    }

    if (tcs && tcs.length) {
        tcs.forEach(tc => {
            const org = tc.organization || tc;
            if (org && org.fullName) {
                xml += `        <TechnicalCustomer>\n`;
                xml += buildXmlOrganization(org, true, "            ") + "\n";
                xml += `        </TechnicalCustomer>\n`;
            }
        });
    }

    // 2.6 Researchers (optional)
    const researchers = data.researchers || [];
    if (researchers.length > 0 && researchers[0].organization?.fullName) {
        xml += `        <Researchers>\n`;
        researchers.forEach(r => {
            xml += `            <Researcher>\n`;
            xml += buildXmlOrganization(r.organization, true, "                ") + "\n";
            if (r.contract && r.contract.number) {
                const cFile = r.contract.file || {};
                const cFmt = cFile.format || 'pdf';
                const cName = stripFileExtension(cFile.name || 'Договор', cFmt);
                xml += `                <Contract>\n`;
                xml += `                    <Number>${escapeXml(r.contract.number)}</Number>\n`;
                xml += `                    <Date>${escapeXml(r.contract.date || '2026-09-01')}</Date>\n`;
                xml += `                    <File>\n`;
                xml += `                        <Name>${escapeXml(cName)}</Name>\n`;
                xml += `                        <Format>${escapeXml(cFmt)}</Format>\n`;
                xml += `                        <Checksum>${escapeXml(cFile.checksum || '00000000')}</Checksum>\n`;
                xml += `                    </File>\n`;
                xml += `                </Contract>\n`;
            }
            xml += `            </Researcher>\n`;
        });
        xml += `        </Researchers>\n`;
    }

    const mergeBrokenTasks = (list) => {
        const res = [];
        (list || []).forEach(raw => {
            const line = String(raw || "").trim();
            if (!line) return;
            if (res.length > 0) {
                const prev = res[res.length - 1];
                const prevEnded = /[.;!?]$/.test(prev);
                const startsNew = /^(?:\d+(?:\.\d+)*[.)]\s|[-•–*]\s|(?:задач(?:а|и|ей)|цел(?:ь|и|ью))(?=$|[^а-яё]))/i.test(line);
                if (!prevEnded && !startsNew) {
                    res[res.length - 1] = prev + " " + line;
                    return;
                }
            }
            res.push(line);
        });
        return res;
    };

    const splitPurposesAndTasks = (rawPurposes, rawTasks) => {
        const cleanPurposes = [];
        const movedTasks = [];
        (rawPurposes || []).forEach(p => {
            const pt = String(p || "").trim();
            if (!pt) return;
            if (/^задач(?:а|и|ей)(?=$|[^а-яё])/i.test(pt)) {
                const cl = pt.replace(/^задач(?:а|и|ей)(?=$|[^а-яё])(?:\s+(?:[а-яё\-]+\s+){0,4}изысканий)?\s*(?:является\s*[,:-]?|[:\-])?\s*/i, "").trim();
                if (cl) movedTasks.push(cl);
            } else {
                cleanPurposes.push(pt);
            }
        });
        return {
            purposes: cleanPurposes,
            tasks: mergeBrokenTasks([...movedTasks, ...(rawTasks || [])])
        };
    };

    const basicSurveysRaw = data.engineeringSurveyTypes?.basic || [
        { type: "1", purposes: ["Создание топографического плана 1:500"], tasks: ["Топографическая съемка площадки"] }
    ];
    const basicSurveysNorm = basicSurveysRaw.map(b => {
        const splitB = splitPurposesAndTasks(b.purposes || ["Выполнение изысканий"], b.tasks || ["Полевые и камеральные работы"]);
        return {
            ...b,
            purposes: splitB.purposes.length ? splitB.purposes : ["Выполнение изысканий"],
            tasks: splitB.tasks.length ? splitB.tasks : ["Полевые и камеральные работы"]
        };
    });

    const rootSplit = splitPurposesAndTasks(
        (data.purposes && data.purposes.length) ? data.purposes : ["Получение необходимых и достаточных данных для обоснования основных проектных решений"],
        (data.tasks && data.tasks.length) ? data.tasks : ["Комплексное изучение природных условий площадки строительства"]
    );
    const allRootTasks = [];
    const rootTaskSeen = new Set();
    const pushUniqueRootTask = (t) => {
        const norm = String(t || "").replace(/\s+/g, " ").trim();
        const key = norm.toLowerCase().replace(/[.;]+$/, "");
        if (norm && !rootTaskSeen.has(key)) {
            rootTaskSeen.add(key);
            allRootTasks.push(norm);
        }
    };
    rootSplit.tasks.forEach(pushUniqueRootTask);
    basicSurveysNorm.forEach(b => b.tasks.forEach(pushUniqueRootTask));

    // 2.7 Purposes
    xml += `        <Purposes>\n`;
    const purposes = rootSplit.purposes.length ? rootSplit.purposes : ["Получение необходимых и достаточных данных для обоснования основных проектных решений"];
    purposes.forEach(p => {
        xml += `            <Purpose>${escapeXml(p)}</Purpose>\n`;
    });
    xml += `        </Purposes>\n`;

    // 2.8 Tasks
    xml += `        <Tasks>\n`;
    const tasks = allRootTasks.length ? allRootTasks : ["Комплексное изучение природных условий площадки строительства"];
    tasks.forEach(t => {
        xml += `            <Task>${escapeXml(t)}</Task>\n`;
    });
    xml += `        </Tasks>\n`;

    // 2.9 EngineeringSurveyStage
    xml += `        <EngineeringSurveyStage>${escapeXml(data.engineeringSurveyStage || '4')}</EngineeringSurveyStage>\n`;

    // 2.10 EngineeringSurveyTypes
    xml += `        <EngineeringSurveyTypes>\n`;
    basicSurveysNorm.forEach(b => {
        xml += `            <BasicEngineeringSurvey>\n`;
        xml += `                <BasicEngineeringSurveyType>${escapeXml(b.type || '1')}</BasicEngineeringSurveyType>\n`;
        xml += `                <Purposes>\n`;
        b.purposes.forEach(bp => {
            xml += `                    <Purpose>${escapeXml(bp)}</Purpose>\n`;
        });
        xml += `                </Purposes>\n`;
        xml += `                <Tasks>\n`;
        b.tasks.forEach(bt => {
            xml += `                    <Task>${escapeXml(bt)}</Task>\n`;
        });
        xml += `                </Tasks>\n`;
        if (b.additionalRequirements) {
            xml += buildXmlTextBlock("AdditionalRequirements", b.additionalRequirements, "                ") + "\n";
        }
        xml += `            </BasicEngineeringSurvey>\n`;
    });
    xml += `        </EngineeringSurveyTypes>\n`;

    // 2.11 TechnogenicImpacts
    if (data.technogenicImpacts) {
        xml += buildXmlTextBlock("TechnogenicImpacts", data.technogenicImpacts, "        ") + "\n";
    }

    // 2.12 Ecology
    if (data.ecology) {
        xml += `        <Ecology>\n`;
        xml += buildXmlTextBlock("ExistingPollutionSources", data.ecology, "            ") + "\n";
        xml += `        </Ecology>\n`;
    }

    // 2.13 BoundariesArealLinear
    const bounds = data.boundaries || {};
    xml += `        <BoundariesArealLinear>\n`;
    xml += `            <AreasImages>\n`;
    xml += `                <Image Type="${escapeXml(bounds.imageType || 'png')}">\n`;
    xml += `                    <ImageData>${bounds.imageData || DEFAULT_DUMMY_PNG}</ImageData>\n`;
    xml += `                    <Comment>${escapeXml(bounds.imageComment || 'Схема границ участка проведения изысканий')}</Comment>\n`;
    xml += `                </Image>\n`;
    xml += `            </AreasImages>\n`;

    const linearRoutes = bounds.linearRoutes || [];
    const areas = bounds.areas || [];

    const fmtCoord = (v, def = "0.00") => {
        const s = (v !== undefined && v !== null) ? String(v).trim().replace(",", ".") : "";
        return s || def;
    };

    if (isLinear && linearRoutes.length > 0) {
        xml += `            <LinearRoutes>\n`;
        linearRoutes.forEach(lr => {
            const lrNameAttr = lr.name ? ` Name="${escapeXml(lr.name)}"` : "";
            xml += `                <LinearRoute${lrNameAttr}>\n`;
            xml += `                    <CoordinateAndHeightSystem>\n`;
            if (lr.systemType === "State") {
                xml += `                        <State Name="ГСК-2011" HeightSystem="${escapeXml(lr.heightSysName || 'Балтийская 1977')}"/>\n`;
            } else if (lr.systemType === "Local") {
                xml += `                        <Local Name="${escapeXml(lr.coordSysName || 'Условная')}" HeightSystem="${escapeXml(lr.heightSysName || 'Условная')}"/>\n`;
            } else {
                xml += `                        <Regional Name="${escapeXml(lr.coordSysName || 'МСК-77')}" HeightSystem="${escapeXml(lr.heightSysName || 'Балтийская 1977')}"/>\n`;
            }
            xml += `                    </CoordinateAndHeightSystem>\n`;
            const sp = lr.startPoint || {};
            xml += `                    <StartPoint CoordinateX="${escapeXml(fmtCoord(sp.x))}" CoordinateY="${escapeXml(fmtCoord(sp.y))}"/>\n`;
            (lr.middlePoints || []).forEach(mp => {
                xml += `                    <MiddlePoint CoordinateX="${escapeXml(fmtCoord(mp.x))}" CoordinateY="${escapeXml(fmtCoord(mp.y))}"/>\n`;
            });
            const fp = lr.finishPoint || {};
            xml += `                    <FinishPoint CoordinateX="${escapeXml(fmtCoord(fp.x))}" CoordinateY="${escapeXml(fmtCoord(fp.y))}"/>\n`;
            xml += `                </LinearRoute>\n`;
        });
        xml += `            </LinearRoutes>\n`;
    } else if (isLinear) {
        xml += `            <LinearRoutes>\n`;
        xml += `                <LinearRoute Name="Основная трасса">\n`;
        xml += `                    <CoordinateAndHeightSystem>\n`;
        xml += `                        <Regional Name="МСК-77" HeightSystem="Балтийская 1977"/>\n`;
        xml += `                    </CoordinateAndHeightSystem>\n`;
        xml += `                    <StartPoint CoordinateX="0.00" CoordinateY="0.00"/>\n`;
        xml += `                    <FinishPoint CoordinateX="0.00" CoordinateY="0.00"/>\n`;
        xml += `                </LinearRoute>\n`;
        xml += `            </LinearRoutes>\n`;
    } else if (areas.length > 0) {
        xml += `            <Areas>\n`;
        areas.forEach(ar => {
            const areaNameAttr = ar.name ? ` Name="${escapeXml(ar.name)}"` : "";
            xml += `                <Area${areaNameAttr}>\n`;
            xml += `                    <CoordinateAndHeightSystem>\n`;
            if (ar.systemType === "State") {
                xml += `                        <State Name="ГСК-2011" HeightSystem="${escapeXml(ar.heightSysName || 'Балтийская 1977')}"/>\n`;
            } else if (ar.systemType === "Local") {
                xml += `                        <Local Name="${escapeXml(ar.coordSysName || 'Условная')}" HeightSystem="${escapeXml(ar.heightSysName || 'Условная')}"/>\n`;
            } else {
                xml += `                        <Regional Name="${escapeXml(ar.coordSysName || 'МСК-77')}" HeightSystem="${escapeXml(ar.heightSysName || 'Балтийская 1977')}"/>\n`;
            }
            xml += `                    </CoordinateAndHeightSystem>\n`;
            const pts = (ar.points && ar.points.length >= 3)
                ? ar.points
                : [{ x: "0.00", y: "0.00" }, { x: "0.00", y: "0.00" }, { x: "0.00", y: "0.00" }];
            pts.forEach(pt => {
                xml += `                    <Point CoordinateX="${escapeXml(fmtCoord(pt.x))}" CoordinateY="${escapeXml(fmtCoord(pt.y))}"/>\n`;
            });
            xml += `                </Area>\n`;
        });
        xml += `            </Areas>\n`;
    } else {
        // Minimum valid 3 points
        xml += `            <Areas>\n`;
        xml += `                <Area Name="Площадка изысканий">\n`;
        xml += `                    <CoordinateAndHeightSystem>\n`;
        xml += `                        <Regional Name="МСК-77" HeightSystem="Балтийская 1977"/>\n`;
        xml += `                    </CoordinateAndHeightSystem>\n`;
        xml += `                    <Point CoordinateX="0.00" CoordinateY="0.00"/>\n`;
        xml += `                    <Point CoordinateX="0.00" CoordinateY="0.00"/>\n`;
        xml += `                    <Point CoordinateX="0.00" CoordinateY="0.00"/>\n`;
        xml += `                </Area>\n`;
        xml += `            </Areas>\n`;
    }
    xml += `        </BoundariesArealLinear>\n`;

    // 2.14 DangerousNaturalProcesses
    const dang = data.dangerousProcesses || {};
    xml += `        <DangerousNaturalProcesses>\n`;
    xml += `            <DangerousNaturalProcesses>\n`;
    const procs = (dang.processes && dang.processes.length) ? dang.processes : ["подтопление"];
    procs.forEach(pr => {
        xml += `                <Process>${escapeXml(pr)}</Process>\n`;
    });
    xml += `            </DangerousNaturalProcesses>\n`;

    if (dang.additional) {
        xml += buildXmlTextBlock("DangerousNaturalProcessesAdditional", dang.additional, "            ") + "\n";
    }

    xml += `            <PermafrostSoils>${escapeXml(dang.permafrost || 'нет')}</PermafrostSoils>\n`;

    if (dang.permafrostAdditional) {
        xml += buildXmlTextBlock("PermafrostSoilsAdditional", dang.permafrostAdditional, "            ") + "\n";
    }

    if (dang.specificSoils && dang.specificSoils.length) {
        xml += `            <SpecificSoils>\n`;
        dang.specificSoils.forEach(ss => {
            xml += `                <Soil>${escapeXml(ss)}</Soil>\n`;
        });
        xml += `            </SpecificSoils>\n`;
    }

    if (dang.specificSoilsAdditional) {
        xml += buildXmlTextBlock("SpecificSoilsAdditional", dang.specificSoilsAdditional, "            ") + "\n";
    }
    xml += `        </DangerousNaturalProcesses>\n`;

    // 2.15 Requirements
    const reqs = data.requirements || {};
    xml += `        <Requirements>\n`;
    xml += buildXmlTextBlock("ScientificSupport", reqs.scientificSupport || "Не требуется", "            ") + "\n";
    xml += buildXmlTextBlock("AccuracySecurity", reqs.accuracySecurity || "согласно СП 47.13330.2016", "            ") + "\n";
    xml += buildXmlTextBlock("ForecastChangesNaturalConditions", reqs.forecast || "отсутствуют", "            ") + "\n";
    if (reqs.suggestions) {
        xml += buildXmlTextBlock("SuggestionsRecommendation", reqs.suggestions, "            ") + "\n";
    }

    xml += `            <ControlQuality>\n`;
    xml += buildXmlTextBlock("InsideControlQuality", reqs.insideControlQuality || "осуществляется исполнителем инженерных изысканий", "                ") + "\n";
    const oc = reqs.outsideControl || {};
    const ocType = String(oc.type || "").trim();
    if (ocType === "DeveloperControl" || ocType === "TechnicalCustomerControl" || ocType === "OutsideOrganizationControl") {
        xml += `                <OutsideControlQuality>\n`;
        const ocDesc = String(oc.description || reqs.outsideControlQuality || "").trim();
        if (ocDesc) {
            xml += buildXmlTextBlock("Description", ocDesc, "                    ") + "\n";
        }
        xml += `                    <${ocType}>\n`;
        if (ocType === "OutsideOrganizationControl") {
            xml += buildXmlOrganization(oc.organization || {}, false, "                        ") + "\n";
        }
        const rep = oc.representative || {};
        xml += `                        <Representative>\n`;
        xml += `                            <Surname>${escapeXml((rep.surname || "Иванов").trim())}</Surname>\n`;
        xml += `                            <Name>${escapeXml((rep.name || "Иван").trim())}</Name>\n`;
        if ((rep.patronymic || "").trim()) {
            xml += `                            <Patronymic>${escapeXml(rep.patronymic.trim())}</Patronymic>\n`;
        }
        if ((rep.email || "").trim()) {
            xml += `                            <Email>${escapeXml(rep.email.trim())}</Email>\n`;
        }
        xml += `                        </Representative>\n`;
        xml += `                    </${ocType}>\n`;
        xml += `                </OutsideControlQuality>\n`;
    }
    xml += `            </ControlQuality>\n`;

    xml += buildXmlTextBlock("CompositionOrderTransfer", reqs.compositionOrderTransfer || "Технический отчет передается заказчику в 3-х печатных экземплярах и в электронном виде на CD-носителе (файлы в формате PDF/A).", "            ") + "\n";

    const mfVal = (reqs.modelFormat || "").trim();
    if (mfVal && !/^(отсутствуют|отсутствует|не требуется|нет|-|—)$/i.test(mfVal)) {
        xml += buildXmlTextBlock("ModelFormat", mfVal, "            ") + "\n";
    }

    const rawNorms = reqs.usedNorms || [];
    const seenNorms = new Map();
    const dedupedNorms = [];
    rawNorms.forEach(un => {
        const rawTxt = typeof un === "string" ? un : (un.name + (un.details ? ` (${un.details})` : ""));
        rawTxt.split(/\s*[,;]\s*(?=(?:СП|СНиП|ГОСТ|ГКИНП|СанПиН|ПУЭ|ФЗ|Федеральный\s+закон|Постановление|РД|ВСН|ТСН|НПБ|МДС|Приказ|Инструкция)(?=$|[^а-яёa-z0-9]))/i).forEach(part => {
            const clean = part.replace(/\s+/g, " ").trim();
            if (!clean) return;
            const codeM = clean.match(/^(СП|СНиП|ГОСТ(?:\s+Р)?|ГКИНП|СанПиН|ПУЭ)\s*[\d.\-]+(?:\s*(?:Изд\.\s*\d+|Часть\s+[IVX0-9]+))?/i);
            const key = codeM ? codeM[0].toLowerCase().replace(/[.\s]+$/, "").replace(/\s+/g, " ") : clean.toLowerCase().replace(/[.\s]+$/, "");
            if (!seenNorms.has(key)) {
                seenNorms.set(key, dedupedNorms.length);
                dedupedNorms.push(clean);
            } else {
                const idx = seenNorms.get(key);
                if (clean.length > dedupedNorms[idx].length) {
                    dedupedNorms[idx] = clean;
                }
            }
        });
    });
    if (dedupedNorms.length) {
        xml += `            <UsedNorms>\n`;
        dedupedNorms.forEach(txt => {
            xml += `                <UsedNorm>${escapeXml(txt)}</UsedNorm>\n`;
        });
        xml += `            </UsedNorms>\n`;
    }
    xml += `        </Requirements>\n`;

    // 2.16 AvailableDocuments
    xml += `        <AvailableDocuments>\n`;
    const availDocs = data.availableDocuments || [];
    if (availDocs.length === 0) {
        xml += buildXmlDocumentInfo({ name: "Градостроительный план земельного участка", number: "РФ-77-0-00-0-00-2026-00001", date: "2026-08-15", authorNote: "Уполномоченный орган" }, "doc_avail_1", "            ") + "\n";
    } else {
        availDocs.forEach((d, i) => {
            const docCopy = { ...d };
            if (docCopy.type === "01.99" && /ситуацион|схема\s+расположения\s+границ/i.test(docCopy.name || "")) {
                docCopy.type = "03.99";
            }
            xml += buildXmlDocumentInfo(docCopy, `doc_avail_${i + 1}`, "            ") + "\n";
        });
    }
    xml += `        </AvailableDocuments>\n`;

    xml += `    </Content>\n`;
    xml += `</Document>`;

    return xml;
}
