"""
Flask Web Application for creating, editing, validating, exporting and importing
'Задание на выполнение инженерных изысканий' in XML format according to Minstroy standard.
"""
import os
import sys
import io
import json
import re
try:
    import xmlschema
except ImportError:
    xmlschema = None
try:
    from lxml import etree
except ImportError:
    etree = None
try:
    from flask import Flask, render_template, request, jsonify, send_file, Response
    HAS_FLASK = True
except ImportError:
    HAS_FLASK = False

try:
    from xml_builder import generate_xml_element, serialize_xml
    from xml_parser import parse_xml
except ImportError:
    generate_xml_element = None
    serialize_xml = None
    parse_xml = None
from presets import get_preset, PRESET_AREAL, PRESET_LINEAR
from dictionaries import DICTIONARIES

BASE_DIR = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
if HAS_FLASK:
    _tpl_dir = os.path.join(BASE_DIR, "templates")
    app = Flask(
        __name__,
        template_folder=_tpl_dir if os.path.exists(_tpl_dir) else BASE_DIR,
        static_folder=os.path.join(BASE_DIR, "static"),
    )
    app.config['JSON_AS_ASCII'] = False
else:
    class _DummyApp:
        def route(self, *args, **kwargs):
            return lambda fn: fn
    app = _DummyApp()
SCHEMA_PATH = os.path.join(BASE_DIR, "исходники", "EngineeringSurveysTask-01-00.xsd")
if not os.path.exists(SCHEMA_PATH):
    SCHEMA_PATH = os.path.join(BASE_DIR, "EngineeringSurveysTask-01-00", "EngineeringSurveysTask-01-00.xsd")
if not os.path.exists(SCHEMA_PATH):
    SCHEMA_PATH = os.path.join(BASE_DIR, "EngineeringSurveysTask-01-00.xsd")

XSL_PATH = os.path.join(BASE_DIR, "static", "EngineeringSurveysTask-01-00.xsl")
if not os.path.exists(XSL_PATH):
    XSL_PATH = os.path.join(BASE_DIR, "исходники", "EngineeringSurveysTask-01-00.xsl")
if not os.path.exists(XSL_PATH):
    XSL_PATH = os.path.join(BASE_DIR, "EngineeringSurveysTask-01-00.xsl")

# Preload schema and XSLT for speed
schema = None
xslt_transform = None

try:
    if xmlschema is not None and os.path.exists(SCHEMA_PATH):
        schema = xmlschema.XMLSchema11(SCHEMA_PATH)
        print("XMLSchema11 loaded successfully!")
except Exception as e:
    print(f"Error loading XMLSchema11: {e}")

try:
    if etree is not None and os.path.exists(XSL_PATH):
        xslt_doc = etree.parse(XSL_PATH)
        xslt_transform = etree.XSLT(xslt_doc)
        print("XSLT compiled successfully!")
except Exception as e:
    print(f"Error compiling XSLT: {e}")

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/EngineeringSurveysTask-01-00.xsl")
def serve_xsl():
    return send_file(XSL_PATH, mimetype="application/xml")

@app.route("/EngineeringSurveysTask-01-00.xsd")
def serve_xsd():
    return send_file(SCHEMA_PATH, mimetype="application/xml")

@app.route("/api/dictionaries", methods=["GET"])
def get_dictionaries():
    return jsonify(DICTIONARIES)

@app.route("/api/preset/<name>", methods=["GET"])
def load_preset(name):
    data = get_preset(name)
    return jsonify(data)

def _format_xsd_error_ru(err):
    path = getattr(err, "path", None) or ""
    msg = getattr(err, "message", None) or str(err)
    reason = getattr(err, "reason", None) or ""
    low = (msg + " " + str(reason)).lower()

    if "/SurveysInitiationDocuments/DocumentInfo" in path and ("xsd11group" in low or "sequence" in low or "choice" in low or "missing" in low):
        return "Раздел 3 (Основания и сроки): Для документа-основания не прикреплён файл и не указана ссылка (обязательно по XSD)"
    if "/AvailableDocuments/DocumentInfo" in path and ("xsd11group" in low or "sequence" in low or "choice" in low or "missing" in low):
        return "Раздел 10 (Прилагаемые документы): Для прилагаемого документа не прикреплён файл и не указана ссылка (обязательно по XSD)"
    if "/Boundaries" in path and ("point" in low or "areas" in low or "linearroutes" in low):
        return "Раздел 7 (Границы и координаты): Некорректно заполнены координаты контура или трассы (минимум 3 точки для площадного, 2 для линейного)"
    if "/Checksum" in path or "tfilechecksum" in low:
        return "Некорректная контрольная сумма файла CRC32 (требуется 8 hex-символов)"
    if "inn" in path.lower() or "tinn" in low:
        return f"Некорректный формат ИНН ({path})"
    if "ogrn" in path.lower() or "togrn" in low:
        return f"Некорректный формат ОГРН ({path})"
    if "nopriz" in path.lower():
        return "Раздел 4 (Исполнитель): Некорректный формат реестрового номера НОПРИЗ (ожидается И-000-000000000000-0000 или «Не требуется»)"
    if "functionsclass" in path.lower():
        return "Раздел 2 (Сведения об объекте): Некорректный код назначения объекта по классификатору (формат XX.XX.XXX.XXX)"

    path_info = f"[{path}] " if path else ""
    return f"{path_info}{msg}"


@app.route("/api/validate", methods=["POST"])
def validate_data():
    """
    Validates either JSON form data or raw XML string.
    """
    global schema
    errors = []
    
    if request.is_json:
        req_data = request.get_json()
        if "xml" in req_data:
            xml_str = req_data["xml"]
        else:
            try:
                root_el = generate_xml_element(req_data)
                xml_str = serialize_xml(root_el)
            except Exception as ex:
                return jsonify({"valid": False, "errors": [f"Ошибка генерации структуры XML: {ex}"]})
    else:
        xml_str = request.get_data(as_text=True)

    if schema is not None:
        try:
            for err in schema.iter_errors(xml_str):
                formatted = _format_xsd_error_ru(err)
                if formatted not in errors:
                    errors.append(formatted)
        except Exception as ex:
            errors.append(f"Исключение при валидации: {ex}")
    else:
        return jsonify({
            "valid": False,
            "schemaUnavailable": True,
            "errors": ["XML-схема не загружена на сервере."],
            "errorsCount": 1
        })

    return jsonify({
        "valid": len(errors) == 0,
        "errors": errors,
        "errorsCount": len(errors)
    })

@app.route("/api/export-xml", methods=["POST"])
def export_xml():
    """
    Generates compliant XML from JSON form data.
    If 'download' query parameter is present, sends file as attachment.
    """
    global schema
    try:
        data = request.get_json(force=True)
        root_el = generate_xml_element(data)
        xml_str = serialize_xml(root_el)
        
        errors = []
        if schema is not None:
            for err in schema.iter_errors(xml_str):
                path_info = f"[{err.path}] " if getattr(err, 'path', None) else ""
                errors.append(f"{path_info}{err.message}")

        if request.args.get("download"):
            doc_number = data.get("requisites", {}).get("number", "ТЗ")
            clean_filename = "".join(c for c in f"ТЗ_{doc_number}.xml" if c.isalnum() or c in "._- ")
            if not clean_filename.endswith(".xml"):
                clean_filename += ".xml"
                
            return Response(
                xml_str,
                mimetype="application/xml",
                headers={
                    "Content-Disposition": f'attachment; filename="{clean_filename}"',
                    "Content-Type": "application/xml; charset=utf-8"
                }
            )
            
        return jsonify({
            "success": True,
            "xml": xml_str,
            "valid": len(errors) == 0,
            "errors": errors
        })
    except Exception as ex:
        return jsonify({
            "success": False,
            "error": str(ex)
        }), 400

@app.route("/api/import-xml", methods=["POST"])
def import_xml():
    """
    Imports an XML file or string, validates it, and returns populated form JSON.
    """
    try:
        xml_content = None
        if "file" in request.files:
            uploaded_file = request.files["file"]
            xml_content = uploaded_file.read().decode("utf-8", errors="replace")
        elif request.is_json:
            json_body = request.get_json()
            xml_content = json_body.get("xml")
        else:
            xml_content = request.get_data(as_text=True)

        if not xml_content or not xml_content.strip():
            return jsonify({"success": False, "error": "Пустой XML файл"}), 400

        data, validation_errors = parse_xml(xml_content)
        
        return jsonify({
            "success": True,
            "data": data,
            "valid": len(validation_errors) == 0,
            "errors": validation_errors,
            "xml": xml_content
        })
    except Exception as ex:
        return jsonify({
            "success": False,
            "error": f"Ошибка разбора XML файла: {ex}"
        }), 400

@app.route("/api/preview-html", methods=["POST"])
def preview_html():
    """
    Renders the official HTML document using EngineeringSurveysTask-01-00.xsl.
    Accepts JSON form data or raw XML.
    """
    global xslt_transform
    if xslt_transform is None:
        return "<p>XSLT преобразование недоступно на сервере.</p>", 500

    try:
        if request.is_json:
            req_data = request.get_json()
            if "xml" in req_data and req_data["xml"].strip():
                xml_str = req_data["xml"]
            else:
                root_el = generate_xml_element(req_data)
                xml_str = serialize_xml(root_el)
        else:
            xml_str = request.get_data(as_text=True)

        xml_doc = etree.fromstring(xml_str.encode("utf-8"))
        result_tree = xslt_transform(xml_doc)
        html_out = etree.tostring(result_tree, method="html", encoding="utf-8").decode("utf-8")
        return html_out
    except Exception as ex:
        return f"<div style='color:red; font-family:sans-serif; padding:20px;'><h3>Ошибка формирования печатной формы (XSLT):</h3><p>{ex}</p></div>", 400

def _http_egrul_request(url, data_dict=None, timeout=12, cookie_file=None):
    """Perform HTTP request to egrul.nalog.ru using curl.exe (avoids Python urllib chunked hang on Windows) with urllib fallback."""
    import json
    import shutil
    import subprocess
    import urllib.request
    import urllib.parse

    curl_bin = shutil.which("curl.exe") or shutil.which("curl")
    if curl_bin:
        cmd = [
            curl_bin, "-4", "--http1.1", "-L", "-sS", "-m", str(timeout),
            "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            "-H", "Accept: application/json, text/javascript, */*; q=0.01",
            "-H", "Origin: https://egrul.nalog.ru",
            "-H", "Referer: https://egrul.nalog.ru/index.html",
        ]
        if cookie_file:
            cmd.extend(["-c", cookie_file, "-b", cookie_file])
        if data_dict is not None:
            encoded = urllib.parse.urlencode(data_dict)
            cmd.extend(["-X", "POST", "-H", "Content-Type: application/x-www-form-urlencoded; charset=UTF-8", "--data-raw", encoded])
        cmd.append(url)
        proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", timeout=timeout + 3)
        if proc.returncode != 0:
            raise RuntimeError(proc.stderr.strip() or f"curl exited with code {proc.returncode}")
        return json.loads(proc.stdout)

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "Origin": "https://egrul.nalog.ru",
        "Referer": "https://egrul.nalog.ru/index.html",
    }
    if data_dict is not None:
        headers["Content-Type"] = "application/x-www-form-urlencoded; charset=UTF-8"
        raw = urllib.parse.urlencode(data_dict).encode("utf-8")
        req = urllib.request.Request(url, data=raw, headers=headers, method="POST")
    else:
        req = urllib.request.Request(url, headers=headers, method="GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _fetch_address_from_egrul_pdf(row_token, cookie_file=None):
    """Fetch full legal address from EGRUL PDF extract when search result lacks street address. Returns (address, debug_msg)."""
    if not row_token:
        return "", "no_token"

    import shutil
    import subprocess
    import time

    try:
        vyp_req = _http_egrul_request(f"https://egrul.nalog.ru/vyp-request/{row_token}", timeout=8, cookie_file=cookie_file)
        vyp_token = (vyp_req.get("t") if isinstance(vyp_req, dict) else None) or row_token
        last_status = ""
        for _ in range(25):
            st = _http_egrul_request(f"https://egrul.nalog.ru/vyp-status/{vyp_token}", timeout=8, cookie_file=cookie_file)
            last_status = str(st.get("status") or "")
            if last_status == "ready":
                break
            time.sleep(0.4)

        curl_bin = shutil.which("curl.exe") or shutil.which("curl")
        if curl_bin:
            cmd = [
                curl_bin, "-4", "--http1.1", "-L", "-sS", "-m", "15",
                "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "-H", "Referer: https://egrul.nalog.ru/index.html",
            ]
            if cookie_file:
                cmd.extend(["-b", cookie_file, "-c", cookie_file])
            cmd.append(f"https://egrul.nalog.ru/vyp-download/{vyp_token}")
            proc = subprocess.run(cmd, capture_output=True, timeout=18)
            pdf_bytes = proc.stdout
        else:
            import urllib.request
            req = urllib.request.Request(
                f"https://egrul.nalog.ru/vyp-download/{vyp_token}",
                headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
            )
            with urllib.request.urlopen(req, timeout=15) as r:
                pdf_bytes = r.read()

        if not pdf_bytes or not pdf_bytes.startswith(b"%PDF"):
            head = (pdf_bytes[:80] if pdf_bytes else b"").decode("utf-8", errors="ignore")
            return "", f"not_pdf(status={last_status},head={head})"

        text = ""
        try:
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(pdf_bytes))
            text = "\n".join((p.extract_text() or "") for p in reader.pages[:3])
        except ImportError:
            import zlib
            chunks = []
            for sm in re.finditer(rb"stream[\r\n]+(.*?)[\r\n]*endstream", pdf_bytes, re.S):
                raw_s = sm.group(1)
                try:
                    dec = zlib.decompress(raw_s).decode("latin-1", errors="ignore")
                except Exception:
                    dec = raw_s.decode("latin-1", errors="ignore")
                for tm in re.finditer(r"<([0-9A-Fa-f]{4,})>", dec):
                    hx = tm.group(1)
                    if len(hx) % 4 == 0:
                        try:
                            chunks.append(bytes.fromhex(hx).decode("utf-16-be", errors="ignore"))
                        except Exception:
                            pass
            text = " ".join(chunks)

        addr_patterns = [
            r"Адрес\s+(?:юридического\s+лица|\(место\s+нахождения\))[:\s]+([\s\S]{10,450}?)(?=\n\d{1,3}\s+[А-ЯЁа-яё]|\bГРН\b|\nДата\s+внесения|\nСведения\s+о|\nДополнительные)",
            r"\b(\d{6},\s*[А-ЯЁ][^\n]{10,250}(?:\n[^\n]{3,120}){0,3}?)(?=\n\d{1,3}\s+[А-ЯЁа-яё]|\bГРН\b|\nДата\s+внесения|\nСведения\s+о|\nДополнительные|$)",
            r"(?:Место\s+нахождения\s+юридического\s+лица|Адрес\s+места\s+жительства)[:\s]+([\s\S]{10,450}?)(?=\n\d{1,3}\s+[А-ЯЁа-яё]|\bГРН\b|\nДата\s+внесения|\nСведения\s+о|\nДополнительные)",
        ]
        for pat in addr_patterns:
            m = re.search(pat, text, re.I)
            if m:
                addr = re.sub(r"\s+", " ", m.group(1)).replace(" ,", ",").strip()
                addr = re.sub(
                    r"^(?:\d{1,3}\s+)?(?:Адрес\s+юридического\s+лица|Адрес\s+\(место\s+нахождения\)|Место\s+нахождения\s+юридического\s+лица|Адрес\s+места\s+жительства)\s*[:\-]?\s*",
                    "",
                    addr,
                    flags=re.I,
                ).strip()
                if re.search(r"\b\d{6}\s*,", addr):
                    addr = re.sub(r"^.*?\b(\d{6}\s*,)", r"\1", addr)
                if addr:
                    return addr, "ok"
        return "", f"regex_miss(len={len(text)})"
    except Exception as ex:
        return "", f"exc:{ex}"


def _unwrap_itsoft_node(node):
    """Merge '@attributes' into a dict copy for XML-style JSON from egrul.itsoft.ru."""
    if not isinstance(node, dict):
        return {}
    out = dict(node)
    attrs = out.pop("@attributes", None)
    if isinstance(attrs, dict):
        for k, v in attrs.items():
            out.setdefault(k, v)
    return out


def _fmt_itsoft_pair(node, type_keys, name_keys, default_prefix=""):
    if isinstance(node, list) and node:
        node = node[0]
    d = _unwrap_itsoft_node(node)
    if not d:
        return ""
    t = next((str(d[k]).strip() for k in type_keys if d.get(k)), default_prefix)
    n = next((str(d[k]).strip() for k in name_keys if d.get(k)), "")
    if not n:
        return ""
    if t and not n.lower().startswith(t.lower()):
        return f"{t} {n}".strip()
    return n


def _fetch_address_from_itsoft(inn="", ogrn=""):
    """Fetch full legal address from egrul.itsoft.ru open EGRUL JSON mirror. Returns (address, debug_msg)."""
    import json
    import shutil
    import subprocess
    import urllib.request

    candidates = [x for x in (inn, ogrn) if x]
    if not candidates:
        return "", "itsoft_no_id"

    last_err = ""
    for ident in candidates:
        url = f"https://egrul.itsoft.ru/{ident}.json"
        try:
            raw_text = ""
            curl_bin = shutil.which("curl.exe") or shutil.which("curl")
            if curl_bin:
                proc = subprocess.run(
                    [curl_bin, "-4", "--http1.1", "-L", "-sS", "-m", "8", "-A", "Mozilla/5.0", url],
                    capture_output=True, text=True, encoding="utf-8", timeout=11
                )
                if proc.returncode == 0:
                    raw_text = proc.stdout
                else:
                    last_err = f"itsoft_curl_{proc.returncode}"
            else:
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=8) as r:
                    raw_text = r.read().decode("utf-8", errors="ignore")

            if not raw_text or not raw_text.strip().startswith("{"):
                last_err = "itsoft_not_json"
                continue

            data = json.loads(raw_text)
            sv_ul = data.get("СвЮЛ") or data.get("СвИП") or data
            sv_addr = sv_ul.get("СвАдресЮЛ") or sv_ul.get("СвАдрМЖ") or {}
            if not isinstance(sv_addr, dict):
                last_err = "itsoft_no_addr_node"
                continue

            parts = []
            # 1. FIAS format (СвАдрЮЛФИАС)
            fias = _unwrap_itsoft_node(sv_addr.get("СвАдрЮЛФИАС"))
            if fias:
                if fias.get("Индекс"):
                    parts.append(str(fias["Индекс"]).strip())
                if fias.get("НаимРегион"):
                    parts.append(str(fias["НаимРегион"]).strip())
                mr = _fmt_itsoft_pair(fias.get("МуниципРайон"), ("ВидНаименование", "Тип"), ("Наим",))
                if mr:
                    parts.append(mr)
                np_str = _fmt_itsoft_pair(fias.get("НаселенПункт"), ("Вид", "Тип"), ("Наим",))
                if np_str and np_str.lower() not in (mr or "").lower():
                    parts.append(np_str)
                ps = _fmt_itsoft_pair(fias.get("ЭлПланСтруктур"), ("Тип",), ("Наим",))
                if ps:
                    parts.append(ps)
                st = _fmt_itsoft_pair(fias.get("ЭлУлДорСети"), ("Тип",), ("Наим",))
                if st:
                    parts.append(st)
                for bkey in ("Здание", "ПомещЗдания", "ПомещКварт"):
                    bval = fias.get(bkey)
                    items = bval if isinstance(bval, list) else ([bval] if bval else [])
                    for item in items:
                        bstr = _fmt_itsoft_pair(item, ("Тип",), ("Номер",))
                        if bstr:
                            parts.append(bstr)

            # 2. KLADR format (АдресРФ)
            if not parts:
                rf = _unwrap_itsoft_node(sv_addr.get("АдресРФ"))
                if rf:
                    if rf.get("Индекс"):
                        parts.append(str(rf["Индекс"]).strip())
                    reg = _fmt_itsoft_pair(rf.get("Регион"), ("ТипРегион",), ("НаимРегион",))
                    if reg:
                        parts.append(reg)
                    rn = _fmt_itsoft_pair(rf.get("Район"), ("ТипРайон",), ("НаимРайон",))
                    if rn:
                        parts.append(rn)
                    gor = _fmt_itsoft_pair(rf.get("Город"), ("ТипГород",), ("НаимГород",))
                    if gor:
                        parts.append(gor)
                    np_str = _fmt_itsoft_pair(rf.get("НаселПункт"), ("ТипНаселПункт",), ("НаимНаселПункт",))
                    if np_str:
                        parts.append(np_str)
                    ul = _fmt_itsoft_pair(rf.get("Улица"), ("ТипУлица",), ("НаимУлица",))
                    if ul:
                        parts.append(ul)
                    for k in ("Дом", "Корпус", "Кварт"):
                        if rf.get(k):
                            parts.append(str(rf[k]).strip())

            addr = ", ".join(p for p in parts if p)
            if addr:
                return addr, "itsoft_ok"
            last_err = "itsoft_empty_parts"
        except Exception as ex:
            last_err = f"itsoft_exc:{ex}"
    return "", last_err


def _parse_egrul_director(raw_g):
    """Parse EGRUL 'g' field like 'ДИРЕКТОР: Иванов Иван Иванович' into position and FIO parts."""
    text = (raw_g or "").strip()
    if not text:
        return {"position": "", "surname": "", "name": "", "patronymic": "", "raw": ""}

    pos = ""
    fio_part = text
    if ":" in text:
        left, right = text.split(":", 1)
        pos = left.strip().capitalize()
        fio_part = right.strip()

    tokens = [t for t in fio_part.replace(".", " ").split() if t]
    surname = tokens[0].capitalize() if len(tokens) >= 1 else ""
    name = tokens[1].capitalize() if len(tokens) >= 2 else ""
    patronymic = tokens[2].capitalize() if len(tokens) >= 3 else ""
    return {
        "position": pos,
        "surname": surname,
        "name": name,
        "patronymic": patronymic,
        "raw": text
    }


def lookup_egrul(raw_query, region=""):
    """Perform EGRUL lookup and return (http_status, payload_dict)."""
    raw_query = (raw_query or "").strip()
    region = (region or "").strip()
    if not raw_query:
        return 400, {"ok": False, "error": "Укажите ИНН, ОГРН или наименование организации."}

    digits_only = re.sub(r"\D", "", raw_query)
    is_id_query = raw_query.isdigit() and len(digits_only) in (10, 12, 13, 15)
    clean_query = digits_only if is_id_query else re.sub(r"[«»\"']", " ", raw_query)
    clean_query = re.sub(r"\s+", " ", clean_query).strip()

    if len(clean_query) < 3:
        return 400, {"ok": False, "error": "Слишком короткий запрос для поиска в ЕГРЮЛ."}

    import tempfile
    cookie_fd, cookie_file = tempfile.mkstemp(prefix="egrul_", suffix=".txt")
    os.close(cookie_fd)
    try:
        data1 = _http_egrul_request(
            "https://egrul.nalog.ru/",
            data_dict={"query": clean_query, "region": region, "PreventChromeAutocomplete": ""},
            cookie_file=cookie_file
        )
        token = data1.get("t")
        if not token:
            return 502, {"ok": False, "error": "ФНС не вернула токен поиска."}

        data2 = _http_egrul_request(f"https://egrul.nalog.ru/search-result/{token}", cookie_file=cookie_file)
        rows = data2.get("rows") or []
        if not rows and region:
            data1 = _http_egrul_request(
                "https://egrul.nalog.ru/",
                data_dict={"query": clean_query, "region": "", "PreventChromeAutocomplete": ""},
                cookie_file=cookie_file
            )
            token = data1.get("t")
            if token:
                data2 = _http_egrul_request(f"https://egrul.nalog.ru/search-result/{token}", cookie_file=cookie_file)
                rows = data2.get("rows") or []

        if not rows:
            return 404, {"ok": False, "error": "Организация не найдена в ЕГРЮЛ/ЕГРИП."}

        active_rows = [r for r in rows if not r.get("e")]
        candidates = active_rows if active_rows else rows

        if not is_id_query:
            q_norm = re.sub(r"[^а-яёa-z0-9]", "", clean_query.lower())
            exact = [
                r for r in candidates
                if re.sub(r"[^а-яёa-z0-9]", "", (r.get("c") or "").lower()) == q_norm
                or re.sub(r"[^а-яёa-z0-9]", "", (r.get("n") or "").lower()) == q_norm
            ]
            row = exact[0] if exact else candidates[0]
        else:
            row = candidates[0]

        director_info = _parse_egrul_director(row.get("g"))
        inn_val = row.get("i") or (digits_only if len(digits_only) in (10, 12) else "")
        region_from_inn = inn_val[:2] if len(inn_val) >= 2 and inn_val[:2].isdigit() else ""

        full_address = row.get("a") or ""
        addr_source = "search" if full_address else ""
        addr_debug_parts = []
        if not full_address and (inn_val or row.get("o")):
            full_address, it_dbg = _fetch_address_from_itsoft(inn_val, row.get("o") or "")
            if full_address:
                addr_source = "itsoft"
            elif it_dbg:
                addr_debug_parts.append(it_dbg)
        if not full_address and row.get("t"):
            full_address, pdf_dbg = _fetch_address_from_egrul_pdf(row.get("t"), cookie_file=cookie_file)
            if full_address:
                addr_source = "pdf"
            elif pdf_dbg:
                addr_debug_parts.append(pdf_dbg)
        addr_debug = "; ".join(addr_debug_parts)
        if not full_address:
            full_address = row.get("rn") or ""
            addr_source = "region_only"

        post_m = re.search(r"\b(\d{6})\b", full_address)
        post_index = post_m.group(1) if post_m else ""

        return 200, {
            "ok": True,
            "data": {
                "name": row.get("c") or row.get("n") or "",
                "fullName": row.get("n") or row.get("c") or "",
                "inn": inn_val,
                "ogrn": row.get("o") or "",
                "kpp": row.get("p") or "",
                "address": full_address,
                "addressSource": addr_source,
                "addressDebug": addr_debug,
                "postIndex": post_index,
                "regionName": row.get("rn") or "",
                "regionCode": region_from_inn,
                "director": director_info["raw"],
                "directorPosition": director_info["position"],
                "directorSurname": director_info["surname"],
                "directorName": director_info["name"],
                "directorPatronymic": director_info["patronymic"],
                "terminated": bool(row.get("e"))
            }
        }
    except Exception as ex:
        return 502, {"ok": False, "error": f"Ошибка запроса к ЕГРЮЛ: {ex}"}
    finally:
        try:
            if os.path.exists(cookie_file):
                os.remove(cookie_file)
        except Exception:
            pass


@app.route("/api/egrul")
def api_egrul():
    """Proxy lookup to FNS EGRUL (egrul.nalog.ru) by INN, OGRN, or organization name."""
    status, payload = lookup_egrul(request.args.get("query"), request.args.get("region"))
    return jsonify(payload), status


def _extract_pdf_bytes_text(raw_bytes):
    try:
        from pypdf import PdfReader
    except ImportError:
        return 501, {"ok": False, "error": "Для чтения PDF на сервере требуется библиотека pypdf."}
    try:
        reader = PdfReader(io.BytesIO(raw_bytes))
        pages = [(p.extract_text() or "").strip() for p in reader.pages]
        text = "\n\n".join(t for t in pages if t)
        if not text:
            return 422, {"ok": False, "error": "В PDF не найден текстовый слой (возможно, это скан-изображение)."}
        return 200, {"ok": True, "text": text}
    except Exception as ex:
        return 400, {"ok": False, "error": f"Ошибка чтения PDF: {ex}"}


@app.route("/api/extract-pdf", methods=["POST"])
def api_extract_pdf():
    raw_bytes = request.get_data() if not request.files else request.files[next(iter(request.files))].read()
    status, payload = _extract_pdf_bytes_text(raw_bytes)
    return jsonify(payload), status


def _extract_doc_bytes_text(raw_bytes):
    """Extract readable text from legacy .doc (Word 97-2003) via Word/LibreOffice if available, or UTF-16LE/CP1251 binary scan."""
    import tempfile
    import subprocess
    import shutil

    # 1. Try LibreOffice if installed
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if soffice:
        try:
            with tempfile.TemporaryDirectory() as td:
                in_path = os.path.join(td, "input.doc")
                with open(in_path, "wb") as f:
                    f.write(raw_bytes)
                subprocess.run([soffice, "--headless", "--convert-to", "txt:Text", "--outdir", td, in_path], capture_output=True, timeout=20)
                out_path = os.path.join(td, "input.txt")
                if os.path.exists(out_path):
                    txt = open(out_path, "r", encoding="utf-8", errors="replace").read().strip()
                    if txt:
                        return 200, {"ok": True, "text": txt}
        except Exception:
            pass

    # 2. Pure-Python fallback: scan UTF-16LE and CP1251 text runs in OLE2 .doc
    chunks = []
    # UTF-16LE runs (standard in Word 97-2003 Cyrillic documents)
    u16 = raw_bytes.decode("utf-16-le", errors="ignore")
    for m in re.finditer(r"[А-Яа-яЁёA-Za-z0-9][А-Яа-яЁёA-Za-z0-9\s.,:;!?\"'«»()\-–—/№%]{12,}", u16):
        s = re.sub(r"\s+", " ", m.group(0)).strip()
        if len(s) >= 12:
            chunks.append(s)

    if len("".join(chunks)) < 200:
        cp = raw_bytes.decode("cp1251", errors="ignore")
        for m in re.finditer(r"[А-Яа-яЁёA-Za-z0-9][А-Яа-яЁёA-Za-z0-9\s.,:;!?\"'«»()\-–—/№%]{12,}", cp):
            s = re.sub(r"\s+", " ", m.group(0)).strip()
            if len(s) >= 12 and s not in chunks:
                chunks.append(s)

    text = "\n".join(chunks).strip()
    if not text:
        return 422, {"ok": False, "error": "Не удалось извлечь текст из .doc файла."}
    return 200, {"ok": True, "text": text}


@app.route("/api/extract-doc", methods=["POST"])
def api_extract_doc():
    raw_bytes = request.get_data() if not request.files else request.files[next(iter(request.files))].read()
    status, payload = _extract_doc_bytes_text(raw_bytes)
    return jsonify(payload), status


def _run_stdlib_server(host="127.0.0.1", port=5000):
    from functools import partial
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
    import urllib.parse

    class FallbackHandler(SimpleHTTPRequestHandler):
        def do_GET(self):
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/api/egrul":
                qs = urllib.parse.parse_qs(parsed.query)
                q = (qs.get("query") or [""])[0]
                reg = (qs.get("region") or [""])[0]
                status, payload = lookup_egrul(q, reg)
                body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if parsed.path == "/api/dictionaries":
                body = json.dumps(DICTIONARIES, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if parsed.path.startswith("/api/preset/"):
                preset_name = parsed.path.split("/api/preset/", 1)[1]
                body = json.dumps(get_preset(preset_name), ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if parsed.path == "/":
                self.path = "/index.html"
            return super().do_GET()

        def do_POST(self):
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/api/extract-pdf":
                length = int(self.headers.get("Content-Length") or 0)
                raw_bytes = self.rfile.read(length) if length > 0 else b""
                status, payload = _extract_pdf_bytes_text(raw_bytes)
                body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if parsed.path == "/api/extract-doc":
                length = int(self.headers.get("Content-Length") or 0)
                raw_bytes = self.rfile.read(length) if length > 0 else b""
                status, payload = _extract_doc_bytes_text(raw_bytes)
                body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            self.send_response(404)
            self.end_headers()

        def log_message(self, format, *args):
            pass

    handler = partial(FallbackHandler, directory=BASE_DIR)
    print(f"Starting fallback HTTP server (without Flask) on http://{host}:{port} ...")
    ThreadingHTTPServer((host, port), handler).serve_forever()


def _find_free_port(preferred=5000):
    import socket
    for p in (preferred, 0):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                s.bind(("127.0.0.1", p))
                return s.getsockname()[1]
        except OSError:
            continue
    return preferred


def _run_frozen_desktop():
    import threading
    import webbrowser
    port = int(os.environ.get("TZ_PORT") or _find_free_port(5000))
    url = f"http://127.0.0.1:{port}"

    if HAS_FLASK:
        from werkzeug.serving import make_server
        srv = make_server("127.0.0.1", port, app, threaded=True)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        stop_srv = srv.shutdown
    else:
        t = threading.Thread(target=_run_stdlib_server, args=("127.0.0.1", port), daemon=True)
        t.start()
        stop_srv = lambda: None

    threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        import tkinter as tk
        root = tk.Tk()
        root.title("ТЗ Минстрой (XML)")
        root.geometry("390x155")
        root.resizable(False, False)

        tk.Label(root, text="Редактор ТЗ на инженерные изыскания", font=("Segoe UI", 10, "bold")).pack(pady=(14, 4))
        tk.Label(root, text=f"Сервер запущен: {url}", font=("Segoe UI", 9), fg="#1e40af").pack(pady=(0, 12))

        btn_frame = tk.Frame(root)
        btn_frame.pack()
        tk.Button(btn_frame, text="Открыть в браузере", width=18, command=lambda: webbrowser.open(url)).pack(side="left", padx=6)

        def on_exit():
            try:
                stop_srv()
            except Exception:
                pass
            root.destroy()

        tk.Button(btn_frame, text="Остановить и выйти", width=18, command=on_exit).pack(side="left", padx=6)
        root.protocol("WM_DELETE_WINDOW", on_exit)
        root.mainloop()
    except Exception:
        t.join()


if __name__ == "__main__":
    if getattr(sys, "frozen", False):
        _run_frozen_desktop()
    else:
        import threading
        import webbrowser
        port = int(os.environ.get("TZ_PORT") or _find_free_port(5000))
        if os.environ.get("TZ_OPEN_BROWSER") == "1":
            threading.Timer(0.6, lambda: webbrowser.open(f"http://127.0.0.1:{port}")).start()
        if HAS_FLASK:
            print(f"Starting Engineering Surveys Task Web Application on http://127.0.0.1:{port} ...")
            app.run(host="127.0.0.1", port=port, debug=False)
        else:
            _run_stdlib_server("127.0.0.1", port)
