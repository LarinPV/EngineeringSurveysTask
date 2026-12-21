/**
 * In-browser XML Parser for Engineering Surveys Task (Задание на выполнение инженерных изысканий).
 * Strictly compliant with EngineeringSurveysTask-01-00.xsd.
 * Fully supports client-side XML import without requiring a Python backend.
 */

(function (window) {
    "use strict";

    function getText(node, selector, defaultVal = "") {
        if (!node) return defaultVal;
        const el = node.querySelector(selector);
        return el && el.textContent !== null ? el.textContent.trim() : defaultVal;
    }

    function getTextBlockValue(node, selector, defaultVal = "") {
        if (!node) return defaultVal;
        const tb = node.querySelector(selector);
        if (!tb) return defaultVal;
        const textNodes = tb.querySelectorAll("Text");
        if (textNodes.length > 0) {
            const texts = Array.from(textNodes).map(t => t.textContent.trim()).filter(Boolean);
            if (texts.length > 0) return texts.join("\n");
        }
        return tb.textContent ? tb.textContent.trim() : defaultVal;
    }

    function parseRussianAddress(addrNode) {
        if (!addrNode) return {};
        const ra = addrNode.querySelector("RussianAddress") || addrNode;
        const note = getText(ra, "Note");
        const city = getText(ra, "City");
        const street = getText(ra, "Street");
        const bld = getText(ra, "Building");

        let combinedNote = note;
        if (!combinedNote && (city || street || bld)) {
            combinedNote = [city, street, bld].filter(Boolean).join(", ");
        }

        return {
            regionCode: getText(ra, "RegionCode", "77"),
            postIndex: getText(ra, "PostIndex"),
            oktmoCode: getText(ra, "OKTMOCode", "45382000"),
            oktmoName: getText(ra, "OKTMOName", "муниципальный округ Тверской"),
            note: combinedNote || "125009, г. Москва, ул. Примерная, д. 1",
            city: city,
            street: street,
            building: bld
        };
    }

    function parseOrganization(orgNode) {
        if (!orgNode) return {};
        const data = {
            fullName: getText(orgNode, "FullName"),
            abbreviatedName: getText(orgNode, "AbbreviatedName"),
            ogrn: getText(orgNode, "OGRN"),
            inn: getText(orgNode, "INN"),
            kpp: getText(orgNode, "KPP"),
            noprizNumber: orgNode.getAttribute("NOPRIZNumber") || "",
            email: getText(orgNode, "Email")
        };
        const addrNode = orgNode.querySelector("Address");
        if (addrNode) {
            Object.assign(data, parseRussianAddress(addrNode));
        }
        return data;
    }

    function parseDocumentInfo(docNode) {
        if (!docNode) return {};
        const data = {
            id: docNode.getAttribute("Id") || "doc_1",
            type: docNode.getAttribute("Type") || "01.01",
            name: getText(docNode, "Name"),
            number: getText(docNode, "Number"),
            date: getText(docNode, "Date"),
            authorNote: getText(docNode, "AuthorNote"),
            changes: getText(docNode, "Changes"),
            webLink: getText(docNode, "WebLink")
        };
        const fileEl = docNode.querySelector("File");
        if (fileEl) {
            data.file = {
                name: getText(fileEl, "Name"),
                format: getText(fileEl, "Format"),
                relativePath: getText(fileEl, "RelativePath"),
                checksum: getText(fileEl, "Checksum")
            };
        }
        return data;
    }

    function parseXmlInBrowser(xmlString) {
        const errors = [];
        if (!xmlString || typeof xmlString !== "string") {
            return { success: false, error: "Пустая строка XML", data: null, errors: ["Пустая строка XML"] };
        }

        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlString, "application/xml");
        const parserError = xmlDoc.querySelector("parsererror");
        if (parserError) {
            return {
                success: false,
                error: "Синтаксическая ошибка в XML файле: " + parserError.textContent,
                data: null,
                errors: [parserError.textContent]
            };
        }

        const root = xmlDoc.documentElement;
        if (root.nodeName !== "Document") {
            errors.push("Корневой элемент должен быть <Document>, получено: <" + root.nodeName + ">");
        }

        const data = {
            versionNumber: root.getAttribute("VersionNumber") || "1",
            typeCode: root.getAttribute("TypeCode") || "05.01",
            id: root.getAttribute("Id") || "",
            requisites: {
                date: "",
                number: "",
                securityLabel: "0",
                authors: []
            },
            objectInfo: {
                type: "areal",
                objectStatus: "Проектируемый",
                name: "",
                regionCode: "77",
                oktmoCode: "45382000",
                oktmoName: "муниципальный округ Тверской",
                note: "",
                cadastralDistrict: "",
                cadastralSite: "",
                responsibilityLevel: "нормальный",
                functionsClass: "02.01.001.001",
                functionsFeatures: "",
                dangerousIndustrialObject: "Не относится к опасным производственным объектам",
                fireDangerCategory: "Категория не устанавливается",
                peoplePermanentStay: "да",
                designFeatures: "",
                width: 36,
                length: 60,
                height: 12,
                numberFloors: 2,
                approximateWeight: 3500,
                foundation: {
                    type: "Столбчатый",
                    material: "Железобетон",
                    size: 2.5,
                    depth: 2.5,
                    soilLoad: 200
                },
                siteWidth: 50,
                siteLength: 100,
                shootingScale: "1:500",
                sectionRelief: "0,5"
            },
            surveysInitiationDocuments: [],
            constructionType: "строительство",
            engineeringSurveyTimePeriod: "",
            developer: { organization: {} },
            technicalCustomer: { organization: {} },
            researchers: [],
            purposes: [],
            tasks: [],
            engineeringSurveyStage: "4",
            engineeringSurveyTypes: {
                basic: [],
                special: []
            },
            technogenicImpacts: "",
            ecology: "",
            boundaries: {
                imageType: "png",
                imageData: "",
                imageComment: "Схема границ участка проведения изысканий",
                areas: [],
                linearRoutes: []
            },
            dangerousProcesses: {
                processes: [],
                additional: "",
                permafrost: "нет",
                permafrostAdditional: "",
                specificSoils: [],
                specificSoilsAdditional: ""
            },
            requirements: {
                scientificSupport: "",
                accuracySecurity: "",
                forecast: "",
                suggestions: "",
                insideControlQuality: "",
                outsideControlQuality: "",
                compositionOrderTransfer: "",
                modelFormat: "",
                usedNorms: []
            },
            availableDocuments: [],
            versions: []
        };

        // 1. REQUISITES
        const req = root.querySelector(":scope > Requisites");
        if (req) {
            data.requisites.date = getText(req, "Date");
            data.requisites.number = getText(req, "Number");
            data.requisites.securityLabel = getText(req, "SecurityLabel", "0");

            const authorsEl = req.querySelector(":scope > Authors");
            if (authorsEl) {
                const authorsList = [];
                authorsEl.querySelectorAll(":scope > Author").forEach(authorEl => {
                    const ipNode = authorEl.querySelector(":scope > IndividualEntrepreneur");
                    if (ipNode) {
                        const rpa = ipNode.querySelector(":scope > PostAddress > RussianPostAddress") || ipNode.querySelector(":scope > PostAddress");
                        const addr = parseRussianAddress(rpa);
                        authorsList.push({
                            type: "IndividualEntrepreneur",
                            individualEntrepreneur: {
                                functionalRole: ipNode.getAttribute("FunctionalRole") || "Утверждено",
                                noprizNumber: ipNode.getAttribute("NOPRIZNumber") || "Не требуется",
                                surname: getText(ipNode, "Surname"),
                                name: getText(ipNode, "Name"),
                                patronymic: getText(ipNode, "Patronymic"),
                                ogrnip: getText(ipNode, "OGRNIP"),
                                inn: getText(ipNode, "INN"),
                                email: getText(ipNode, "Email"),
                                ...addr
                            }
                        });
                        return;
                    }
                    const orgNode = authorEl.querySelector(":scope > Organization");
                    const authorItem = {
                        type: "Organization",
                        organization: parseOrganization(orgNode),
                        representatives: []
                    };
                    const repsEl = authorEl.querySelector(":scope > Representatives");
                    if (repsEl) {
                        repsEl.querySelectorAll(":scope > Representative").forEach(rep => {
                            authorItem.representatives.push({
                                functionalRole: rep.getAttribute("FunctionalRole") || "Утверждено",
                                surname: getText(rep, "Surname"),
                                name: getText(rep, "Name"),
                                patronymic: getText(rep, "Patronymic"),
                                position: getText(rep, "Position"),
                                email: getText(rep, "Email")
                            });
                        });
                    }
                    authorsList.push(authorItem);
                });
                data.requisites.authors = authorsList;
            }
        }

        // Versions
        const verEl = root.querySelector(":scope > Versions");
        if (verEl) {
            const vers = [];
            verEl.querySelectorAll(":scope > Version").forEach(v => {
                vers.push({
                    versionNumber: v.getAttribute("VersionNumber") || "1",
                    checksum: v.getAttribute("Checksum") || "",
                    changesDescription: getText(v, "ChangesDescription")
                });
            });
            data.versions = vers;
        }

        // 2. CONTENT
        const content = root.querySelector(":scope > Content");
        if (content) {
            data.constructionType = getText(content, ":scope > ConstructionType", "строительство");
            data.engineeringSurveyTimePeriod = getText(content, ":scope > EngineeringSurveyTimePeriod");
            data.engineeringSurveyStage = getText(content, ":scope > EngineeringSurveyStage", "4");

            // ObjectInfo
            const objInfo = content.querySelector(":scope > ObjectInfo");
            if (objInfo) {
                const oks = objInfo.querySelector(":scope > OKS");
                if (oks) {
                    data.objectInfo.objectId = oks.getAttribute("ObjectID") || "id_oks_1";
                    data.objectInfo.objectStatus = oks.getAttribute("ObjectStatus") || "Проектируемый";

                    const linearOks = oks.querySelector(":scope > LinearOKS");
                    const arealOks = oks.querySelector(":scope > ArealOKS");

                    if (linearOks) {
                        data.objectInfo.type = "linear";
                        data.objectInfo.name = getText(linearOks, "Name");
                        data.objectInfo.length = getText(linearOks, "Length", "5.0");
                        data.objectInfo.responsibilityLevel = getText(linearOks, "ResponsibilityLevel", "нормальный");
                        data.objectInfo.functionsClass = getText(linearOks, "FunctionsClass", "02.01.001.001");

                        if (linearOks.querySelector(":scope > AutomobileRoad")) {
                            data.objectInfo.linearSubType = "AutomobileRoad";
                            data.objectInfo.embankmentHeight = getText(linearOks.querySelector(":scope > AutomobileRoad"), "EmbankmentHeight", "2.0");
                        } else if (linearOks.querySelector(":scope > Pipeline")) {
                            const pl = linearOks.querySelector(":scope > Pipeline");
                            data.objectInfo.linearSubType = "Pipeline";
                            data.objectInfo.layingMethod = getText(pl, "LayingMethod", "подземный");
                            data.objectInfo.materialPipe = getText(pl, "MaterialPipe", "сталь");
                            data.objectInfo.pipeDepth = getText(pl, "PipeDepth");
                            data.objectInfo.pipeDiameter = getText(pl, "PipeDiameter");
                            data.objectInfo.pressure = getText(pl, "Pressure");
                        } else if (linearOks.querySelector(":scope > LinePower")) {
                            const lp = linearOks.querySelector(":scope > LinePower");
                            data.objectInfo.linearSubType = "LinePower";
                            data.objectInfo.foundationType = getText(lp, "FoundationType", "Столбчатый");
                            data.objectInfo.foundationMaterial = getText(lp, "FoundationMaterial", "Железобетон");
                            data.objectInfo.foundationDepth = getText(lp, "FoundationDepth", "2.5");
                        } else if (linearOks.querySelector(":scope > LineCommunication")) {
                            const lc = linearOks.querySelector(":scope > LineCommunication");
                            data.objectInfo.linearSubType = "LineCommunication";
                            data.objectInfo.layingMethod = getText(lc, "LayingMethod", "Подземные");
                            data.objectInfo.materialCable = getText(lc, "MaterialCable", "Медь");
                            data.objectInfo.cableDepth = getText(lc, "CableDepth");
                        } else if (linearOks.querySelector(":scope > LineRailway")) {
                            const lr = linearOks.querySelector(":scope > LineRailway");
                            data.objectInfo.linearSubType = "LineRailway";
                            data.objectInfo.embankmentHeight = getText(lr, "EmbankmentHeight", "2.0");
                            data.objectInfo.sleepersMaterial = getText(lr, "SleepersMaterial", "Железобетон");
                        } else if (linearOks.querySelector(":scope > Bridge")) {
                            const br = linearOks.querySelector(":scope > Bridge");
                            data.objectInfo.linearSubType = "Bridge";
                            data.objectInfo.foundationType = getText(br, "FoundationType", "Свайный");
                            data.objectInfo.foundationMaterial = getText(br, "FoundationMaterial", "Железобетон");
                            data.objectInfo.foundationDepth = getText(br, "FoundationDepth", "12.0");
                        }

                        const plc = linearOks.querySelector(":scope > Placement");
                        if (plc) {
                            Object.assign(data.objectInfo, parseRussianAddress(plc.querySelector(":scope > Address")));
                            data.objectInfo.cadastralDistrict = getText(plc, "CadastralAreas > CadastralDistrict");
                            data.objectInfo.cadastralSite = getText(plc, "CadastralAreas > CadastralSite");
                        }
                    } else if (arealOks) {
                        data.objectInfo.type = "areal";
                        data.objectInfo.name = getText(arealOks, "Name");
                        data.objectInfo.responsibilityLevel = getText(arealOks, "ResponsibilityLevel", "нормальный");
                        data.objectInfo.functionsClass = getText(arealOks, "FunctionsClass", "02.01.001.001");
                        data.objectInfo.functionsFeatures = getText(arealOks, "FunctionsFeatures");
                        data.objectInfo.dangerousIndustrialObject = getText(arealOks, "DangerousIndustrialObject", "Не относится к опасным производственным объектам");
                        data.objectInfo.fireDangerCategory = getText(arealOks, "FireDangerCategory", "Категория не устанавливается");
                        data.objectInfo.peoplePermanentStay = getText(arealOks, "PeoplePermanentStay", "да");
                        data.objectInfo.designFeatures = getTextBlockValue(arealOks, ":scope > DesignFeatures");

                        const planSz = arealOks.querySelector(":scope > PlanSize");
                        if (planSz) {
                            data.objectInfo.width = getText(planSz, "Width");
                            data.objectInfo.length = getText(planSz, "Length");
                            data.objectInfo.height = getText(planSz, "Height");
                        }

                        data.objectInfo.overallHeight = getText(arealOks, "OverallHeight");
                        data.objectInfo.numberFloors = getText(arealOks, "NumberFloors");
                        data.objectInfo.approximateWeight = getText(arealOks, "ApproximateWeight");

                        const found = arealOks.querySelector(":scope > Foundation");
                        if (found) {
                            const pileVal = getText(found, "Load > PileLoad", "");
                            const soilVal = getText(found, "Load > SoilLoad", "");
                            data.objectInfo.foundation = {
                                type: getText(found, "Type", "Столбчатый"),
                                material: getText(found, "SingleMaterial", getText(found, "Material", "Железобетон")),
                                size: getText(found, "Size", "2.5"),
                                depth: getText(found, "Depth", "2.5"),
                                soilLoad: soilVal || pileVal || "200",
                                pileLoad: pileVal || ""
                            };
                        }

                        const plc = arealOks.querySelector(":scope > Placement");
                        if (plc) {
                            Object.assign(data.objectInfo, parseRussianAddress(plc.querySelector(":scope > Address")));
                            data.objectInfo.cadastralDistrict = getText(plc, "CadastralAreas > CadastralDistrict");
                            data.objectInfo.cadastralSite = getText(plc, "CadastralAreas > CadastralSite");
                            data.objectInfo.climaticArea = getText(plc, "ClimaticArea");
                            data.objectInfo.windArea = getText(plc, "WindArea");
                            data.objectInfo.snowArea = getText(plc, "SnowArea");
                            data.objectInfo.seismicity = getText(plc, "Seismicity");
                        }
                    }
                }

                const arObj = objInfo.querySelector(":scope > ArealObject");
                if (arObj) {
                    data.objectInfo.siteWidth = getText(arObj, "PlanSize > Width");
                    data.objectInfo.siteLength = getText(arObj, "PlanSize > Length");
                    data.objectInfo.shootingScale = getText(arObj, "ShootingScale", "1:500");
                    data.objectInfo.sectionRelief = getText(arObj, "SectionRelief", "0,5");
                }

                const linObj = objInfo.querySelector(":scope > LinearObject");
                if (linObj) {
                    data.objectInfo.shootingWidth = getText(linObj, "ShootingWidth", "50");
                    data.objectInfo.shootingScale = getText(linObj, "ShootingScale", "1:1000");
                    data.objectInfo.scalePlanProfile = getText(linObj, "ScalePlanProfile", "1:1000");
                    data.objectInfo.sectionRelief = getText(linObj, "SectionRelief", "0,5");
                }
            }

            // Initiation Docs
            const initDocs = content.querySelector(":scope > SurveysInitiationDocuments");
            if (initDocs) {
                const list = [];
                initDocs.querySelectorAll(":scope > DocumentInfo").forEach(d => {
                    list.push(parseDocumentInfo(d));
                });
                data.surveysInitiationDocuments = list;
            }

            // Developers / TechnicalCustomers
            const devList = [];
            content.querySelectorAll(":scope > Developer").forEach(devNode => {
                const personNode = devNode.querySelector(":scope > Person");
                if (personNode) {
                    const rpa = personNode.querySelector(":scope > PostAddress > RussianPostAddress") || personNode.querySelector(":scope > PostAddress");
                    const addr = parseRussianAddress(rpa);
                    devList.push({
                        type: "Person",
                        person: {
                            surname: getText(personNode, "Surname"),
                            name: getText(personNode, "Name"),
                            patronymic: getText(personNode, "Patronymic"),
                            email: getText(personNode, "Email"),
                            ...addr
                        }
                    });
                    return;
                }
                const orgNode = devNode.querySelector(":scope > Organization");
                if (orgNode) {
                    devList.push({ type: "Organization", organization: parseOrganization(orgNode) });
                }
            });
            data.developers = devList;
            if (devList.length > 0) data.developer = devList[0];

            const tcList = [];
            content.querySelectorAll(":scope > TechnicalCustomer").forEach(tcNode => {
                const orgNode = tcNode.querySelector(":scope > Organization");
                if (orgNode) {
                    tcList.push({ organization: parseOrganization(orgNode) });
                }
            });
            data.technicalCustomers = tcList;
            if (tcList.length > 0) data.technicalCustomer = tcList[0];

            // Researchers
            const resContainer = content.querySelector(":scope > Researchers");
            if (resContainer) {
                const resList = [];
                resContainer.querySelectorAll(":scope > Researcher").forEach(r => {
                    const rItem = { organization: parseOrganization(r.querySelector(":scope > Organization")), contract: {} };
                    const cNode = r.querySelector(":scope > Contract");
                    if (cNode) {
                        rItem.contract = {
                            number: getText(cNode, "Number"),
                            date: getText(cNode, "Date")
                        };
                        const cfEl = cNode.querySelector(":scope > File");
                        if (cfEl) {
                            rItem.contract.file = {
                                name: getText(cfEl, "Name"),
                                format: getText(cfEl, "Format"),
                                relativePath: getText(cfEl, "RelativePath"),
                                checksum: getText(cfEl, "Checksum")
                            };
                        }
                    }
                    resList.push(rItem);
                });
                data.researchers = resList;
            }

            // Purposes & Tasks
            const purposesEl = content.querySelector(":scope > Purposes");
            if (purposesEl) {
                data.purposes = Array.from(purposesEl.querySelectorAll(":scope > Purpose")).map(p => p.textContent.trim()).filter(Boolean);
            }

            const tasksEl = content.querySelector(":scope > Tasks");
            if (tasksEl) {
                data.tasks = Array.from(tasksEl.querySelectorAll(":scope > Task")).map(t => t.textContent.trim()).filter(Boolean);
            }

            // Engineering Survey Types
            const surveyTypesEl = content.querySelector(":scope > EngineeringSurveyTypes");
            if (surveyTypesEl) {
                const basicList = [];
                surveyTypesEl.querySelectorAll(":scope > BasicEngineeringSurvey").forEach(b => {
                    basicList.push({
                        type: getText(b, "BasicEngineeringSurveyType", "1"),
                        purposes: Array.from(b.querySelectorAll("Purposes > Purpose")).map(p => p.textContent.trim()).filter(Boolean),
                        tasks: Array.from(b.querySelectorAll("Tasks > Task")).map(t => t.textContent.trim()).filter(Boolean),
                        additionalRequirements: getTextBlockValue(b, "AdditionalRequirements")
                    });
                });
                data.engineeringSurveyTypes.basic = basicList;

                const specialList = [];
                surveyTypesEl.querySelectorAll(":scope > SpecialEngineeringSurvey").forEach(s => {
                    specialList.push({
                        type: getText(s, "SpecialEngineeringSurveyType", "6"),
                        purposes: Array.from(s.querySelectorAll("Purposes > Purpose")).map(p => p.textContent.trim()).filter(Boolean),
                        tasks: Array.from(s.querySelectorAll("Tasks > Task")).map(t => t.textContent.trim()).filter(Boolean),
                        additionalRequirements: getTextBlockValue(s, "AdditionalRequirements")
                    });
                });
                data.engineeringSurveyTypes.special = specialList;
            }

            // Technogenic Impacts & Ecology
            data.technogenicImpacts = getTextBlockValue(content, ":scope > TechnogenicImpacts");
            data.ecology = getTextBlockValue(content, ":scope > Ecology > ExistingPollutionSources") || getTextBlockValue(content, ":scope > Ecology > Description");

            // Boundaries
            const boundsEl = content.querySelector(":scope > BoundariesArealLinear");
            if (boundsEl) {
                const imgEl = boundsEl.querySelector(":scope > AreasImages > Image");
                if (imgEl) {
                    data.boundaries.imageType = imgEl.getAttribute("Type") || "png";
                    data.boundaries.imageData = getText(imgEl, "ImageData");
                    data.boundaries.imageComment = getText(imgEl, "Comment");
                }

                const areasEl = boundsEl.querySelector(":scope > Areas");
                if (areasEl) {
                    const areasList = [];
                    areasEl.querySelectorAll(":scope > Area").forEach(ar => {
                        const coordSys = ar.querySelector(":scope > CoordinateAndHeightSystem");
                        let sysType = "Regional";
                        let csName = "МСК-77";
                        let hsName = "Балтийская 1977";

                        if (coordSys) {
                            if (coordSys.querySelector("State")) {
                                sysType = "State";
                                csName = "ГСК-2011";
                            } else if (coordSys.querySelector("Local")) {
                                sysType = "Local";
                                const loc = coordSys.querySelector("Local");
                                csName = loc.getAttribute("Name") || "Условная";
                                hsName = loc.getAttribute("HeightSystem") || "Условная";
                            } else if (coordSys.querySelector("Regional")) {
                                sysType = "Regional";
                                const reg = coordSys.querySelector("Regional");
                                csName = reg.getAttribute("Name") || "МСК-77";
                            }
                        }

                        const points = [];
                        ar.querySelectorAll(":scope > Point").forEach(pt => {
                            points.push({
                                x: pt.getAttribute("CoordinateX") || "",
                                y: pt.getAttribute("CoordinateY") || ""
                            });
                        });

                        areasList.push({
                            name: ar.getAttribute("Name") || "",
                            systemType: sysType,
                            coordSysName: csName,
                            heightSysName: hsName,
                            points: points
                        });
                    });
                    data.boundaries.areas = areasList;
                }

                const linearRoutesEl = boundsEl.querySelector(":scope > LinearRoutes");
                if (linearRoutesEl) {
                    const routesList = [];
                    linearRoutesEl.querySelectorAll(":scope > LinearRoute").forEach(lr => {
                        const coordSys = lr.querySelector(":scope > CoordinateAndHeightSystem");
                        let sysType = "Regional";
                        let csName = "МСК-77";
                        let hsName = "Балтийская 1977";

                        if (coordSys) {
                            if (coordSys.querySelector("State")) {
                                sysType = "State";
                                csName = "ГСК-2011";
                            } else if (coordSys.querySelector("Local")) {
                                sysType = "Local";
                                const loc = coordSys.querySelector("Local");
                                csName = loc.getAttribute("Name") || "Условная";
                                hsName = loc.getAttribute("HeightSystem") || "Условная";
                            } else if (coordSys.querySelector("Regional")) {
                                sysType = "Regional";
                                const reg = coordSys.querySelector("Regional");
                                csName = reg.getAttribute("Name") || "МСК-77";
                                hsName = reg.getAttribute("HeightSystem") || "Балтийская 1977";
                            }
                        }

                        const sp = lr.querySelector(":scope > StartPoint");
                        const fp = lr.querySelector(":scope > FinishPoint");
                        const mps = lr.querySelectorAll(":scope > MiddlePoint");
                        routesList.push({
                            name: lr.getAttribute("Name") || "",
                            systemType: sysType,
                            coordSysName: csName,
                            heightSysName: hsName,
                            startPoint: sp ? { x: sp.getAttribute("CoordinateX") || "", y: sp.getAttribute("CoordinateY") || "" } : {},
                            finishPoint: fp ? { x: fp.getAttribute("CoordinateX") || "", y: fp.getAttribute("CoordinateY") || "" } : {},
                            middlePoints: Array.from(mps).map(m => ({ x: m.getAttribute("CoordinateX") || "", y: m.getAttribute("CoordinateY") || "" }))
                        });
                    });
                    data.boundaries.linearRoutes = routesList;
                }
            }

            // Dangerous Natural Processes
            const dangEl = content.querySelector(":scope > DangerousNaturalProcesses");
            if (dangEl) {
                const procs = dangEl.querySelectorAll("DangerousNaturalProcesses > Process");
                data.dangerousProcesses.processes = Array.from(procs).map(p => p.textContent.trim()).filter(Boolean);
                data.dangerousProcesses.additional = getTextBlockValue(dangEl, ":scope > DangerousNaturalProcessesAdditional");
                data.dangerousProcesses.permafrost = getText(dangEl, ":scope > PermafrostSoils", "нет");
                data.dangerousProcesses.permafrostAdditional = getTextBlockValue(dangEl, ":scope > PermafrostSoilsAdditional");

                const soils = dangEl.querySelectorAll("SpecificSoils > Soil");
                data.dangerousProcesses.specificSoils = Array.from(soils).map(s => s.textContent.trim()).filter(Boolean);
                data.dangerousProcesses.specificSoilsAdditional = getTextBlockValue(dangEl, ":scope > SpecificSoilsAdditional");
            }

            // Requirements
            const reqsEl = content.querySelector(":scope > Requirements");
            if (reqsEl) {
                data.requirements.scientificSupport = getTextBlockValue(reqsEl, ":scope > ScientificSupport");
                data.requirements.accuracySecurity = getTextBlockValue(reqsEl, ":scope > AccuracySecurity");
                data.requirements.forecast = getTextBlockValue(reqsEl, ":scope > ForecastChangesNaturalConditions");
                data.requirements.suggestions = getTextBlockValue(reqsEl, ":scope > SuggestionsRecommendation");
                data.requirements.insideControlQuality = getTextBlockValue(reqsEl, "ControlQuality > InsideControlQuality");
                const ocqEl = reqsEl.querySelector("ControlQuality > OutsideControlQuality");
                const ocDesc = ocqEl ? getTextBlockValue(ocqEl, ":scope > Description") : "";
                data.requirements.outsideControlQuality = ocDesc;
                const ocObj = { type: "", description: ocDesc, representative: { surname: "", name: "", patronymic: "", email: "" }, organization: {} };
                if (ocqEl) {
                    const ctrlTag = ["DeveloperControl", "TechnicalCustomerControl", "OutsideOrganizationControl"]
                        .find(tag => ocqEl.querySelector(`:scope > ${tag}`));
                    if (ctrlTag) {
                        const ctrlEl = ocqEl.querySelector(`:scope > ${ctrlTag}`);
                        ocObj.type = ctrlTag;
                        const repEl = ctrlEl.querySelector(":scope > Representative");
                        if (repEl) {
                            ocObj.representative = {
                                surname: getText(repEl, "Surname"),
                                name: getText(repEl, "Name"),
                                patronymic: getText(repEl, "Patronymic"),
                                email: getText(repEl, "Email")
                            };
                        }
                        if (ctrlTag === "OutsideOrganizationControl") {
                            const orgEl = ctrlEl.querySelector(":scope > Organization");
                            if (orgEl) {
                                ocObj.organization = parseOrganization(orgEl);
                            }
                        }
                    }
                }
                data.requirements.outsideControl = ocObj;
                data.requirements.compositionOrderTransfer = getTextBlockValue(reqsEl, ":scope > CompositionOrderTransfer");
                data.requirements.modelFormat = getTextBlockValue(reqsEl, ":scope > ModelFormat");

                const norms = [];
                reqsEl.querySelectorAll("UsedNorms > UsedNorm").forEach(un => {
                    const raw = un.textContent ? un.textContent.trim() : "";
                    if (raw) {
                        norms.push({ name: raw, details: "" });
                    }
                });
                data.requirements.usedNorms = norms;
            }

            // Available Documents
            const availEl = content.querySelector(":scope > AvailableDocuments");
            if (availEl) {
                const list = [];
                availEl.querySelectorAll(":scope > DocumentInfo").forEach(d => {
                    list.push(parseDocumentInfo(d));
                });
                data.availableDocuments = list;
            }
        }

        return {
            success: true,
            data: data,
            errors: errors
        };
    }

    // Expose to window
    window.parseXmlInBrowser = parseXmlInBrowser;

})(typeof window !== "undefined" ? window : globalThis);
