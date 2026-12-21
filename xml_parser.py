"""
Module for parsing XML documents compliant with EngineeringSurveysTask-01-00.xsd
into the JSON/Dict form model.
"""
import xml.etree.ElementTree as ET
import xmlschema
import os

SCHEMA_PATH = os.path.join(os.path.dirname(__file__), "EngineeringSurveysTask-01-00.xsd")

def get_text(node, path, default=""):
    if node is None:
        return default
    el = node.find(path)
    return el.text.strip() if el is not None and el.text else default

def get_text_block_value(node, path, default=""):
    if node is None:
        return default
    tb = node.find(path)
    if tb is None:
        return default
    # tTextBlock contains <Text> or simple text or <SubTitle>
    texts = [t.text.strip() for t in tb.findall(".//Text") if t.text]
    if texts:
        return "\n".join(texts)
    # direct text fallback
    return tb.text.strip() if tb.text else default

def parse_russian_address(addr_node):
    if addr_node is None:
        return {}
    ra = addr_node.find("RussianAddress")
    if ra is None:
        ra = addr_node # sometimes address directly is RussianAddress
    
    note = get_text(ra, "Note")
    city = get_text(ra, "City")
    street = get_text(ra, "Street")
    bld = get_text(ra, "Building")
    
    combined_note = note
    if not combined_note and (city or street or bld):
        parts = [p for p in [city, street, bld] if p]
        combined_note = ", ".join(parts)
        
    return {
        "regionCode": get_text(ra, "RegionCode", "77"),
        "postIndex": get_text(ra, "PostIndex"),
        "oktmoCode": get_text(ra, "OKTMOCode", "45382000"),
        "oktmoName": get_text(ra, "OKTMOName", "муниципальный округ Тверской"),
        "note": combined_note or "г. Москва",
        "city": city,
        "street": street,
        "building": bld
    }

def parse_organization(org_node):
    if org_node is None:
        return {}
    data = {
        "fullName": get_text(org_node, "FullName"),
        "abbreviatedName": get_text(org_node, "AbbreviatedName"),
        "ogrn": get_text(org_node, "OGRN"),
        "inn": get_text(org_node, "INN"),
        "kpp": get_text(org_node, "KPP"),
        "noprizNumber": org_node.get("NOPRIZNumber", ""),
        "email": get_text(org_node, "Email")
    }
    addr_node = org_node.find("Address")
    if addr_node is not None:
        data.update(parse_russian_address(addr_node))
    return data

def parse_document_info(doc_node):
    if doc_node is None:
        return {}
    data = {
        "id": doc_node.get("Id", "doc_1"),
        "type": doc_node.get("Type", "01.01"),
        "name": get_text(doc_node, "Name"),
        "number": get_text(doc_node, "Number"),
        "date": get_text(doc_node, "Date"),
        "authorNote": get_text(doc_node, "AuthorNote"),
        "changes": get_text(doc_node, "Changes"),
        "webLink": get_text(doc_node, "WebLink")
    }
    file_el = doc_node.find("File")
    if file_el is not None:
        data["file"] = {
            "name": get_text(file_el, "Name"),
            "format": get_text(file_el, "Format"),
            "relativePath": get_text(file_el, "RelativePath"),
            "checksum": get_text(file_el, "Checksum")
        }
    return data

def parse_xml(xml_content_or_path):
    """
    Parses XML content or file path into the full data dictionary.
    Returns (data_dict, validation_errors_list).
    """
    if os.path.exists(xml_content_or_path):
        with open(xml_content_or_path, "r", encoding="utf-8") as f:
            xml_str = f.read()
    else:
        xml_str = xml_content_or_path

    # Schema validation
    validation_errors = []
    try:
        if os.path.exists(SCHEMA_PATH):
            schema = xmlschema.XMLSchema11(SCHEMA_PATH)
            for err in schema.iter_errors(xml_str):
                validation_errors.append(str(err.message))
    except Exception as ex:
        validation_errors.append(f"Ошибка проверки схемы: {ex}")

    root = ET.fromstring(xml_str)
    
    data = {
        "versionNumber": root.get("VersionNumber", "1"),
        "typeCode": root.get("TypeCode", "05.01"),
        "id": root.get("Id", ""),
        "requisites": {
            "date": "",
            "number": "",
            "securityLabel": "0",
            "authors": []
        },
        "objectInfo": {
            "type": "areal",
            "objectStatus": "Проектируемый",
            "name": "",
            "regionCode": "77",
            "oktmoCode": "45382000",
            "oktmoName": "муниципальный округ Тверской",
            "note": "",
            "cadastralDistrict": "",
            "cadastralSite": "",
            "responsibilityLevel": "нормальный",
            "functionsClass": "02.01.001.001",
            "functionsFeatures": "",
            "dangerousIndustrialObject": "Не относится к опасным производственным объектам",
            "fireDangerCategory": "Категория не устанавливается",
            "peoplePermanentStay": "да",
            "designFeatures": "",
            "width": 36,
            "length": 60,
            "height": 12,
            "numberFloors": 2,
            "approximateWeight": 3500,
            "foundation": {
                "type": "Столбчатый",
                "material": "Железобетон",
                "size": 2.5,
                "depth": 2.5,
                "soilLoad": 200
            },
            "siteWidth": 50,
            "siteLength": 100,
            "shootingScale": "1:500",
            "sectionRelief": "0,5"
        },
        "surveysInitiationDocuments": [],
        "constructionType": "строительство",
        "engineeringSurveyTimePeriod": "",
        "developer": {"organization": {}},
        "technicalCustomer": {"organization": {}},
        "researchers": [],
        "purposes": [],
        "tasks": [],
        "engineeringSurveyStage": "4",
        "engineeringSurveyTypes": {
            "basic": [],
            "special": []
        },
        "technogenicImpacts": "",
        "ecology": "",
        "boundaries": {
            "imageType": "png",
            "imageData": "",
            "imageComment": "Схема границ участка проведения изысканий",
            "areas": [],
            "linearRoutes": []
        },
        "dangerousProcesses": {
            "processes": [],
            "additional": "",
            "permafrost": "нет",
            "permafrostAdditional": "",
            "specificSoils": [],
            "specificSoilsAdditional": ""
        },
        "requirements": {
            "scientificSupport": "",
            "accuracySecurity": "",
            "forecast": "",
            "suggestions": "",
            "insideControlQuality": "",
            "outsideControlQuality": "",
            "compositionOrderTransfer": "",
            "modelFormat": "",
            "usedNorms": []
        },
        "availableDocuments": [],
        "versions": []
    }

    # 1. REQUISITES
    req = root.find("Requisites")
    if req is not None:
        data["requisites"]["date"] = get_text(req, "Date")
        data["requisites"]["number"] = get_text(req, "Number")
        data["requisites"]["securityLabel"] = get_text(req, "SecurityLabel", "0")
        
        authors_el = req.find("Authors")
        if authors_el is not None:
            authors_list = []
            for author_el in authors_el.findall("Author"):
                ip_node = author_el.find("IndividualEntrepreneur")
                if ip_node is not None:
                    rpa = ip_node.find("PostAddress/RussianPostAddress")
                    if rpa is None:
                        rpa = ip_node.find("PostAddress")
                    addr = parse_russian_address(rpa) if rpa is not None else {}
                    ip_obj = {
                        "functionalRole": ip_node.get("FunctionalRole", "Утверждено"),
                        "noprizNumber": ip_node.get("NOPRIZNumber", "Не требуется"),
                        "surname": get_text(ip_node, "Surname"),
                        "name": get_text(ip_node, "Name"),
                        "patronymic": get_text(ip_node, "Patronymic"),
                        "ogrnip": get_text(ip_node, "OGRNIP"),
                        "inn": get_text(ip_node, "INN"),
                        "email": get_text(ip_node, "Email"),
                    }
                    ip_obj.update(addr)
                    authors_list.append({
                        "type": "IndividualEntrepreneur",
                        "individualEntrepreneur": ip_obj,
                    })
                    continue
                org_node = author_el.find("Organization")
                author_item = {
                    "type": "Organization",
                    "organization": parse_organization(org_node),
                    "representatives": []
                }
                reps_el = author_el.find("Representatives")
                if reps_el is not None:
                    for rep in reps_el.findall("Representative"):
                        author_item["representatives"].append({
                            "functionalRole": rep.get("FunctionalRole", "Утверждено"),
                            "surname": get_text(rep, "Surname"),
                            "name": get_text(rep, "Name"),
                            "patronymic": get_text(rep, "Patronymic"),
                            "position": get_text(rep, "Position"),
                            "email": get_text(rep, "Email")
                        })
                authors_list.append(author_item)
            data["requisites"]["authors"] = authors_list

    # Versions
    ver_el = root.find("Versions")
    if ver_el is not None:
        vers = []
        for v in ver_el.findall("Version"):
            vers.append({
                "versionNumber": v.get("VersionNumber", "1"),
                "checksum": v.get("Checksum", ""),
                "changesDescription": get_text(v, "ChangesDescription")
            })
        data["versions"] = vers

    # 2. CONTENT
    content = root.find("Content")
    if content is not None:
        # ConstructionType
        data["constructionType"] = get_text(content, "ConstructionType", "строительство")
        data["engineeringSurveyTimePeriod"] = get_text(content, "EngineeringSurveyTimePeriod")
        data["engineeringSurveyStage"] = get_text(content, "EngineeringSurveyStage", "4")

        # ObjectInfo
        obj_info = content.find("ObjectInfo")
        if obj_info is not None:
            oks = obj_info.find("OKS")
            if oks is not None:
                data["objectInfo"]["objectId"] = oks.get("ObjectID", "id_oks_1")
                data["objectInfo"]["objectStatus"] = oks.get("ObjectStatus", "Проектируемый")
                
                areal_oks = oks.find("ArealOKS")
                linear_oks = oks.find("LinearOKS")
                
                if linear_oks is not None:
                    data["objectInfo"]["type"] = "linear"
                    data["objectInfo"]["name"] = get_text(linear_oks, "Name")
                    data["objectInfo"]["length"] = get_text(linear_oks, "Length", "5.0")
                    data["objectInfo"]["responsibilityLevel"] = get_text(linear_oks, "ResponsibilityLevel", "нормальный")
                    data["objectInfo"]["functionsClass"] = get_text(linear_oks, "FunctionsClass", "02.01.001.001")
                    
                    # Subtype
                    if linear_oks.find("AutomobileRoad") is not None:
                        data["objectInfo"]["linearSubType"] = "AutomobileRoad"
                        data["objectInfo"]["embankmentHeight"] = get_text(linear_oks.find("AutomobileRoad"), "EmbankmentHeight", "2.0")
                    elif linear_oks.find("Pipeline") is not None:
                        pl = linear_oks.find("Pipeline")
                        data["objectInfo"]["linearSubType"] = "Pipeline"
                        data["objectInfo"]["layingMethod"] = get_text(pl, "LayingMethod", "подземный")
                        data["objectInfo"]["materialPipe"] = get_text(pl, "MaterialPipe", "сталь")
                        data["objectInfo"]["pipeDepth"] = get_text(pl, "PipeDepth")
                        data["objectInfo"]["pipeDiameter"] = get_text(pl, "PipeDiameter")
                        data["objectInfo"]["pressure"] = get_text(pl, "Pressure")
                    elif linear_oks.find("LinePower") is not None:
                        lp = linear_oks.find("LinePower")
                        data["objectInfo"]["linearSubType"] = "LinePower"
                        data["objectInfo"]["foundationType"] = get_text(lp, "FoundationType", "Столбчатый")
                        data["objectInfo"]["foundationMaterial"] = get_text(lp, "FoundationMaterial", "Железобетон")
                        data["objectInfo"]["foundationDepth"] = get_text(lp, "FoundationDepth", "2.5")
                    elif linear_oks.find("LineCommunication") is not None:
                        lc = linear_oks.find("LineCommunication")
                        data["objectInfo"]["linearSubType"] = "LineCommunication"
                        data["objectInfo"]["layingMethod"] = get_text(lc, "LayingMethod", "Подземные")
                        data["objectInfo"]["materialCable"] = get_text(lc, "MaterialCable", "Медь")
                        data["objectInfo"]["cableDepth"] = get_text(lc, "CableDepth")
                    elif linear_oks.find("LineRailway") is not None:
                        lr = linear_oks.find("LineRailway")
                        data["objectInfo"]["linearSubType"] = "LineRailway"
                        data["objectInfo"]["embankmentHeight"] = get_text(lr, "EmbankmentHeight", "2.0")
                        data["objectInfo"]["sleepersMaterial"] = get_text(lr, "SleepersMaterial", "Железобетон")
                    elif linear_oks.find("Bridge") is not None:
                        br = linear_oks.find("Bridge")
                        data["objectInfo"]["linearSubType"] = "Bridge"
                        data["objectInfo"]["foundationType"] = get_text(br, "FoundationType", "Свайный")
                        data["objectInfo"]["foundationMaterial"] = get_text(br, "FoundationMaterial", "Железобетон")
                        data["objectInfo"]["foundationDepth"] = get_text(br, "FoundationDepth", "12.0")
                        
                    # Placement
                    plc = linear_oks.find("Placement")
                    if plc is not None:
                        data["objectInfo"].update(parse_russian_address(plc.find("Address")))
                        data["objectInfo"]["cadastralDistrict"] = get_text(plc, "CadastralAreas/CadastralDistrict")
                        data["objectInfo"]["cadastralSite"] = get_text(plc, "CadastralAreas/CadastralSite")
                
                elif areal_oks is not None:
                    data["objectInfo"]["type"] = "areal"
                    data["objectInfo"]["name"] = get_text(areal_oks, "Name")
                    data["objectInfo"]["responsibilityLevel"] = get_text(areal_oks, "ResponsibilityLevel", "нормальный")
                    data["objectInfo"]["functionsClass"] = get_text(areal_oks, "FunctionsClass", "02.01.001.001")
                    data["objectInfo"]["functionsFeatures"] = get_text(areal_oks, "FunctionsFeatures")
                    data["objectInfo"]["dangerousIndustrialObject"] = get_text(areal_oks, "DangerousIndustrialObject", "Не относится к опасным производственным объектам")
                    data["objectInfo"]["fireDangerCategory"] = get_text(areal_oks, "FireDangerCategory", "Категория не устанавливается")
                    data["objectInfo"]["peoplePermanentStay"] = get_text(areal_oks, "PeoplePermanentStay", "да")
                    data["objectInfo"]["designFeatures"] = get_text_block_value(areal_oks, "DesignFeatures")
                    
                    plan_sz = areal_oks.find("PlanSize")
                    if plan_sz is not None:
                        data["objectInfo"]["width"] = get_text(plan_sz, "Width")
                        data["objectInfo"]["length"] = get_text(plan_sz, "Length")
                        data["objectInfo"]["height"] = get_text(plan_sz, "Height")
                        
                    data["objectInfo"]["overallHeight"] = get_text(areal_oks, "OverallHeight")
                    data["objectInfo"]["numberFloors"] = get_text(areal_oks, "NumberFloors")
                    data["objectInfo"]["approximateWeight"] = get_text(areal_oks, "ApproximateWeight")
                    
                    found = areal_oks.find("Foundation")
                    if found is not None:
                        data["objectInfo"]["foundation"] = {
                            "type": get_text(found, "Type", "Столбчатый"),
                            "material": get_text(found, "SingleMaterial", "Железобетон"),
                            "size": get_text(found, "Size", "2.5"),
                            "depth": get_text(found, "Depth", "2.5"),
                            "soilLoad": get_text(found, "Load/SoilLoad", "200")
                        }
                        
                    plc = areal_oks.find("Placement")
                    if plc is not None:
                        data["objectInfo"].update(parse_russian_address(plc.find("Address")))
                        data["objectInfo"]["cadastralDistrict"] = get_text(plc, "CadastralAreas/CadastralDistrict")
                        data["objectInfo"]["cadastralSite"] = get_text(plc, "CadastralAreas/CadastralSite")
                        data["objectInfo"]["climaticArea"] = get_text(plc, "ClimaticArea")
                        data["objectInfo"]["windArea"] = get_text(plc, "WindArea")
                        data["objectInfo"]["snowArea"] = get_text(plc, "SnowArea")
                        data["objectInfo"]["seismicity"] = get_text(plc, "Seismicity")

            # ArealObject / LinearObject
            ar_obj = obj_info.find("ArealObject")
            if ar_obj is not None:
                data["objectInfo"]["siteWidth"] = get_text(ar_obj, "PlanSize/Width")
                data["objectInfo"]["siteLength"] = get_text(ar_obj, "PlanSize/Length")
                data["objectInfo"]["shootingScale"] = get_text(ar_obj, "ShootingScale", "1:500")
                data["objectInfo"]["sectionRelief"] = get_text(ar_obj, "SectionRelief", "0,5")
            
            lin_obj = obj_info.find("LinearObject")
            if lin_obj is not None:
                data["objectInfo"]["shootingWidth"] = get_text(lin_obj, "ShootingWidth", "50")
                data["objectInfo"]["shootingScale"] = get_text(lin_obj, "ShootingScale", "1:1000")
                data["objectInfo"]["scalePlanProfile"] = get_text(lin_obj, "ScalePlanProfile", "1:1000")
                data["objectInfo"]["sectionRelief"] = get_text(lin_obj, "SectionRelief", "0,5")

        # SurveysInitiationDocuments
        init_docs = content.find("SurveysInitiationDocuments")
        if init_docs is not None:
            data["surveysInitiationDocuments"] = [parse_document_info(d) for d in init_docs.findall("DocumentInfo")]

        # Developers / TechnicalCustomers
        dev_list = []
        for dev_node in content.findall("Developer"):
            person_node = dev_node.find("Person")
            if person_node is not None:
                rpa = person_node.find("PostAddress/RussianPostAddress")
                if rpa is None:
                    rpa = person_node.find("PostAddress")
                addr = parse_russian_address(rpa) if rpa is not None else {}
                p_obj = {
                    "surname": get_text(person_node, "Surname"),
                    "name": get_text(person_node, "Name"),
                    "patronymic": get_text(person_node, "Patronymic"),
                    "email": get_text(person_node, "Email"),
                }
                p_obj.update(addr)
                dev_list.append({"type": "Person", "person": p_obj})
            elif dev_node.find("Organization") is not None:
                dev_list.append({"type": "Organization", "organization": parse_organization(dev_node.find("Organization"))})
        data["developers"] = dev_list
        if dev_list:
            data["developer"] = dev_list[0]
            
        tc_list = []
        for tc_node in content.findall("TechnicalCustomer"):
            if tc_node.find("Organization") is not None:
                tc_list.append({"organization": parse_organization(tc_node.find("Organization"))})
        data["technicalCustomers"] = tc_list
        if tc_list:
            data["technicalCustomer"] = tc_list[0]

        # Researchers
        res_container = content.find("Researchers")
        if res_container is not None:
            res_list = []
            for r in res_container.findall("Researcher"):
                r_item = {"organization": parse_organization(r.find("Organization")), "contract": {}}
                c_node = r.find("Contract")
                if c_node is not None:
                    r_item["contract"] = {
                        "number": get_text(c_node, "Number"),
                        "date": get_text(c_node, "Date")
                    }
                res_list.append(r_item)
            data["researchers"] = res_list

        # Purposes & Tasks
        data["purposes"] = [p.text.strip() for p in content.findall("Purposes/Purpose") if p.text]
        data["tasks"] = [t.text.strip() for t in content.findall("Tasks/Task") if t.text]

        # Survey Types
        survey_types_el = content.find("EngineeringSurveyTypes")
        if survey_types_el is not None:
            basic_list = []
            for b in survey_types_el.findall("BasicEngineeringSurvey"):
                basic_list.append({
                    "type": get_text(b, "BasicEngineeringSurveyType", "1"),
                    "purposes": [p.text.strip() for p in b.findall("Purposes/Purpose") if p.text],
                    "tasks": [t.text.strip() for t in b.findall("Tasks/Task") if t.text],
                    "additionalRequirements": get_text_block_value(b, "AdditionalRequirements")
                })
            data["engineeringSurveyTypes"]["basic"] = basic_list
            
            special_list = []
            for s in survey_types_el.findall("SpecialEngineeringSurvey"):
                special_list.append({
                    "type": get_text(s, "SpecialEngineeringSurveyType", "6"),
                    "purposes": [p.text.strip() for p in s.findall("Purposes/Purpose") if p.text],
                    "tasks": [t.text.strip() for t in s.findall("Tasks/Task") if t.text],
                    "additionalRequirements": get_text_block_value(s, "AdditionalRequirements")
                })
            data["engineeringSurveyTypes"]["special"] = special_list

        # Technogenic & Ecology
        data["technogenicImpacts"] = get_text_block_value(content, "TechnogenicImpacts")
        data["ecology"] = get_text_block_value(content, "Ecology/Description")

        # Boundaries
        bounds_el = content.find("BoundariesArealLinear")
        if bounds_el is not None:
            img_el = bounds_el.find("AreasImages/Image")
            if img_el is not None:
                data["boundaries"]["imageType"] = img_el.get("Type", "png")
                data["boundaries"]["imageData"] = get_text(img_el, "ImageData")
                data["boundaries"]["imageComment"] = get_text(img_el, "Comment")

            areas_list = []
            for ar in bounds_el.findall("Areas/Area"):
                coord_sys = ar.find("CoordinateAndHeightSystem")
                sys_type = "Regional"
                cs_name = "МСК-77"
                hs_name = "Балтийская 1977"
                if coord_sys is not None:
                    if coord_sys.find("State") is not None:
                        sys_type = "State"
                        cs_name = "ГСК-2011"
                    elif coord_sys.find("Local") is not None:
                        sys_type = "Local"
                        loc = coord_sys.find("Local")
                        cs_name = loc.get("Name", "Условная")
                        hs_name = loc.get("HeightSystem", "Условная")
                    elif coord_sys.find("Regional") is not None:
                        sys_type = "Regional"
                        reg = coord_sys.find("Regional")
                        cs_name = reg.get("Name", "МСК-77")
                        
                points = []
                for pt in ar.findall("Point"):
                    points.append({
                        "x": pt.get("CoordinateX", ""),
                        "y": pt.get("CoordinateY", "")
                    })
                areas_list.append({
                    "name": ar.get("Name", ""),
                    "systemType": sys_type,
                    "coordSysName": cs_name,
                    "heightSysName": hs_name,
                    "points": points
                })
            data["boundaries"]["areas"] = areas_list

            linear_routes = []
            for lr in bounds_el.findall("LinearRoutes/LinearRoute"):
                coord_sys = lr.find("CoordinateAndHeightSystem")
                sys_type = "Regional"
                cs_name = "МСК-77"
                hs_name = "Балтийская 1977"
                if coord_sys is not None:
                    if coord_sys.find("State") is not None:
                        sys_type = "State"
                        cs_name = "ГСК-2011"
                    elif coord_sys.find("Local") is not None:
                        sys_type = "Local"
                        loc = coord_sys.find("Local")
                        cs_name = loc.get("Name", "Условная")
                        hs_name = loc.get("HeightSystem", "Условная")
                    elif coord_sys.find("Regional") is not None:
                        sys_type = "Regional"
                        reg = coord_sys.find("Regional")
                        cs_name = reg.get("Name", "МСК-77")
                        hs_name = reg.get("HeightSystem", "Балтийская 1977")

                sp = lr.find("StartPoint")
                fp = lr.find("FinishPoint")
                mps = lr.findall("MiddlePoint")
                linear_routes.append({
                    "name": lr.get("Name", ""),
                    "systemType": sys_type,
                    "coordSysName": cs_name,
                    "heightSysName": hs_name,
                    "startPoint": {"x": sp.get("CoordinateX", ""), "y": sp.get("CoordinateY", "")} if sp is not None else {},
                    "finishPoint": {"x": fp.get("CoordinateX", ""), "y": fp.get("CoordinateY", "")} if fp is not None else {},
                    "middlePoints": [{"x": m.get("CoordinateX", ""), "y": m.get("CoordinateY", "")} for m in mps]
                })
            data["boundaries"]["linearRoutes"] = linear_routes

        # DangerousProcesses
        dang_el = content.find("DangerousNaturalProcesses")
        if dang_el is not None:
            data["dangerousProcesses"]["processes"] = [pr.text.strip() for pr in dang_el.findall("DangerousNaturalProcesses/Process") if pr.text]
            data["dangerousProcesses"]["additional"] = get_text_block_value(dang_el, "DangerousNaturalProcessesAdditional")
            data["dangerousProcesses"]["permafrost"] = get_text(dang_el, "PermafrostSoils", "нет")
            data["dangerousProcesses"]["permafrostAdditional"] = get_text_block_value(dang_el, "PermafrostSoilsAdditional")
            data["dangerousProcesses"]["specificSoils"] = [ss.text.strip() for ss in dang_el.findall("SpecificSoils/Soil") if ss.text]
            data["dangerousProcesses"]["specificSoilsAdditional"] = get_text_block_value(dang_el, "SpecificSoilsAdditional")

        # Requirements
        reqs_el = content.find("Requirements")
        if reqs_el is not None:
            data["requirements"]["scientificSupport"] = get_text_block_value(reqs_el, "ScientificSupport")
            data["requirements"]["accuracySecurity"] = get_text_block_value(reqs_el, "AccuracySecurity")
            data["requirements"]["forecast"] = get_text_block_value(reqs_el, "ForecastChangesNaturalConditions")
            data["requirements"]["suggestions"] = get_text_block_value(reqs_el, "SuggestionsRecommendation")
            data["requirements"]["insideControlQuality"] = get_text_block_value(reqs_el, "ControlQuality/InsideControlQuality")
            ocq_el = reqs_el.find("ControlQuality/OutsideControlQuality")
            oc_desc = get_text_block_value(ocq_el, "Description") if ocq_el is not None else ""
            data["requirements"]["outsideControlQuality"] = oc_desc
            oc_obj = {
                "type": "",
                "description": oc_desc,
                "representative": {"surname": "", "name": "", "patronymic": "", "email": ""},
                "organization": {}
            }
            if ocq_el is not None:
                for ctrl_tag in ("DeveloperControl", "TechnicalCustomerControl", "OutsideOrganizationControl"):
                    ctrl_el = ocq_el.find(ctrl_tag)
                    if ctrl_el is not None:
                        oc_obj["type"] = ctrl_tag
                        rep_el = ctrl_el.find("Representative")
                        if rep_el is not None:
                            oc_obj["representative"] = {
                                "surname": get_text(rep_el, "Surname"),
                                "name": get_text(rep_el, "Name"),
                                "patronymic": get_text(rep_el, "Patronymic"),
                                "email": get_text(rep_el, "Email"),
                            }
                        if ctrl_tag == "OutsideOrganizationControl":
                            org_el = ctrl_el.find("Organization")
                            if org_el is not None:
                                oc_obj["organization"] = parse_organization(org_el)
                        break
            data["requirements"]["outsideControl"] = oc_obj
            data["requirements"]["compositionOrderTransfer"] = get_text_block_value(reqs_el, "CompositionOrderTransfer")
            data["requirements"]["modelFormat"] = get_text_block_value(reqs_el, "ModelFormat")
            
            norms = []
            for un in reqs_el.findall("UsedNorms/UsedNorm"):
                raw_text = un.text.strip() if un.text else ""
                if raw_text:
                    norms.append({
                        "name": raw_text,
                        "details": ""
                    })
            data["requirements"]["usedNorms"] = norms

        # AvailableDocuments
        avail_el = content.find("AvailableDocuments")
        if avail_el is not None:
            data["availableDocuments"] = [parse_document_info(d) for d in avail_el.findall("DocumentInfo")]

    return data, validation_errors
