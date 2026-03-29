import puppeteer from 'puppeteer-core';
import fs from 'fs';

const paths = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
];
let execPath = paths.find(p => fs.existsSync(p));

(async () => {
    const browser = await puppeteer.launch({ executablePath: execPath, headless: true });
    const page = await browser.newPage();
    page.on('pageerror', err => console.log('PAGE ERROR:', err.toString()));
    page.on('console', msg => {
        if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text());
    });
    
    await page.goto('http://localhost:5173/');
    await new Promise(r => setTimeout(r, 2000));
    
    // Login
    await page.evaluate(() => {
        const link = Array.from(document.querySelectorAll('a')).find(a => a.textContent.includes('Apply for Access'));
        if(link) link.click();
    });
    await new Promise(r => setTimeout(r, 1000));
    const inputs = await page.$$('input');
    if (inputs.length >= 3) {
        await inputs[0].type('tester_rect');
        await inputs[1].type('rect@gis.com');
        await inputs[2].type('password123');
        await page.click('button[type="submit"]');
    }
    
    await new Promise(r => setTimeout(r, 5000));
    
    console.log('Clicking rectangle tool...');
    await page.evaluate(() => {
        const btn = document.querySelector('.leaflet-draw-draw-rectangle');
        if(btn) btn.click();
        else console.log('Rectangle button not found');
    });
    await new Promise(r => setTimeout(r, 1000));
    
    console.log('Dragging...');
    await page.mouse.move(400, 400);
    await page.mouse.down();
    await page.mouse.move(500, 500, { steps: 20 });
    await page.mouse.up();
    
    await new Promise(r => setTimeout(r, 2000));
    console.log('Done.');
    await browser.close();
})();
