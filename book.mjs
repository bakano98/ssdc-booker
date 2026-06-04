import { connect } from 'puppeteer-real-browser';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import fs from 'node:fs/promises';
import nodemailer from 'nodemailer';
import { creds } from './config.mjs';

const COOKIES_PATH = './cookies.json';

// takes in dateStr
function isWeekend(dateStr) {
    const d = new Date(dateStr.trim());
    const day = d.getDay();
    return day === 0 || day === 6;
}

// --- UTILS & SESSION ---

// Figure this out. You will need to make a `config.mjs` file and put in your
// gmail passkey. Or you can pass it in here directly.
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: creds.gmail_user,
        pass: creds.gmail_pass
    }
});

async function checkCartItems(page) {
    return await page.evaluate(async () => {
        try {
            const response = await fetch('/User/Payment/ReviewItems');
            if (!response.ok) return { error: `HTTP ${response.status}` };

            const html = await response.text();

            // Create a virtual parser
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');

            // Select all booking-detail cells
            const details = Array.from(doc.querySelectorAll('.booking-detail'))
                .map(el => el.innerText.trim())
                .filter(text => text !== ""); // Remove empty placeholders

            return details.length > 0;
        } catch (e) {
            return { error: e.message };
        }
    });
}

export async function sendSuccessEmail(date, sessionNo, extraDetails="") {
    const mailOptions = {
        from: `"${extraDetails} SSDC Booking Bot" ${creds.gmail_user}`,
        to: "<REPLACE>>@gmail.com", // replace with your own email
        subject: `[POSSIBLE BOOKING] - ${date}, session: ${sessionNo}`,
        html: `<h3> May have gotten booking. Check and make payment ASAP.<h3>`
    };

    try {
        await transporter.sendMail(mailOptions);
        console.log("[+] Notification email sent successfully.");
    } catch (error) {
        console.error("[!] Failed to send email:", error);
    }
}

export async function sendClosing() {
    const now = new Date().toLocaleString('en-SG', { timeZone: 'Asia/Singapore' });
    const mailOptions = {
        from: `"SSDC Bot Heartbeat" <${creds.gmail_user}>`,
        to: "<REPLACE>@gmail.com", // replace with your own email
        subject: `[SHUTDOWN] Bot is has successfully shut down`,
        text: '',
    };

    try {
        await transporter.sendMail(mailOptions);
    } catch (error) {
        console.error("[!] Heartbeat failed to send:", error);
    }
}

export async function saveCookies(page) {
    const cookies = await page.cookies();
    await fs.writeFile(COOKIES_PATH, JSON.stringify(cookies, null, 2));
    console.log(`[+] Cookies saved to ${COOKIES_PATH}`);
}

export async function restoreCookies(page) {
    try {
        const cookiesString = await fs.readFile(COOKIES_PATH, 'utf-8');
        const cookies = JSON.parse(cookiesString);
        await page.setCookie(...cookies);
        console.log(`[+] Cookies restored from ${COOKIES_PATH}`);
        return true;
    } catch (error) {
        console.log("[!] No cookies found to restore. Manual login required.");
        return false;
    }
}

async function randomSleep(min = 1000, max = 2000) {
    const duration = Math.floor(Math.random() * (max - min + 1)) + min;
    console.log(`[*] Sleeping for ${duration}ms`);
    await new Promise(resolve => setTimeout(resolve, duration));
}

async function askSlots() {
    const rl = readline.createInterface({ input, output });
    const slotsInput = await rl.question('Enter preferred slots separated by commas: ');
    const slots = slotsInput.split(',').map(s => s.trim());
    rl.close();
    return slots;
}


async function askCredentials() {
    const rl = readline.createInterface({ input, output });
    const credsInput = await rl.question('Enter your username THEN password, separated by a comma: ');
    const creds = credsInput.split(',').map(s => s.trim());
    rl.close();
    return creds;
}


async function askNewSession() {
    const rl = readline.createInterface({ input, output });
    const session = await rl.question('New session?: ');
    return session.toLowerCase().includes('y')
}

// --- SELECTORS & GENERATORS ---

async function generateSlotXPaths(startDateStr, preferredSlots) {
    const dateObj = new Date(startDateStr);
    if (isWeekend(startDateStr)) {
        console.log(`[*] Original preferredSlots: ${preferredSlots}`);
        preferredSlots = ["1", "2", "3", "4", "5", "6", "7"];
        console.log(`[*] Modified preferredSlots since it is a weekend: ${preferredSlots}`);
    }
    const formattedDate = `${dateObj.getDate()}/${dateObj.getMonth() + 1}/${dateObj.getFullYear()}`;

    const xpathParts = preferredSlots.map(slot => `contains(@id, '_${slot}_${formattedDate}')`);
    return `xpath///*[${xpathParts.join(' or ')}]`;
}

// --- PAGE ACTIONS ---

async function solveTurnstile(page) {
    await new Promise(resolve => setTimeout(resolve, 4000));
    try {
        console.log("[*] solveTurnstile called");
        const cfFrame = page.frames().find(f => f.url().includes('cloudflare'));
        const frameElement = await cfFrame.frameElement();
        const rect = await frameElement.boundingBox();

        if (rect) {
            const x = rect.x + 30;
            const y = rect.y + (rect.height / 2);
            console.log(`[*] Clicking pixel: ${x}, ${y}`);
            await page.mouse.move(x, y, { steps: 10 });
            await page.mouse.click(x, y);
            console.log("[+] Physical click sent.");
        }
    } catch (error) {
        console.log("[!] Turnstile not found or already solved.");
    }
}

async function setLastDayOfMonth(page) {
    const today = new Date();
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    const day = lastDay.getDate();
    const month = lastDay.toLocaleString('en-GB', { month: 'short' });
    const year = lastDay.getFullYear();

    // Set invalid date so it's easier to catch ANY changes?
    const formattedDate = `32 ${month} ${year}`;
    // console.log(`[*] Target Date (Last Day of Month): ${formattedDate}`);

    await page.evaluate((date) => {
        const el = document.querySelector('#SelectedDate');
        if (el) {
            el.value = date;
            el.dispatchEvent(new Event('change', { bubbles: true }));
            if (window.jQuery) { window.jQuery(el).change(); }
        }
    }, formattedDate);
    return formattedDate;
}

async function login(page, username, password) {
    await randomSleep();
    await page.waitForSelector("#UserName");
    await page.type('#UserName', username, { delay: 25 });
    await page.waitForSelector('#Password');
    await page.type('#Password', password, { delay: 25 });
    await page.click('button[type="submit"]');
}

async function navigateToBookingFlow(page) {
    const dropdown = 'div.dropdown.mr-1.show-mobile button';
    await page.waitForSelector(dropdown, { visible: true });
    await page.click(dropdown);

    const bookingLink = 'a.dropdown-item[href*="BookingList"]';
    await page.waitForSelector(bookingLink, { visible: true });
    await page.click(bookingLink);
    await randomSleep();

    const newBooking = '#btnNewBooking';
    await page.waitForSelector(newBooking, { visible: true });
    await page.$eval(newBooking, el => el.click());
    await randomSleep(1000, 2000);

    await page.waitForSelector('#chkProceed', { visible: true });
    await page.$eval('#chkProceed', el => el.scrollIntoView());
    await page.click('#chkProceed');
    await page.click('#lnkProceed');
    await randomSleep();
}

// --- CORE LOGIC WRAPPERS ---

async function handleNewDateFound(page, currentLessonDate, userSlots, modalSelector) {
    console.log(`[OLD HANDLER] NEW DATE DETECTED: ${currentLessonDate}`);
    const nextAvailXPaths = await generateSlotXPaths(currentLessonDate, userSlots);
    await randomSleep(1000, 1500);

    await Promise.all([
        page.click("#btn_checkforava"),
        page.waitForNavigation({ waitUntil: 'networkidle2' })
    ]);

    const availSlots = await page.$$(nextAvailXPaths);
    if (availSlots.length > 0) {
        console.log(`[***] Found ${availSlots.length} matching slots!`);
        for (let i = 0; i < availSlots.length; i++) {
            console.log(`Booking slot #${i + 1}`);
            try {
                const freshSlots = await page.$$(nextAvailXPaths);
                const currentSlot = freshSlots[i];
                if (!currentSlot) continue;

                await currentSlot.scrollIntoView();
                await currentSlot.click();
                await new Promise(r => setTimeout(r, 2000));
                await sendSuccessEmail(currentLessonDate, "");
                await page.waitForSelector(modalSelector, { visible: true, timeout: 4000 });
                await page.keyboard.press('Escape');
            } catch (error) {
                console.log(`[!] Error booking slot #${i + 1}: ${error}`);
                break;
            }
        }
    }
}

async function handleNewDateFoundTest(page, currentLessonDate, userSlots) {
    // const start = performance.now();
    const slotsToSearch = isWeekend(currentLessonDate) ? ["1", "2", "3", "4", "5"] : userSlots;

    const dataPromise = page.waitForResponse(async (res) => {
        return res.status() === 200;
    }).then(res => { return res.text() });

    await page.click("#btn_checkforava");
    const htmlData = await dataPromise;
    const regex = /id="([^"]+)"[^>]*class="slotBooking"/g;
    const bookingPayloads = [];
    var match;
    while ((match = regex.exec(htmlData)) !== null) {
        const p = match[1].split('_');
        const sessionNo = p[1];
        // Filter for preferred slots immediately during extraction
        if (slotsToSearch.includes(sessionNo)) {
            bookingPayloads.push({
                slotId: p[0],
                sessionNo: sessionNo,
                date: p[2],
                language: p[3],
                ...(p.length > 4 && { sellBundleId: p[4], isOrientation: p[5] })
            });
        }
    }

    // console.log(`[BENCHMARK] TIME TAKEN FROM START TO GETTING ALL SLOTS THAT MATCH: ${performance.now() - start}`);

    if (bookingPayloads.length === 0) {
        console.log(`[${new Date().toLocaleTimeString()}] Found slots for ${currentLessonDate}, but no preferred slots found.`);
        return false;
    }

    const results = await page.evaluate(async (payloads) => {
        // Create an array of promises so we can fire and move on
        const getToken = () => document.querySelector('#formCourseSelect input[name="__RequestVerificationToken"]')?.value;

        let token = getToken();
        let limit = 0;
        while (!token && limit < 20) {
            await new Promise(r => setTimeout(r, 50));
            token = getToken();
            limit++;
        }
        return Promise.all(payloads.map(async (d, i) => {
            // Staggered delay for sending requests, but not delaying the creation of requests
            if (i > 0) await new Promise(r => setTimeout(r, i * 750));

            /**
             0	'__RequestVerificationToken'	'...'
             1	'SlotId'	'0'
             2	'SelectedSessionNumber'	'0'
             3	'SellBundleId'	'00000000-0000-0000-0000-000000000000'
             4	'IsOrientation'	'False'
             5	'GoogleCaptchaKey'	''
             6	'BookingType'	'PL'
             7	'SelectedDate'	'12 Apr 2026'
             8	'SelectedSessionType'	'N'
             9	'SelectedLocation'	'Woodlands'
             10	'CarModelId'	'6'
             11	'IsFiRequired'	'False'
             12	'FixedInstructor'	''
             13	'Language'	'0'
             */
            const body = `__RequestVerificationToken=${token}` +
                `&GoogleCaptchaKey=` +
                `&BookingType=PL` +
                `&SlotId=${d.slotId}` +
                `&SelectedSessionNumber=${d.sessionNo}` +
                `&SelectedDate=${encodeURIComponent(d.date)}` +
                `&SelectedSessionType=N` +
                `&SelectedLocation=Woodlands` +
                `&CarModelId=6` +
                `&Language=${d.language || '0'}` +
                `&IsFiRequired=False` +
                `&FixedInstructor=` +
                `&SellBundleId=${d.sellBundleId || '00000000-0000-0000-0000-000000000000'}` +
                `&IsOrientation=${d.isOrientation || 'False'}` +
                `&SelectedNoOfDaysToDisplays=7`;
            try {
                const response = await fetch('/User/Booking/AddBooking', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: body
                });
                return { ok: response.ok, session: d.sessionNo, date: d.date };
            } catch (e) {
                return { ok: false, session: d.sessionNo };
            }
        }));

        // Wait for all the staggered requests to settle
    }, bookingPayloads);

    // console.log(`[BENCHMARK] TIME TAKEN FROM START TO BOOKING: ${performance.now() - start}`);
    // moved to the end, shave off a little bit of time from function call to POST req
    console.log(`[NEW FAST HANDLER - ${new Date().toLocaleTimeString()}] NEW DATE DETECTED: ${currentLessonDate}, number of slots found were ${bookingPayloads.length}`)
    const cartSuccess = await checkCartItems(page);

    for (const res of results) {
        if (res.ok) {

            if (cartSuccess) {
                await sendSuccessEmail(res.date, res.session, "[LIKELY CARTED]");
            } else {
                await sendSuccessEmail(res.date, res.session, "")
            }
        }
    }

    if (!cartSuccess) {
        console.log(`[!] Found ${bookingPayloads.length} slots but failed to book any :(`);
    }
    return true;
}



async function handleNoDateChange(page, modalSelector) {
    const modalVisible = await page.waitForSelector(modalSelector, { visible: true, timeout: 4000 }).catch(() => null);
    if (modalVisible) {
        await new Promise(r => setTimeout(r, 1000));
        await page.keyboard.press('Escape');
    } else {
        throw new Error("[-] Stale session. Refreshing...");
    }
}

// --- MAIN ---

(async () => {
    const userSlots = await askSlots();
    const [username, password] = await askCredentials();
    const newSession = await askNewSession();
    const DROP_TIME = new Date("2026-05-30T23:59:00").getTime();
    var retries = 0;
    while (true) {
        let { browser, page } = await connect({
            headless: false,
            args: [
                '--no-sandbox',
                // '--disable-dev-shm-usage', // Critical for memory performance
                // '--disable-accelerated-2d-canvas',
                // '--disable-gpu',
                '--js-flags="--max-device-memory=4G"' // Allocates more RAM for JS execution
            ],
            customConfig: {},
            skipTarget: []
        });
        try {
            if (!newSession) {
                await restoreCookies(page);
            }

            await page.goto('https://www.ssdcl.com.sg/User/Login', { waitUntil: 'networkidle0' });
            // stale cookie, need to re-login
            const loggedIn = await page.waitForFunction(() =>
                window.location.href.includes('/User/Information'),
                { timeout: 5000 }
            ).catch(() => false);

            if (!loggedIn) {
                await randomSleep(5000, 6000);
                await login(page, username, password);
                await randomSleep();
            }

            console.log("[+] logged in successfully!");
            await saveCookies(page);
            await randomSleep(4000, 4000);

            try {
                console.log("[*] Navigating to booking page...")
                await navigateToBookingFlow(page);
            } catch (error) {
                await page.goto("https://www.ssdcl.com.sg/User/Booking/AddBooking?bookingType=PL", { waitUntil: 'networkidle0' });
            }
            await solveTurnstile(page);
            await randomSleep(1000, 2000);

            const searchButtonSelector = '#button-searchDate';
            const lessonDateSelector = '#SelectedDate';
            const modalSelector = '#modalMsgContent';
            while (true) {
                try {
                    // Just set to last day of the month regardless
                    await setLastDayOfMonth(page);
                    const oldDate = await page.$eval(lessonDateSelector, el => el.value);
                    const dataPromise = page.waitForResponse(async (res) =>
                        res.url().includes("GetEarliestSlotDate"),
                        { timeout: 45000 } // possible for server to be laggy and not respond sometimes, so set larger timeout
                    ).catch(() => null);
                    await page.waitForSelector(searchButtonSelector, { visible: true, timeout: 5000 });
                    await page.click(searchButtonSelector);
                    const resp = await dataPromise;

                    if (resp.status() != 200) {
                        throw new Error("[!] Stale session");
                    }

                    const newDate = await page.waitForFunction(
                        (sel, prev) => {
                            const el = document.querySelector(sel);
                            if (el && el.value !== prev && el.value !== "") {
                                return el.value.trim();
                            }
                        },
                        { timeout: 500 },
                        lessonDateSelector,
                        oldDate
                    ).then(handle => handle.jsonValue())
                        .catch(() => null);

                    if (newDate) {
                        await handleNewDateFoundTest(page, newDate, userSlots);
                    } else {
                        await handleNoDateChange(page, modalSelector);
                    }

                } catch (error) {
                    // throw again, then restart.
                    if (retries > 5) {
                        throw error;
                    }
                    console.warn(`[!] ${error.message}`);
                    await page.goto("https://www.ssdcl.com.sg/User/Booking/AddBooking?bookingType=PL", { waitUntil: "networkidle0" })
                    await solveTurnstile(page);
                    await saveCookies(page);
                    await randomSleep();
                    retries++;
                }
                if (DROP_TIME - Date.now() <= 0) {
                    await sendClosing();
                    process.exit(0);
                }
                const waitTime = 30000 + Math.floor(Math.random() * 8000);
                console.log(`[${new Date().toLocaleTimeString()}] Sleeping for ${(waitTime / 1000).toFixed(1)}s before next check...`);
                await new Promise(r => setTimeout(r, waitTime));
            }
        } catch (error) {
            console.log(`[${new Date().toLocaleTimeString()}] ${error}`)
            retries = 0;
            // close to clear heap, then it will restart at the top of the loop
            browser.close();
            browser = null;
            page = null;

            // sleep 5s to let GC do its job before restarting
            await randomSleep(5000, 5000);
        }
    }
})();