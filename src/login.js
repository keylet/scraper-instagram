import { chromium } from 'playwright';

(async () => {
    const browser = await chromium.launch({
        headless: false,
        slowMo: 100
    });

    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto('https://www.instagram.com/accounts/login/');

    console.log("👉 Inicia sesión manualmente y completa el CAPTCHA");
    console.log("👉 NO cierres nada hasta que entres al feed");

    // Espera REAL: hasta que esté logueado
    await page.waitForFunction(() => {
        return window.location.href.includes("instagram.com") &&
            !window.location.href.includes("login");
    }, { timeout: 0 }); // infinito (hasta que loguees)

    console.log("✅ Login detectado correctamente");

    // Espera extra para estabilizar cookies
    await page.waitForTimeout(5000);

    await context.storageState({ path: 'auth.json' });

    console.log("💾 Sesión guardada correctamente");

    await browser.close();
})();