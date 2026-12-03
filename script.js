// =====================================================
// NETBOOK - MEDIA DAN JARINGAN TELEKOMUNIKASI
// KELOMPOK 3 - 2026 (WITH INTEGRATED TEACHER PANEL)
// SINKRONISASI 22 HALAMAN KURIKULUM + PENGATURAN BUKU DINAMIS
// =====================================================

// LINK EVALUASI WAYGROUND RESMI
const waygroundURL = "https://wayground.com/join?gc=28094283&source=liveDashboard";
const ANIMATION_DURATION = 850;

// Elemen HTML Flipbook Utama
const leftContent = document.getElementById("leftContent");
const rightContent = document.getElementById("rightContent");

const flipSheet = document.getElementById("flipSheet");
const flipFront = document.getElementById("flipFront");
const flipBack = document.getElementById("flipBack");

const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const coverBtn = document.getElementById("coverBtn");

const currentPageText = document.getElementById("currentPage");
const totalPageText = document.getElementById("totalPage");
const progressBar = document.getElementById("progressBar");
const pageLabel = document.getElementById("pageLabel");
const book = document.getElementById("book");
const fullscreenBtn = document.getElementById("fullscreenBtn");

// =====================================================
// STATUS FLIPBOOK DINAMIS
// =====================================================

let isMobile = window.matchMedia("(max-width: 600px)").matches;
let mobilePage = 1;
let spreadStart = 0;
let isAnimating = false;

// Master pages array (berisi 22 halaman kurikulum + halaman materi guru)
let masterPages = [];
let sourceMasterPages = [];

// =====================================================
// INDEXEDDB STORAGE (PENYIMPANAN GAMBAR & VIDEO LOKAL)
// =====================================================

const DB_NAME = "NetbookMediaDB";
const DB_VERSION = 1;
const STORE_NAME = "mediaBlobs";

function openMediaDB() {
    return new Promise((resolve) => {
        if (!window.indexedDB) {
            resolve(null);
            return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: "id" });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
    });
}

async function saveMediaBlob(id, fileOrBlob) {
    try {
        const db = await openMediaDB();
        if (!db) return null;
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            store.put({ id: id, data: fileOrBlob, timestamp: Date.now() });
            tx.oncomplete = () => resolve(id);
            tx.onerror = () => reject(tx.error);
        });
    } catch (err) {
        console.error("Gagal menyimpan blob ke IndexedDB:", err);
        return null;
    }
}

async function getMediaBlob(id) {
    try {
        const db = await openMediaDB();
        if (!db) return null;
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readonly");
            const store = tx.objectStore(STORE_NAME);
            const req = store.get(id);
            req.onsuccess = () => resolve(req.result ? req.result.data : null);
            req.onerror = () => reject(req.error);
        });
    } catch (err) {
        return null;
    }
}

async function deleteMediaBlob(id) {
    try {
        const db = await openMediaDB();
        if (!db) return;
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            store.delete(id);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    } catch (err) {}
}

async function clearAllMediaBlobs() {
    try {
        const db = await openMediaDB();
        if (!db) return;
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            store.clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    } catch (err) {}
}

// =====================================================
// UTILS & TOAST
// =====================================================

function escapeHtml(str) {
    if (!str) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function getYouTubeEmbedUrl(url) {
    if (!url) return "";
    if (url.includes("/embed/")) return url;
    let videoId = "";
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/)([^#\&\?]*).*/;
    const match = url.match(regExp);
    if (match && match[2].length === 11) {
        videoId = match[2];
        return `https://www.youtube.com/embed/${videoId}`;
    }
    return url;
}

function showToast(message, type = "success") {
    const container = document.getElementById("toastContainer");
    if (!container) return;

    // Hindari duplikasi toast dengan pesan identik secara bersamaan
    const existing = [...container.querySelectorAll(".toast")].find(el => el.dataset.msg === message);
    if (existing) return;

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.dataset.msg = message;
    const icon = type === "success" ? "✅" : (type === "error" ? "❌" : "ℹ️");
    toast.innerHTML = `<span>${icon}</span><span>${escapeHtml(message)}</span>`;

    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add("fade-out");
        setTimeout(() => toast.remove(), 300);
    }, 2400);
}

// =====================================================
// 22 HALAMAN KURIKULUM RESMI (DARI REPO LIVE)
// =====================================================

function pageCornerOrnaments() {
    const cornerSvg = `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2 2 H24 C17 2 12 7 12 14 C12 9 8 12 2 24 Z" stroke="#72533B" stroke-width="1.2" fill="none"/><circle cx="7" cy="7" r="1.5" fill="#72533B"/></svg>`;
    return `
        <div class="page-ornament-corner tl" aria-hidden="true">${cornerSvg}</div>
        <div class="page-ornament-corner tr" aria-hidden="true">${cornerSvg}</div>
        <div class="page-ornament-corner bl" aria-hidden="true">${cornerSvg}</div>
        <div class="page-ornament-corner br" aria-hidden="true">${cornerSvg}</div>
    `;
}

function getVintageIconSvg(symbol) {
    const icons = {
        "💻": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20M8 16l-1 4M16 16l1 4"/></svg>`,
        "🖥️": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>`,
        "〰️": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round"><path d="M2 12c2.5-5 5-5 7.5 0s5 5 7.5 0 3.5-3 5-1"/><path d="M2 16c2.5-5 5-5 7.5 0s5 5 7.5 0 3.5-3 5-1" opacity="0.5"/></svg>`,
        "📤": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
        "🔗": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
        "🔄": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>`,
        "🌐": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M5 7h14M5 17h14"/></svg>`,
        "🔌": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>`,
        "📶": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1" fill="currentColor"/></svg>`,
        "🔀": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`,
        "🛡️": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
        "💡": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/></svg>`,
        "✨": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round"><path d="M12 3v18M3 12h18M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>`,
        "📡": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/></svg>`,
        "🔵": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>`,
        "⭕": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5" stroke-dasharray="2 2"/></svg>`,
        "🔒": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
        "✓": `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
        "!": `<svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
        "📱": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round"><rect x="7" y="2" width="10" height="20" rx="2"/><line x1="11" y1="18" x2="13" y2="18"/></svg>`,
        "📻": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round"><path d="M4.9 10.1a10 10 0 0 1 14.2 0"/><path d="M8.5 13.7a5 5 0 0 1 7 0"/><circle cx="12" cy="17" r="1.5" fill="currentColor"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
        "🔴": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7"><circle cx="12" cy="12" r="4" fill="currentColor"/><circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/></svg>`,
        "🛰️": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M13 7 9 3 5 7l4 4"/><path d="m17 11 4 4-4 4-4-4"/><path d="m8 12 4 4 6-6-4-4Z"/><path d="M16 8l3-3"/><path d="M9 21a6 6 0 0 0-6-6"/></svg>`,
        "📚": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
        "🏫": `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V9l7-4 7 4v12"/><path d="M9 21v-5a3 3 0 0 1 6 0v5"/></svg>`
    };
    return icons[symbol] || symbol;
}

function pageFooter(number) {
    return `
        <div class="page-number">
            <span>NETBOOK • ARSIP JARINGAN</span>
            <b>${number}</b>
        </div>
    `;
}

function normalPage(number, title, kicker, content) {
    return `
        ${pageCornerOrnaments()}
        <div class="page-scroll-body">
            <div class="page-kicker">${kicker}</div>
            <h2 class="page-title">${title}</h2>
            ${content}
        </div>
        ${pageFooter(number)}
    `;
}

function infoBox(title, content) {
    return `
        <div class="info-box">
            <strong>${title}</strong>
            ${content}
        </div>
    `;
}

function contentList(items) {
    return `
        <ul class="content-list">
            ${items.map((item, index) => `
                <li>
                    <span class="check">${index + 1}</span>
                    <span>${item}</span>
                </li>
            `).join("")}
        </ul>
    `;
}

function card(title, description, symbol = "") {
    return `
        <div class="mini-card">
            ${symbol ? `<div class="symbol">${getVintageIconSvg(symbol)}</div>` : ""}
            <h4>${title}</h4>
            <p>${description}</p>
        </div>
    `;
}

function cardGroup(items) {
    return `
        <div class="cards">
            ${items.map(item =>
                card(item.title, item.description, item.symbol || "")
            ).join("")}
        </div>
    `;
}

function diagramNode(symbol, label) {
    return `
        <div class="diagram-node">
            <div class="diagram-icon">${getVintageIconSvg(symbol)}</div>
            <small>${label}</small>
        </div>
    `;
}

function simpleDiagram(items) {
    return `
        <div class="diagram">
            ${items.map((item, index) => `
                ${diagramNode(item.symbol, item.label)}
                ${index < items.length - 1
                    ? `<div class="diagram-arrow">→</div>`
                    : ""}
            `).join("")}
        </div>
    `;
}

// =====================================================
// HALAMAN KIRI DEKORATIF SAAT SAMPUL (FRONTISPIECE)
// =====================================================

function frontispiecePage() {
    return `
        ${pageCornerOrnaments()}
        <div class="frontispiece-page">
            <svg class="frontispiece-svg" viewBox="0 0 260 280" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="130" cy="130" r="108" stroke="#72533B" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.65"/>
                <circle cx="130" cy="130" r="95" stroke="#806344" stroke-width="1.6" opacity="0.8"/>
                <circle cx="130" cy="130" r="68" stroke="#72533B" stroke-width="1" opacity="0.55"/>
                <line x1="130" y1="10" x2="130" y2="250" stroke="#72533B" stroke-width="0.9" opacity="0.45"/>
                <line x1="10" y1="130" x2="250" y2="130" stroke="#72533B" stroke-width="0.9" opacity="0.45"/>
                <!-- Kompas Bintang Kartografi Kuno -->
                <polygon points="130,30 142,118 130,130 118,118" fill="#72533B" opacity="0.85"/>
                <polygon points="130,230 142,142 130,130 118,142" fill="#A58A60" opacity="0.75"/>
                <polygon points="30,130 118,118 130,130 118,142" fill="#806344" opacity="0.8"/>
                <polygon points="230,130 142,118 130,130 142,142" fill="#806344" opacity="0.8"/>
                <polygon points="62,62 122,112 130,130 112,122" fill="#72533B" opacity="0.55"/>
                <polygon points="198,62 148,122 130,130 138,112" fill="#72533B" opacity="0.55"/>
                <polygon points="62,198 112,138 130,130 122,148" fill="#72533B" opacity="0.55"/>
                <polygon points="198,198 138,148 130,130 148,138" fill="#72533B" opacity="0.55"/>
                <circle cx="130" cy="130" r="14" fill="#F2E8D5" stroke="#30251F" stroke-width="2"/>
                <circle cx="130" cy="130" r="5" fill="#72533B"/>
                <!-- Awan / Ornamen peta kuno -->
                <path d="M40 245 Q65 232 90 245 T140 245 T190 245 T225 245" stroke="#806344" stroke-width="1" opacity="0.5" fill="none"/>
            </svg>
            <div class="frontispiece-caption">CODEX TELECOMMUNICATIO • MMXXVI</div>
        </div>
    `;
}

// =====================================================
// HALAMAN 1 - SAMPUL
// =====================================================

function coverPage(number = 1) {
    return `
        ${pageCornerOrnaments()}
        <div class="cover-page">
            <div class="page-scroll-body cover-scroll-body">
                <div class="cover-top">
                    <span>NETBOOK / 01</span>
                    <span>LEARNING MEDIA</span>
                </div>

                <h1 class="cover-title">
                    MEDIA DAN
                    <span>JARINGAN</span>
                    TELEKOMUNIKASI
                </h1>

                <p class="cover-subtitle">
                    Media Pembelajaran Interaktif<br>
                    Dasar-Dasar Teknik Jaringan Komputer
                    dan Telekomunikasi
                </p>

                <div class="network-art">
                    <svg viewBox="0 0 300 165"
                         xmlns="http://www.w3.org/2000/svg"
                         fill="none">
                        <!-- Ilustrasi Ukiran Globe & Simpul Jaringan Klasik -->
                        <g stroke="#72533B" stroke-width="1.3">
                            <circle cx="150" cy="82" r="42" fill="#E8D8B9" fill-opacity="0.65"/>
                            <ellipse cx="150" cy="82" rx="18" ry="42"/>
                            <ellipse cx="150" cy="82" rx="34" ry="42" opacity="0.55"/>
                            <line x1="108" y1="82" x2="192" y2="82"/>
                            <path d="M114 62 Q150 70 186 62" opacity="0.7"/>
                            <path d="M114 102 Q150 94 186 102" opacity="0.7"/>
                        </g>
                        <g stroke="#30251F" stroke-width="1.3" stroke-dasharray="3 2">
                            <path d="M108 82 L58 38"/>
                            <path d="M192 82 L242 38"/>
                            <path d="M112 100 L58 132"/>
                            <path d="M188 100 L242 132"/>
                            <path d="M58 38 L242 38" opacity="0.45"/>
                        </g>
                        <!-- Terminal Klasik 4 Sudut -->
                        <g fill="#F2E8D5" stroke="#30251F" stroke-width="1.4">
                            <rect x="38" y="24" width="26" height="19" rx="2"/>
                            <path d="M35 46 H67"/>
                            <rect x="236" y="24" width="26" height="19" rx="2"/>
                            <path d="M233 46 H265"/>
                            <rect x="38" y="122" width="26" height="19" rx="2"/>
                            <path d="M35 144 H67"/>
                            <rect x="236" y="122" width="26" height="19" rx="2"/>
                            <path d="M233 144 H265"/>
                        </g>
                        <circle cx="150" cy="82" r="5" fill="#72533B" stroke="#30251F" stroke-width="1.2"/>
                    </svg>
                </div>

                <div class="cover-meta">
                    <div>
                        <strong>SMK/MAK KELAS X</strong><br>
                        FASE E
                    </div>
                    <div>
                        <strong>ELEMEN</strong><br>
                        MEDIA DAN JARINGAN
                    </div>
                </div>
            </div>

            ${pageFooter(number)}
        </div>
    `;
}

// =====================================================
// HALAMAN 2 - TUJUAN PEMBELAJARAN
// =====================================================

function page2(number = 2) {
    return normalPage(number,
        "Tujuan Pembelajaran",
        "01 / LEARNING OBJECTIVES",
        `
        <p class="page-description">
            Setelah mempelajari materi ini, peserta didik diharapkan
            mampu memahami berbagai media transmisi dan penerapannya
            dalam membangun jaringan komputer.
        </p>

        ${contentList([
            "Menjelaskan pengertian dan fungsi media transmisi jaringan.",
            "Mengidentifikasi jenis media transmisi kabel dan nirkabel.",
            "Menjelaskan karakteristik twisted pair, koaksial, dan fiber optik.",
            "Memahami cara kerja dasar media transmisi nirkabel.",
            "Membandingkan kelebihan dan kekurangan setiap media transmisi.",
            "Menentukan media transmisi sesuai kebutuhan jaringan."
        ])}

        ${infoBox(
            "CAPAIAN PEMBELAJARAN",
            "Menerapkan berbagai media dalam membangun jaringan pada teknik jaringan komputer dan telekomunikasi."
        )}
        `
    );
}

// =====================================================
// HALAMAN 3 - PENGERTIAN MEDIA TRANSMISI
// =====================================================

function page3(number = 3) {
    return normalPage(number,
        "Pengertian Media Transmisi",
        "02 / PENGENALAN MEDIA JARINGAN",
        `
        <p class="page-description">
            Media transmisi adalah jalur atau perantara yang digunakan
            untuk mengirimkan data dari satu perangkat ke perangkat
            lainnya dalam jaringan komputer.
        </p>

        ${simpleDiagram([
            { symbol: "💻", label: "Pengirim" },
            { symbol: "〰️", label: "Media Transmisi" },
            { symbol: "🖥️", label: "Penerima" }
        ])}

        <h3 class="section-label">PROSES PENGIRIMAN DATA</h3>

        ${contentList([
            "Perangkat pengirim menghasilkan data atau informasi.",
            "Data diubah menjadi sinyal yang dapat dikirim melalui media transmisi.",
            "Media transmisi membawa sinyal menuju perangkat tujuan.",
            "Perangkat penerima menerima dan mengolah data tersebut."
        ])}

        ${infoBox(
            "CONTOH SEDERHANA",
            "Saat komputer mengirim file melalui kabel LAN, data melewati kabel jaringan sebelum diterima komputer tujuan."
        )}
        `
    );
}

// =====================================================
// HALAMAN 4 - FUNGSI MEDIA TRANSMISI
// =====================================================

function page4(number = 4) {
    return normalPage(number,
        "Fungsi Media Transmisi",
        "02 / PENGENALAN MEDIA JARINGAN",
        `
        <p class="page-description">
            Media transmisi berperan penting dalam proses komunikasi
            karena menjadi penghubung antara perangkat yang saling
            bertukar informasi.
        </p>

        ${cardGroup([
            {
                title: "Pengiriman Data",
                symbol: "📤",
                description: "Menjadi jalur untuk membawa data dari perangkat pengirim menuju penerima."
            },
            {
                title: "Penghubung",
                symbol: "🔗",
                description: "Menghubungkan dua perangkat atau lebih agar dapat berkomunikasi."
            },
            {
                title: "Pertukaran Informasi",
                symbol: "🔄",
                description: "Mendukung proses berbagi file, pesan, dan informasi melalui jaringan."
            },
            {
                title: "Komunikasi Jaringan",
                symbol: "🌐",
                description: "Membantu perangkat mengakses layanan dan sumber daya jaringan."
            }
        ])}

        ${infoBox(
            "HAL YANG PERLU DIPERHATIKAN",
            "Pemilihan media transmisi dapat memengaruhi kecepatan, jangkauan, kestabilan, dan biaya pembangunan jaringan."
        )}
        `
    );
}

// =====================================================
// HALAMAN 5 - JENIS MEDIA TRANSMISI
// =====================================================

function page5(number = 5) {
    return normalPage(number,
        "Jenis Media Transmisi",
        "02 / PENGENALAN MEDIA JARINGAN",
        `
        <p class="page-description">
            Berdasarkan bentuk jalur pengirimannya, media transmisi
            jaringan komputer secara umum dibagi menjadi dua jenis.
        </p>

        ${cardGroup([
            {
                title: "Wired (Kabel)",
                symbol: "🔌",
                description: "Menggunakan kabel fisik sebagai jalur pengiriman data, misalnya twisted pair, koaksial, dan fiber optik."
            },
            {
                title: "Wireless (Nirkabel)",
                symbol: "📶",
                description: "Mengirimkan data tanpa kabel fisik dengan memanfaatkan gelombang elektromagnetik."
            }
        ])}

        ${simpleDiagram([
            { symbol: "🌐", label: "Media Jaringan" },
            { symbol: "🔀", label: "Dua Jenis" },
            { symbol: "🔌", label: "Kabel / Nirkabel" }
        ])}

        ${infoBox(
            "KESIMPULAN",
            "Kedua jenis media memiliki karakteristik yang berbeda. Pemilihannya harus disesuaikan dengan kebutuhan dan kondisi jaringan."
        )}
        `
    );
}

// =====================================================
// HALAMAN 6 - PENGERTIAN TWISTED PAIR
// =====================================================

function page6(number = 6) {
    return normalPage(number,
        "Kabel Twisted Pair",
        "03 / MEDIA TRANSMISI KABEL",
        `
        <p class="page-description">
            Twisted pair merupakan kabel jaringan yang terdiri dari
            pasangan kawat tembaga yang dipilin satu sama lain.
            Pilinan tersebut membantu mengurangi gangguan sinyal.
        </p>

        <div class="cable-visual">
            <div class="cable-line">
                <span>UTP / STP</span>
                <div class="wire"></div>
            </div>
        </div>

        <h3 class="section-label">KARAKTERISTIK</h3>

        ${contentList([
            "Menggunakan penghantar berupa kawat tembaga.",
            "Terdiri dari beberapa pasang kabel yang saling dipilin.",
            "Umumnya digunakan untuk membangun jaringan LAN.",
            "Dapat menggunakan konektor RJ-45 pada jaringan Ethernet."
        ])}

        ${infoBox(
            "PENGGUNAAN",
            "Kabel twisted pair banyak ditemukan pada jaringan komputer di laboratorium, sekolah, kantor, dan rumah."
        )}
        `
    );
}

// =====================================================
// HALAMAN 7 - JENIS TWISTED PAIR
// =====================================================

function page7(number = 7) {
    return normalPage(number,
        "Jenis Kabel Twisted Pair",
        "03 / MEDIA TRANSMISI KABEL",
        `
        <p class="page-description">
            Berdasarkan pelindungnya, kabel twisted pair yang umum
            dikenal terdiri dari UTP dan STP.
        </p>

        ${cardGroup([
            {
                title: "UTP",
                symbol: "🔌",
                description: "Unshielded Twisted Pair tidak memiliki pelindung tambahan berupa lapisan logam. Kabel ini banyak digunakan karena pemasangannya relatif mudah."
            },
            {
                title: "STP",
                symbol: "🛡️",
                description: "Shielded Twisted Pair memiliki pelindung tambahan untuk membantu mengurangi gangguan elektromagnetik dari lingkungan."
            }
        ])}

        <h3 class="section-label">PERBEDAAN UTAMA</h3>

        ${contentList([
            "UTP memiliki struktur lebih sederhana dan umumnya lebih ekonomis.",
            "STP memiliki lapisan pelindung tambahan.",
            "STP dapat digunakan pada lingkungan yang memiliki potensi gangguan elektromagnetik lebih tinggi.",
            "Pemilihan kabel perlu mempertimbangkan lingkungan pemasangan dan kebutuhan jaringan."
        ])}
        `
    );
}

// =====================================================
// HALAMAN 8 - KABEL KOAKSIAL
// =====================================================

function page8(number = 8) {
    return normalPage(number,
        "Kabel Koaksial",
        "03 / MEDIA TRANSMISI KABEL",
        `
        <p class="page-description">
            Kabel koaksial adalah kabel yang memiliki konduktor inti
            di bagian tengah, lapisan isolator, pelindung logam,
            dan lapisan luar.
        </p>

        <div class="cable-visual">
            <div class="cable-line">
                <span>Koaksial</span>
                <div class="wire coax"></div>
            </div>
        </div>

        <h3 class="section-label">BAGIAN KABEL KOAKSIAL</h3>

        ${contentList([
            "<b>Konduktor inti:</b> bagian yang membawa sinyal.",
            "<b>Isolator:</b> memisahkan konduktor inti dari pelindung.",
            "<b>Pelindung logam:</b> membantu mengurangi gangguan dari luar.",
            "<b>Jaket luar:</b> melindungi bagian dalam kabel."
        ])}

        ${infoBox(
            "CONTOH PENGGUNAAN",
            "Kabel koaksial digunakan pada televisi kabel, antena, dan beberapa sistem komunikasi."
        )}
        `
    );
}

// =====================================================
// HALAMAN 9 - PENGERTIAN FIBER OPTIK
// =====================================================

function page9(number = 9) {
    return normalPage(number,
        "Pengertian Fiber Optik",
        "04 / MEDIA TRANSMISI FIBER OPTIK",
        `
        <p class="page-description">
            Fiber optik merupakan media transmisi yang menggunakan
            cahaya untuk membawa informasi melalui serat kaca atau
            plastik khusus yang sangat halus.
        </p>

        <div class="cable-visual">
            <div class="cable-line">
                <span>Fiber Optik</span>
                <div class="wire fiber"></div>
            </div>
        </div>

        ${simpleDiagram([
            { symbol: "💡", label: "Sumber Cahaya" },
            { symbol: "✨", label: "Serat Optik" },
            { symbol: "📡", label: "Penerima" }
        ])}

        <h3 class="section-label">CARA KERJA SINGKAT</h3>

        ${contentList([
            "Perangkat pengirim mengubah informasi menjadi sinyal cahaya.",
            "Cahaya merambat melalui bagian inti serat optik.",
            "Sinyal cahaya diterima oleh perangkat penerima.",
            "Perangkat penerima mengubah sinyal menjadi informasi kembali."
        ])}
        `
    );
}

// =====================================================
// HALAMAN 10 - STRUKTUR FIBER OPTIK
// =====================================================

function page10(number = 10) {
    return normalPage(number,
        "Struktur Fiber Optik",
        "04 / MEDIA TRANSMISI FIBER OPTIK",
        `
        <p class="page-description">
            Kabel fiber optik memiliki beberapa lapisan yang
            bekerja bersama untuk menghantarkan dan melindungi
            cahaya selama proses transmisi.
        </p>

        ${cardGroup([
            {
                title: "Core",
                symbol: "🔵",
                description: "Bagian inti serat optik yang menjadi jalur utama perambatan cahaya."
            },
            {
                title: "Cladding",
                symbol: "⭕",
                description: "Lapisan yang mengelilingi core dan membantu menjaga cahaya tetap merambat di dalam inti."
            },
            {
                title: "Coating",
                symbol: "🛡️",
                description: "Lapisan pelindung yang membantu menjaga serat dari kerusakan."
            },
            {
                title: "Jaket Kabel",
                symbol: "🔒",
                description: "Lapisan terluar yang melindungi bagian kabel dari kondisi lingkungan."
            }
        ])}

        ${infoBox(
            "CATATAN",
            "Core dan cladding merupakan bagian penting dalam proses perambatan cahaya pada serat optik."
        )}
        `
    );
}

// =====================================================
// HALAMAN 11 - KELEBIHAN DAN KEKURANGAN FIBER OPTIK
// =====================================================

function page11(number = 11) {
    return normalPage(number,
        "Kelebihan dan Kekurangan Fiber Optik",
        "04 / MEDIA TRANSMISI FIBER OPTIK",
        `
        <p class="page-description">
            Fiber optik banyak digunakan pada jaringan modern,
            terutama ketika dibutuhkan kapasitas dan jangkauan
            transmisi yang tinggi.
        </p>

        ${cardGroup([
            {
                title: "Kelebihan",
                symbol: "✓",
                description: "Memiliki kapasitas transmisi tinggi, dapat menjangkau jarak jauh, dan tidak mudah terpengaruh gangguan elektromagnetik."
            },
            {
                title: "Kekurangan",
                symbol: "!",
                description: "Biaya perangkat dan instalasi relatif lebih tinggi serta membutuhkan alat dan keterampilan khusus."
            }
        ])}

        <h3 class="section-label">CONTOH PENERAPAN</h3>

        ${contentList([
            "Jaringan internet berbasis fiber optik.",
            "Jaringan backbone antarwilayah.",
            "Penghubung jaringan antargedung.",
            "Infrastruktur jaringan perusahaan dan pusat data."
        ])}

        ${infoBox(
            "KESIMPULAN",
            "Fiber optik cocok digunakan ketika jaringan membutuhkan kapasitas besar dan jangkauan yang luas."
        )}
        `
    );
}

// =====================================================
// HALAMAN 12 - PENGERTIAN MEDIA NIRKABEL
// =====================================================

function page12(number = 12) {
    return normalPage(number,
        "Media Transmisi Nirkabel",
        "05 / MEDIA TRANSMISI NIRKABEL",
        `
        <p class="page-description">
            Media nirkabel atau wireless merupakan media transmisi
            yang mengirimkan data tanpa menggunakan kabel fisik.
            Proses komunikasi memanfaatkan gelombang elektromagnetik.
        </p>

        ${simpleDiagram([
            { symbol: "💻", label: "Perangkat" },
            { symbol: "📶", label: "Gelombang" },
            { symbol: "📱", label: "Penerima" }
        ])}

        <h3 class="section-label">KARAKTERISTIK</h3>

        ${contentList([
            "Tidak memerlukan kabel sebagai jalur langsung komunikasi.",
            "Memanfaatkan gelombang elektromagnetik.",
            "Memungkinkan perangkat terhubung secara lebih fleksibel.",
            "Kualitas koneksi dapat dipengaruhi jarak dan kondisi lingkungan."
        ])}

        ${infoBox(
            "CONTOH SEHARI-HARI",
            "Koneksi Wi-Fi pada laptop dan smartphone merupakan contoh penggunaan media transmisi nirkabel."
        )}
        `
    );
}

// =====================================================
// HALAMAN 13 - JENIS MEDIA NIRKABEL
// =====================================================

function page13(number = 13) {
    return normalPage(number,
        "Jenis Media Nirkabel",
        "05 / MEDIA TRANSMISI NIRKABEL",
        `
        <p class="page-description">
            Media nirkabel menggunakan beberapa jenis gelombang
            untuk mengirimkan informasi dari satu perangkat
            ke perangkat lainnya.
        </p>

        ${cardGroup([
            {
                title: "Gelombang Radio",
                symbol: "📻",
                description: "Digunakan dalam komunikasi radio, Wi-Fi, dan berbagai sistem komunikasi nirkabel."
            },
            {
                title: "Microwave",
                symbol: "📡",
                description: "Digunakan pada komunikasi titik ke titik dan beberapa sistem komunikasi jarak jauh."
            },
            {
                title: "Infrared",
                symbol: "🔴",
                description: "Menggunakan cahaya inframerah dan umumnya digunakan untuk komunikasi jarak dekat."
            },
            {
                title: "Satelit",
                symbol: "🛰️",
                description: "Membantu komunikasi pada wilayah yang luas melalui perangkat dan sistem satelit."
            }
        ])}

        ${infoBox(
            "PERLU DIINGAT",
            "Setiap jenis media nirkabel memiliki karakteristik, jangkauan, dan kebutuhan perangkat yang berbeda."
        )}
        `
    );
}

// =====================================================
// HALAMAN 14 - WI-FI DAN PENERAPANNYA
// =====================================================

function page14(number = 14) {
    return normalPage(number,
        "Wi-Fi dalam Jaringan Komputer",
        "05 / MEDIA TRANSMISI NIRKABEL",
        `
        <p class="page-description">
            Wi-Fi merupakan teknologi jaringan nirkabel yang
            memungkinkan perangkat bertukar data melalui
            gelombang radio tanpa harus menggunakan kabel LAN.
        </p>

        ${simpleDiagram([
            { symbol: "🌐", label: "Internet" },
            { symbol: "📡", label: "Access Point" },
            { symbol: "💻", label: "Pengguna" }
        ])}

        <h3 class="section-label">PERANGKAT YANG DIGUNAKAN</h3>

        ${contentList([
            "<b>Access Point:</b> menyediakan akses jaringan nirkabel.",
            "<b>Wireless Router:</b> menghubungkan jaringan lokal dengan jaringan lain.",
            "<b>Wireless Adapter:</b> memungkinkan perangkat terhubung ke jaringan Wi-Fi.",
            "<b>Antena:</b> membantu memancarkan atau menerima sinyal radio."
        ])}

        ${infoBox(
            "CONTOH PENERAPAN",
            "Wi-Fi digunakan di rumah, sekolah, kampus, kantor, dan tempat umum untuk memberikan akses jaringan kepada banyak perangkat."
        )}
        `
    );
}

// =====================================================
// HALAMAN 15 - PERBANDINGAN MEDIA TRANSMISI
// =====================================================

function page15(number = 15) {
    return normalPage(number,
        "Perbandingan Media Transmisi",
        "06 / ANALISIS MEDIA TRANSMISI",
        `
        <p class="page-description">
            Setiap media transmisi memiliki karakteristik yang
            berbeda. Perbandingan diperlukan agar pemilihan
            media sesuai dengan kebutuhan jaringan.
        </p>

        <table class="compare-table">
            <tr>
                <th>Media</th>
                <th>Jalur</th>
                <th>Contoh</th>
            </tr>
            <tr>
                <td>UTP</td>
                <td>Kabel</td>
                <td>LAN</td>
            </tr>
            <tr>
                <td>Koaksial</td>
                <td>Kabel</td>
                <td>TV Kabel</td>
            </tr>
            <tr>
                <td>Fiber Optik</td>
                <td>Cahaya</td>
                <td>Internet Fiber</td>
            </tr>
            <tr>
                <td>Wi-Fi</td>
                <td>Radio</td>
                <td>Jaringan Nirkabel</td>
            </tr>
        </table>

        ${infoBox(
            "KESIMPULAN",
            "Media kabel menggunakan jalur fisik, sedangkan media nirkabel menggunakan gelombang elektromagnetik untuk mengirimkan data."
        )}
        `
    );
}

// =====================================================
// HALAMAN 16 - KELEBIHAN DAN KEKURANGAN MEDIA
// =====================================================

function page16(number = 16) {
    return normalPage(number,
        "Kelebihan dan Kekurangan Media",
        "06 / ANALISIS MEDIA TRANSMISI",
        `
        <p class="page-description">
            Sebelum membangun jaringan, kita perlu mempertimbangkan
            kelebihan dan kekurangan media yang akan digunakan.
        </p>

        ${cardGroup([
            {
                title: "Media Kabel",
                symbol: "🔌",
                description: "Koneksi dapat lebih stabil dan tidak bergantung pada jangkauan sinyal radio. Namun, pemasangan membutuhkan kabel fisik."
            },
            {
                title: "Media Nirkabel",
                symbol: "📶",
                description: "Lebih fleksibel dan memudahkan perangkat berpindah tempat. Namun, kualitas koneksi dapat dipengaruhi jarak dan penghalang."
            }
        ])}

        <h3 class="section-label">FAKTOR PEMILIHAN</h3>

        ${contentList([
            "Kebutuhan kecepatan dan kapasitas jaringan.",
            "Luas area dan jarak antarperangkat.",
            "Kondisi lingkungan pemasangan.",
            "Biaya perangkat dan instalasi.",
            "Kemudahan perawatan jaringan."
        ])}
        `
    );
}

// =====================================================
// HALAMAN 17 - MEMILIH MEDIA TRANSMISI
// =====================================================

function page17(number = 17) {
    return normalPage(number,
        "Memilih Media yang Tepat",
        "06 / ANALISIS MEDIA TRANSMISI",
        `
        <p class="page-description">
            Pemilihan media transmisi sebaiknya dilakukan berdasarkan
            kebutuhan jaringan, bukan hanya berdasarkan jenis kabel
            atau teknologi yang paling baru.
        </p>

        <div class="case-item">
            <h4>Jaringan Laboratorium Komputer</h4>
            <p>
                Membutuhkan koneksi antarkomputer yang stabil.
                Kabel twisted pair dapat menjadi pilihan untuk
                menghubungkan komputer ke switch.
            </p>
        </div>

        <div class="case-item">
            <h4>Jaringan Antargedung</h4>
            <p>
                Membutuhkan koneksi dengan jangkauan lebih jauh.
                Fiber optik dapat dipertimbangkan karena memiliki
                kapasitas transmisi tinggi.
            </p>
        </div>

        <div class="case-item">
            <h4>Akses Internet Pengguna</h4>
            <p>
                Membutuhkan fleksibilitas untuk banyak perangkat.
                Wi-Fi dapat digunakan agar pengguna terhubung
                tanpa kabel langsung ke router.
            </p>
        </div>

        ${infoBox(
            "INTI PEMILIHAN",
            "Pertimbangkan kebutuhan, jarak, kondisi lokasi, biaya, dan kemudahan pemeliharaan."
        )}
        `
    );
}

// =====================================================
// HALAMAN 18 - PENERAPAN DI SEKOLAH
// =====================================================

function page18(number = 18) {
    return normalPage(number,
        "Penerapan di Lingkungan Sekolah",
        "07 / PENERAPAN MEDIA JARINGAN",
        `
        <p class="page-description">
            Media transmisi digunakan dalam berbagai fasilitas
            sekolah untuk mendukung kegiatan belajar dan
            administrasi.
        </p>

        ${cardGroup([
            {
                title: "Laboratorium Komputer",
                symbol: "💻",
                description: "Kabel UTP dapat menghubungkan komputer siswa dengan switch dalam jaringan lokal."
            },
            {
                title: "Ruang Guru",
                symbol: "🖥️",
                description: "Jaringan kabel atau Wi-Fi dapat digunakan untuk mengakses sistem informasi sekolah."
            },
            {
                title: "Perpustakaan",
                symbol: "📚",
                description: "Wi-Fi dapat mendukung akses katalog digital dan sumber belajar online."
            },
            {
                title: "Antargedung",
                symbol: "🏫",
                description: "Fiber optik dapat digunakan sebagai penghubung jaringan antargedung."
            }
        ])}

        ${infoBox(
            "CONTOH",
            "Sebuah sekolah dapat menggunakan fiber optik sebagai penghubung utama, kabel UTP untuk komputer laboratorium, dan Wi-Fi untuk akses siswa."
        )}
        `
    );
}

// =====================================================
// HALAMAN 19 - PENERAPAN DI RUMAH DAN KANTOR
// =====================================================

function page19(number = 19) {
    return normalPage(number,
        "Penerapan di Rumah dan Kantor",
        "07 / PENERAPAN MEDIA JARINGAN",
        `
        <p class="page-description">
            Penggunaan media transmisi juga dapat ditemukan
            dalam aktivitas sehari-hari di rumah maupun
            lingkungan kerja.
        </p>

        <div class="case-item">
            <h4>Lingkungan Rumah</h4>
            <p>
                Wi-Fi digunakan untuk menghubungkan smartphone,
                laptop, televisi pintar, dan perangkat lainnya.
                Kabel LAN dapat digunakan untuk perangkat
                yang membutuhkan koneksi kabel.
            </p>
        </div>

        <div class="case-item">
            <h4>Lingkungan Kantor</h4>
            <p>
                Kabel twisted pair dapat menghubungkan komputer
                ke jaringan lokal, sedangkan Wi-Fi memberikan
                akses bagi perangkat bergerak.
            </p>
        </div>

        <div class="case-item">
            <h4>Jaringan Perusahaan</h4>
            <p>
                Fiber optik dapat digunakan sebagai jalur
                penghubung utama antarruang atau antargedung
                yang membutuhkan kapasitas besar.
            </p>
        </div>

        ${infoBox(
            "KESIMPULAN",
            "Satu lingkungan dapat menggunakan lebih dari satu jenis media transmisi sesuai fungsi dan kebutuhan perangkat."
        )}
        `
    );
}

// =====================================================
// HALAMAN 20 - STUDI KASUS SEDERHANA
// =====================================================

function page20(number = 20) {
    return normalPage(number,
        "Studi Kasus Pemilihan Media",
        "07 / PENERAPAN MEDIA JARINGAN",
        `
        <p class="page-description">
            Perhatikan contoh kasus berikut untuk memahami
            bagaimana media transmisi dipilih berdasarkan
            kebutuhan jaringan.
        </p>

        <div class="case-item">
            <h4>Kasus: Laboratorium Komputer Sekolah</h4>
            <p>
                Sebuah laboratorium memiliki 30 komputer yang
                perlu terhubung ke jaringan lokal untuk berbagi
                akses internet dan sumber belajar.
            </p>
        </div>

        <h3 class="section-label">ANALISIS KEBUTUHAN</h3>

        ${contentList([
            "Setiap komputer membutuhkan koneksi jaringan.",
            "Koneksi diharapkan stabil selama kegiatan praktikum.",
            "Komputer berada di dalam satu ruangan.",
            "Pengelola membutuhkan instalasi yang mudah dirawat."
        ])}

        ${infoBox(
            "REKOMENDASI",
            "Kabel twisted pair dapat digunakan untuk menghubungkan komputer ke switch karena sesuai untuk jaringan LAN dalam satu ruangan."
        )}
        `
    );
}

// =====================================================
// HALAMAN 21 - RANGKUMAN
// =====================================================

function page21(number = 21) {
    return normalPage(number,
        "Rangkuman Materi",
        "08 / RINGKASAN PEMBELAJARAN",
        `
        <p class="page-description">
            Berikut rangkuman materi media dan jaringan
            telekomunikasi yang telah dipelajari.
        </p>

        <div class="mindmap">
            <div class="mind-center">MEDIA TRANSMISI JARINGAN</div>

            <div class="mind-branches">
                <div class="mind-branch">
                    <h4>MEDIA KABEL</h4>
                    <p>
                        Twisted Pair<br>
                        Koaksial<br>
                        Fiber Optik
                    </p>
                </div>

                <div class="mind-branch">
                    <h4>MEDIA NIRKABEL</h4>
                    <p>
                        Gelombang Radio<br>
                        Microwave<br>
                        Infrared<br>
                        Satelit
                    </p>
                </div>
            </div>
        </div>

        ${contentList([
            "Media transmisi menjadi jalur pengiriman data antarperangkat.",
            "Media kabel menggunakan penghantar fisik.",
            "Media nirkabel menggunakan gelombang elektromagnetik.",
            "Setiap media memiliki kelebihan dan kekurangan.",
            "Pemilihan media harus disesuaikan dengan kebutuhan jaringan."
        ])}

        ${infoBox(
            "PESAN PEMBELAJARAN",
            "Memahami karakteristik media transmisi membantu kita merancang jaringan komputer yang sesuai dengan kebutuhan."
        )}
        `
    );
}

// =====================================================
// HALAMAN 22 - EVALUASI WAYGROUND
// =====================================================

function page22(number = 22) {
    return `
        ${pageCornerOrnaments()}
        <div class="quiz-page">
            <div class="page-scroll-body quiz-scroll-body">
                <div class="quiz-label">09 / EVALUASI PEMBELAJARAN</div>

                <div class="quiz-art">
                    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <circle cx="32" cy="36" r="20" fill="#E8D8B9" stroke="#72533B" stroke-width="1.6"/>
                        <circle cx="32" cy="36" r="15" stroke="#806344" stroke-width="1" stroke-dasharray="2 2"/>
                        <path d="M22 44 L44 14 C46 18 46 25 38 35 L24 46 Z" fill="#F2E8D5" stroke="#30251F" stroke-width="1.5"/>
                        <path d="M20 48 L25 43" stroke="#30251F" stroke-width="1.8" stroke-linecap="round"/>
                    </svg>
                </div>

                <h2>
                    SAATNYA <span>MENGUJI</span><br>
                    PEMAHAMANMU!
                </h2>

                <p>
                    Kamu telah menyelesaikan materi Media dan Jaringan
                    Telekomunikasi. Sekarang, kerjakan latihan soal
                    untuk mengukur pemahamanmu.
                </p>

                <p>
                    Bacalah setiap pertanyaan dengan teliti dan
                    pilih jawaban yang paling tepat.
                </p>

                <a href="#" class="quiz-button" id="waygroundButton">
                    MULAI EVALUASI WAYGROUND →
                </a>

                <div class="quiz-note">
                    Klik tombol di atas untuk membuka latihan evaluasi.
                </div>
            </div>

            ${pageFooter(number)}
        </div>
    `;
}

// =====================================================


// =====================================================
// TEMPLATE HALAMAN KUSTOM GURU (TEKS, GAMBAR, VIDEO)
// =====================================================

function renderCustomPage(pageData, number) {
    let contentHtml = "";

    // Deskripsi utama
    if (pageData.description) {
        contentHtml += `<p class="page-description">${escapeHtml(pageData.description).replace(/\n/g, '<br>')}</p>`;
    }

    // Media Gambar
    if (pageData.materialType === "image" && pageData.resolvedMediaSrc) {
        contentHtml += `
            <div class="custom-page-media-container custom-img-container">
                <img src="${pageData.resolvedMediaSrc}" alt="${escapeHtml(pageData.title)}" class="custom-page-img" />
                ${pageData.mediaCaption ? `<div class="custom-media-caption">${escapeHtml(pageData.mediaCaption)}</div>` : ""}
            </div>
        `;
    }
    // Media Video
    else if (pageData.materialType === "video" && (pageData.resolvedMediaSrc || pageData.videoUrl)) {
        if (pageData.videoSource === "youtube") {
            const embedUrl = getYouTubeEmbedUrl(pageData.videoUrl || pageData.resolvedMediaSrc);
            contentHtml += `
                <div class="custom-page-media-container custom-video-container">
                    <iframe src="${embedUrl}" title="${escapeHtml(pageData.title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
                    ${pageData.mediaCaption ? `<div class="custom-media-caption">${escapeHtml(pageData.mediaCaption)}</div>` : ""}
                </div>
            `;
        } else {
            contentHtml += `
                <div class="custom-page-media-container custom-video-container">
                    <video controls playsinline preload="metadata" src="${pageData.resolvedMediaSrc}">
                        Browser Anda tidak mendukung pemutar video.
                    </video>
                    ${pageData.mediaCaption ? `<div class="custom-media-caption">${escapeHtml(pageData.mediaCaption)}</div>` : ""}
                </div>
            `;
        }
    }
    // Media Bahan Ajar / File Pendukung
    else if (pageData.materialType === "attachment" && (pageData.attachmentUrl || pageData.attachmentTitle)) {
        const typeIcons = {
            pdf: "📄",
            drive: "📁",
            slide: "📊",
            doc: "📝",
            link: "🌐"
        };
        const icon = typeIcons[pageData.attachmentType] || "📎";
        const btnText = pageData.attachmentBtnLabel || "Buka / Unduh Bahan Ajar →";
        contentHtml += `
            <a href="${escapeHtml(pageData.attachmentUrl)}" target="_blank" rel="noopener noreferrer" class="custom-attachment-card">
                <div class="attachment-icon-box">${icon}</div>
                <div class="attachment-info-box">
                    <div class="attachment-title-text">${escapeHtml(pageData.attachmentTitle || "Bahan Ajar Pendukung")}</div>
                    <div class="attachment-sub-text">Klik untuk mengakses atau mengunduh materi ini</div>
                </div>
                <div class="attachment-action-btn">${escapeHtml(btnText)}</div>
            </a>
        `;
    }
    // Poin-poin checklist
    if (pageData.bullets && pageData.bullets.length > 0) {
        contentHtml += `<ul class="content-list custom-content-list">`;
        pageData.bullets.forEach((point, idx) => {
            const numStr = (idx + 1) < 10 ? '0' + (idx + 1) : (idx + 1);
            contentHtml += `
                <li>
                    <span class="check">${numStr}</span>
                    <span>${escapeHtml(point)}</span>
                </li>
            `;
        });
        contentHtml += `</ul>`;
    }

    // Info Box / Catatan Guru
    if (pageData.infoBox && pageData.infoBox.trim() !== "") {
        contentHtml += `
            <div class="info-box custom-info-box">
                <strong>CATATAN GURU</strong>
                ${escapeHtml(pageData.infoBox).replace(/\n/g, '<br>')}
            </div>
        `;
    }

    return `
        ${pageCornerOrnaments()}
        <div class="custom-page-wrapper">
            <div class="custom-page-scroll">
                <div class="page-kicker">${escapeHtml(pageData.kicker || "MATERI TAMBAHAN")}</div>
                <h2 class="page-title">${escapeHtml(pageData.title || "Materi Baru")}</h2>
                ${contentHtml}
            </div>
            ${pageFooter(number)}
        </div>
    `;
}

// =====================================================
// DAFTAR METADATA 22 HALAMAN KURIKULUM RESMI
// =====================================================

function getDefaultPagesMeta() {
    return [
        { id: "default_1", defaultNum: 1, title: "Sampul Pembelajaran", kicker: "NETBOOK / 01", isDefault: true, render: (n) => coverPage(n) },
        { id: "default_2", defaultNum: 2, title: "Tujuan Pembelajaran", kicker: "01 / LEARNING OBJECTIVES", isDefault: true, render: (n) => page2(n) },
        { id: "default_3", defaultNum: 3, title: "Pengertian Media Transmisi", kicker: "02 / PENGENALAN MEDIA JARINGAN", isDefault: true, render: (n) => page3(n) },
        { id: "default_4", defaultNum: 4, title: "Fungsi Media Transmisi", kicker: "02 / PENGENALAN MEDIA JARINGAN", isDefault: true, render: (n) => page4(n) },
        { id: "default_5", defaultNum: 5, title: "Jenis Media Transmisi", kicker: "02 / PENGENALAN MEDIA JARINGAN", isDefault: true, render: (n) => page5(n) },
        { id: "default_6", defaultNum: 6, title: "Kabel Twisted Pair", kicker: "03 / MEDIA TRANSMISI KABEL", isDefault: true, render: (n) => page6(n) },
        { id: "default_7", defaultNum: 7, title: "Jenis Kabel Twisted Pair", kicker: "03 / MEDIA TRANSMISI KABEL", isDefault: true, render: (n) => page7(n) },
        { id: "default_8", defaultNum: 8, title: "Kabel Koaksial", kicker: "03 / MEDIA TRANSMISI KABEL", isDefault: true, render: (n) => page8(n) },
        { id: "default_9", defaultNum: 9, title: "Pengertian Fiber Optik", kicker: "04 / MEDIA TRANSMISI FIBER OPTIK", isDefault: true, render: (n) => page9(n) },
        { id: "default_10", defaultNum: 10, title: "Struktur Fiber Optik", kicker: "04 / MEDIA TRANSMISI FIBER OPTIK", isDefault: true, render: (n) => page10(n) },
        { id: "default_11", defaultNum: 11, title: "Kelebihan & Kekurangan Fiber Optik", kicker: "04 / MEDIA TRANSMISI FIBER OPTIK", isDefault: true, render: (n) => page11(n) },
        { id: "default_12", defaultNum: 12, title: "Media Transmisi Nirkabel", kicker: "05 / MEDIA TRANSMISI NIRKABEL", isDefault: true, render: (n) => page12(n) },
        { id: "default_13", defaultNum: 13, title: "Jenis Media Nirkabel", kicker: "05 / MEDIA TRANSMISI NIRKABEL", isDefault: true, render: (n) => page13(n) },
        { id: "default_14", defaultNum: 14, title: "Wi-Fi dalam Jaringan Komputer", kicker: "05 / MEDIA TRANSMISI NIRKABEL", isDefault: true, render: (n) => page14(n) },
        { id: "default_15", defaultNum: 15, title: "Perbandingan Media Transmisi", kicker: "06 / ANALISIS MEDIA TRANSMISI", isDefault: true, render: (n) => page15(n) },
        { id: "default_16", defaultNum: 16, title: "Kelebihan & Kekurangan Media", kicker: "06 / ANALISIS MEDIA TRANSMISI", isDefault: true, render: (n) => page16(n) },
        { id: "default_17", defaultNum: 17, title: "Memilih Media yang Tepat", kicker: "06 / ANALISIS MEDIA TRANSMISI", isDefault: true, render: (n) => page17(n) },
        { id: "default_18", defaultNum: 18, title: "Penerapan di Lingkungan Sekolah", kicker: "07 / PENERAPAN MEDIA JARINGAN", isDefault: true, render: (n) => page18(n) },
        { id: "default_19", defaultNum: 19, title: "Penerapan di Rumah dan Kantor", kicker: "07 / PENERAPAN MEDIA JARINGAN", isDefault: true, render: (n) => page19(n) },
        { id: "default_20", defaultNum: 20, title: "Studi Kasus Pemilihan Media", kicker: "07 / PENERAPAN MEDIA JARINGAN", isDefault: true, render: (n) => page20(n) },
        { id: "default_21", defaultNum: 21, title: "Rangkuman Materi", kicker: "08 / RINGKASAN PEMBELAJARAN", isDefault: true, render: (n) => page21(n) },
        { id: "default_22", defaultNum: 22, title: "Evaluasi Wayground", kicker: "09 / EVALUASI PEMBELAJARAN", isDefault: true, render: (n) => page22(n) }
    ];
}

function getCustomPageNumber(page) {
    const pageNumber = Number(page.pageNumber);
    if (Number.isInteger(pageNumber) && pageNumber >= 1) return pageNumber;

    const legacyPlacement = Number(page.placement);
    if (Number.isInteger(legacyPlacement) && legacyPlacement >= 1 && legacyPlacement <= 22) {
        return legacyPlacement + 1;
    }
    if (page.placement === "end") return 23;
    return 22;
}

// =====================================================
// PENYIMPANAN MATERI GURU
// =====================================================

function getCustomPagesFromStorage() {
    try {
        const data = localStorage.getItem("flipbook_custom_pages");
        return data ? JSON.parse(data) : [];
    } catch (e) {
        return [];
    }
}

function saveCustomPagesToStorage(pages) {
    try {
        localStorage.setItem("flipbook_custom_pages", JSON.stringify(pages));
        return true;
    } catch (e) {
        console.error("Gagal menyimpan materi ke localStorage:", e);
    }
    return false;
}

function getHiddenDefaultPages() {
    try {
        const data = localStorage.getItem("flipbook_hidden_default_pages");
        return data ? JSON.parse(data) : [];
    } catch (e) {
        console.error("Gagal membaca halaman kurikulum yang dihapus:", e);
        return [];
    }
}

function saveHiddenDefaultPages(pageIds) {
    try {
        localStorage.setItem("flipbook_hidden_default_pages", JSON.stringify(pageIds));
        return true;
    } catch (e) {
        console.error("Gagal menyimpan halaman kurikulum yang dihapus:", e);
        return false;
    }
}

// Membangun masterPages (22 kurikulum + materi tambahan guru)
async function rebuildMasterPages() {
    const customPages = getCustomPagesFromStorage();
    const replacedDefaultIds = new Set(
        customPages.filter(page => page.sourceDefaultId).map(page => page.sourceDefaultId)
    );
    const hiddenDefaultIds = new Set(getHiddenDefaultPages());
    const defaultPages = getDefaultPagesMeta().filter(page =>
        !replacedDefaultIds.has(page.id) && !hiddenDefaultIds.has(page.id)
    );

    const customResolvedList = [];
    for (const cp of customPages) {
        let resolvedUrl = "";
        if (cp.materialType === "image") {
            if (cp.imageSource === "url") {
                resolvedUrl = cp.imageUrl || "";
            } else if (cp.mediaBlobId) {
                const blob = await getMediaBlob(cp.mediaBlobId);
                if (blob) resolvedUrl = URL.createObjectURL(blob);
            }
        } else if (cp.materialType === "video") {
            if (cp.videoSource === "youtube") {
                resolvedUrl = cp.videoUrl || "";
            } else if (cp.mediaBlobId) {
                const blob = await getMediaBlob(cp.mediaBlobId);
                if (blob) resolvedUrl = URL.createObjectURL(blob);
            }
        }

        const pageObj = {
            id: cp.id,
            type: "custom",
            title: cp.title,
            kicker: cp.kicker,
            materialType: cp.materialType,
            description: cp.description,
            bullets: cp.bullets || [],
            infoBox: cp.infoBox || "",
            mediaCaption: cp.mediaCaption || "",
            videoSource: cp.videoSource,
            videoUrl: cp.videoUrl,
            attachmentTitle: cp.attachmentTitle || "",
            attachmentUrl: cp.attachmentUrl || "",
            attachmentType: cp.attachmentType || "pdf",
            attachmentBtnLabel: cp.attachmentBtnLabel || "Buka / Unduh Bahan Ajar →",
            pageNumber: getCustomPageNumber(cp),
            resolvedMediaSrc: resolvedUrl,
            rawCustomData: cp,
            render: (num) => renderCustomPage(pageObj, num)
        };
        customResolvedList.push(pageObj);
    }

    const pagesByPosition = new Map();
    customResolvedList.forEach(page => {
        const pages = pagesByPosition.get(page.pageNumber) || [];
        pages.push(page);
        pagesByPosition.set(page.pageNumber, pages);
    });

    sourceMasterPages = [...defaultPages];
    await paginateMasterPages();

    const sortedPagesByPosition = [...pagesByPosition.entries()]
        .sort(([positionA], [positionB]) => positionA - positionB);
    for (const [position, pages] of sortedPagesByPosition) {
        const physicalIndex = Math.min(position - 1, masterPages.length);
        const target = masterPages[physicalIndex];
        let insertAt = sourceMasterPages.length;
        if (target) {
            const sourceId = target.sourcePageId || target.id;
            const sourceIndex = sourceMasterPages.findIndex(page => page.id === sourceId);
            if (sourceIndex !== -1) {
                insertAt = sourceIndex + (target.continuationIndex > 0 ? 1 : 0);
            }
        }
        sourceMasterPages.splice(insertAt, 0, ...pages);
        await paginateMasterPages();
    }

    // Perbarui counter
    const total = masterPages.length;
    if (totalPageText) totalPageText.textContent = String(total);
    const badge = document.getElementById("panelPageBadge");
    if (badge) badge.textContent = String(total);

    renderPageListTab();
}

function getTotalPages() {
    return masterPages.length || 22;
}

function getLastSpreadStart() {
    return Math.ceil((getTotalPages() - 1) / 2) * 2;
}

// =====================================================
// MERENDER HALAMAN SESUAI NOMOR
// =====================================================

function renderPage(number) {
    if (number === 0 || number > getTotalPages()) {
        return "";
    }

    const page = masterPages[number - 1];
    if (page && typeof page.render === "function") {
        return page.render(number);
    }

    return "";
}

function getRenderedPageBody(root) {
    return root.querySelector(".page-scroll-body, .custom-page-scroll");
}

function splitTextBlock(block, fits) {
    if (block.tagName !== "P") return null;

    const words = block.textContent.trim().split(/\s+/);
    if (words.length < 2) return null;

    const pieces = [];
    let start = 0;
    while (start < words.length) {
        let low = start + 1;
        let high = words.length;
        let best = start;

        while (low <= high) {
            const middle = Math.floor((low + high) / 2);
            const piece = block.cloneNode(false);
            piece.textContent = words.slice(start, middle).join(" ");

            if (fits([piece])) {
                best = middle;
                low = middle + 1;
            } else {
                high = middle - 1;
            }
        }

        if (best === start) return null;
        const piece = block.cloneNode(false);
        piece.textContent = words.slice(start, best).join(" ");
        pieces.push(piece);
        start = best;
    }

    return pieces;
}

function splitContentBlock(block, fits) {
    if (block.matches(".content-list, .cards") && block.children.length > 1) {
        const groups = [];
        let currentChildren = [];

        const makeGroup = (children) => {
            const group = block.cloneNode(false);
            children.forEach(child => group.appendChild(child.cloneNode(true)));
            return group;
        };

        [...block.children].forEach(child => {
            const candidate = makeGroup([...currentChildren, child]);
            if (fits([candidate])) {
                currentChildren.push(child);
                return;
            }

            if (currentChildren.length) {
                groups.push(makeGroup(currentChildren));
                currentChildren = [];
            }

            const singleChildGroup = makeGroup([child]);
            if (fits([singleChildGroup])) {
                currentChildren = [child];
                return;
            }

            const textPieces = splitTextBlock(child, pieces =>
                fits(pieces.map(piece => makeGroup([piece])))
            );
            if (textPieces) {
                textPieces.forEach(piece => groups.push(makeGroup([piece])));
            } else {
                groups.push(singleChildGroup);
            }
        });

        if (currentChildren.length) groups.push(makeGroup(currentChildren));
        return groups;
    }

    return splitTextBlock(block, fits) || [block.cloneNode(true)];
}

function renderPageSlice(page, number, content, continuationIndex) {
    const parsed = new DOMParser().parseFromString(page.render(number), "text/html");
    const body = getRenderedPageBody(parsed);
    if (!body) return parsed.body.innerHTML;

    const headingNodes = [...body.children].slice(0, 2);
    body.replaceChildren(
        ...headingNodes,
        ...content.map(block => block.cloneNode(true))
    );

    if (continuationIndex > 0) {
        const title = body.querySelector(".page-title, .cover-title");
        if (title) title.textContent = `${title.textContent.trim()} (Lanjutan)`;
        const kicker = body.querySelector(".page-kicker, .cover-top");
        if (kicker && kicker.classList.contains("page-kicker")) {
            kicker.textContent = `${kicker.textContent.trim()} • LANJUTAN`;
        }
    }

    return parsed.body.innerHTML;
}

function paginateSourcePage(page, probePage) {
    const parsed = new DOMParser().parseFromString(page.render(1), "text/html");
    const body = getRenderedPageBody(parsed);
    if (!body || body.children.length <= 2) return [page];

    const headings = [...body.children].slice(0, 2).map(node => node.cloneNode(true));
    const blocks = [...body.children].slice(2).map(node => node.cloneNode(true));
    probePage.innerHTML = page.render(1);
    const probeBody = getRenderedPageBody(probePage);
    if (!probeBody) return [page];

    const fits = (content, continuationIndex) => {
        probeBody.replaceChildren(
            ...headings.map(node => node.cloneNode(true)),
            ...content.map(block => block.cloneNode(true))
        );

        if (continuationIndex > 0) {
            const title = probeBody.querySelector(".page-title, .cover-title");
            if (title) title.textContent = `${title.textContent.trim()} (Lanjutan)`;
            const kicker = probeBody.querySelector(".page-kicker, .cover-top");
            if (kicker && kicker.classList.contains("page-kicker")) {
                kicker.textContent = `${kicker.textContent.trim()} • LANJUTAN`;
            }
        }

        return probeBody.scrollHeight <= probeBody.clientHeight + 1;
    };

    if (fits(blocks, 0)) return [page];

    const slices = [[]];
    let currentIndex = 0;

    blocks.forEach(block => {
        if (fits([...slices[currentIndex], block], currentIndex)) {
            slices[currentIndex].push(block);
            return;
        }

        const pieces = splitContentBlock(block, content =>
            fits([...slices[currentIndex], ...content], currentIndex) &&
            fits(content, currentIndex + 1)
        );
        pieces.forEach(piece => {
            if (!fits([...slices[currentIndex], piece], currentIndex)) {
                slices.push([]);
                currentIndex += 1;
            }
            slices[currentIndex].push(piece);
        });
    });

    while (slices.length > 1 && slices[slices.length - 1].length === 0) {
        slices.pop();
    }

    if (slices.length === 1) return [page];

    return slices.map((content, index) => ({
        ...page,
        id: index === 0 ? page.id : `${page.id}::continuation::${index + 1}`,
        type: index === 0 ? page.type : "continuation",
        sourcePageId: page.id,
        sourceRender: page.render,
        continuationOf: index === 0 ? null : page.id,
        continuationIndex: index,
        render: number => renderPageSlice(page, number, content, index)
    }));
}

let paginationResizeTimer = null;
let lastPaginationSize = "";

async function paginateMasterPages() {
    if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
    }

    const pageBounds = rightContent.getBoundingClientRect();
    lastPaginationSize = `${Math.round(pageBounds.width)}x${Math.round(pageBounds.height)}`;
    const pageWidth = pageBounds.width || 200;
    const pageHeight = pageBounds.height || 200;
    const probeBook = document.createElement("div");
    probeBook.className = "book";
    probeBook.style.width = `${isMobile ? pageWidth : pageWidth * 2}px`;
    probeBook.style.height = `${pageHeight}px`;
    const probeShell = document.createElement("div");
    probeShell.className = "book-page right-page";
    const probePage = document.createElement("div");
    probePage.className = "page-inner";
    probePage.style.width = "100%";
    probePage.style.height = "100%";

    const probeHost = document.createElement("div");
    probeHost.setAttribute("aria-hidden", "true");
    Object.assign(probeHost.style, {
        position: "fixed",
        left: "-10000px",
        top: "0",
        visibility: "hidden",
        pointerEvents: "none",
        zIndex: "-1"
    });
    probeShell.appendChild(probePage);
    probeBook.appendChild(probeShell);
    probeHost.appendChild(probeBook);
    document.body.appendChild(probeHost);

    try {
        masterPages = sourceMasterPages.flatMap(page =>
            paginateSourcePage(page, probePage)
        );
    } finally {
        probeHost.remove();
    }
}

function schedulePageRepagination() {
    window.clearTimeout(paginationResizeTimer);
    paginationResizeTimer = window.setTimeout(async () => {
        if (!sourceMasterPages.length) return;

        const bounds = rightContent.getBoundingClientRect();
        const size = `${Math.round(bounds.width)}x${Math.round(bounds.height)}`;
        if (size === lastPaginationSize) return;

        const activePage = masterPages[getActivePage() - 1];
        const sourceId = activePage
            ? activePage.sourcePageId || activePage.id
            : "default_1";
        const continuationIndex = activePage ? activePage.continuationIndex || 0 : 0;

        isMobile = mobileQuery.matches;
        await paginateMasterPages();

        let targetIndex = masterPages.findIndex(page =>
            (page.sourcePageId || page.id) === sourceId &&
            (page.continuationIndex || 0) === continuationIndex
        );
        if (targetIndex === -1) {
            targetIndex = masterPages.findIndex(page =>
                (page.sourcePageId || page.id) === sourceId
            );
        }

        const targetPage = Math.max(1, targetIndex + 1);
        if (isMobile) {
            mobilePage = targetPage;
        } else {
            spreadStart = targetPage === 1
                ? 0
                : Math.ceil((targetPage - 1) / 2) * 2;
        }

        const total = getTotalPages();
        if (totalPageText) totalPageText.textContent = String(total);
        const badge = document.getElementById("panelPageBadge");
        if (badge) badge.textContent = String(total);
        renderPageListTab();
        updateDisplay();
    }, 180);
}

window.addEventListener("resize", schedulePageRepagination);

// =====================================================
// PENGATURAN TOMBOL WAYGROUND
// =====================================================

function setupWayground() {
    const waygroundButton = document.getElementById("waygroundButton");
    if (!waygroundButton) return;

    const validLink =
        waygroundURL !== "https://wayground.com" &&
        /^https?:\/\/(www\.)?(wayground\.com|quizizz\.com)\//i.test(waygroundURL);

    if (validLink) {
        waygroundButton.href = waygroundURL;
        waygroundButton.target = "_blank";
        waygroundButton.rel = "noopener noreferrer";
    } else {
        waygroundButton.href = "#";
        waygroundButton.onclick = function(event) {
            event.preventDefault();
            alert("Link Wayground belum diatur pada script.js.");
        };
    }
}

// =====================================================
// HALAMAN AKTIF & UPDATE DISPLAY
// =====================================================

function getActivePage() {
    if (isMobile) {
        return mobilePage;
    }
    if (spreadStart === 0) {
        return 1;
    }
    return Math.min(getTotalPages(), spreadStart + 1);
}

function isLastPage() {
    const total = getTotalPages();
    if (isMobile) {
        return mobilePage >= total;
    }
    return spreadStart >= getLastSpreadStart();
}

function updateDisplay() {
    flipSheet.className = "flip-sheet";

    if (isMobile) {
        leftContent.innerHTML = "";
        rightContent.innerHTML = renderPage(mobilePage);
    } else {
        const leftNumber = spreadStart;
        const rightNumber = spreadStart + 1;

        leftContent.innerHTML = leftNumber === 0 ? frontispiecePage() : renderPage(leftNumber);
        rightContent.innerHTML = renderPage(rightNumber);
    }

    // Pastikan setiap halaman yang baru dibuka selalu mulai dari posisi atas
    [leftContent, rightContent].forEach((container) => {
        if (!container) return;
        container.scrollTop = 0;
        const innerScroll = container.querySelector(".page-scroll-body, .custom-page-scroll, .frontispiece-page");
        if (innerScroll) innerScroll.scrollTop = 0;
    });

    const cornerLeftEl = document.getElementById("cornerCurlLeft");
    const cornerRightEl = document.getElementById("cornerCurlRight");
    if (cornerLeftEl) {
        const atStart = isMobile ? mobilePage === 1 : spreadStart === 0;
        cornerLeftEl.style.display = atStart ? "none" : "block";
    }
    if (cornerRightEl) {
        cornerRightEl.style.display = isLastPage() ? "none" : "block";
    }

    const activePage = getActivePage();
    const total = getTotalPages();

    currentPageText.textContent = String(activePage).padStart(2, "0");
    totalPageText.textContent = String(total);

    progressBar.style.width = `${(activePage / total) * 100}%`;

    pageLabel.textContent =
        activePage === total
            ? "EVALUASI WAYGROUND"
            : activePage === 1
                ? "SAMPUL"
                : "MEDIA DAN JARINGAN";

    prevBtn.disabled =
        isMobile ? mobilePage === 1 : spreadStart === 0;

    nextBtn.disabled = isLastPage();

    setupWayground();

    // Pulihkan tanda stabilo, visual pita pembatas buku dongeng, ketebalan kertas 3D, dan scene audio
    if (typeof restoreHighlightsForVisiblePages === "function") {
        restoreHighlightsForVisiblePages();
    }
    if (typeof updateRibbonVisual === "function") {
        updateRibbonVisual();
    }
    if (typeof updatePaperThicknessStack === "function") {
        updatePaperThicknessStack();
    }
    if (typeof syncAudioScene === "function") {
        syncAudioScene();
    }
}

// Lompat langsung ke halaman yang dipilih di panel
function goToPage(targetPage) {
    const total = getTotalPages();
    targetPage = Math.max(1, Math.min(total, targetPage));

    if (isMobile) {
        mobilePage = targetPage;
    } else {
        if (targetPage === 1) {
            spreadStart = 0;
        } else {
            spreadStart = Math.ceil((targetPage - 1) / 2) * 2;
            spreadStart = Math.min(getLastSpreadStart(), spreadStart);
        }
    }

    updateDisplay();
}

// =====================================================
// ANIMASI FLIP BUKU
// =====================================================

function turnPage(direction) {
    if (isAnimating) return;

    if (direction === "next" && isLastPage()) return;
    if (
        direction === "prev" &&
        (isMobile ? mobilePage === 1 : spreadStart === 0)
    ) return;

    const prevActivePage = getActivePage();
    isAnimating = true;

    if (isMobile) {
        const current = mobilePage;
        const target = direction === "next" ? current + 1 : current - 1;

        flipFront.innerHTML = renderPage(current);
        flipBack.innerHTML = renderPage(target);

        flipSheet.className = "flip-sheet active";
        if (direction === "next") {
            flipSheet.classList.add("turn-next");
        } else {
            flipSheet.classList.add("turn-prev");
        }

        mobilePage = target;
    } else {
        if (direction === "next") {
            flipFront.innerHTML = renderPage(spreadStart + 1);
            flipBack.innerHTML = renderPage(spreadStart + 2);
            flipSheet.className = "flip-sheet active turn-next";

            spreadStart = Math.min(
                getLastSpreadStart(),
                spreadStart + 2
            );
        } else {
            flipFront.innerHTML = renderPage(spreadStart);
            flipBack.innerHTML = renderPage(spreadStart - 1);
            flipSheet.className = "flip-sheet active turn-prev";

            spreadStart = Math.max(0, spreadStart - 2);
        }
    }

    const nextActivePage = getActivePage();

    // Suara buku terbuka saat masuk dari sampul ke isi buku, atau suara balik kertas biasa
    if (prevActivePage === 1 && nextActivePage >= 2) {
        if (typeof playBookOpenSound === "function") {
            playBookOpenSound();
        } else {
            playPageTurnSound();
        }
    } else if (typeof playPageTurnSound === "function") {
        playPageTurnSound();
    }

    if (typeof syncAudioScene === "function") {
        syncAudioScene(1.45);
    }

    setTimeout(() => {
        updateDisplay();
        isAnimating = false;
    }, ANIMATION_DURATION);
}

// =====================================================
// EVENT NAVIGASI
// =====================================================

nextBtn.addEventListener("click", () => turnPage("next"));
prevBtn.addEventListener("click", () => turnPage("prev"));

coverBtn.addEventListener("click", () => {
    if (isAnimating) return;
    const wasReading = getActivePage() > 1;
    mobilePage = 1;
    spreadStart = 0;
    if (wasReading && typeof playPageTurnSound === "function") {
        playPageTurnSound();
    }
    updateDisplay();
});

document.addEventListener("keydown", (event) => {
    if (
        event.target.tagName === "INPUT" ||
        event.target.tagName === "TEXTAREA" ||
        event.target.tagName === "SELECT"
    ) return;

    if (event.key === "ArrowRight") {
        turnPage("next");
    }
    if (event.key === "ArrowLeft") {
        turnPage("prev");
    }
});

if (fullscreenBtn) {
    fullscreenBtn.addEventListener("click", async () => {
        try {
            if (!document.fullscreenElement) {
                await document.documentElement.requestFullscreen();
            } else {
                await document.exitFullscreen();
            }
        } catch (error) {
            console.error("Fullscreen tidak tersedia:", error);
        }
    });
}

// Responsive switch
const mobileQuery = window.matchMedia("(max-width: 600px)");

function handleResponsive() {
    const newMode = mobileQuery.matches;
    if (newMode === isMobile) return;

    if (isAnimating) {
        flipSheet.className = "flip-sheet";
        isAnimating = false;
    }

    const total = getTotalPages();
    if (newMode) {
        mobilePage = Math.min(
            total,
            spreadStart === 0 ? 1 : spreadStart + 1
        );
    } else {
        spreadStart = Math.ceil((mobilePage - 1) / 2) * 2;
        spreadStart = Math.min(getLastSpreadStart(), spreadStart);
    }

    isMobile = newMode;
    updateDisplay();
}

if (mobileQuery.addEventListener) {
    mobileQuery.addEventListener("change", handleResponsive);
} else {
    mobileQuery.addListener(handleResponsive);
}

// =====================================================
// AUTENTIKASI GURU (LOGIN, LOGOUT, GANTI PIN)
// =====================================================

const DEFAULT_PIN = "guru123";

function getTeacherPin() {
    return localStorage.getItem("flipbook_teacher_pin") || DEFAULT_PIN;
}

function setTeacherPin(newPin) {
    localStorage.setItem("flipbook_teacher_pin", newPin);
}

function isTeacherSessionActive() {
    return sessionStorage.getItem("flipbook_teacher_active") === "true";
}

function setTeacherSessionActive(active) {
    sessionStorage.setItem("flipbook_teacher_active", active ? "true" : "false");
    updateTeacherHeaderButton();
}

function updateTeacherHeaderButton() {
    const openBtn = document.getElementById("openTeacherPanelBtn");
    const activeDot = document.getElementById("teacherActiveDot");

    if (!openBtn) return;

    if (isTeacherSessionActive()) {
        openBtn.classList.add("active-session");
        if (activeDot) activeDot.style.display = "inline-block";
    } else {
        openBtn.classList.remove("active-session");
        if (activeDot) activeDot.style.display = "none";
    }
}

// =====================================================
// MODAL CONTROLLERS (LOGIN & PENGATURAN)
// =====================================================

const authModal = document.getElementById("teacherAuthModal");
const panelModal = document.getElementById("teacherPanelModal");
const openTeacherPanelBtn = document.getElementById("openTeacherPanelBtn");
const closeAuthModalBtn = document.getElementById("closeAuthModalBtn");
const closePanelModalBtn = document.getElementById("closePanelModalBtn");
const logoutTeacherBtn = document.getElementById("logoutTeacherBtn");

const teacherPinInput = document.getElementById("teacherPinInput");
const togglePasswordBtn = document.getElementById("togglePasswordBtn");
const submitLoginBtn = document.getElementById("submitLoginBtn");
const authErrorMsg = document.getElementById("authErrorMsg");

function handleTeacherBtnClick(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    if (isTeacherSessionActive()) {
        openPanel();
    } else {
        openAuth();
    }
}

if (openTeacherPanelBtn) {
    openTeacherPanelBtn.addEventListener("click", handleTeacherBtnClick);
}

function openAuth() {
    const modal = document.getElementById("teacherAuthModal");
    const pinInput = document.getElementById("teacherPinInput");
    const errMsg = document.getElementById("authErrorMsg");
    if (modal) {
        modal.classList.add("active");
        modal.style.display = "flex";
        if (pinInput) {
            pinInput.value = "";
            setTimeout(() => {
                try { pinInput.focus(); } catch (err) {}
            }, 100);
        }
        if (errMsg) errMsg.style.display = "none";
    }
}

function closeAuth() {
    const modal = document.getElementById("teacherAuthModal");
    if (modal) {
        modal.classList.remove("active");
        modal.style.display = "none";
    }
}

if (closeAuthModalBtn) closeAuthModalBtn.addEventListener("click", closeAuth);

if (togglePasswordBtn && teacherPinInput) {
    togglePasswordBtn.addEventListener("click", () => {
        if (teacherPinInput.type === "password") {
            teacherPinInput.type = "text";
            togglePasswordBtn.textContent = "🙈";
        } else {
            teacherPinInput.type = "password";
            togglePasswordBtn.textContent = "👁️";
        }
    });
}

function verifyLogin() {
    const pinInput = document.getElementById("teacherPinInput");
    const errMsg = document.getElementById("authErrorMsg");
    if (!pinInput) return;
    const enteredPin = pinInput.value.trim();
    if (enteredPin === getTeacherPin()) {
        setTeacherSessionActive(true);
        closeAuth();
        openPanel();
        showToast("Berhasil masuk ke Pengaturan!", "success");
    } else {
        if (errMsg) {
            errMsg.textContent = "PIN salah. Gunakan PIN bawaan: guru123";
            errMsg.style.display = "block";
        }
    }
}

if (submitLoginBtn) submitLoginBtn.addEventListener("click", verifyLogin);
if (teacherPinInput) {
    teacherPinInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            verifyLogin();
        }
    });
}

function openPanel() {
    const modal = document.getElementById("teacherPanelModal");
    if (modal) {
        modal.classList.add("active");
        modal.style.display = "flex";
        renderPageListTab();
    }
}

function closePanel() {
    const modal = document.getElementById("teacherPanelModal");
    if (modal) {
        modal.classList.remove("active");
        modal.style.display = "none";
    }
}

if (closePanelModalBtn) closePanelModalBtn.addEventListener("click", closePanel);

// Ekspos fungsi ke global window agar selalu bisa dipanggil langsung
window.handleTeacherBtnClick = handleTeacherBtnClick;
window.openAuth = openAuth;
window.closeAuth = closeAuth;
window.openPanel = openPanel;
window.closePanel = closePanel;
window.verifyLogin = verifyLogin;

if (logoutTeacherBtn) {
    logoutTeacherBtn.addEventListener("click", () => {
        setTeacherSessionActive(false);
        closePanel();
        showToast("Sesi guru ditutup.", "info");
    });
}

// Tutup modal jika klik backdrop
[authModal, panelModal].forEach(m => {
    if (m) {
        m.addEventListener("click", (e) => {
            if (e.target === m) m.style.display = "none";
        });
    }
});

// =====================================================
// PANEL TABS (SEDERHANA: TAMBAH, KELOLA, GANTI PIN)
// =====================================================

const panelTabs = document.querySelectorAll(".panel-tab-btn");
const tabContents = document.querySelectorAll(".tab-content");

panelTabs.forEach(btn => {
    btn.addEventListener("click", () => {
        const targetTabId = btn.getAttribute("data-tab");

        panelTabs.forEach(b => b.classList.remove("active"));
        tabContents.forEach(c => {
            c.classList.remove("active");
            c.style.display = "none";
        });

        btn.classList.add("active");
        const targetContent = document.getElementById(targetTabId);
        if (targetContent) {
            targetContent.classList.add("active");
            targetContent.style.display = "block";
        }

        if (targetTabId === "navList") {
            renderPageListTab();
        }
    });
});

// =====================================================
// FORM PENAMBAHAN MATERI
// =====================================================

let editingPageId = null;
let editingDefaultPageId = null;
let tempImageBlob = null;
let tempVideoBlob = null;

const materialTypeRadios = document.querySelectorAll("input[name='materialType']");
const imageSection = document.getElementById("imageInputSection");
const videoSection = document.getElementById("videoInputSection");
const attachmentSection = document.getElementById("attachmentInputSection");

materialTypeRadios.forEach(radio => {
    radio.addEventListener("change", (e) => {
        document.querySelectorAll(".type-card").forEach(c => c.classList.remove("active"));
        radio.closest(".type-card").classList.add("active");

        const val = e.target.value;
        if (val === "image") {
            if (imageSection) imageSection.style.display = "block";
            if (videoSection) videoSection.style.display = "none";
            if (attachmentSection) attachmentSection.style.display = "none";
        } else if (val === "video") {
            if (imageSection) imageSection.style.display = "none";
            if (videoSection) videoSection.style.display = "block";
            if (attachmentSection) attachmentSection.style.display = "none";
        } else if (val === "attachment") {
            if (imageSection) imageSection.style.display = "none";
            if (videoSection) videoSection.style.display = "none";
            if (attachmentSection) attachmentSection.style.display = "block";
        } else {
            if (imageSection) imageSection.style.display = "none";
            if (videoSection) videoSection.style.display = "none";
            if (attachmentSection) attachmentSection.style.display = "none";
        }
    });
});

// Gambar: Upload vs URL
const imageSourceRadios = document.querySelectorAll("input[name='imageSource']");
const imageUploadWrapper = document.getElementById("imageUploadWrapper");
const imageUrlWrapper = document.getElementById("imageUrlWrapper");

imageSourceRadios.forEach(radio => {
    radio.addEventListener("change", (e) => {
        if (e.target.value === "upload") {
            imageUploadWrapper.style.display = "block";
            imageUrlWrapper.style.display = "none";
        } else {
            imageUploadWrapper.style.display = "none";
            imageUrlWrapper.style.display = "block";
        }
    });
});

// Video: YouTube vs Upload
const videoSourceRadios = document.querySelectorAll("input[name='videoSource']");
const videoYoutubeWrapper = document.getElementById("videoYoutubeWrapper");
const videoUploadWrapper = document.getElementById("videoUploadWrapper");

videoSourceRadios.forEach(radio => {
    radio.addEventListener("change", (e) => {
        if (e.target.value === "youtube") {
            videoYoutubeWrapper.style.display = "block";
            videoUploadWrapper.style.display = "none";
        } else {
            videoYoutubeWrapper.style.display = "none";
            videoUploadWrapper.style.display = "block";
        }
    });
});

// Gambar file handler
const imageFileInput = document.getElementById("imageFileInput");
const imagePreviewContainer = document.getElementById("imagePreviewContainer");
const imagePreviewElement = document.getElementById("imagePreviewElement");
const removeImageBtn = document.getElementById("removeImageBtn");

if (imageFileInput) {
    imageFileInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (file) {
            tempImageBlob = file;
            imagePreviewElement.src = URL.createObjectURL(file);
            imagePreviewContainer.style.display = "flex";
        }
    });
}

if (removeImageBtn) {
    removeImageBtn.addEventListener("click", () => {
        tempImageBlob = null;
        imagePreviewElement.src = "";
        imagePreviewContainer.style.display = "none";
        if (imageFileInput) imageFileInput.value = "";
    });
}

// Video file handler
const videoFileInput = document.getElementById("videoFileInput");
const videoPreviewContainer = document.getElementById("videoPreviewContainer");
const videoPreviewPlayerArea = document.getElementById("videoPreviewPlayerArea");
const removeVideoBtn = document.getElementById("removeVideoBtn");

if (videoFileInput) {
    videoFileInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (file) {
            tempVideoBlob = file;
            const url = URL.createObjectURL(file);
            videoPreviewPlayerArea.innerHTML = `<video controls style="max-height:180px; width:100%; border-radius:6px;" src="${url}"></video>`;
            videoPreviewContainer.style.display = "flex";
        }
    });
}

if (removeVideoBtn) {
    removeVideoBtn.addEventListener("click", () => {
        tempVideoBlob = null;
        videoPreviewPlayerArea.innerHTML = "";
        videoPreviewContainer.style.display = "none";
        if (videoFileInput) videoFileInput.value = "";
    });
}

// Reset form
const resetFormBtn = document.getElementById("resetFormBtn");
if (resetFormBtn) resetFormBtn.addEventListener("click", clearMaterialForm);

function clearMaterialForm() {
    editingPageId = null;
    editingDefaultPageId = null;
    tempImageBlob = null;
    tempVideoBlob = null;

    document.getElementById("editModeBanner").style.display = "none";
    setPageNumberInput(getTotalPages() + 1);
    document.getElementById("pageTitle").value = "";
    document.getElementById("pageKicker").value = "04 / MATERI TAMBAHAN";
    document.getElementById("pageDescription").value = "";
    document.getElementById("pageBullets").value = "";
    document.getElementById("pageInfoBox").value = "";
    document.getElementById("imageCaption").value = "";
    document.getElementById("imageUrlInput").value = "";
    document.getElementById("youtubeUrlInput").value = "";
    document.getElementById("videoCaption").value = "";
    const attTitle = document.getElementById("attachmentTitle");
    if (attTitle) attTitle.value = "";
    const attUrl = document.getElementById("attachmentUrl");
    if (attUrl) attUrl.value = "";
    const attType = document.getElementById("attachmentTypeSelect");
    if (attType) attType.value = "pdf";
    const attBtn = document.getElementById("attachmentBtnLabel");
    if (attBtn) attBtn.value = "Buka / Unduh Bahan Ajar →";
    document.getElementById("pageNumber").value = String(getTotalPages() + 1);

    if (imageFileInput) imageFileInput.value = "";
    if (videoFileInput) videoFileInput.value = "";
    if (imagePreviewContainer) imagePreviewContainer.style.display = "none";
    if (videoPreviewContainer) videoPreviewContainer.style.display = "none";

    const textRadio = document.querySelector("input[name='materialType'][value='text']");
    if (textRadio) {
        textRadio.checked = true;
        textRadio.dispatchEvent(new Event("change"));
    }
}

const cancelEditBtn = document.getElementById("cancelEditBtn");
if (cancelEditBtn) cancelEditBtn.addEventListener("click", clearMaterialForm);

// Simpan materi
const saveMaterialBtn = document.getElementById("saveMaterialBtn");
if (saveMaterialBtn) saveMaterialBtn.addEventListener("click", saveMaterial);

const MAX_BOOK_PAGES = 250;

function setPageNumberInput(pageNumber) {
    const input = document.getElementById("pageNumber");
    if (!input) return;
    input.min = "1";
    const maximum = Math.min(getTotalPages() + (editingPageId || editingDefaultPageId ? 0 : 1), MAX_BOOK_PAGES);
    input.max = String(maximum);
    input.value = String(Math.max(1, Math.min(pageNumber, maximum)));
}

setPageNumberInput(getTotalPages() + 1);

function isValidHttpUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch (e) {
        return false;
    }
}

async function saveMaterial() {
    const title = document.getElementById("pageTitle").value.trim();
    const kicker = document.getElementById("pageKicker").value.trim() || "MATERI TAMBAHAN";
    const description = document.getElementById("pageDescription").value.trim();

    if (!title) {
        alert("Judul materi wajib diisi!");
        document.getElementById("pageTitle").focus();
        return;
    }
    if (!description) {
        alert("Isi materi wajib diisi!");
        document.getElementById("pageDescription").focus();
        return;
    }

    const selectedType = document.querySelector("input[name='materialType']:checked").value;
    const bulletsRaw = document.getElementById("pageBullets").value.trim();
    const bullets = bulletsRaw ? bulletsRaw.split("\n").map(s => s.trim()).filter(Boolean) : [];
    const infoBox = document.getElementById("pageInfoBox").value.trim();
    const pageNumber = Number(document.getElementById("pageNumber").value);
    const totalPages = getTotalPages();
    if (!editingPageId && !editingDefaultPageId && totalPages >= MAX_BOOK_PAGES) {
        showToast(`Buku sudah mencapai batas maksimal ${MAX_BOOK_PAGES} halaman.`, "error");
        return;
    }
    const maximumPageNumber = Math.min(totalPages + (editingPageId || editingDefaultPageId ? 0 : 1), MAX_BOOK_PAGES);
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > maximumPageNumber) {
        showToast(`Nomor halaman harus antara 1 dan ${maximumPageNumber}.`, "error");
        document.getElementById("pageNumber").focus();
        return;
    }
    const customPages = getCustomPagesFromStorage();
    const existing = editingPageId ? customPages.find(p => p.id === editingPageId) : null;
    if (editingPageId && !existing) {
        showToast("Halaman yang akan diedit tidak ditemukan. Muat ulang daftar halaman.", "error");
        return;
    }
    const previousMediaBlobId = existing ? existing.mediaBlobId || null : null;
    let mediaBlobId = existing ? existing.mediaBlobId || null : null;
    let imageUrl = existing ? existing.imageUrl || "" : "";
    let videoUrl = existing ? existing.videoUrl || "" : "";
    let mediaCaption = "";
    let imageSource = "upload";
    let videoSource = "youtube";
    let attachmentTitle = "";
    let attachmentUrl = "";
    let attachmentType = "pdf";
    let attachmentBtnLabel = "";

    if (selectedType === "image") {
        imageSource = document.querySelector("input[name='imageSource']:checked").value;
        mediaCaption = document.getElementById("imageCaption").value.trim();
        if (imageSource === "upload") {
            if (tempImageBlob) {
                mediaBlobId = "img_" + Date.now();
                if (!await saveMediaBlob(mediaBlobId, tempImageBlob)) {
                    showToast("Gambar gagal disimpan. Coba lagi.", "error");
                    return;
                }
            } else if (!existing || existing.materialType !== "image" || existing.imageSource !== "upload" || !existing.mediaBlobId) {
                showToast("Pilih file gambar terlebih dahulu.", "error");
                return;
            }
            imageUrl = "";
        } else {
            imageUrl = document.getElementById("imageUrlInput").value.trim();
            if (!isValidHttpUrl(imageUrl)) {
                showToast("Masukkan link gambar dengan alamat HTTP atau HTTPS yang valid.", "error");
                return;
            }
            mediaBlobId = null;
        }
    } else if (selectedType === "video") {
        videoSource = document.querySelector("input[name='videoSource']:checked").value;
        mediaCaption = document.getElementById("videoCaption").value.trim();
        if (videoSource === "youtube") {
            videoUrl = document.getElementById("youtubeUrlInput").value.trim();
            if (!isValidHttpUrl(videoUrl)) {
                showToast("Masukkan link video HTTP atau HTTPS yang valid.", "error");
                return;
            }
            mediaBlobId = null;
        } else {
            if (tempVideoBlob) {
                mediaBlobId = "vid_" + Date.now();
                if (!await saveMediaBlob(mediaBlobId, tempVideoBlob)) {
                    showToast("Video gagal disimpan. Coba lagi.", "error");
                    return;
                }
            } else if (!existing || existing.materialType !== "video" || existing.videoSource !== "upload" || !existing.mediaBlobId) {
                showToast("Pilih file video terlebih dahulu.", "error");
                return;
            }
            videoUrl = "";
        }
    } else if (selectedType === "attachment") {
        const attTitleEl = document.getElementById("attachmentTitle");
        const attUrlEl = document.getElementById("attachmentUrl");
        const attTypeEl = document.getElementById("attachmentTypeSelect");
        const attBtnEl = document.getElementById("attachmentBtnLabel");

        attachmentTitle = attTitleEl ? attTitleEl.value.trim() : "";
        attachmentUrl = attUrlEl ? attUrlEl.value.trim() : "";
        attachmentType = attTypeEl ? attTypeEl.value : "pdf";
        attachmentBtnLabel = (attBtnEl ? attBtnEl.value.trim() : "") || "Buka / Unduh Bahan Ajar →";

        if (!attachmentTitle) {
            alert("Nama bahan ajar wajib diisi!");
            if (attTitleEl) attTitleEl.focus();
            return;
        }
        if (!isValidHttpUrl(attachmentUrl)) {
            showToast("Masukkan link bahan ajar dengan alamat HTTP atau HTTPS yang valid (contoh link Google Drive atau PDF).", "error");
            if (attUrlEl) attUrlEl.focus();
            return;
        }
        mediaBlobId = null;
    } else {
        mediaBlobId = null;
    }

    if (editingPageId) {
        const idx = customPages.findIndex(p => p.id === editingPageId);
        if (idx !== -1) {
            const existing = customPages[idx];
            existing.title = title;
            existing.kicker = kicker;
            existing.description = description;
            existing.materialType = selectedType;
            existing.bullets = bullets;
            existing.infoBox = infoBox;
            existing.mediaCaption = mediaCaption;
            existing.imageSource = imageSource;
            existing.imageUrl = imageUrl;
            existing.videoSource = videoSource;
            existing.videoUrl = videoUrl;
            existing.mediaBlobId = mediaBlobId;
            existing.attachmentTitle = attachmentTitle;
            existing.attachmentUrl = attachmentUrl;
            existing.attachmentType = attachmentType;
            existing.attachmentBtnLabel = attachmentBtnLabel;
            existing.pageNumber = pageNumber;
            if (editingDefaultPageId) existing.sourceDefaultId = editingDefaultPageId;
            delete existing.placement;
        }
    } else {
        const newPage = {
            id: "page_" + Date.now(),
            type: "custom",
            title: title,
            kicker: kicker,
            description: description,
            materialType: selectedType,
            bullets: bullets,
            infoBox: infoBox,
            imageSource: imageSource,
            imageUrl: imageUrl,
            videoSource: videoSource,
            videoUrl: videoUrl,
            mediaBlobId: mediaBlobId,
            mediaCaption: mediaCaption,
            attachmentTitle: attachmentTitle,
            attachmentUrl: attachmentUrl,
            attachmentType: attachmentType,
            attachmentBtnLabel: attachmentBtnLabel,
            pageNumber: pageNumber,
            sourceDefaultId: editingDefaultPageId,
            createdAt: Date.now()
        };
        customPages.push(newPage);
    }

    if (!saveCustomPagesToStorage(customPages)) {
        if (mediaBlobId && mediaBlobId !== previousMediaBlobId) {
            await deleteMediaBlob(mediaBlobId);
        }
        showToast("Materi gagal disimpan. Penyimpanan browser mungkin penuh.", "error");
        return;
    }
    if (previousMediaBlobId && previousMediaBlobId !== mediaBlobId) {
        await deleteMediaBlob(previousMediaBlobId);
    }
    showToast(editingPageId ? "Materi berhasil diperbarui!" : "Materi baru berhasil ditambahkan!", "success");

    await rebuildMasterPages();
    updateDisplay();
    editingDefaultPageId = null;
    clearMaterialForm();

    // Buka tab kelola halaman
    const tabBtnList = document.getElementById("tabBtnList");
    if (tabBtnList) tabBtnList.click();
}

// =====================================================
// TAB 2: DAFTAR SEMUA HALAMAN (KURIKULUM + GURU)
// =====================================================

function renderPageListTab() {
    const container = document.getElementById("pageListContainer");
    if (!container) return;

    container.innerHTML = "";

    masterPages.forEach((page, index) => {
        if (page.continuationOf) return;
        const pageNum = index + 1;
        const isDefault = page.type !== "custom";

        let mediaTag = "";
        if (!isDefault) {
            if (page.materialType === "image") mediaTag = `<span class="badge-tag tag-media">🖼️ Gambar</span>`;
            else if (page.materialType === "video") mediaTag = `<span class="badge-tag tag-media">🎬 Video</span>`;
            else if (page.materialType === "attachment") mediaTag = `<span class="badge-tag tag-media">📎 Bahan Ajar</span>`;
            else mediaTag = `<span class="badge-tag tag-media">📝 Teks</span>`;
        } else if (page.id === "default_1") {
            mediaTag = `<span class="badge-tag curriculum">📘 Sampul</span>`;
        } else if (page.id === "default_22") {
            mediaTag = `<span class="badge-tag tag-media">📝 Evaluasi</span>`;
        }

        const customPages = getCustomPagesFromStorage();
        const pageNumber = page.pageNumber;
        const isCurriculumReplacement = Boolean(!isDefault && page.rawCustomData.sourceDefaultId);
        const placementPeers = isDefault ? [] : customPages.filter(p => getCustomPageNumber(p) === pageNumber);
        const placementIndex = placementPeers.findIndex(p => p.id === page.id);
        const card = document.createElement("div");
        card.className = `page-list-item ${isDefault ? "" : "is-custom"}`;

        card.innerHTML = `
            <div class="item-left">
                <div class="item-num">${pageNum}</div>
                <div class="item-info">
                    <div class="item-title">${escapeHtml(page.title || "Halaman " + pageNum)}</div>
                    <div class="item-meta">
                        <span class="badge-tag ${isDefault ? "curriculum" : "teacher-material"}">
                            ${isDefault ? "Kurikulum" : (isCurriculumReplacement ? "Halaman Kurikulum (diedit)" : "Materi Guru")}
                        </span>
                        ${!isDefault ? `<span class="badge-tag page-position-tag">Nomor pilihan ${pageNumber}</span>` : ""}
                        ${mediaTag}
                    </div>
                </div>
            </div>
            <div class="item-actions">
                <button type="button" class="item-btn btn-view" title="Buka halaman ini di buku" data-action="view" data-page="${pageNum}">
                    📖 Buka
                </button>
                <button type="button" class="item-btn" title="${isDefault ? "Edit halaman kurikulum ini" : "Edit materi ini"}" data-action="edit" data-page="${pageNum}" data-id="${page.id}">
                    ✏️ Edit
                </button>
                ${!isDefault ? `
                    <button type="button" class="item-btn item-btn-order" title="Naikkan urutan materi" aria-label="Naikkan urutan materi" data-action="move-up" data-id="${page.id}" ${placementIndex <= 0 ? "disabled" : ""}>↑</button>
                    <button type="button" class="item-btn item-btn-order" title="Turunkan urutan materi" aria-label="Turunkan urutan materi" data-action="move-down" data-id="${page.id}" ${placementIndex === placementPeers.length - 1 ? "disabled" : ""}>↓</button>
                ` : ""}
                <button type="button" class="item-btn btn-delete" title="${isDefault ? "Hapus halaman kurikulum ini" : "Hapus materi ini"}" data-action="delete" data-id="${page.id}">
                    🗑️ Hapus
                </button>
            </div>
        `;

        container.appendChild(card);
    });

    container.querySelectorAll(".item-btn").forEach(btn => {
        btn.addEventListener("click", handlePageAction);
    });
}

async function handlePageAction(e) {
    const action = e.currentTarget.getAttribute("data-action");
    const pageNum = parseInt(e.currentTarget.getAttribute("data-page"), 10);
    const id = e.currentTarget.getAttribute("data-id");

    if (action === "view") {
        closePanel();
        goToPage(pageNum);
    } else if (action === "edit") {
        const page = masterPages[pageNum - 1];
        if (page && page.type === "custom") {
            editCustomPage(id);
        } else if (page) {
            editDefaultPage(page, pageNum);
        }
    } else if (action === "delete") {
        deleteCustomPage(id);
    } else if (action === "move-up" || action === "move-down") {
        moveCustomPage(id, action === "move-up" ? -1 : 1);
    }
}

async function moveCustomPage(pageId, direction) {
    const customPages = getCustomPagesFromStorage();
    const index = customPages.findIndex(page => page.id === pageId);
    if (index === -1) return;

    const pageNumber = getCustomPageNumber(customPages[index]);
    const peers = customPages
        .map((page, pageIndex) => ({ page, pageIndex }))
        .filter(item => getCustomPageNumber(item.page) === pageNumber);
    const position = peers.findIndex(item => item.page.id === pageId);
    const target = peers[position + direction];
    if (!target) return;

    [customPages[index], customPages[target.pageIndex]] = [customPages[target.pageIndex], customPages[index]];
    if (!saveCustomPagesToStorage(customPages)) {
        showToast("Urutan halaman gagal disimpan.", "error");
        return;
    }
    await rebuildMasterPages();
    updateDisplay();
}

function editDefaultPage(page, pageNumber) {
    clearMaterialForm();
    editingDefaultPageId = page.id;
    setPageNumberInput(pageNumber);

    document.getElementById("editModeBanner").style.display = "flex";
    document.getElementById("editPageTitlePreview").textContent = page.title;
    document.getElementById("pageTitle").value = page.title || "";
    document.getElementById("pageKicker").value = page.kicker || "MATERI KURIKULUM";

    const source = document.createElement("div");
    source.innerHTML = (page.sourceRender || page.render)(pageNumber);
    const bulletItems = [...source.querySelectorAll(".content-list li")].map(item => {
        const parts = [...item.querySelectorAll("span")];
        return (parts.length > 1 ? parts[parts.length - 1].textContent : item.textContent).trim();
    }).filter(Boolean);
    const infoBox = source.querySelector(".info-box");
    document.getElementById("pageInfoBox").value = infoBox ? infoBox.innerText.trim() : "";
    source.querySelectorAll(".page-kicker, .page-title, .page-number, .content-list, .info-box, a, button").forEach(element => element.remove());
    document.getElementById("pageDescription").value = source.innerText.trim() || page.title;
    document.getElementById("pageBullets").value = bulletItems.join("\n");

    const textRadio = document.querySelector("input[name='materialType'][value='text']");
    if (textRadio) {
        textRadio.checked = true;
        textRadio.dispatchEvent(new Event("change"));
    }

    const tabBtnAdd = document.getElementById("tabBtnAdd");
    if (tabBtnAdd) tabBtnAdd.click();
}

function editCustomPage(pageId) {
    const customPages = getCustomPagesFromStorage();
    const page = customPages.find(p => p.id === pageId);
    if (!page) return;

    editingPageId = page.id;
    editingDefaultPageId = page.sourceDefaultId || null;

    document.getElementById("editModeBanner").style.display = "flex";
    document.getElementById("editPageTitlePreview").textContent = page.title;
    setPageNumberInput(getCustomPageNumber(page));

    document.getElementById("pageTitle").value = page.title || "";
    document.getElementById("pageKicker").value = page.kicker || "04 / MATERI TAMBAHAN";
    document.getElementById("pageDescription").value = page.description || "";
    document.getElementById("pageBullets").value = (page.bullets || []).join("\n");
    document.getElementById("pageInfoBox").value = page.infoBox || "";

    const typeRadio = document.querySelector(`input[name='materialType'][value='${page.materialType}']`);
    if (typeRadio) {
        typeRadio.checked = true;
        typeRadio.dispatchEvent(new Event("change"));
    }

    if (page.materialType === "image") {
        const srcRadio = document.querySelector(`input[name='imageSource'][value='${page.imageSource || "upload"}']`);
        if (srcRadio) {
            srcRadio.checked = true;
            srcRadio.dispatchEvent(new Event("change"));
        }
        document.getElementById("imageUrlInput").value = page.imageUrl || "";
        document.getElementById("imageCaption").value = page.mediaCaption || "";
    } else if (page.materialType === "video") {
        const vRadio = document.querySelector(`input[name='videoSource'][value='${page.videoSource || "youtube"}']`);
        if (vRadio) {
            vRadio.checked = true;
            vRadio.dispatchEvent(new Event("change"));
        }
        document.getElementById("youtubeUrlInput").value = page.videoUrl || "";
        document.getElementById("videoCaption").value = page.mediaCaption || "";
    } else if (page.materialType === "attachment") {
        const attTitleEl = document.getElementById("attachmentTitle");
        if (attTitleEl) attTitleEl.value = page.attachmentTitle || "";
        const attUrlEl = document.getElementById("attachmentUrl");
        if (attUrlEl) attUrlEl.value = page.attachmentUrl || "";
        const attTypeEl = document.getElementById("attachmentTypeSelect");
        if (attTypeEl) attTypeEl.value = page.attachmentType || "pdf";
        const attBtnEl = document.getElementById("attachmentBtnLabel");
        if (attBtnEl) attBtnEl.value = page.attachmentBtnLabel || "Buka / Unduh Bahan Ajar →";
    }
    const tabBtnAdd = document.getElementById("tabBtnAdd");
    if (tabBtnAdd) tabBtnAdd.click();
}

async function deleteCustomPage(pageId) {
    if (getTotalPages() <= 1) {
        showToast("Buku harus memiliki minimal satu halaman.", "error");
        return;
    }

    const customPages = getCustomPagesFromStorage();
    const target = customPages.find(p => p.id === pageId);
    const defaultPage = target ? null : getDefaultPagesMeta().find(page => page.id === pageId);
    const pageTitle = target ? target.title : (defaultPage ? defaultPage.title : "halaman ini");
    const sourceDefaultId = target ? target.sourceDefaultId : defaultPage && defaultPage.id;
    if (!confirm(`Hapus "${pageTitle}" dari flipbook? Halaman yang dihapus dapat dikembalikan lewat Reset Materi Tambahan.`)) return;

    const updatedPages = customPages.filter(p => p.id !== pageId);
    if (!saveCustomPagesToStorage(updatedPages)) {
        showToast("Materi gagal dihapus dari penyimpanan.", "error");
        return;
    }
    if (sourceDefaultId) {
        const hiddenDefaultPages = getHiddenDefaultPages();
        if (!hiddenDefaultPages.includes(sourceDefaultId) && !saveHiddenDefaultPages([...hiddenDefaultPages, sourceDefaultId])) {
            saveCustomPagesToStorage(customPages);
            showToast("Halaman kurikulum gagal dihapus.", "error");
            return;
        }
    }
    if (target && target.mediaBlobId) await deleteMediaBlob(target.mediaBlobId);

    await rebuildMasterPages();
    mobilePage = Math.min(mobilePage, getTotalPages());
    spreadStart = Math.min(spreadStart, getLastSpreadStart());
    updateDisplay();
    showToast("Materi berhasil dihapus.", "info");
}

// =====================================================
// TAB 3: GANTI PIN GURU & RESET
// =====================================================

const saveNewPinBtn = document.getElementById("saveNewPinBtn");
if (saveNewPinBtn) {
    saveNewPinBtn.addEventListener("click", () => {
        const oldPin = document.getElementById("oldPinInput").value.trim();
        const newPin = document.getElementById("newPinInput").value.trim();
        const confirmPin = document.getElementById("confirmPinInput").value.trim();

        if (oldPin !== getTeacherPin()) {
            alert("PIN lama Anda tidak cocok!");
            return;
        }
        if (newPin.length < 4) {
            alert("PIN baru minimal harus 4 karakter!");
            return;
        }
        if (newPin !== confirmPin) {
            alert("Konfirmasi PIN baru tidak sama!");
            return;
        }

        setTeacherPin(newPin);
        document.getElementById("oldPinInput").value = "";
        document.getElementById("newPinInput").value = "";
        document.getElementById("confirmPinInput").value = "";

        showToast("PIN akses guru berhasil diubah!", "success");
    });
}

const resetAllMaterialsBtn = document.getElementById("resetAllMaterialsBtn");
if (resetAllMaterialsBtn) {
    resetAllMaterialsBtn.addEventListener("click", async () => {
        if (!confirm("Hapus semua materi guru, pulihkan halaman kurikulum yang diubah atau dihapus, dan kembalikan flipbook ke 22 halaman standar?")) {
            return;
        }

        localStorage.removeItem("flipbook_custom_pages");
        localStorage.removeItem("flipbook_hidden_default_pages");
        await clearAllMediaBlobs();

        await rebuildMasterPages();
        mobilePage = 1;
        spreadStart = 0;
        updateDisplay();

        showToast("Flipbook kembali ke 22 halaman kurikulum awal.", "info");
    });
}

// =====================================================
// INTEGRASI SISTEM AUDIO PERPUSTAKAAN FANTASI (audio.js)
// =====================================================

function getCurrentAudioScene() {
    const introOverlay = document.getElementById("introOverlay");
    const isIntroVisible = Boolean(
        introOverlay &&
        introOverlay.style.display !== "none" &&
        !introOverlay.classList.contains("is-hidden")
    );
    if (isIntroVisible || getActivePage() === 1) {
        return "cover";
    }
    return "reading";
}

function syncAudioScene(fadeSec = 1.35) {
    if (window.NetbookAudio) {
        window.NetbookAudio.setScene(getCurrentAudioScene(), { fadeSec });
    }
}

function playPageTurnSound() {
    if (window.NetbookAudio) {
        window.NetbookAudio.playPageTurnSound();
    }
}

function playBookOpenSound() {
    if (window.NetbookAudio) {
        window.NetbookAudio.playBookOpenSound();
    }
}

function setupAudioAutostart() {
    const audioApi = window.NetbookAudio;
    if (!audioApi) return;

    audioApi.attemptAutoplay(getCurrentAudioScene());

    function unlockOnFirstUserGesture() {
        audioApi.registerFirstInteraction(getCurrentAudioScene());
    }

    document.addEventListener("pointerdown", unlockOnFirstUserGesture, { once: true, capture: true });
    document.addEventListener("keydown", unlockOnFirstUserGesture, { once: true, capture: true });
}

// =====================================================
// PITA PEMBATAS BUKU DONGENG (FAIRY-TALE RIBBON BOOKMARK)
// =====================================================

function getBookmarkPage() {
    const val = localStorage.getItem("flipbook_bookmark_page");
    return val ? parseInt(val, 10) : null;
}

function setBookmarkPage(pageNum) {
    if (pageNum === null) {
        localStorage.removeItem("flipbook_bookmark_page");
        showToast("Pita pembatas buku dilepas.", "info");
    } else {
        localStorage.setItem("flipbook_bookmark_page", String(pageNum));
        showToast(`🔖 Pita pembatas buku dongeng dipasang di Halaman ${pageNum}!`, "success");
    }
    updateRibbonVisual();
}

function updateRibbonVisual() {
    const ribbon = document.getElementById("ribbonBookmark");
    const ribbonBadge = document.getElementById("ribbonBadge");
    const bookmarkActionLabel = document.getElementById("bookmarkActionLabel");
    const jumpBookmarkBtn = document.getElementById("jumpBookmarkBtn");
    const jumpBookmarkLabel = document.getElementById("jumpBookmarkLabel");
    if (!ribbon) return;

    const bookmarkedPage = getBookmarkPage();
    const activePage = getActivePage();

    const isCurrentPageMarked = bookmarkedPage && (
        isMobile ? (activePage === bookmarkedPage) :
        (bookmarkedPage === spreadStart || bookmarkedPage === (spreadStart + 1))
    );

    if (isCurrentPageMarked) {
        ribbon.classList.add("is-marked");
        if (ribbonBadge) ribbonBadge.textContent = `Halaman ${bookmarkedPage} Ditandai ★`;
        if (bookmarkActionLabel) bookmarkActionLabel.textContent = `Halaman ${activePage} Ditandai 🔖`;
        if (jumpBookmarkBtn) jumpBookmarkBtn.style.display = "none";
    } else if (bookmarkedPage) {
        ribbon.classList.remove("is-marked");
        if (ribbonBadge) ribbonBadge.textContent = `Buka Hal. ${bookmarkedPage}`;
        if (bookmarkActionLabel) bookmarkActionLabel.textContent = `Pindah Pembatas ke Hal. ${activePage}`;
        if (jumpBookmarkBtn) {
            jumpBookmarkBtn.style.display = "inline-flex";
            if (jumpBookmarkLabel) jumpBookmarkLabel.textContent = `Buka Pembatas (Hal. ${bookmarkedPage})`;
        }
    } else {
        ribbon.classList.remove("is-marked");
        if (ribbonBadge) ribbonBadge.textContent = "Pasang Pembatas";
        if (bookmarkActionLabel) bookmarkActionLabel.textContent = "Tandai Halaman Ini";
        if (jumpBookmarkBtn) jumpBookmarkBtn.style.display = "none";
    }
}

function setupBookmarkUI() {
    const ribbon = document.getElementById("ribbonBookmark");
    const bookmarkActionBtn = document.getElementById("bookmarkActionBtn");
    const jumpBookmarkBtn = document.getElementById("jumpBookmarkBtn");

    if (ribbon) {
        ribbon.addEventListener("click", () => {
            const currentBm = getBookmarkPage();
            const activePage = getActivePage();
            const isCurrentMarked = currentBm && (
                isMobile ? (activePage === currentBm) :
                (currentBm === spreadStart || currentBm === (spreadStart + 1))
            );

            if (isCurrentMarked) {
                setBookmarkPage(null);
            } else if (currentBm) {
                goToPage(currentBm);
            } else {
                setBookmarkPage(activePage);
            }
        });
    }

    if (bookmarkActionBtn) {
        bookmarkActionBtn.addEventListener("click", () => {
            const currentBm = getBookmarkPage();
            const activePage = getActivePage();
            if (currentBm === activePage) {
                setBookmarkPage(null);
            } else {
                setBookmarkPage(activePage);
            }
        });
    }

    if (jumpBookmarkBtn) {
        jumpBookmarkBtn.addEventListener("click", () => {
            const currentBm = getBookmarkPage();
            if (currentBm) goToPage(currentBm);
        });
    }
}

// =====================================================
// EFEK KETEBALAN BUKU FISIK 3D (PAPER STACK EDGES)
// =====================================================

function updatePaperThicknessStack() {
    const leftEdge = document.getElementById("bookEdgeLeft");
    const rightEdge = document.getElementById("bookEdgeRight");
    if (!leftEdge || !rightEdge) return;

    const total = getTotalPages();
    const active = getActivePage();

    const leftRatio = Math.max(0.12, Math.min(1, active / total));
    const rightRatio = Math.max(0.12, Math.min(1, (total - active) / total));

    leftEdge.style.width = `${Math.round(leftRatio * 14 + 3)}px`;
    rightEdge.style.width = `${Math.round(rightRatio * 14 + 3)}px`;
}

// =====================================================
// CORNER CURLS (SUDUT KERTAS MEMBALIK INTERAKTIF)
// =====================================================

function setupCornerCurls() {
    const cornerLeft = document.getElementById("cornerCurlLeft");
    const cornerRight = document.getElementById("cornerCurlRight");

    if (cornerLeft) {
        cornerLeft.addEventListener("click", (e) => {
            e.stopPropagation();
            if (!window.__bookDragTriggered) turnPage("prev");
        });
    }
    if (cornerRight) {
        cornerRight.addEventListener("click", (e) => {
            e.stopPropagation();
            if (!window.__bookDragTriggered) turnPage("next");
        });
    }
}

// =====================================================
// DRAG / SWIPE INTERAKTIF UNTUK MEMBALIK HALAMAN
// =====================================================

function setupBookDragNavigation() {
    const bookEl = document.getElementById("book");
    if (!bookEl) return;

    let pointerActive = false;
    let startX = 0;
    let startY = 0;
    let dragSide = null; // "next" | "prev" | "swipe"
    window.__bookDragTriggered = false;

    bookEl.addEventListener("pointerdown", (e) => {
        if (isAnimating || isStabiloModeActive) return;

        // Jangan mengganggu link, tombol, input, video, atau iframe
        if (e.target.closest("a, button, input, textarea, select, video, iframe, .ribbon-bookmark")) {
            return;
        }

        const rect = bookEl.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const isCornerHotspot = Boolean(e.target.closest(".corner-curl-hotspot"));
        const onTextElement = Boolean(e.target.closest("p, h1, h2, h3, h4, li, td, th, span, b, strong, mark"));

        // Pada mouse/desktop: aktifkan drag dari margin luar / sudut lipatan,
        // atau jika bukan seleksi teks. Pada sentuhan (touch): aktifkan swipe di mana saja.
        const edgeMargin = 54;
        if (e.pointerType === "touch") {
            dragSide = "swipe";
        } else if (isCornerHotspot || relX >= rect.width - edgeMargin) {
            dragSide = "next";
        } else if (relX <= edgeMargin) {
            dragSide = "prev";
        } else if (!onTextElement) {
            dragSide = relX > rect.width / 2 ? "next" : "prev";
        } else {
            return;
        }

        pointerActive = true;
        startX = e.clientX;
        startY = e.clientY;
        window.__bookDragTriggered = false;
    });

    document.addEventListener("pointerup", (e) => {
        if (!pointerActive) return;
        pointerActive = false;

        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.15) {
            return;
        }

        window.__bookDragTriggered = true;
        setTimeout(() => { window.__bookDragTriggered = false; }, 120);

        if (dx < -42) {
            turnPage("next");
        } else if (dx > 42) {
            turnPage("prev");
        }
    });

    document.addEventListener("pointercancel", () => {
        pointerActive = false;
    });
}

// =====================================================
// PARTIKEL DEBU PERPUSTAKAAN KUNO (CANVAS RINGAN)
// =====================================================

function setupDustParticles() {
    const canvas = document.getElementById("dustParticlesCanvas");
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    const particles = [];
    const COUNT = 42;

    function resize() {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    }

    resize();
    window.addEventListener("resize", resize);

    for (let i = 0; i < COUNT; i++) {
        particles.push({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 0.7 + Math.random() * 1.6,
            vx: (Math.random() - 0.5) * 0.22,
            vy: -0.1 - Math.random() * 0.24,
            alpha: 0.15 + Math.random() * 0.45,
            phase: Math.random() * Math.PI * 2
        });
    }

    function renderLoop() {
        if (!document.hidden) {
            ctx.clearRect(0, 0, width, height);
            for (const p of particles) {
                p.x += p.vx + Math.sin(p.phase) * 0.08;
                p.y += p.vy;
                p.phase += 0.015;

                if (p.y < -10) {
                    p.y = height + 10;
                    p.x = Math.random() * width;
                }
                if (p.x < -10) p.x = width + 10;
                if (p.x > width + 10) p.x = -10;

                const twinkle = p.alpha * (0.7 + 0.3 * Math.sin(p.phase * 1.4));
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(232, 216, 185, ${twinkle.toFixed(3)})`;
                ctx.fill();
            }
        }
        requestAnimationFrame(renderLoop);
    }

    requestAnimationFrame(renderLoop);
}

// =====================================================
// INTRO PEMBUKAAN BUKU KUNO (GRIMOIRE)
// =====================================================

function setupIntroExperience() {
    const introOverlay = document.getElementById("introOverlay");
    const mainApp = document.getElementById("mainApp");
    const introBook = document.getElementById("introBook");
    const introStage = document.getElementById("introStage");
    const introLightBloom = document.getElementById("introLightBloom");
    const openBookIntroBtn = document.getElementById("openBookIntroBtn");
    const skipIntroBtn = document.getElementById("skipIntroBtn");
    const replayIntroBtn = document.getElementById("replayIntroBtn");

    if (!introOverlay || !mainApp) return;

    let isIntroTransitioning = false;

    function finishIntro() {
        sessionStorage.setItem("netbook_intro_seen", "true");
        introOverlay.classList.add("is-hidden");
        mainApp.classList.remove("waiting-intro");
        if (typeof syncAudioScene === "function") {
            syncAudioScene(1.2);
        }
        setTimeout(() => {
            if (introOverlay.classList.contains("is-hidden")) {
                introOverlay.style.display = "none";
            }
            isIntroTransitioning = false;
        }, 700);
    }

    function openIntroBookSequence() {
        if (isIntroTransitioning) return;
        isIntroTransitioning = true;

        if (window.NetbookAudio) {
            window.NetbookAudio.registerFirstInteraction("cover");
        }
        if (typeof playBookOpenSound === "function") {
            playBookOpenSound();
        }
        if (introBook) introBook.classList.add("is-opening");
        if (introLightBloom) introLightBloom.classList.add("active");
        if (introStage) introStage.classList.add("opening-zoom");

        // Pastikan tampilan mulai dari halaman pertama saat dibuka
        mobilePage = 1;
        spreadStart = 0;
        updateDisplay();

        setTimeout(() => {
            finishIntro();
        }, 1150);
    }

    function showIntroAgain() {
        isIntroTransitioning = false;
        if (introBook) introBook.classList.remove("is-opening");
        if (introLightBloom) introLightBloom.classList.remove("active");
        if (introStage) introStage.classList.remove("opening-zoom");
        introOverlay.style.display = "flex";
        requestAnimationFrame(() => {
            introOverlay.classList.remove("is-hidden");
            if (typeof syncAudioScene === "function") {
                syncAudioScene(1.3);
            }
        });
        mainApp.classList.add("waiting-intro");
    }

    if (openBookIntroBtn) {
        openBookIntroBtn.addEventListener("click", openIntroBookSequence);
    }
    if (introBook) {
        introBook.addEventListener("click", openIntroBookSequence);
    }
    if (skipIntroBtn) {
        skipIntroBtn.addEventListener("click", () => {
            if (isIntroTransitioning) return;
            finishIntro();
        });
    }
    if (replayIntroBtn) {
        replayIntroBtn.addEventListener("click", showIntroAgain);
    }

    // Tampilkan intro hanya pada pembukaan sesi awal
    const introAlreadySeen = sessionStorage.getItem("netbook_intro_seen") === "true";
    if (introAlreadySeen) {
        introOverlay.style.display = "none";
        introOverlay.classList.add("is-hidden");
        mainApp.classList.remove("waiting-intro");
    } else {
        introOverlay.style.display = "flex";
        introOverlay.classList.remove("is-hidden");
        mainApp.classList.add("waiting-intro");
    }
}

// =====================================================
// FITUR PENANDA STABILO / HIGHLIGHTER
// =====================================================

let activeStabiloColor = "yellow";
let isStabiloModeActive = false;
let currentSelectedPage = null;
let currentSelectedRange = null;
let currentSelectedHighlightId = null;

function getAllHighlights() {
    try {
        const data = localStorage.getItem("flipbook_highlights");
        return data ? JSON.parse(data) : [];
    } catch (e) {
        return [];
    }
}

function getPageHighlights(pageNum) {
    const all = getAllHighlights();
    return all.filter(h => h.page === pageNum);
}

function getContentContainerForRange(range) {
    const node = range.commonAncestorContainer;
    if (leftContent && leftContent.contains(node)) return leftContent;
    if (rightContent && rightContent.contains(node)) return rightContent;
    return null;
}

function getRangeTextOffsets(container, range) {
    if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) return null;

    const startRange = document.createRange();
    startRange.selectNodeContents(container);
    startRange.setEnd(range.startContainer, range.startOffset);

    const endRange = document.createRange();
    endRange.selectNodeContents(container);
    endRange.setEnd(range.endContainer, range.endOffset);

    return {
        startOffset: startRange.toString().length,
        endOffset: endRange.toString().length
    };
}

function saveHighlight(pageNum, text, color, range) {
    if (!text || text.trim().length < 2) return null;
    const list = getAllHighlights();
    const id = "hl_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6);
    const highlight = {
        id: id,
        page: pageNum,
        text: text.trim(),
        color: color || "yellow"
    };
    const container = range && getContentContainerForRange(range);
    const offsets = container && getRangeTextOffsets(container, range);
    if (offsets) Object.assign(highlight, offsets);
    list.push(highlight);
    localStorage.setItem("flipbook_highlights", JSON.stringify(list));
    return id;
}

function removeHighlight(id) {
    const list = getAllHighlights();
    const updated = list.filter(h => h.id !== id);
    localStorage.setItem("flipbook_highlights", JSON.stringify(updated));
    document.querySelectorAll("mark.book-highlight").forEach(mark => {
        if (mark.dataset.hlId === id) {
            unwrapHighlightMark(mark);
        }
    });
    showToast("Stabilo dihapus.", "info");
}

function unwrapHighlightMark(mark) {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
        parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
}

function getHighlightMarkForRange(range) {
    const getMark = (node) => {
        const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        return element ? element.closest("mark.book-highlight") : null;
    };

    const startMark = getMark(range.startContainer);
    const endMark = getMark(range.endContainer);
    return startMark && endMark && startMark.dataset.hlId === endMark.dataset.hlId ? startMark : null;
}

function handleHighlightClick(event, id) {
    event.stopPropagation();
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) return;
    if (confirm("Hapus tanda stabilo ini?")) {
        removeHighlight(id);
    }
}

function applyHighlightToRange(range, color, id) {
    if (!range || range.collapsed) return;

    const root = range.commonAncestorContainer;
    const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_TEXT,
        null,
        false
    );
    const textNodes = root.nodeType === Node.TEXT_NODE ? [root] : [];
    while (walker.nextNode()) {
        textNodes.push(walker.currentNode);
    }

    textNodes.forEach(node => {
        if (!range.intersectsNode(node) || (node.parentElement && node.parentElement.closest("mark.book-highlight"))) {
            return;
        }

        const start = range.startContainer === node ? range.startOffset : 0;
        const end = range.endContainer === node ? range.endOffset : node.nodeValue.length;
        if (end <= start) return;

        const text = node.nodeValue;
        const parent = node.parentNode;
        if (!parent) return;

        const mark = document.createElement("mark");
        mark.className = `book-highlight hl-${color}`;
        mark.dataset.hlId = id;
        mark.title = "Klik untuk menghapus stabilo ini";
        mark.textContent = text.substring(start, end);
        mark.addEventListener("click", (e) => {
            handleHighlightClick(e, id);
        });

        if (start > 0) parent.insertBefore(document.createTextNode(text.substring(0, start)), node);
        parent.insertBefore(mark, node);
        if (end < text.length) parent.insertBefore(document.createTextNode(text.substring(end)), node);
        parent.removeChild(node);
    });
}

function highlightTextInNode(rootNode, searchText, color, id) {
    if (!searchText || !rootNode) return;
    const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, null, false);
    const nodesToReplace = [];

    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement && (
            node.parentElement.closest("button") ||
            node.parentElement.closest(".btn-primary") ||
            node.parentElement.closest(".page-number") ||
            node.parentElement.closest("mark.book-highlight")
        )) {
            continue;
        }

        const idx = node.nodeValue.indexOf(searchText);
        if (idx !== -1) {
            nodesToReplace.push({ node, idx, length: searchText.length });
        }
    }

    nodesToReplace.forEach(({ node, idx, length }) => {
        const text = node.nodeValue;
        const before = text.substring(0, idx);
        const match = text.substring(idx, idx + length);
        const after = text.substring(idx + length);

        const mark = document.createElement("mark");
        mark.className = `book-highlight hl-${color}`;
        mark.dataset.hlId = id;
        mark.textContent = match;
        mark.title = "Klik untuk menghapus stabilo ini";

        mark.addEventListener("click", (e) => {
            handleHighlightClick(e, id);
        });

        const parent = node.parentNode;
        if (!parent) return;

        if (before) parent.insertBefore(document.createTextNode(before), node);
        parent.insertBefore(mark, node);
        if (after) parent.insertBefore(document.createTextNode(after), node);
        parent.removeChild(node);
    });
}

function unwrapHighlightsInContainer(container) {
    if (!container) return;
    const marks = container.querySelectorAll("mark.book-highlight");
    if (!marks.length) return;
    marks.forEach(mark => {
        unwrapHighlightMark(mark);
    });
    container.normalize();
}

function getRangeForTextOffsets(container, startOffset, endOffset) {
    if (!Number.isInteger(startOffset) || !Number.isInteger(endOffset) || startOffset < 0 || endOffset <= startOffset) {
        return null;
    }

    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);
    const nodes = [];
    let totalLength = 0;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        nodes.push({ node, start: totalLength, end: totalLength + node.nodeValue.length });
        totalLength += node.nodeValue.length;
    }
    if (endOffset > totalLength) return null;

    const findBoundary = (offset, isStart) => {
        for (let index = 0; index < nodes.length; index += 1) {
            const entry = nodes[index];
            const isLast = index === nodes.length - 1;
            if (offset >= entry.start && (offset < entry.end || (isLast && offset === entry.end))) {
                return { node: entry.node, offset: offset - entry.start };
            }
            if (!isStart && offset === entry.end) {
                return { node: entry.node, offset: entry.node.nodeValue.length };
            }
        }
        return null;
    };

    const start = findBoundary(startOffset, true);
    const end = findBoundary(endOffset, false);
    if (!start || !end) return null;

    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset);
    return range;
}

function findRangeForHighlightText(container, searchText) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);
    let fullText = "";
    while (walker.nextNode()) {
        fullText += walker.currentNode.nodeValue;
    }

    const startOffset = fullText.indexOf(searchText);
    if (startOffset === -1) return null;
    return getRangeForTextOffsets(container, startOffset, startOffset + searchText.length);
}

function applyHighlightsToContainer(container, pageNum) {
    if (!container || !pageNum) return;
    unwrapHighlightsInContainer(container);
    const pageHighlights = getPageHighlights(pageNum);
    if (!pageHighlights || pageHighlights.length === 0) return;

    pageHighlights.forEach(hl => {
        const range = getRangeForTextOffsets(container, hl.startOffset, hl.endOffset)
            || findRangeForHighlightText(container, hl.text);
        if (range) {
            applyHighlightToRange(range, hl.color, hl.id);
        } else {
            highlightTextInNode(container, hl.text, hl.color, hl.id);
        }
    });
}

function restoreHighlightsForVisiblePages() {
    if (isMobile) {
        unwrapHighlightsInContainer(leftContent);
        applyHighlightsToContainer(rightContent, mobilePage);
    } else {
        if (spreadStart > 0) {
            applyHighlightsToContainer(leftContent, spreadStart);
        } else {
            unwrapHighlightsInContainer(leftContent);
        }
        applyHighlightsToContainer(rightContent, spreadStart + 1);
    }
}

function setupStabiloUI() {
    const stabiloToggleBtn = document.getElementById("stabiloToggleBtn");
    const stabiloPalette = document.getElementById("stabiloPalette");
    const stabiloPopover = document.getElementById("stabiloPopover");
    const popoverDeleteBtn = document.getElementById("popoverDeleteBtn");
    const clearBtn = document.getElementById("clearPageHighlightsBtn");
    const bookEl = document.getElementById("book");

    if (stabiloToggleBtn) {
        stabiloToggleBtn.addEventListener("click", () => {
            isStabiloModeActive = !isStabiloModeActive;
            stabiloToggleBtn.classList.toggle("active", isStabiloModeActive);
            if (bookEl) bookEl.classList.toggle("stabilo-mode-active", isStabiloModeActive);
            if (isStabiloModeActive) {
                showToast(`Mode Stabilo Aktif (${activeStabiloColor.toUpperCase()}). Seleksi teks untuk menandai!`, "info");
            } else {
                if (stabiloPopover) stabiloPopover.style.display = "none";
            }
        });
    }

    if (stabiloPalette) {
        stabiloPalette.querySelectorAll(".palette-swatch").forEach(swatch => {
            swatch.addEventListener("click", () => {
                stabiloPalette.querySelectorAll(".palette-swatch").forEach(s => s.classList.remove("active"));
                swatch.classList.add("active");
                activeStabiloColor = swatch.getAttribute("data-color");

                if (!isStabiloModeActive && stabiloToggleBtn) {
                    isStabiloModeActive = true;
                    stabiloToggleBtn.classList.add("active");
                    if (bookEl) bookEl.classList.toggle("stabilo-mode-active", true);
                }
                showToast(`Warna stabilo dipilih: ${activeStabiloColor.toUpperCase()}`, "info");
            });
        });
    }

    if (clearBtn) {
        clearBtn.addEventListener("click", () => {
            const id = currentSelectedHighlightId;
            if (!id) {
                showToast("Pilih stabilo yang ingin dihapus terlebih dahulu.", "info");
                return;
            }

            currentSelectedRange = null;
            currentSelectedPage = null;
            currentSelectedHighlightId = null;
            if (stabiloPopover) stabiloPopover.style.display = "none";
            const selection = window.getSelection();
            if (selection) selection.removeAllRanges();
            removeHighlight(id);
        });
    }

    // Seleksi teks pada halaman buku
    document.addEventListener("mouseup", (e) => {
        if (stabiloPopover && stabiloPopover.contains(e.target)) return;
        if (clearBtn && clearBtn.contains(e.target)) return;
        if (e.target.closest(".corner-curl-hotspot, .ribbon-bookmark")) return;

        requestAnimationFrame(() => {
            const sel = window.getSelection();
            if (!sel || sel.isCollapsed || !sel.rangeCount) {
                currentSelectedRange = null;
                currentSelectedPage = null;
                currentSelectedHighlightId = null;
                if (popoverDeleteBtn) popoverDeleteBtn.style.display = "none";
                if (stabiloPopover) {
                    stabiloPopover.querySelectorAll(".hl-pop-btn[data-color]").forEach(btn => {
                        btn.style.display = "";
                    });
                }
                if (stabiloPopover && !stabiloPopover.contains(e.target)) {
                    stabiloPopover.style.display = "none";
                }
                return;
            }

            const range = sel.getRangeAt(0);
            const text = sel.toString().trim();

            if (!bookEl || !bookEl.contains(range.commonAncestorContainer)) {
                currentSelectedRange = null;
                currentSelectedPage = null;
                currentSelectedHighlightId = null;
                if (stabiloPopover) stabiloPopover.style.display = "none";
                if (popoverDeleteBtn) popoverDeleteBtn.style.display = "none";
                return;
            }

            if (text.length < 2) {
                currentSelectedRange = null;
                currentSelectedPage = null;
                currentSelectedHighlightId = null;
                if (stabiloPopover) stabiloPopover.style.display = "none";
                if (popoverDeleteBtn) popoverDeleteBtn.style.display = "none";
                return;
            }
            currentSelectedRange = range.cloneRange();
            const selectedHighlight = getHighlightMarkForRange(range);
            currentSelectedHighlightId = selectedHighlight ? selectedHighlight.dataset.hlId : null;
            if (popoverDeleteBtn) {
                popoverDeleteBtn.style.display = currentSelectedHighlightId ? "grid" : "none";
            }
            if (stabiloPopover) {
                stabiloPopover.querySelectorAll(".hl-pop-btn[data-color]").forEach(btn => {
                    btn.style.display = currentSelectedHighlightId ? "none" : "";
                });
            }

            let targetPage = getActivePage();
            const leftPageEl = document.querySelector(".left-page");
            if (!isMobile && leftPageEl && leftPageEl.contains(range.commonAncestorContainer)) {
                targetPage = spreadStart;
            } else if (!isMobile) {
                targetPage = spreadStart + 1;
            }

            currentSelectedPage = targetPage;

            if (isStabiloModeActive) {
                if (selectedHighlight) {
                    showToast("Stabilo ini sudah ada. Gunakan Hapus Stabilo untuk menghapusnya.", "info");
                    return;
                }

                const id = saveHighlight(targetPage, text, activeStabiloColor, currentSelectedRange);
                if (id) {
                    applyHighlightToRange(currentSelectedRange, activeStabiloColor, id);
                    currentSelectedHighlightId = id;
                }
                currentSelectedRange = null;
                sel.removeAllRanges();
                if (stabiloPopover) stabiloPopover.style.display = "none";
                showToast(`Teks berhasil distabilo (${activeStabiloColor})! 🖍️`, "success");
                return;
            }

            const rect = range.getBoundingClientRect();
            if (stabiloPopover && rect.width > 0) {
                const centerX = Math.max(110, Math.min(window.innerWidth - 110, rect.left + rect.width / 2));
                const topY = Math.max(48, rect.top - 8);
                stabiloPopover.style.left = `${centerX}px`;
                stabiloPopover.style.top = `${topY}px`;
                stabiloPopover.style.display = "flex";
            }
        });
    });

    if (stabiloPopover) {
        stabiloPopover.querySelectorAll(".hl-pop-btn[data-color]").forEach(btn => {
            btn.addEventListener("click", () => {
                const color = btn.getAttribute("data-color");
                const text = currentSelectedRange ? currentSelectedRange.toString().trim() : "";
                if (text && currentSelectedPage) {
                    const id = saveHighlight(currentSelectedPage, text, color, currentSelectedRange);
                    if (id) applyHighlightToRange(currentSelectedRange, color, id);
                    currentSelectedRange = null;
                    currentSelectedHighlightId = null;
                    const sel = window.getSelection();
                    if (sel) sel.removeAllRanges();
                    showToast(`Teks distabilo (${color})! 🖍️`, "success");
                }
                stabiloPopover.style.display = "none";
            });
        });

        if (popoverDeleteBtn) {
            popoverDeleteBtn.addEventListener("click", () => {
                const id = currentSelectedHighlightId;
                currentSelectedRange = null;
                currentSelectedPage = null;
                currentSelectedHighlightId = null;
                stabiloPopover.style.display = "none";
                const sel = window.getSelection();
                if (sel) sel.removeAllRanges();
                if (id) removeHighlight(id);
            });
        }

        const popoverRemoveBtn = document.getElementById("popoverRemoveBtn");
        if (popoverRemoveBtn) {
            popoverRemoveBtn.addEventListener("click", () => {
                stabiloPopover.style.display = "none";
                const sel = window.getSelection();
                if (sel) sel.removeAllRanges();
                currentSelectedRange = null;
                currentSelectedPage = null;
                currentSelectedHighlightId = null;
            });
        }
    }
}

// =====================================================
// INISIALISASI FLIPBOOK
// =====================================================

async function initializeFlipbook() {
    isMobile = mobileQuery.matches;
    mobilePage = 1;
    spreadStart = 0;

    setupDustParticles();
    setupIntroExperience();
    setupAudioAutostart();
    setupBookmarkUI();
    setupStabiloUI();
    setupCornerCurls();
    setupBookDragNavigation();

    updateTeacherHeaderButton();
    await rebuildMasterPages();
    updateDisplay();

    console.log("NETBOOK Dark Vintage Fantasy Flipbook berhasil diinisialisasi.");
    console.log("Total Halaman:", getTotalPages());
}

initializeFlipbook();
