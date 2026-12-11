// 課題の説明文に書かれた提出期限（「12月11日（金）13:00までに提出してください」など）を読み取る。
// Moodle で期限を設定していない課題でも、締切の一覧に出せるようにするため。

const WEEKDAY = String.raw`(?:\s*[（(]\s*[月火水木金土日](?:曜日?)?\s*[)）])?`;
const TIME = String.raw`(?:\s*(?:(午前|午後|AM|PM)\s*)?(\d{1,2})\s*(?:[:：]\s*(\d{2})|時\s*(?:(\d{1,2})\s*分|半)?)(?:\s*(AM|PM)(?![a-z]))?|\s*(正午))?`;
const DATE = String.raw`(?:(\d{4})\s*[年/／.-]\s*)?(\d{1,2})\s*(?:月\s*(\d{1,2})\s*日|[/／]\s*(\d{1,2})(?!\d|\s*[/／]))`;
const DATE_RE = new RegExp(DATE + WEEKDAY + TIME, "gi");
// 日付のすぐ後（「までに」「締切」）か、すぐ前（「締切：」「期限は」）に、期限だとわかる言葉があるものだけ使う
const AFTER_RE = /^[\s、,]*(?:(?:の|に|は)\s*)?(?:まで|〆|締|期限|必着|厳守|due)/i;
const BEFORE_RE = /(?:締め?切り?|〆切り?|期限|提出期日|due|deadline|by|until|before)\s*(?:日時|日|date)?\s*(?:は|：|:|＝|=|on)?\s*$/i;

/**
 * 説明文から提出期限を読み取る。
 *
 * @param {string} text - 課題の説明文（HTML を取り除いた文）
 * @param {number} now - 基準の時刻（ミリ秒）。年が書かれていない日付は、これに近い年として読む
 * @returns {number | null} - 期限（Unix 秒）。期限らしい日付が無ければ null
 */
export function parseDueFromText(text, now = Date.now()) {
    if (!text) return null;
    const normalized = text.normalize("NFKC").replace(/\s+/g, " ");
    for (const m of normalized.matchAll(DATE_RE)) {
        const before = normalized.slice(Math.max(0, m.index - 12), m.index);
        const after = normalized.slice(m.index + m[0].length, m.index + m[0].length + 8);
        if (!AFTER_RE.test(after) && !BEFORE_RE.test(before)) continue;
        const due = toTimestamp(m, now);
        if (due !== null) return due;
    }
    return null;
}

function toTimestamp(m, now) {
    const [, yearText, monthText, dayJa, daySlash, ampmBefore, hourText, minuteText, minuteJa, ampmAfter, noon] = m;
    const ampm = ampmBefore ?? ampmAfter;
    const month = Number(monthText);
    const day = Number(dayJa ?? daySlash);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;

    let hour = 23;
    let minute = 59; // 時刻が書かれていなければ、その日の終わりまで
    if (noon) {
        hour = 12;
        minute = 0;
    } else if (hourText !== undefined) {
        hour = Number(hourText);
        minute = Number(minuteText ?? minuteJa ?? (/半/.test(m[0]) ? 30 : 0));
        if (/^(午後|PM)$/i.test(ampm ?? "") && hour < 12) hour += 12;
        if (/^(午前|AM)$/i.test(ampm ?? "") && hour === 12) hour = 0;
        if (hour > 24 || minute > 59) return null;
    }

    // 早稲田の Moodle なので日本時間で読む（24:00 は翌日の 0:00 になる）
    const at = (year) => Date.UTC(year, month - 1, day, hour - 9, minute) / 1000;
    if (yearText) return at(Number(yearText));
    // 年が無ければ、4か月先から8か月前までに入る年にする（12月に「1月12日まで」なら翌年、「5月3日まで」なら今年）。
    // 課題は期限の少し前に出すものなので、遠い先より過ぎた日付と読むほうが自然
    const year = new Date(now + 9 * 3600 * 1000).getUTCFullYear();
    const MONTH = 30 * 24 * 3600 * 1000;
    const candidates = [year - 1, year, year + 1].map(at);
    return candidates.find((t) => t * 1000 > now - 8 * MONTH && t * 1000 <= now + 4 * MONTH) ?? candidates[1];
}
