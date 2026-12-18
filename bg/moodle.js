// Moodle の内部 Web API（/lib/ajax/service.php）を呼ぶ。

import { fetchSessionKeyFromPage, LoginRequiredError, loginToMoodle } from "./login.js";
import { parseHTML } from "./parse.js";
import { parseDueFromText } from "./due-text.js";

const { MOODLE_ORIGIN, getSettings, DAY } = globalThis.WMP;

const SESSION_KEY_CACHE = "sessionKeyCache";
const SESSION_KEY_TTL = 2 * 60 * 60 * 1000;

export class NotLoggedInError extends Error {
    constructor() {
        super(globalThis.WMP.t("Waseda Moodle にログインしていません"));
        this.name = "NotLoggedInError";
    }
}

export async function setSessionKeyCache(sessionKey) {
    await chrome.storage.session.set({
        [SESSION_KEY_CACHE]: { sessionKey, expireAt: Date.now() + SESSION_KEY_TTL },
    });
}

async function clearSessionKeyCache() {
    await chrome.storage.session.remove(SESSION_KEY_CACHE);
}

/** セッションキーを取得する。キャッシュ → Moodle のページ → 自動ログイン の順に試す */
export async function getSessionKey({ allowLogin = true } = {}) {
    const { [SESSION_KEY_CACHE]: cache } = await chrome.storage.session.get(SESSION_KEY_CACHE);
    if (cache && cache.expireAt > Date.now()) return cache.sessionKey;

    let key = await fetchSessionKeyFromPage();
    if (!key && allowLogin) key = await tryAutoLogin();
    if (!key) throw new NotLoggedInError();

    await setSessionKeyCache(key);
    return key;
}

async function tryAutoLogin() {
    const settings = await getSettings();
    if (!settings.autoLoginEnabled) return null;
    try {
        return await loginToMoodle({ skipCheck: true });
    } catch (e) {
        if (e instanceof LoginRequiredError) return null;
        throw e;
    }
}

let lastCall = 0;
/** Moodle に負荷をかけないよう、API 呼び出しの間隔を空ける */
async function rateLimit() {
    const wait = lastCall + 300 - Date.now();
    lastCall = Math.max(Date.now(), lastCall + 300);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

/**
 * Moodle API を呼ぶ。セッション切れなら一度だけ再取得してやり直す。
 *
 * @param {string} methodname
 * @param {object} args
 */
export async function callMoodleAPI(methodname, args, { retried = false } = {}) {
    await rateLimit();
    const sessionKey = await getSessionKey();
    const response = await fetch(
        `${MOODLE_ORIGIN}/lib/ajax/service.php?sesskey=${encodeURIComponent(sessionKey)}&info=${methodname}`,
        {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify([{ index: 0, methodname, args }]),
        }
    );
    if (!response.ok) throw new Error(globalThis.WMP.t("Moodle API エラー: {status}", { status: response.status }));
    const json = await response.json();

    if (!Array.isArray(json)) throw new Error(json?.error ?? globalThis.WMP.t("Moodle API から不正な応答がありました"));
    const [result] = json;
    if (result.error) {
        const code = result.exception?.errorcode;
        if ((code === "servicerequireslogin" || code === "invalidsesskey") && !retried) {
            await clearSessionKeyCache();
            return callMoodleAPI(methodname, args, { retried: true });
        }
        if (code === "servicerequireslogin") throw new NotLoggedInError();
        throw new Error(result.exception?.message ?? globalThis.WMP.t("Moodle API エラー"));
    }
    return result.data;
}

/** セッションキーが有効か（セッション延長にも使う） */
export async function touchSession(sessionKey) {
    try {
        const response = await fetch(
            `${MOODLE_ORIGIN}/lib/ajax/service.php?sesskey=${encodeURIComponent(sessionKey)}&info=core_session_touch`,
            {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify([{ index: 0, methodname: "core_session_touch", args: {} }]),
            }
        );
        const json = await response.json();
        return Array.isArray(json) && !json[0]?.error;
    } catch {
        return false;
    }
}

// ===== キャッシュ =====

/** 取得中のもの（同じキーへの同時の呼び出しは、1回の取得を待って結果を分け合う） */
const inFlight = new Map();

/**
 * キャッシュが古ければ取り直す。
 * stale: true なら、古いキャッシュがあるときはそれをすぐ返し（stale: true を付ける）、取り直しは裏で行う。
 * 取り直した結果は chrome.storage に書くので、画面は WMP.onCacheUpdated で受け取って描き直す。
 */
async function withCache(key, ttlMs, force, fetcher, { stale = false } = {}) {
    if (stale && !force) {
        // 取り直している最中なら、古いものではなくその結果を待つ（提出した直後に取り直しているときなど）
        if (inFlight.has(key)) return inFlight.get(key);
        const { [key]: cache } = await chrome.storage.local.get(key);
        if (cache && Date.now() - cache.timestamp >= ttlMs) {
            refreshCache(key, ttlMs, false, fetcher).catch(() => {});
            return { value: cache.value, cached: true, stale: true, timestamp: cache.timestamp };
        }
    }
    return refreshCache(key, ttlMs, force, fetcher);
}

function refreshCache(key, ttlMs, force, fetcher) {
    const running = inFlight.get(key);
    if (running) return running;
    const promise = withCacheOnce(key, ttlMs, force, fetcher).finally(() => inFlight.delete(key));
    inFlight.set(key, promise);
    return promise;
}

async function withCacheOnce(key, ttlMs, force, fetcher) {
    const { [key]: cache } = await chrome.storage.local.get(key);
    if (!force && cache && Date.now() - cache.timestamp < ttlMs) return { value: cache.value, cached: true, timestamp: cache.timestamp };
    try {
        const value = await fetcher();
        const timestamp = Date.now();
        await chrome.storage.local.set({ [key]: { value, timestamp } });
        return { value, cached: false, timestamp };
    } catch (e) {
        // 取得に失敗しても古いキャッシュがあれば返す
        if (cache) return { value: cache.value, cached: true, timestamp: cache.timestamp, error: String(e.message ?? e) };
        throw e;
    }
}

export async function clearCaches() {
    await chrome.storage.local.remove(["timelineCache", "coursesCache", DESCRIPTION_DUE_CACHE, DESCRIPTION_DUE_ITEMS, ANSWERED_KEY]);
    await clearSessionKeyCache();
}

// ===== タイムライン（課題など） =====

async function fetchActionEvents(timesortfrom, { forceScan = false } = {}) {
    const LIMIT = 50;
    const events = [];
    for (;;) {
        const data = await callMoodleAPI("core_calendar_get_action_events_by_timesort", {
            aftereventid: events[events.length - 1]?.id ?? 0,
            limitnum: LIMIT,
            limittononsuspendedevents: true,
            timesortfrom,
        });
        events.push(...data.events);
        if (data.events.length < LIMIT) break;
    }
    const moodleEvents = await dropCompleted(events.map(slimEvent));
    // 説明文から読んだ期限は、前に探した結果を使う（探し直すと科目の数だけページを開くので、待たずに裏で行う）
    const { [DESCRIPTION_DUE_ITEMS]: found } = await chrome.storage.local.get(DESCRIPTION_DUE_ITEMS);
    if (forceScan || !found || Date.now() - found.at >= DESCRIPTION_SCAN_INTERVAL) scanDescriptionDue(moodleEvents, timesortfrom);
    return [...moodleEvents, ...mergeableDescriptionItems(moodleEvents, found?.items ?? [], timesortfrom)];
}

/** 活動の URL（view.php?id=…）から cmid を取り出す */
function cmidOf(e) {
    try {
        return new URL(e.url).searchParams.get("id");
    } catch {
        return null;
    }
}

/**
 * アンケート・フィードバック・投票は、回答した後も「閲覧」の操作つきで締切に残り続けることがあるので、
 * 活動完了が「完了」になっているものは外す。
 * 課題・小テストは対象にしない（「見たら完了」の設定だと、提出前に消えてしまうため。提出すれば Moodle が外す）。
 * 完了状態は、コースのページと同じ core_courseformat_get_state で科目ごとに読む。読めなければそのまま残す。
 */
const COMPLETION_MODULES = ["questionnaire", "feedback", "choice"];

async function dropCompleted(events) {
    const targets = events.filter((e) => COMPLETION_MODULES.includes(e.modulename) && e.course?.id && cmidOf(e));
    const done = new Set();
    /** 活動完了の設定が無く、完了状態では回答したか分からない活動 */
    const untracked = new Set();
    for (const courseid of new Set(targets.map((e) => e.course.id))) {
        try {
            const state = JSON.parse(await callMoodleAPI("core_courseformat_get_state", { courseid }));
            for (const cm of state.cm ?? []) {
                // completionstate: 1 = 完了, 2 = 合格, 3 = 不合格（いずれも取り組み済み）。isoverallcomplete は Moodle 4.3 以降
                if (cm.isoverallcomplete === true || cm.completionstate > 0) done.add(String(cm.id));
                else if (cm.completionstate === undefined) untracked.add(String(cm.id));
            }
        } catch {
            // その科目の完了状態が読めなければ、外さずに残す
        }
    }
    // 活動完了の設定が無いアンケートは、ページの「すでに回答済みです」で判断する（回答済みは変わらないので覚えておく）
    const answered = await answeredQuestionnaires(targets.filter((e) => e.modulename === "questionnaire" && untracked.has(cmidOf(e))));
    for (const cmid of answered) done.add(cmid);
    const kept = done.size === 0 ? events : events.filter((e) => !(COMPLETION_MODULES.includes(e.modulename) && done.has(cmidOf(e))));
    // 開始と終了の両方が出ている活動は、開始の方を外す（開始の日時が過ぎると「期限切れ」に見えてしまうため）
    const closing = new Set(kept.filter((e) => e.eventtype === "close").map((e) => `${e.modulename}:${cmidOf(e)}`));
    return kept.filter((e) => !(e.eventtype === "open" && closing.has(`${e.modulename}:${cmidOf(e)}`)));
}

const ANSWERED_KEY = "answeredQuestionnaires";

/**
 * 回答済みのアンケートの cmid（一度回答済みと分かったものは聞き直さない）。
 * 科目の「活動の概要」の API の「回答済み」の欄で見る。アンケートのページを開くと、
 * Moodle がその科目の「最終アクセス」を更新して、マイコースの「最終アクセス順」が変わってしまうため。
 */
async function answeredQuestionnaires(events) {
    const { [ANSWERED_KEY]: known = [] } = await chrome.storage.local.get(ANSWERED_KEY);
    const answered = new Set(known);
    const unknown = events.filter((e) => !answered.has(cmidOf(e)));
    let changed = false;
    for (const courseid of new Set(unknown.map((e) => e.course.id))) {
        try {
            for (const a of await activityOverview(courseid, "questionnaire")) {
                // 回答済みは印（pix）、未回答は { value: false }
                const responded = a.items.responded;
                if (responded && (responded.pix || responded.value === true) && !answered.has(a.cmid)) {
                    answered.add(a.cmid);
                    changed = true;
                }
            }
        } catch {
            // 読めなければ残す
        }
    }
    // 古いものから捨てて、増え続けないようにする
    if (changed) await chrome.storage.local.set({ [ANSWERED_KEY]: [...answered].slice(-200) });
    return answered;
}

/**
 * 科目の「活動の概要」（Moodle 5.0 の /course/overview.php と同じ API）。
 * ページを開かないので、科目の「最終アクセス」は変わらない。
 * @returns {Promise<{ cmid: string, name: string, url: string, items: Record<string, any> }[]>}
 *   items は列のキー（duedate・submissionstatus・responded など）→ その欄の中身（contentjson を読んだもの）
 */
async function activityOverview(courseid, modname) {
    const data = await callMoodleAPI("core_courseformat_get_overview_information", { courseid, modname });
    return (data.activities ?? []).map((a) => ({
        cmid: String(a.cmid),
        name: a.name,
        url: a.url,
        items: Object.fromEntries(
            (a.items ?? []).map((i) => {
                try {
                    return [i.key, JSON.parse(i.contentjson)];
                } catch {
                    return [i.key, null];
                }
            })
        ),
    }));
}

// ===== Moodle で期限を設定していない課題 =====
//
// Moodle の締切（タイムライン）には、期限が設定された課題しか出ない。期限を設定せず、説明文に
// 「12月11日（金）13:00までに提出してください」とだけ書く先生もいるので、今の科目の課題一覧から
// 未提出で Moodle の締切に出ていない課題を探し、説明文から期限を読み取れたものを締切に加える。
// 期限がどこにも無い課題は「期限なし」（noDue: true、timesort: null）として別に返す。
// 課題の一覧・期限・提出状況は「活動の概要」の API で読む（ページを開くと、Moodle が科目の「最終アクセス」を
// 更新して、マイコースの「最終アクセス順」が巡回した順に変わってしまうため）。説明文だけは API が無いので
// 課題のページを開くが、期限の無い未提出の課題だけ、1週間に1回にする。

/** 説明文の期限から作った項目の eventtype */
export const DESCRIPTION_DUE_EVENT = "wmpdescriptiondue";
/** 最後に探した結果 { at, items }（締切を取り直すたびに探すと遅いので、間を空けて裏で探す） */
const DESCRIPTION_DUE_ITEMS = "descriptionDueItems";
const DESCRIPTION_SCAN_INTERVAL = 30 * 60 * 1000;
/** 同時に読む科目の数 */
const DESCRIPTION_SCAN_CONCURRENCY = 4;

/** 探した項目のうち、Moodle の締切に出ていないもの・期限が範囲内のものを、今の時刻で作り直して返す */
function mergeableDescriptionItems(moodleEvents, items, from) {
    const known = new Set(moodleEvents.filter((e) => e.id > 0).map(cmidOf).filter(Boolean));
    const now = Date.now();
    return items
        .filter((e) => !known.has(String(-e.id)) && (e.noDue || e.timesort >= from))
        .map((e) => (e.noDue ? e : { ...e, overdue: e.timesort * 1000 < now }));
}

let scanning = null;
/** 説明文から期限を探し直し、締切のキャッシュの該当部分を差し替える（待たない） */
function scanDescriptionDue(moodleEvents, from) {
    if (scanning) return;
    scanning = (async () => {
        try {
            const items = await fetchDescriptionDueAssignments(moodleEvents, from);
            await chrome.storage.local.set({ [DESCRIPTION_DUE_ITEMS]: { at: Date.now(), items } });
            const { timelineCache: cache } = await chrome.storage.local.get("timelineCache");
            if (!cache) return;
            const base = cache.value.filter((e) => e.id > 0);
            await chrome.storage.local.set({ timelineCache: { ...cache, value: [...base, ...mergeableDescriptionItems(base, items, from)] } });
        } catch (e) {
            // 読めなくても、Moodle の締切と前に探した結果で一覧は出す
            console.error("scanDescriptionDue failed", e);
        } finally {
            scanning = null;
        }
    })();
}
const DESCRIPTION_DUE_CACHE = "descriptionDueCache";
/**
 * 課題ページを読み直す間隔（先生が説明文を直すことがあるため）。
 * 開くたびにその科目の「最終アクセス」が変わるので、長めにする
 */
const DESCRIPTION_DUE_TTL = 7 * DAY;

/** 提出ステータスの文が「提出済み」か（「下書き（未提出）」は未提出として扱う） */
function isSubmittedStatus(status) {
    return /提出済み|submitted for grading/i.test(status) && !/未提出|not submitted/i.test(status);
}

async function fetchPage(url) {
    await rateLimit();
    const response = await fetch(url, { credentials: "include" });
    if (!response.ok || response.url.startsWith(`${MOODLE_ORIGIN}/login/`)) throw new NotLoggedInError();
    return response.text();
}

/**
 * @param {object[]} known - Moodle の締切から取った項目（これに出ている課題は探さない）
 * @param {number} from - これより前（Unix 秒）の期限は加えない
 */
async function fetchDescriptionDueAssignments(known, from) {
    const now = Date.now();
    const { value: courses } = await getCourses();
    const current = courses.filter(
        (c) => !c.hidden && (c.enddate ? c.enddate >= from : c.startdate >= (now - 365 * DAY) / 1000) && (!c.startdate || c.startdate * 1000 <= now + 14 * DAY)
    );
    const knownCmids = new Set(known.map(cmidOf).filter(Boolean));
    const { [DESCRIPTION_DUE_CACHE]: cache = {} } = await chrome.storage.local.get(DESCRIPTION_DUE_CACHE);
    const nextCache = {};
    const results = [];

    const scanCourse = async (course) => {
        let rows;
        try {
            rows = await activityOverview(course.id, "assign");
        } catch {
            return;
        }
        for (const a of rows) {
            // 提出ステータスの欄が無い（先生として見ている など）課題は対象にしない
            const status = a.items.submissionstatus;
            if (!status || knownCmids.has(a.cmid) || isSubmittedStatus(String(status.value ?? status.content ?? ""))) continue;
            // Moodle で期限が設定されている課題（期限が過ぎて締切に出ていないもの など）は、説明文を見ない
            if (a.items.duedate?.timestamp) continue;
            const row = { cmid: a.cmid, name: a.name, url: a.url };
            let info = cache[row.cmid];
            if (!info || now - info.at > DESCRIPTION_DUE_TTL || !("hasDueDate" in info)) {
                try {
                    const view = await parseHTML("assignView", await fetchPage(`${MOODLE_ORIGIN}/mod/assign/view.php?id=${encodeURIComponent(row.cmid)}`));
                    const hasDueDate = /期限|due/i.test(view.dates);
                    info = { at: now, hasDueDate, due: hasDueDate ? null : parseDueFromText(view.description, now) };
                } catch {
                    continue;
                }
            }
            nextCache[row.cmid] = info;
            const noDue = info.due === null && !info.hasDueDate;
            if (!noDue && (info.due === null || info.due < from)) continue;
            results.push({
                id: -Number(row.cmid), // Moodle のイベント ID と重ならないよう負の数にする
                name: row.name,
                activityname: row.name,
                modulename: "assign",
                eventtype: noDue ? undefined : DESCRIPTION_DUE_EVENT,
                timesort: noDue ? null : info.due,
                noDue,
                overdue: !noDue && info.due * 1000 < now,
                url: row.url,
                actionable: true,
                course: { id: Number(course.id), fullname: course.name },
            });
        }
    };
    // 科目ごとに数件ずつ並べて読む（rateLimit で呼び始めの間隔は空ける）
    const queue = [...current];
    await Promise.all(
        Array.from({ length: DESCRIPTION_SCAN_CONCURRENCY }, async () => {
            while (queue.length > 0) await scanCourse(queue.shift());
        })
    );
    await chrome.storage.local.set({ [DESCRIPTION_DUE_CACHE]: nextCache });
    return results;
}

/** 保存容量を抑えるため、使う項目だけ残す */
function slimEvent(e) {
    return {
        id: e.id,
        name: e.name,
        activityname: e.activityname,
        activitystr: e.activitystr,
        modulename: e.modulename,
        eventtype: e.eventtype,
        timesort: e.timesort,
        overdue: e.overdue,
        url: e.url ?? e.viewurl,
        actionUrl: e.action?.url,
        actionName: e.action?.name,
        actionable: e.action?.actionable,
        iconUrl: e.icon?.iconurl,
        course: e.course ? { id: e.course.id, fullname: e.course.fullname } : null,
    };
}

/**
 * 先生が設定した「完了予定日」（Moodle の表示では「〜 要完了」）か。提出期限ではない目安の日。
 * 古いキャッシュには eventtype が無いので、名前の末尾でも判断する（lib/timeline-view.js と同じ判定）
 */
function isExpectCompletion(e) {
    return e.eventtype === "expectcompletionon" || /(要完了|should be completed)\s*$/i.test(e.name ?? "");
}

/**
 * タイムラインを取得する（非表示設定を反映済み）。
 * value は期限のある項目。期限が無い未提出の課題は undated に分けて返す。
 *
 * @param {{ force?: boolean, includeHidden?: boolean }} options
 */
const TIMELINE_TTL = 10 * 60 * 1000;

function timelineFrom(settings) {
    return Math.floor((Date.now() - settings.timelineBackwardDays * DAY) / 1000);
}

/**
 * 小テスト・課題などのページを開いたら、締切をすぐ取り直す。
 * キャッシュは10分使うので、提出してすぐ科目のページやダッシュボードに戻ると、終わったものが締切に残って見えるため。
 * 取り直している間に締切を求められたら、古いものではなく取り直した結果を返す（withCache）。
 */
export async function refreshTimelineAfterActivity() {
    const settings = await getSettings();
    if (!settings.timelineEnabled) return;
    const from = timelineFrom(settings);
    await refreshCache("timelineCache", TIMELINE_TTL, true, () => fetchActionEvents(from));
}

export async function getTimeline({ force = false, includeHidden = false } = {}) {
    const settings = await getSettings();
    const from = timelineFrom(settings);
    // 古いキャッシュがあればすぐ返し、取り直しは裏で行う（取り直したら画面が WMP.onCacheUpdated で描き直す）
    const result = await withCache("timelineCache", TIMELINE_TTL, force, () => fetchActionEvents(from, { forceScan: force }), { stale: true });

    const until = Date.now() + settings.timelineForwardDays * DAY;
    const shown = (e) =>
        includeHidden ||
        (!settings.timelineHiddenEventIds.includes(e.id) &&
            !settings.timelineHiddenCourses.includes(String(e.course?.id)) &&
            !settings.timelineHiddenModuleNames.includes(e.modulename));
    const events = result.value.filter(
        (e) =>
            !e.noDue &&
            shown(e) &&
            (includeHidden || (e.timesort * 1000 <= until && !(settings.timelineHideExpectCompletion && isExpectCompletion(e))))
    );
    const undated = result.value.filter((e) => e.noDue && shown(e));
    return { ...result, value: events, undated };
}

// ===== 受講科目 =====

async function fetchEnrolledCourses() {
    const limit = 100;
    let offset = 0;
    const courses = [];
    for (;;) {
        const data = await callMoodleAPI("core_course_get_enrolled_courses_by_timeline_classification", {
            classification: "allincludinghidden",
            customfieldname: "",
            customfieldvalue: "",
            limit,
            offset,
            sort: "fullname",
        });
        courses.push(...data.courses);
        if (data.courses.length < limit) break;
        offset = data.nextoffset;
    }
    return courses.map((c) => ({
        id: String(c.id),
        wasedaId: c.idnumber,
        name: decodeEntities(c.fullname ?? ""),
        url: c.viewurl,
        image: c.courseimage?.startsWith("data:") ? undefined : c.courseimage,
        year: parseInt(c.coursecategory ?? "") || undefined,
        startdate: c.startdate,
        enddate: c.enddate,
        hidden: c.hidden ?? false,
    }));
}

function decodeEntities(text) {
    return text
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;/g, "'")
        .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

export async function getCourses({ force = false } = {}) {
    return withCache("coursesCache", 6 * 60 * 60 * 1000, force, fetchEnrolledCourses, { stale: true });
}

// ===== カレンダー（新デザインのカレンダー画面用） =====

/** 月のカレンダーを取得する（Moodle のカレンダー画面が月の移動に使っているのと同じ API） */
export async function getCalendarMonth({ year, month }) {
    const data = await callMoodleAPI("core_calendar_get_calendar_monthly_view", { year, month });
    return {
        periodname: data.periodname,
        daynames: (data.daynames ?? []).map((d) => ({ dayno: d.dayno, shortname: d.shortname })),
        weeks: (data.weeks ?? []).map((w) => ({
            prepadding: (w.prepadding ?? []).length,
            postpadding: (w.postpadding ?? []).length,
            days: (w.days ?? []).map((d) => ({
                mday: d.mday,
                wday: d.wday,
                timestamp: d.timestamp,
                istoday: Boolean(d.istoday),
                isweekend: Boolean(d.isweekend),
                events: (d.events ?? []).map(slimCalendarEvent).sort((a, b) => a.timestart - b.timestart),
            })),
        })),
    };
}

function slimCalendarEvent(e) {
    return {
        id: e.id,
        name: decodeEntities(e.name ?? ""),
        timestart: e.timestart,
        timeduration: e.timeduration ?? 0,
        eventtype: e.normalisedeventtype ?? e.eventtype,
        eventtypetext: e.normalisedeventtypetext ?? "",
        modulename: e.modulename ?? null,
        url: e.url ?? e.viewurl ?? null,
        overdue: Boolean(e.overdue),
        course: e.course ? { id: String(e.course.id), fullname: decodeEntities(e.course.fullname ?? "") } : null,
    };
}
