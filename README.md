# 📸 Instagram Scraper

[![Node.js](https://img.shields.io/badge/Node.js-18.x-green)](https://nodejs.org/)
[![Playwright](https://img.shields.io/badge/Playwright-1.59-blue)](https://playwright.dev/)
[![License](https://img.shields.io/badge/License-ISC-yellow)](LICENSE)

Scraper automatizado para extraer publicaciones de perfiles públicos de Instagram. Utiliza **Playwright** para navegación real y **API interna** (`?__a=1`) para obtener datos en JSON sin bloqueos.

---

## ✨ Características

- ✅ Extrae hasta `N` publicaciones de cualquier perfil público.
- ✅ Detecta tipo (imagen/video), likes, descripción, fecha, hashtags y menciones.
- ✅ Salida en **JSON** y **Excel (.xlsx)**.
- ✅ Sesión persistente – solo necesitas iniciar sesión **una vez**.
- ✅ Evita la pantalla de redirección "Vamos a redirigirte" usando el método directo `?__a=1`.
- ✅ Manejo robusto de errores y reintentos.
- ✅ Scroll automático para cargar más publicaciones.

---

## 🛠️ Requisitos

- Node.js (v18 o superior)
- npm

---

## 📦 Instalación

```bash
git clone https://github.com/keylet/scraper-instagram.git
cd scraper-instagram
npm install
```

---

## ⚙️ Configuración

Edita las constantes en `src/scraper.js`:

```javascript
const TARGET_PROFILE = 'leonardodicaprio';   // Perfil a scrapear
const MAX_POSTS = 10;                        // Número de posts a extraer
```

---

## 🚀 Uso

### Primera ejecución (inicio de sesión manual)

```bash
node src/scraper.js
```

- Se abrirá un navegador Chrome con un perfil persistente (`data/chrome_profile`).
- Inicia sesión manualmente en Instagram (solo la primera vez).
- Resuelve el captcha si aparece.
- El scraper continuará automáticamente y guardará los datos.

---

### Ejecuciones siguientes

```bash
node src/scraper.js
```

- El navegador se abrirá ya logueado.
- No habrá captcha ni redirecciones.
- Extraerá los posts automáticamente.

---

## 📂 Estructura del proyecto

```
scraper-instagram/
├── src/
│   └── scraper.js
├── data/
│   ├── instagram_data.json
│   ├── instagram_data.xlsx
│   ├── chrome_profile/
│   └── *.png
├── package.json
├── .gitignore
└── README.md
```

---

## 📊 Formato de salida

### JSON (`data/instagram_data.json`)

```json
{
  "fechaExtraccion": "2026-04-22T14:14:23.569Z",
  "perfil": "leonardodicaprio",
  "total": 10,
  "exitosos": 10,
  "publicaciones": [
    {
      "url": "https://www.instagram.com/leonardodicaprio/p/DWkarEelDaQ/",
      "tipo": "imagen",
      "likes": "1636",
      "descripcion": "...",
      "fecha": "2026-04-01T00:31:08.000Z",
      "hashtags": ["#SundanceFilmFestival"],
      "menciones": ["@janegoodallinst"]
    }
  ]
}
```

---

### Excel (`data/instagram_data.xlsx`)

Columnas:

- URL  
- Tipo  
- Likes  
- Descripción  
- Texto Publicación  
- Fecha  
- Hashtags  
- Menciones  
- Error  

---

## ⚠️ Notas importantes

- El perfil debe ser público.
- Instagram puede limitar la velocidad de extracción.
- El script incluye delays para evitar bloqueos.
- El endpoint `?__a=1` es una API interna no documentada.
- Si falla, el scraper usa automáticamente el método HTML.
- `.gitignore` evita subir:
  - `node_modules/`
  - `data/`
  - perfil de Chrome

---

## 🐛 Solución de problemas

| Problema | Posible solución |
|---------|----------------|
| No se encuentran posts | Verifica que el perfil sea público. Revisa `data/profile_check.png`. |
| Pantalla "Vamos a redirigirte" | Borra `data/chrome_profile` y vuelve a iniciar sesión. |
| Error ERR_ABORTED | Limpia cookies: `rm -rf data/chrome_profile` (Linux/macOS) o `rmdir /s /q data\chrome_profile` (Windows) |

---

## 📄 Licencia

ISC

---

## 🤝 Contribuciones

Las contribuciones son bienvenidas. Abre un issue o pull request.

---

## ❤️

Hecho con Playwright
