"""
Module for generating valid XML for 'Задание на выполнение инженерных изысканий'
according to schema EngineeringSurveysTask-01-00.xsd.
"""
import xml.etree.ElementTree as ET
from xml.dom import minidom
import base64
import uuid

# Default 1x1 transparent PNG fallback if no image is uploaded
DEFAULT_DUMMY_PNG = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk"
    "YAAAAAYAAjCB0C8AAAAASUVORK5CYII="
)

def build_text_block(parent, tag_name, text_value, title=None):
    """
    Builds a tTextBlock element: <Tag [Title="..."]><Text>value</Text></Tag>
    """
    if not text_value and not title:
        # If empty and optional, parent can omit it
        return None
    tb = ET.SubElement(parent, tag_name)
    if title:
        tb.set("Title", title)
    val = text_value if text_value else "Не предъявляются"
    txt_el = ET.SubElement(tb, "Text")
    txt_el.text = str(val)
    return tb

def build_russian_address(parent, addr_data):
    """
    Builds tRussianAddress:
    <RussianAddress>
        <RegionCode>...</RegionCode>
        [<PostIndex>...</PostIndex>]
        <OKTMOCode>...</OKTMOCode>
        <OKTMOName>...</OKTMOName>
        <Note>...</Note> (or City/Street/Building)
    </RussianAddress>
    """
    ra = ET.SubElement(parent, "RussianAddress")
    
    region = addr_data.get("regionCode") or "77"
    ET.SubElement(ra, "RegionCode").text = region
    
    if addr_data.get("postIndex"):
        ET.SubElement(ra, "PostIndex").text = addr_data["postIndex"]
        
    oktmo_code = addr_data.get("oktmoCode") or "45382000"
    ET.SubElement(ra, "OKTMOCode").text = oktmo_code
    
    oktmo_name = addr_data.get("oktmoName") or "муниципальный округ Тверской"
    ET.SubElement(ra, "OKTMOName").text = oktmo_name
    
    # Assert requires at least one of Note, District, City, Settlement, Street, Building, Room
    note = addr_data.get("note") or addr_data.get("addressNote")
    city = addr_data.get("city")
    street = addr_data.get("street")
    building = addr_data.get("building")
    
    if note:
        ET.SubElement(ra, "Note").text = note
    elif city or street or building:
        if addr_data.get("district"):
            ET.SubElement(ra, "District").text = addr_data["district"]
        if city:
            ET.SubElement(ra, "City").text = city
        if addr_data.get("settlement"):
            ET.SubElement(ra, "Settlement").text = addr_data["settlement"]
        if street:
            ET.SubElement(ra, "Street").text = street
        if building:
            ET.SubElement(ra, "Building").text = building
        if addr_data.get("room"):
            ET.SubElement(ra, "Room").text = addr_data["room"]
    else:
        ET.SubElement(ra, "Note").text = f"Россия, регион {region}"
        
    return ra

def build_organization(parent, org_data, is_nopriz=False):
    """
    Builds tOrganization or tOrganizationNOPRIZ
    """
    tag = "Organization"
    org = ET.SubElement(parent, tag)
    if is_nopriz:
        nopriz = org_data.get("noprizNumber") or "Не требуется"
        org.set("NOPRIZNumber", nopriz)
        
    ET.SubElement(org, "FullName").text = org_data.get("fullName") or "Наименование организации не указано"
    if org_data.get("abbreviatedName"):
        ET.SubElement(org, "AbbreviatedName").text = org_data["abbreviatedName"]
        
    ET.SubElement(org, "OGRN").text = org_data.get("ogrn") or "1027700000000"
    ET.SubElement(org, "INN").text = org_data.get("inn") or "7700000000"
    ET.SubElement(org, "KPP").text = org_data.get("kpp") or "770001001"
    
    addr_el = ET.SubElement(org, "Address")
    build_russian_address(addr_el, org_data.get("address", org_data))
    
    if org_data.get("email"):
        ET.SubElement(org, "Email").text = org_data["email"]
        
    return org

def build_document_info(parent, doc_data, default_id="doc_1"):
    """
    Builds tDocumentInfo element
    """
    doc_id = doc_data.get("id") or default_id
    doc_type = doc_data.get("type") or "01.01"
    
    d_el = ET.SubElement(parent, "DocumentInfo", {"Id": doc_id, "Type": doc_type})
    ET.SubElement(d_el, "Name").text = doc_data.get("name") or "Документ-основание"
    ET.SubElement(d_el, "Number").text = doc_data.get("number") or "Б/Н"
    ET.SubElement(d_el, "Date").text = doc_data.get("date") or "2026-01-01"
    
    author_note = doc_data.get("authorNote") or "Уполномоченный орган / Заказчик"
    ET.SubElement(d_el, "AuthorNote").text = author_note
    
    if doc_data.get("changes"):
        ET.SubElement(d_el, "Changes").text = doc_data["changes"]
        
    # Choice: File, ReferenceToDocumentId, WebLink
    weblink = doc_data.get("webLink")
    file_info = doc_data.get("file")
    if file_info and isinstance(file_info, dict) and file_info.get("name"):
        f_el = ET.SubElement(d_el, "File")
        ET.SubElement(f_el, "Name").text = file_info["name"]
        ET.SubElement(f_el, "Format").text = file_info.get("format", "pdf")
        if file_info.get("relativePath"):
            ET.SubElement(f_el, "RelativePath").text = file_info["relativePath"]
        ET.SubElement(f_el, "Checksum").text = file_info.get("checksum", "00000000")
    else:
        if weblink:
            ET.SubElement(d_el, "WebLink").text = weblink
        
    return d_el

def generate_xml_element(data):
    """
    Converts full data dictionary into ElementTree Document root
    conforming strictly to EngineeringSurveysTask-01-00.xsd.
    """
    root = ET.Element("Document", {
        "TypeCode": "05.01",
        "VersionNumber": str(data.get("versionNumber", 1))
    })
    if data.get("id"):
        root.set("Id", data["id"])

    # 1. REQUISITES
    req_data = data.get("requisites", {})
    req_el = ET.SubElement(root, "Requisites")
    ET.SubElement(req_el, "Date").text = req_data.get("date") or "2026-10-08"
    ET.SubElement(req_el, "Number").text = req_data.get("number") or "ТЗ-ИИ-01"
    
    # Authors (at least 1, exactly 1 with FunctionalRole="Утверждено")
    authors_el = ET.SubElement(req_el, "Authors")
    authors_list = req_data.get("authors") or []
    if not authors_list:
        # Default author
        authors_list = [{
            "type": "Organization",
            "organization": {
                "fullName": 'Общество с ограниченной ответственностью "ТехЗаказчик"',
                "abbreviatedName": 'ООО "ТехЗаказчик"',
                "inn": "7701234567",
                "kpp": "770101001",
                "ogrn": "1027700123456",
                "noprizNumber": "Не требуется",
                "regionCode": "77",
                "oktmoCode": "45382000",
                "oktmoName": "муниципальный округ Тверской",
                "note": "г. Москва, ул. Строителей, д. 1"
            },
            "representatives": [{
                "functionalRole": "Утверждено",
                "surname": "Иванов",
                "name": "Иван",
                "patronymic": "Иванович",
                "position": "Генеральный директор"
            }]
        }]
        
    has_approved = False
    for a in authors_list:
        a_el = ET.SubElement(authors_el, "Author")
        # Organization choice
        org_data = a.get("organization", {})
        build_organization(a_el, org_data, is_nopriz=True)
        
        reps_el = ET.SubElement(a_el, "Representatives")
        for rep in a.get("representatives", []):
            role = rep.get("functionalRole", "Утверждено")
            if role == "Утверждено":
                has_approved = True
            r_el = ET.SubElement(reps_el, "Representative", {"FunctionalRole": role})
            ET.SubElement(r_el, "Surname").text = rep.get("surname", "Иванов")
            ET.SubElement(r_el, "Name").text = rep.get("name", "Иван")
            if rep.get("patronymic"):
                ET.SubElement(r_el, "Patronymic").text = rep["patronymic"]
            ET.SubElement(r_el, "Position").text = rep.get("position", "Руководитель")
            if rep.get("email"):
                ET.SubElement(r_el, "Email").text = rep["email"]
                
    if not has_approved and authors_el.findall(".//Representative"):
        authors_el.find(".//Representative").set("FunctionalRole", "Утверждено")

    security_label = str(req_data.get("securityLabel", "0"))
    ET.SubElement(req_el, "SecurityLabel").text = security_label

    # Versions (optional)
    versions_list = data.get("versions", [])
    if versions_list:
        v_el = ET.SubElement(root, "Versions")
        for v in versions_list:
            ver_node = ET.SubElement(v_el, "Version", {
                "VersionNumber": str(v.get("versionNumber", 1)),
                "Checksum": v.get("checksum", "00000000"),
                "SchemaVersion": str(v.get("schemaVersion", "01.00"))
            })
            mod = v.get("modification") or v.get("changesDescription")
            if mod:
                ET.SubElement(ver_node, "Modification").text = mod

    # 2. CONTENT
    content_data = data.get("content", data)
    content_el = ET.SubElement(root, "Content", {"SchemaVersion": "01.00"})

    # 2.1 ObjectInfo
    obj_info_el = ET.SubElement(content_el, "ObjectInfo")
    obj_data = content_data.get("objectInfo", {})
    obj_type = obj_data.get("type", "areal") # 'areal' or 'linear'
    obj_status = obj_data.get("objectStatus", "Проектируемый")
    
    oks_el = ET.SubElement(obj_info_el, "OKS", {
        "ObjectID": obj_data.get("objectId") or "id_oks_1",
        "ObjectStatus": obj_status
    })
    
    if obj_type == "linear":
        # Linear OKS
        lin_oks = ET.SubElement(oks_el, "LinearOKS")
        ET.SubElement(lin_oks, "Name").text = obj_data.get("name") or "Линейный объект капитального строительства"
        
        # Placement
        plc = ET.SubElement(lin_oks, "Placement")
        addr_el = ET.SubElement(plc, "Address")
        build_russian_address(addr_el, obj_data.get("placementAddress", obj_data))
        
        cad_dist = obj_data.get("cadastralDistrict")
        cad_site = obj_data.get("cadastralSite")
        if cad_dist or cad_site:
            cad_areas = ET.SubElement(plc, "CadastralAreas")
            if cad_dist:
                ET.SubElement(cad_areas, "CadastralDistrict").text = cad_dist
            if cad_site:
                ET.SubElement(cad_areas, "CadastralSite").text = cad_site
                
        ET.SubElement(lin_oks, "Length").text = str(obj_data.get("length") or "5.5")
        ET.SubElement(lin_oks, "ResponsibilityLevel").text = obj_data.get("responsibilityLevel", "нормальный")
        ET.SubElement(lin_oks, "FunctionsClass").text = obj_data.get("functionsClass", "02.01.001.001")
        
        # Subtype element for LinearOKS
        sub_type = obj_data.get("linearSubType", "AutomobileRoad")
        if sub_type == "AutomobileRoad":
            ar = ET.SubElement(lin_oks, "AutomobileRoad")
            ET.SubElement(ar, "EmbankmentHeight").text = str(obj_data.get("embankmentHeight") or "2.0")
        elif sub_type == "Pipeline":
            pl = ET.SubElement(lin_oks, "Pipeline")
            ET.SubElement(pl, "LayingMethod").text = obj_data.get("layingMethod", "Подземные")
            ET.SubElement(pl, "MaterialPipe").text = obj_data.get("materialPipe", "Металл")
            if obj_data.get("pipeDepth"):
                ET.SubElement(pl, "PipeDepth").text = str(obj_data["pipeDepth"])
            if obj_data.get("pipeDiameter"):
                ET.SubElement(pl, "PipeDiameter").text = str(obj_data["pipeDiameter"])
            if obj_data.get("pressure"):
                ET.SubElement(pl, "Pressure").text = str(obj_data["pressure"])
        elif sub_type == "LinePower":
            lp = ET.SubElement(lin_oks, "LinePower")
            ET.SubElement(lp, "FoundationType").text = obj_data.get("foundationType", "Столбчатый")
            ET.SubElement(lp, "FoundationMaterial").text = obj_data.get("foundationMaterial", "Железобетон")
            ET.SubElement(lp, "FoundationDepth").text = str(obj_data.get("foundationDepth", "2.5"))
        elif sub_type == "LineCommunication":
            lc = ET.SubElement(lin_oks, "LineCommunication")
            ET.SubElement(lc, "LayingMethod").text = obj_data.get("layingMethod", "Подземные")
            ET.SubElement(lc, "MaterialCable").text = obj_data.get("materialCable", "Медь")
            if obj_data.get("cableDepth"):
                ET.SubElement(lc, "CableDepth").text = str(obj_data["cableDepth"])
        elif sub_type == "LineRailway":
            lr = ET.SubElement(lin_oks, "LineRailway")
            ET.SubElement(lr, "EmbankmentHeight").text = str(obj_data.get("embankmentHeight") or "2.0")
            ET.SubElement(lr, "SleepersMaterial").text = obj_data.get("sleepersMaterial", "Железобетон")
        elif sub_type == "Bridge":
            br = ET.SubElement(lin_oks, "Bridge")
            ET.SubElement(br, "FoundationType").text = obj_data.get("foundationType", "Свайный")
            ET.SubElement(br, "FoundationMaterial").text = obj_data.get("foundationMaterial", "Железобетон")
            ET.SubElement(br, "FoundationDepth").text = str(obj_data.get("foundationDepth", "12.0"))
        else:
            ar = ET.SubElement(lin_oks, "AutomobileRoad")
            ET.SubElement(ar, "EmbankmentHeight").text = "2.0"
            
        # LinearObject
        lin_obj = ET.SubElement(obj_info_el, "LinearObject")
        ET.SubElement(lin_obj, "Length").text = str(obj_data.get("length") or "5.5")
        ET.SubElement(lin_obj, "ShootingWidth").text = str(obj_data.get("shootingWidth") or "50")
        ET.SubElement(lin_obj, "ShootingScale").text = obj_data.get("shootingScale", "1:1000")
        ET.SubElement(lin_obj, "ScalePlanProfile").text = obj_data.get("scalePlanProfile", "1:1000")
        ET.SubElement(lin_obj, "SectionRelief").text = obj_data.get("sectionRelief", "0,5")
        
    else:
        # Areal OKS
        ar_oks = ET.SubElement(oks_el, "ArealOKS")
        ET.SubElement(ar_oks, "Name").text = obj_data.get("name") or "Объект капитального строительства"
        
        # Placement
        plc = ET.SubElement(ar_oks, "Placement")
        addr_el = ET.SubElement(plc, "Address")
        build_russian_address(addr_el, obj_data.get("placementAddress", obj_data))
        
        cad_dist = obj_data.get("cadastralDistrict")
        cad_site = obj_data.get("cadastralSite")
        if cad_dist or cad_site:
            cad_areas = ET.SubElement(plc, "CadastralAreas")
            if cad_dist:
                ET.SubElement(cad_areas, "CadastralDistrict").text = cad_dist
            if cad_site:
                ET.SubElement(cad_areas, "CadastralSite").text = cad_site
                

        ET.SubElement(ar_oks, "ResponsibilityLevel").text = obj_data.get("responsibilityLevel", "нормальный")
        ET.SubElement(ar_oks, "FunctionsClass").text = obj_data.get("functionsClass", "02.01.001.001")
        ET.SubElement(ar_oks, "FunctionsFeatures").text = obj_data.get("functionsFeatures", "Объект общественного назначения")
        ET.SubElement(ar_oks, "DangerousIndustrialObject").text = obj_data.get("dangerousIndustrialObject", "Не относится к опасным производственным объектам")
        ET.SubElement(ar_oks, "FireDangerCategory").text = obj_data.get("fireDangerCategory", "Категория не устанавливается")
        ET.SubElement(ar_oks, "PeoplePermanentStay").text = obj_data.get("peoplePermanentStay", "да")
        
        build_text_block(ar_oks, "DesignFeatures", obj_data.get("designFeatures", "Каркасное здание с железобетонными конструкциями"))
        
        plan_sz = ET.SubElement(ar_oks, "PlanSize")
        ET.SubElement(plan_sz, "Width").text = str(obj_data.get("width") or "36")
        ET.SubElement(plan_sz, "Length").text = str(obj_data.get("length") or "60")
        ET.SubElement(plan_sz, "Height").text = str(obj_data.get("height") or "12")
        
        ET.SubElement(ar_oks, "OverallHeight").text = str(obj_data.get("height") or "12")
        ET.SubElement(ar_oks, "NumberFloors").text = str(obj_data.get("numberFloors") or "2")
        ET.SubElement(ar_oks, "ApproximateWeight").text = str(obj_data.get("approximateWeight") or "3500")
        
        # Foundation
        found_data = obj_data.get("foundation", {})
        found_el = ET.SubElement(ar_oks, "Foundation")
        ET.SubElement(found_el, "Type").text = found_data.get("type", "Столбчатый")
        ET.SubElement(found_el, "SingleMaterial").text = found_data.get("material", "Железобетон")
        ET.SubElement(found_el, "Size").text = str(found_data.get("size") or "2.5")
        ET.SubElement(found_el, "Depth").text = str(found_data.get("depth") or "2.5")
        
        load_el = ET.SubElement(found_el, "Load")
        ET.SubElement(load_el, "SoilLoad").text = str(found_data.get("soilLoad") or "200")
        
        # ArealObject
        ar_obj = ET.SubElement(obj_info_el, "ArealObject")
        ar_plan = ET.SubElement(ar_obj, "PlanSize")
        ET.SubElement(ar_plan, "Width").text = str(obj_data.get("siteWidth") or obj_data.get("width") or "50")
        ET.SubElement(ar_plan, "Length").text = str(obj_data.get("siteLength") or obj_data.get("length") or "100")
        ET.SubElement(ar_obj, "ShootingScale").text = obj_data.get("shootingScale", "1:500")
        ET.SubElement(ar_obj, "SectionRelief").text = obj_data.get("sectionRelief", "0,5")

    # 2.2 SurveysInitiationDocuments
    init_docs_el = ET.SubElement(content_el, "SurveysInitiationDocuments")
    docs_list = content_data.get("surveysInitiationDocuments", [])
    if not docs_list:
        docs_list = [{
            "id": "doc_init_1",
            "type": "01.01",
            "name": "Договор на выполнение проектно-изыскательских работ",
            "number": "ПИР-01/2026",
            "date": "2026-09-01",
            "authorNote": "Заказчик"
        }]
    for idx, d in enumerate(docs_list):
        build_document_info(init_docs_el, d, default_id=f"doc_init_{idx+1}")

    # 2.3 ConstructionType
    c_type = content_data.get("constructionType", "строительство")
    ET.SubElement(content_el, "ConstructionType").text = c_type

    # 2.4 EngineeringSurveyTimePeriod
    time_period = content_data.get("engineeringSurveyTimePeriod")
    if time_period:
        ET.SubElement(content_el, "EngineeringSurveyTimePeriod").text = time_period

    # 2.5 Developers and/or TechnicalCustomers (choice minOccurs=1 maxOccurs=unbounded)
    devs = content_data.get("developers")
    if not devs and content_data.get("developer"):
        devs = [content_data["developer"]]
    
    tcs = content_data.get("technicalCustomers")
    if not tcs and content_data.get("technicalCustomer") and content_data.get("technicalCustomer", {}).get("organization", {}).get("fullName"):
        tcs = [content_data["technicalCustomer"]]

    if not devs and not tcs:
        devs = [{"organization": {
            "fullName": 'Общество с ограниченной ответственностью "Застройщик"',
            "abbreviatedName": 'ООО "Застройщик"',
            "inn": "7702345678",
            "kpp": "770201001",
            "ogrn": "1027700234567",
            "regionCode": "77",
            "oktmoCode": "45382000",
            "oktmoName": "муниципальный округ Тверской",
            "note": "г. Москва, ул. Примерная, д. 5"
        }}]

    if devs:
        for d in devs:
            d_org = d.get("organization", d)
            if d_org and d_org.get("fullName"):
                dev_el = ET.SubElement(content_el, "Developer")
                build_organization(dev_el, d_org)

    if tcs:
        for tc in tcs:
            tc_org = tc.get("organization", tc)
            if tc_org and tc_org.get("fullName"):
                tc_el = ET.SubElement(content_el, "TechnicalCustomer")
                build_organization(tc_el, tc_org, is_nopriz=True)

    # 2.6 Researchers (optional)
    researchers_list = content_data.get("researchers", [])
    if researchers_list:
        res_container = ET.SubElement(content_el, "Researchers")
        for r in researchers_list:
            r_el = ET.SubElement(res_container, "Researcher")
            r_org = r.get("organization", {})
            build_organization(r_el, r_org, is_nopriz=True)
            if r.get("contract") and r["contract"].get("number"):
                c_el = ET.SubElement(r_el, "Contract")
                ET.SubElement(c_el, "Number").text = r["contract"].get("number", "1")
                ET.SubElement(c_el, "Date").text = r["contract"].get("date", "2026-09-01")
                f_el = ET.SubElement(c_el, "File")
                ET.SubElement(f_el, "Name").text = r["contract"].get("fileName", "contract.pdf")
                ET.SubElement(f_el, "Format").text = "pdf"
                ET.SubElement(f_el, "Checksum").text = "00000000"

    # 2.7 Purposes
    purposes_el = ET.SubElement(content_el, "Purposes")
    p_list = content_data.get("purposes") or ["Получение необходимых и достаточных данных для обоснования основных проектных решений"]
    for p in p_list:
        ET.SubElement(purposes_el, "Purpose").text = p

    # 2.8 Tasks
    tasks_el = ET.SubElement(content_el, "Tasks")
    t_list = content_data.get("tasks") or ["Комплексное изучение природных и техногенных условий площадки строительства"]
    for t in t_list:
        ET.SubElement(tasks_el, "Task").text = t

    # 2.9 EngineeringSurveyStage
    stage_val = str(content_data.get("engineeringSurveyStage", "4"))
    ET.SubElement(content_el, "EngineeringSurveyStage").text = stage_val

    # 2.10 EngineeringSurveyTypes
    survey_types_el = ET.SubElement(content_el, "EngineeringSurveyTypes")
    types_data = content_data.get("engineeringSurveyTypes", {})
    basic_types = types_data.get("basic") or [
        {"type": "1", "purposes": ["Создание топографического плана 1:500"], "tasks": ["Топографическая съемка площадки"]},
        {"type": "2", "purposes": ["Изучение инженерно-геологических условий"], "tasks": ["Бурение инженерно-геологических скважин"]},
        {"type": "4", "purposes": ["Оценка экологической обстановки"], "tasks": ["Радиационное обследование, отбор проб"]}
    ]
    for b in basic_types:
        b_el = ET.SubElement(survey_types_el, "BasicEngineeringSurvey")
        ET.SubElement(b_el, "BasicEngineeringSurveyType").text = str(b.get("type", "1"))
        
        b_purp = ET.SubElement(b_el, "Purposes")
        for bp in (b.get("purposes") or ["Выполнение инженерных изысканий"]):
            ET.SubElement(b_purp, "Purpose").text = bp
            
        b_task = ET.SubElement(b_el, "Tasks")
        for bt in (b.get("tasks") or ["Полевые и лабораторные работы"]):
            ET.SubElement(b_task, "Task").text = bt
            
        if b.get("additionalRequirements"):
            build_text_block(b_el, "AdditionalRequirements", b["additionalRequirements"])

    for s in types_data.get("special", []):
        s_el = ET.SubElement(survey_types_el, "SpecialEngineeringSurvey")
        ET.SubElement(s_el, "SpecialEngineeringSurveyType").text = str(s.get("type", "6"))
        s_purp = ET.SubElement(s_el, "Purposes")
        for sp in (s.get("purposes") or ["Специальные исследования"]):
            ET.SubElement(s_purp, "Purpose").text = sp
        s_task = ET.SubElement(s_el, "Tasks")
        for st in (s.get("tasks") or ["Специальные замеры"]):
            ET.SubElement(s_task, "Task").text = st

    # 2.11 TechnogenicImpacts (optional)
    if content_data.get("technogenicImpacts"):
        build_text_block(content_el, "TechnogenicImpacts", content_data["technogenicImpacts"])

    # 2.12 Ecology (optional)
    if content_data.get("ecology"):
        ec_el = ET.SubElement(content_el, "Ecology")
        build_text_block(ec_el, "ExistingPollutionSources", content_data["ecology"])

    # 2.13 BoundariesArealLinear
    bounds_data = content_data.get("boundaries", {})
    bounds_el = ET.SubElement(content_el, "BoundariesArealLinear")
    
    # AreasImages (required)
    imgs_el = ET.SubElement(bounds_el, "AreasImages")
    img_node = ET.SubElement(imgs_el, "Image", {"Type": bounds_data.get("imageType", "png")})
    img_data_b64 = bounds_data.get("imageData") or DEFAULT_DUMMY_PNG
    ET.SubElement(img_node, "ImageData").text = img_data_b64
    ET.SubElement(img_node, "Comment").text = bounds_data.get("imageComment", "Схема границ участка проведения изысканий")

    is_linear = content_data.get("objectInfo", {}).get("type") == "linear"
    linear_routes = bounds_data.get("linearRoutes", [])
    areas_list = bounds_data.get("areas", [])

    if is_linear:
        lr_container = ET.SubElement(bounds_el, "LinearRoutes")
        routes_to_emit = linear_routes if linear_routes else [{
            "name": "Основная трасса ПК 0+00 - ПК 48+00",
            "coordSysName": "МСК-77",
            "systemType": "Regional",
            "heightSysName": "Балтийская 1977",
            "startPoint": {"x": "55.4820", "y": "37.2850"},
            "middlePoints": [
                {"x": "55.4950", "y": "37.3010"},
                {"x": "55.5100", "y": "37.3180"}
            ],
            "finishPoint": {"x": "55.5240", "y": "37.3390"}
        }]
        for lr in routes_to_emit:
            lr_node = ET.SubElement(lr_container, "LinearRoute")
            if lr.get("name"):
                lr_node.set("Name", lr["name"])
            coord_sys_el = ET.SubElement(lr_node, "CoordinateAndHeightSystem")
            sys_type = lr.get("systemType", "Regional")
            if sys_type == "State":
                ET.SubElement(coord_sys_el, "State", {
                    "Name": "ГСК-2011",
                    "HeightSystem": "Балтийская 1977"
                })
            elif sys_type == "Local":
                ET.SubElement(coord_sys_el, "Local", {
                    "Name": lr.get("coordSysName", "Условная"),
                    "HeightSystem": lr.get("heightSysName", "Условная")
                })
            else:
                ET.SubElement(coord_sys_el, "Regional", {
                    "Name": lr.get("coordSysName", "МСК-77"),
                    "HeightSystem": lr.get("heightSysName", "Балтийская 1977")
                })
            sp = lr.get("startPoint", {"x": "55.4820", "y": "37.2850"})
            ET.SubElement(lr_node, "StartPoint", {"CoordinateX": str(sp["x"]), "CoordinateY": str(sp["y"])})
            for mp in lr.get("middlePoints", []):
                ET.SubElement(lr_node, "MiddlePoint", {"CoordinateX": str(mp["x"]), "CoordinateY": str(mp["y"])})
            fp = lr.get("finishPoint", {"x": "55.5240", "y": "37.3390"})
            ET.SubElement(lr_node, "FinishPoint", {"CoordinateX": str(fp["x"]), "CoordinateY": str(fp["y"])})
    else:
        # Areas (optional)
        if areas_list:
            ar_container = ET.SubElement(bounds_el, "Areas")
            for ar in areas_list:
                area_node = ET.SubElement(ar_container, "Area")
                if ar.get("name"):
                    area_node.set("Name", ar["name"])
                
                coord_sys_el = ET.SubElement(area_node, "CoordinateAndHeightSystem")
                sys_type = ar.get("systemType", "Regional")
                if sys_type == "State":
                    ET.SubElement(coord_sys_el, "State", {
                        "Name": "ГСК-2011",
                        "HeightSystem": "Балтийская 1977"
                    })
                elif sys_type == "Local":
                    ET.SubElement(coord_sys_el, "Local", {
                        "Name": ar.get("coordSysName", "Условная"),
                        "HeightSystem": ar.get("heightSysName", "Условная")
                    })
                else:
                    ET.SubElement(coord_sys_el, "Regional", {
                        "Name": ar.get("coordSysName", "МСК-77"),
                        "HeightSystem": "Балтийская 1977"
                    })
                    
                points = ar.get("points") or [
                    {"x": "55.7512", "y": "37.6184"},
                    {"x": "55.7515", "y": "37.6190"},
                    {"x": "55.7508", "y": "37.6195"}
                ]
                for p in points:
                    ET.SubElement(area_node, "Point", {
                        "CoordinateX": str(p["x"]),
                        "CoordinateY": str(p["y"])
                    })

    # 2.14 DangerousNaturalProcesses
    dang_data = content_data.get("dangerousProcesses", {})
    dang_el = ET.SubElement(content_el, "DangerousNaturalProcesses")
    
    proc_container = ET.SubElement(dang_el, "DangerousNaturalProcesses")
    proc_list = dang_data.get("processes") or ["подтопление"]
    for pr in proc_list:
        ET.SubElement(proc_container, "Process").text = pr
        
    if dang_data.get("additional"):
        build_text_block(dang_el, "DangerousNaturalProcessesAdditional", dang_data["additional"])
        
    permafrost = dang_data.get("permafrost", "нет")
    ET.SubElement(dang_el, "PermafrostSoils").text = permafrost
    if dang_data.get("permafrostAdditional"):
        build_text_block(dang_el, "PermafrostSoilsAdditional", dang_data["permafrostAdditional"])
        
    spec_soils = dang_data.get("specificSoils", [])
    if spec_soils:
        spec_container = ET.SubElement(dang_el, "SpecificSoils")
        for ss in spec_soils:
            ET.SubElement(spec_container, "Soil").text = ss
            
    if dang_data.get("specificSoilsAdditional"):
        build_text_block(dang_el, "SpecificSoilsAdditional", dang_data["specificSoilsAdditional"])

    # 2.15 Requirements
    reqs_data = content_data.get("requirements", {})
    reqs_el = ET.SubElement(content_el, "Requirements")
    
    build_text_block(reqs_el, "ScientificSupport", reqs_data.get("scientificSupport", "Не требуется"))
    build_text_block(reqs_el, "AccuracySecurity", reqs_data.get("accuracySecurity", "согласно СП 47.13330.2016"))
    build_text_block(reqs_el, "ForecastChangesNaturalConditions", reqs_data.get("forecast", "отсутствуют"))
    
    if reqs_data.get("suggestions"):
        build_text_block(reqs_el, "SuggestionsRecommendation", reqs_data["suggestions"])
        
    # ControlQuality
    cq_el = ET.SubElement(reqs_el, "ControlQuality")
    build_text_block(cq_el, "InsideControlQuality", reqs_data.get("insideControlQuality", "осуществляется исполнителем инженерных изысканий"))
    if reqs_data.get("outsideControlQuality"):
        out_el = ET.SubElement(cq_el, "OutsideControlQuality")
        build_text_block(out_el, "Description", reqs_data["outsideControlQuality"])
        
    build_text_block(reqs_el, "CompositionOrderTransfer", reqs_data.get("compositionOrderTransfer", "Технический отчет передается заказчику в 3-х печатных экземплярах и в электронном виде на CD-носителе (файлы в формате PDF/A)."))
    
    if reqs_data.get("modelFormat"):
        build_text_block(reqs_el, "ModelFormat", reqs_data["modelFormat"])
        
    used_norms = reqs_data.get("usedNorms", [])
    if used_norms:
        norms_el = ET.SubElement(reqs_el, "UsedNorms")
        for un in used_norms:
            norm_str = un if isinstance(un, str) else (un.get("name", "") + ((" (" + un.get("details") + ")") if un.get("details") else ""))
            if norm_str.strip():
                ET.SubElement(norms_el, "UsedNorm").text = norm_str.strip()

    # 2.16 AvailableDocuments
    avail_docs_el = ET.SubElement(content_el, "AvailableDocuments")
    avail_list = content_data.get("availableDocuments", [])
    if not avail_list:
        avail_list = [{
            "id": "doc_avail_1",
            "type": "01.01",
            "name": "Градостроительный план земельного участка",
            "number": "РФ-77-2-00-0-00-2026-0001",
            "date": "2026-08-15",
            "authorNote": "Комитет по архитектуре и градостроительству",
            "webLink": "https://example.com/gpzu"
        }]
    for idx, d in enumerate(avail_list):
        build_document_info(avail_docs_el, d, default_id=f"doc_avail_{idx+1}")

    return root

def serialize_xml(root_element):
    """
    Serializes XML element tree to pretty-formatted UTF-8 string with standard XML declaration.
    """
    raw_str = ET.tostring(root_element, encoding="utf-8")
    parsed_dom = minidom.parseString(raw_str)
    # minidom pretty-print
    pretty_xml = parsed_dom.toprettyxml(indent="    ", encoding="utf-8").decode("utf-8")
    # Clean up empty lines created by minidom
    lines = [line for line in pretty_xml.splitlines() if line.strip()]
    return "\n".join(lines)
