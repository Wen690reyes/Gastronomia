"""
Función serverless de Vercel (Python).

Hace de intermediario entre la página y TheMealDB:
    GET /api/themealdb?endpoint=search&s=pasta
    GET /api/themealdb?endpoint=lookup&i=52772
    GET /api/themealdb?endpoint=categories
    GET /api/themealdb?endpoint=areas
    GET /api/themealdb?endpoint=filter&c=Seafood     (o &a=Mexican)
"""

import json
import re
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlencode, urlparse

BASE = "https://www.themealdb.com/api/json/v1/1"
USER_AGENT = "SABORE-Explorer/1.0 (proyecto escolar)"
NAME = re.compile(r"^[\w \-'&]{1,60}$")  # categorías y cocinas
ID = re.compile(r"^\d{1,10}$")


class handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        # Vercel guarda la respuesta 1 hora para no saturar a TheMealDB
        self.send_header("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        query = parse_qs(urlparse(self.path).query)

        def get(name):
            return (query.get(name) or [""])[0].strip()

        endpoint = get("endpoint")

        if endpoint == "search":
            term = get("s")
            if not term or len(term) > 80:
                return self._send(400, {"error": "Término de búsqueda no válido."})
            url = f"{BASE}/search.php?{urlencode({'s': term})}"

        elif endpoint == "lookup":
            meal_id = get("i")
            if not ID.fullmatch(meal_id):
                return self._send(400, {"error": "Identificador de receta no válido."})
            url = f"{BASE}/lookup.php?{urlencode({'i': meal_id})}"

        elif endpoint == "categories":
            url = f"{BASE}/categories.php"

        elif endpoint == "areas":
            url = f"{BASE}/list.php?a=list"

        elif endpoint == "filter":
            kind, value = ("c", get("c")) if get("c") else ("a", get("a"))
            if not NAME.fullmatch(value):
                return self._send(400, {"error": "Filtro no válido."})
            url = f"{BASE}/filter.php?{urlencode({kind: value})}"

        else:
            return self._send(400, {"error": "Endpoint no válido."})

        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=20) as response:
                raw = response.read().decode("utf-8")
            # TheMealDB responde vacío cuando no hay resultados
            self._send(200, json.loads(raw) if raw.strip() else {"meals": None})
        except urllib.error.HTTPError as exc:
            self._send(exc.code, {"error": f"TheMealDB respondió con el código {exc.code}."})
        except Exception:
            self._send(502, {"error": "No fue posible consultar TheMealDB."})
