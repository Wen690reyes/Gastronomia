# SABORÉ — Explorador Gastronómico (versión para Vercel)

Recetario web que consume la API pública TheMealDB: busca recetas por nombre,
explora por categoría o país, mira ingredientes e instrucciones paso a paso y
guarda tus favoritos.

## Estructura
```
index.html            Página principal
styles.css            Estilos (mismo diseño que la versión Streamlit)
app.js                Lógica de la página
api/themealdb.py      Función de Vercel (Python) que consulta TheMealDB
```

## Cómo subirlo a Vercel
1. Crea un repositorio nuevo en GitHub y sube **el contenido** de esta carpeta
   (que `index.html` quede en la raíz y `api/themealdb.py` dentro de `api`).
2. En https://vercel.com: **Add New → Project** e importa el repositorio.
3. Deja *Framework Preset* en **Other** y pulsa **Deploy**.

> No subas el `app.py` ni el `requirements.txt` de Streamlit a este repositorio:
> Vercel podría confundirlos con una app de Python.

## Probarlo en tu computadora
- Rápido: `python -m http.server 8000` y abre http://localhost:8000
  (ahí consulta TheMealDB directo, sin la función de Vercel).
- Igual que en producción: `npm i -g vercel` y luego `vercel dev`.

## Datos guardados
Los favoritos se guardan en el navegador (localStorage), así que son privados
de cada persona y de cada dispositivo.

## Endpoints de TheMealDB utilizados
`search.php?s=` · `lookup.php?i=` · `categories.php` · `list.php?a=list` ·
`filter.php?c=` · `filter.php?a=` (sin API key).
