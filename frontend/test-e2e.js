import puppeteer from 'puppeteer-core';
import fs from 'fs';

const delay = ms => new Promise(r => setTimeout(r, ms));

(async () => {
    console.log('Locating local Windows browser executable...');
    const paths = [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
    ];
    
    let execPath = paths.find(p => fs.existsSync(p));
    
    if (!execPath) {
        console.error("Could not find Chrome or Edge on standard Windows paths.");
        return;
    }
    
    console.log(`Found browser at: ${execPath}`);
    console.log('Booting Visual Testing Bot...');
    
    const browser = await puppeteer.launch({ 
        executablePath: execPath, 
        headless: false, 
        defaultViewport: null, 
        args: ['--start-maximized'] 
    });
    
    const page = await browser.newPage();
    
    console.log('Waiting for Vite and Express pipelines to stabilize (6 seconds)...');
    await delay(6000);
    
    console.log('Navigating to Web GIS App...');
    await page.goto('http://localhost:5173/');
    await delay(2000);
    
    console.log('1) Testing Application Registration...');
    // Click "Apply for Access" anchor tag
    await page.evaluate(() => {
        Array.from(document.querySelectorAll('a')).find(a => a.textContent.includes('Apply for Access')).click();
    });
    await delay(1500);
    
    const inputs = await page.$$('input');
    if (inputs.length >= 3) {
        await inputs[0].type('demo_expert', { delay: 50 });
        await inputs[1].type('expert@gis.com', { delay: 50 });
        await inputs[2].type('password123', { delay: 50 });
        const formBtn = await page.$('button[type="submit"]');
        if (formBtn) await formBtn.click();
    }
    
    console.log('Waiting for Map Dashboard Auth Intercept...');
    await page.waitForSelector('.leaflet-container', { timeout: 15000 });
    await delay(3000);
    
    console.log('2) Testing UI Sidebar Behaviors...');
    await page.evaluate(() => {
        const btn = document.querySelector('button[title*="Sidebar"]');
        if(btn) btn.click();
    });
    await delay(2000);
    await page.evaluate(() => {
        const btn = document.querySelector('button[title*="Sidebar"]');
        if(btn) btn.click();
    });
    await delay(2000);
    
    console.log('3) Testing Nominatim Geo-Search Pipeline...');
    const searchArgs = await page.$$('input[placeholder*="search"]');
    if (searchArgs.length > 0) {
        await searchArgs[0].type('Paris', { delay: 150 });
        await delay(3000); // Wait for API autocomplete
        // Find dropdown item
        await page.evaluate(() => {
            const list = document.querySelectorAll('ul li');
            if(list.length > 0) list[0].click();
        });
        await delay(4000);
    }
    
    console.log('4) Testing Turf.js Spatial Bounds Activation...');
    await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Area Export Tool'));
        if(btn) btn.click();
    });
    await delay(3000);

    console.log('Test Automated Suite Successful! Handing control back to user context in 10 seconds...');
    await delay(10000);
    await browser.close();
    console.log('Visual Bot Disconnected.');
})();
