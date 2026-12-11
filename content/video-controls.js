// 授業動画のプレーヤー（eviry。Moodle の「動画」= mod/millvi など）の操作バーを、カーソルを乗せている間は隠さない。
// プレーヤーは、再生中にカーソルが「動いた」ときだけ表示し直して 1 秒後に隠すタイマーをかけ直す。
// そのため、バーの上でカーソルを止めていても 1 秒で隠れ、シークバーの端などが押しにくい。
// バーの上にカーソルがある間は、プレーヤーが聞いている mousemove を代わりに送り続けて、タイマーを延ばす。
(() => {
    if (globalThis.__wmpVideoControls) return;
    globalThis.__wmpVideoControls = true;

    const PANEL = ".miovip-controlpanel";
    const INTERVAL = 400; // プレーヤーは最後の mousemove から 1 秒で隠すので、それより短く
    let panel = null;
    let timer = 0;
    let lastX = 0;
    let lastY = 0;

    function stop() {
        clearInterval(timer);
        timer = 0;
        panel = null;
    }

    function keep() {
        if (!panel?.isConnected) return stop();
        panel.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: lastX, clientY: lastY, view: window }));
    }

    document.addEventListener(
        "pointerover",
        (e) => {
            const p = e.target instanceof Element ? e.target.closest(PANEL) : null;
            if (!p || p === panel) return;
            stop();
            panel = p;
            timer = setInterval(keep, INTERVAL);
        },
        true
    );
    document.addEventListener(
        "pointermove",
        (e) => {
            lastX = e.clientX;
            lastY = e.clientY;
        },
        { capture: true, passive: true }
    );
    document.addEventListener(
        "pointerout",
        (e) => {
            if (panel && !(e.relatedTarget instanceof Node && panel.contains(e.relatedTarget))) stop();
        },
        true
    );
})();
