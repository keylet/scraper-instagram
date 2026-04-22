const { chromium } = require('playwright');
const fs = require('fs').promises;
const XLSX = require('xlsx');

// CONFIGURACIÓN
const TARGET_PROFILE = 'leonardodicaprio';
const MAX_POSTS = 10;
const OUTPUT_FILE_JSON = './data/instagram_data.json';
const OUTPUT_FILE_EXCEL = './data/instagram_data.xlsx';
const USER_DATA_DIR = './data/chrome_profile';

async function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Función para guardar datos en Excel
async function saveToExcel(data, filePath) {
    // Preparar filas para Excel
    const rows = data.map(post => ({
        'URL': post.url,
        'Tipo': post.tipo,
        'Likes': post.likes || '',
        'Descripción': post.descripcion || '',
        'Texto Publicación': post.textoPublicacion || '',
        'Fecha': post.fecha || '',
        'Hashtags': (post.hashtags || []).join(', '),
        'Menciones': (post.menciones || []).join(', '),
        'Error': post.error || ''
    }));

    // Crear hoja de cálculo
    const worksheet = XLSX.utils.json_to_sheet(rows);
    // Ajustar anchos de columna (opcional)
    worksheet['!cols'] = [
        { wch: 50 }, // URL
        { wch: 10 }, // Tipo
        { wch: 12 }, // Likes
        { wch: 60 }, // Descripción
        { wch: 40 }, // Texto Publicación
        { wch: 25 }, // Fecha
        { wch: 40 }, // Hashtags
        { wch: 40 }, // Menciones
        { wch: 30 }  // Error
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Instagram Posts');
    XLSX.writeFile(workbook, filePath);
    console.log(`📊 Excel guardado en: ${filePath}`);
}

// Extraer datos de un post desde la página HTML (fallback)
async function extractPostDataHTML(page) {
    return await page.evaluate(() => {
        const metaDesc = document.querySelector('meta[property="og:description"]');
        let description = metaDesc ? metaDesc.getAttribute('content') : '';

        let postText = '';
        const textSelectors = ['div[class*="x1yztbdb"] span', 'h1 span', 'div[class*="_a9zr"]'];
        for (const sel of textSelectors) {
            const el = document.querySelector(sel);
            if (el && el.innerText) {
                postText = el.innerText;
                break;
            }
        }

        const fullText = description + ' ' + postText;
        const hashtags = fullText.match(/#[a-zA-Z0-9_]+/g) || [];
        const mentions = fullText.match(/@[a-zA-Z0-9_]+/g) || [];

        let likes = null;
        const bodyText = document.body.innerText;
        const likeMatch = bodyText.match(/([\d,.]+)\s+(me gusta|likes|like)/i);
        if (likeMatch) likes = likeMatch[1].replace(/,/g, '');

        const timeElem = document.querySelector('time');
        const fecha = timeElem ? timeElem.getAttribute('datetime') : null;
        const esVideo = !!document.querySelector('video');

        return {
            url: window.location.href,
            tipo: esVideo ? 'video' : 'imagen',
            likes: likes,
            descripcion: description.substring(0, 500),
            textoPublicacion: postText.substring(0, 500),
            fecha: fecha,
            hashtags: [...new Set(hashtags)].slice(0, 20),
            menciones: [...new Set(mentions)].slice(0, 20)
        };
    });
}

// Navegar a un post usando JSON directo (evita redirección)
async function navigateToPostDirect(page, url) {
    const postCode = url.match(/\/p\/([A-Za-z0-9_-]+)/)?.[1];
    if (!postCode) return { success: false, error: 'No se pudo extraer código del post' };

    const jsonUrl = `https://www.instagram.com/p/${postCode}/?__a=1&__d=1`;
    console.log(`   Intentando JSON: ${jsonUrl.substring(0, 70)}...`);

    try {
        const response = await page.goto(jsonUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });

        if (response && response.status() === 200) {
            const text = await response.text();
            let json;
            try {
                json = JSON.parse(text);
            } catch (e) {
                if (text.trim().startsWith('{')) json = JSON.parse(text);
                else throw e;
            }

            const media = json?.graphql?.shortcode_media || json?.data?.shortcode_media;
            if (media) {
                const caption = media.edge_media_to_caption?.edges[0]?.node?.text || '';
                const data = {
                    url: `https://www.instagram.com/p/${postCode}/`,
                    tipo: media.is_video ? 'video' : 'imagen',
                    likes: media.edge_media_preview_like?.count || null,
                    comentarios: media.edge_media_to_comment?.count || null,
                    descripcion: caption.substring(0, 500),
                    textoPublicacion: caption.substring(0, 500),
                    fecha: media.taken_at_timestamp ? new Date(media.taken_at_timestamp * 1000).toISOString() : null,
                    hashtags: caption.match(/#[a-zA-Z0-9_]+/g) || [],
                    menciones: caption.match(/@[a-zA-Z0-9_]+/g) || []
                };
                return { success: true, data };
            }
        }
    } catch (error) {
        console.log(`   JSON falló: ${error.message}`);
    }

    // Fallback: intentar HTML con manejo de redirección
    try {
        await page.goto(url, { waitUntil: 'commit', timeout: 15000 });
        await delay(2000);

        const metaRefresh = await page.evaluate(() => {
            const meta = document.querySelector('meta[http-equiv="refresh"]');
            if (meta) {
                const content = meta.getAttribute('content');
                const match = content.match(/url=(.+)/i);
                return match ? match[1] : null;
            }
            return null;
        });

        if (metaRefresh) {
            console.log(`   🔄 Redirigiendo a: ${metaRefresh}`);
            await page.goto(metaRefresh, { waitUntil: 'domcontentloaded', timeout: 15000 });
            await delay(2000);
        }

        const hasContent = await page.evaluate(() => !!document.querySelector('article, [role="main"], time'));
        if (hasContent) {
            const data = await extractPostDataHTML(page);
            return { success: true, data };
        }
        return { success: false, error: 'No se encontró contenido del post' };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// Extraer URLs de posts
async function extractPosts(page, targetProfile, maxPosts) {
    const baseUrl = 'https://www.instagram.com';
    let posts = new Set();
    let scrollAttempts = 0;
    const maxScrolls = 30;

    while (posts.size < maxPosts && scrollAttempts < maxScrolls) {
        const newUrls = await page.evaluate(({ baseUrl, targetProfile }) => {
            const urls = new Set();
            const allLinks = document.querySelectorAll('a[href*="/p/"]');

            for (const link of allLinks) {
                let href = link.getAttribute('href');
                if (!href) continue;

                let cleanPath = href.split('?')[0].split('#')[0];
                cleanPath = cleanPath.replace(/\/c\/[^\/]+/, '');

                let fullUrl = '';
                if (cleanPath.startsWith('http')) {
                    fullUrl = cleanPath;
                } else if (cleanPath.startsWith('/p/')) {
                    fullUrl = `${baseUrl}${cleanPath}`;
                } else if (cleanPath.includes('/p/')) {
                    const match = cleanPath.match(/(\/[^\/]+\/p\/[A-Za-z0-9_-]+)/);
                    if (match) fullUrl = `${baseUrl}${match[1]}`;
                }

                if (fullUrl && fullUrl.includes(`/${targetProfile}/p/`)) {
                    urls.add(fullUrl);
                }
            }
            return Array.from(urls);
        }, { baseUrl, targetProfile });

        const previousSize = posts.size;
        newUrls.forEach(url => posts.add(url));

        if (posts.size > previousSize) {
            console.log(`✅ Encontrados: ${posts.size}/${maxPosts} posts`);
        } else {
            console.log(`🔄 Scroll ${scrollAttempts + 1}: ${posts.size}/${maxPosts}`);
        }

        if (posts.size >= maxPosts) break;

        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await delay(2000);
        scrollAttempts++;
    }

    return Array.from(posts);
}

async function main() {
    console.log('\n🚀 SCRAPER INSTAGRAM v7.0 - JSON + EXCEL');
    console.log('═'.repeat(50));
    console.log(`📌 Perfil: ${TARGET_PROFILE}`);
    console.log(`📸 Posts: ${MAX_POSTS}`);
    console.log(`💾 Salidas: JSON + Excel`);
    console.log('═'.repeat(50));

    const readline = require('readline').createInterface({
        input: process.stdin,
        output: process.stdout
    });

    const browser = await chromium.launchPersistentContext(USER_DATA_DIR, {
        headless: false,
        slowMo: 50,
        viewport: { width: 1280, height: 800 }
    });

    const page = browser.pages()[0] || await browser.newPage();

    await page.goto('https://www.instagram.com/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await delay(3000);

    const isLoggedIn = await page.evaluate(() => {
        return !document.body.innerText.includes('Log in') &&
            !window.location.href.includes('login');
    });

    if (!isLoggedIn) {
        console.log('\n🔐 Inicia sesión MANUALMENTE (solo esta vez)');
        await page.goto('https://www.instagram.com/accounts/login/');
        await new Promise(resolve => {
            readline.question('✅ Presiona ENTER después de iniciar sesión: ', resolve);
        });
        console.log('✅ Sesión guardada');
    } else {
        console.log('✅ Sesión restaurada');
    }

    console.log(`\n📂 Navegando a perfil: ${TARGET_PROFILE}`);
    await page.goto(`https://www.instagram.com/${TARGET_PROFILE}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await delay(4000);

    await page.screenshot({ path: './data/profile_check.png', fullPage: false });
    console.log('📸 Screenshot guardado: ./data/profile_check.png');

    console.log('\n📜 Buscando publicaciones...');
    const postUrls = await extractPosts(page, TARGET_PROFILE, MAX_POSTS);

    if (postUrls.length === 0) {
        console.log('\n❌ No se encontraron posts.');
        await browser.close();
        readline.close();
        return;
    }

    console.log(`\n✅ Encontrados ${postUrls.length} posts. Extrayendo datos...\n`);

    const allPosts = [];
    for (let i = 0; i < postUrls.length; i++) {
        console.log(`📝 [${i+1}/${postUrls.length}] ${postUrls[i]}`);
        const result = await navigateToPostDirect(page, postUrls[i]);
        if (result.success) {
            console.log(`   ✅ Likes: ${result.data.likes || 'N/A'} | Hashtags: ${result.data.hashtags.length}`);
            allPosts.push(result.data);
        } else {
            console.log(`   ❌ Error: ${result.error}`);
            allPosts.push({ url: postUrls[i], error: result.error });
        }
        await delay(1000);
    }

    const results = {
        fechaExtraccion: new Date().toISOString(),
        perfil: TARGET_PROFILE,
        total: allPosts.length,
        exitosos: allPosts.filter(p => !p.error).length,
        publicaciones: allPosts
    };

    // Guardar JSON
    await fs.writeFile(OUTPUT_FILE_JSON, JSON.stringify(results, null, 2));
    console.log(`💾 JSON guardado en: ${OUTPUT_FILE_JSON}`);

    // Guardar Excel (solo publicaciones exitosas o todas, según prefieras)
    // Aquí guardamos todas, incluyendo errores
    await saveToExcel(allPosts, OUTPUT_FILE_EXCEL);

    console.log('\n' + '═'.repeat(50));
    console.log('📊 RESUMEN FINAL');
    console.log(`✅ Exitosos: ${results.exitosos}`);
    console.log(`❌ Fallidos: ${results.total - results.exitosos}`);
    console.log(`📁 Archivos generados:`);
    console.log(`   - ${OUTPUT_FILE_JSON}`);
    console.log(`   - ${OUTPUT_FILE_EXCEL}`);

    await browser.close();
    readline.close();
    console.log('\n🎉 SCRAPER FINALIZADO');
}

main().catch(console.error);