import * as THREE from 'three';

// ===================== PROSEDÜREL DOKULAR =====================
function wrapCanvas(canvas: HTMLCanvasElement, repeatX: number, repeatY: number): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

export function createAsphaltMaps(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
    const mapCanvas = document.createElement('canvas');
    mapCanvas.width = 256; mapCanvas.height = 512;
    const ctx = mapCanvas.getContext('2d')!;
    ctx.fillStyle = '#333942';
    ctx.fillRect(0, 0, 256, 512);

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = 256; roughCanvas.height = 512;
    const rctx = roughCanvas.getContext('2d')!;
    rctx.fillStyle = '#d0d0d0';
    rctx.fillRect(0, 0, 256, 512);

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 256; bumpCanvas.height = 512;
    const bctx = bumpCanvas.getContext('2d')!;
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 256, 512);

    for (let i = 0; i < 4500; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 512;
        const v = 42 + Math.floor(Math.random() * 28);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
        ctx.fillRect(x, y, 2, 2);
        const rough = 150 + Math.floor(Math.random() * 90);
        rctx.fillStyle = `rgb(${rough},${rough},${rough})`;
        rctx.fillRect(x, y, 2, 2);
        const bump = 90 + Math.floor(Math.random() * 80);
        bctx.fillStyle = `rgb(${bump},${bump},${bump})`;
        bctx.fillRect(x, y, 2, 2);
    }

    // Islak parlama için şeritler biraz daha pürüzsüz kalsın
    rctx.fillStyle = 'rgba(90, 90, 90, 0.35)';
    rctx.fillRect(28, 0, 46, 512);
    rctx.fillRect(182, 0, 46, 512);

    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.fillRect(10, 0, 5, 512);
    ctx.fillRect(241, 0, 5, 512);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.78)';
    for (let y = 0; y < 512; y += 64) {
        ctx.fillRect(126, y, 4, 34);
    }

    return {
        map: wrapCanvas(mapCanvas, 1, 130),
        roughnessMap: (() => { const tex = wrapCanvas(roughCanvas, 1, 130); tex.encoding = THREE.LinearEncoding; return tex; })(),
        bumpMap: (() => { const tex = wrapCanvas(bumpCanvas, 1, 130); tex.encoding = THREE.LinearEncoding; return tex; })()
    };
}

export function createAsphaltTexture(): THREE.CanvasTexture {
    return createAsphaltMaps().map;
}

export function createPaveTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#5c5348';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
        for (let x = 0; x < 256; x += 18) {
            const ox = (y / 16) % 2 === 0 ? 0 : 8;
            const shade = 70 + Math.floor(Math.random() * 36);
            ctx.fillStyle = `rgb(${shade + 18},${shade + 8},${shade})`;
            ctx.fillRect(x + ox + 1, y + 1, 15, 13);
        }
    }
    ctx.fillStyle = 'rgba(74, 102, 52, 0.55)';
    ctx.fillRect(0, 0, 10, 256);
    ctx.fillRect(246, 0, 10, 256);
    const tex = wrapCanvas(c, 2, 90);
    return tex;
}

export function createGravelTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#d8c39a';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2800; i++) {
        const v = 170 + Math.floor(Math.random() * 50);
        ctx.fillStyle = `rgb(${v},${v - 18},${v - 48})`;
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    ctx.strokeStyle = 'rgba(120, 96, 62, 0.28)';
    for (let i = 0; i < 18; i++) {
        ctx.beginPath();
        ctx.moveTo(40 + Math.random() * 30, 0);
        ctx.lineTo(50 + Math.random() * 40, 256);
        ctx.stroke();
    }
    return wrapCanvas(c, 2, 80);
}

export function createGrassTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d')!;

    // Zengin çayır taban gradyanı
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#3e6e2e');
    grad.addColorStop(0.5, '#4b7e34');
    grad.addColorStop(1, '#39652a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Doğal çayır renk yamaları (güneşli / gölgeli ot alanları)
    for (let i = 0; i < 90; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const r = 18 + Math.random() * 48;
        const isLight = Math.random() > 0.45;
        ctx.fillStyle = isLight ? 'rgba(118, 168, 68, 0.14)' : 'rgba(34, 68, 28, 0.16)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    // İnce çimen bıçakları ve ot tutamları
    for (let i = 0; i < 6500; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const len = 3 + Math.random() * 6;
        const g = 92 + Math.floor(Math.random() * 62);
        ctx.strokeStyle = `rgba(${Math.floor(g * 0.58)}, ${g}, ${Math.floor(g * 0.36)}, 0.55)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (Math.random() - 0.5) * 3, y - len);
        ctx.stroke();
    }

    // Kuru saman / toprak mikro dokusu
    for (let i = 0; i < 600; i++) {
        ctx.fillStyle = 'rgba(138, 126, 72, 0.25)';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }

    // Mikro kır çiçeği benekleri (papatya, sarı yonca, gelincik)
    const microColors = ['#fef9c3', '#fde047', '#ffffff', '#f87171', '#c084fc'];
    for (let i = 0; i < 240; i++) {
        ctx.fillStyle = microColors[Math.floor(Math.random() * microColors.length)];
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.arc(Math.random() * 512, Math.random() * 512, 1.1 + Math.random() * 1.1, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(34, 125);
    tex.anisotropy = 8;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

export function createJerseyTexture(primaryHex: number, secondaryHex: number, numberStr: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d')!;
    const pCol = '#' + primaryHex.toString(16).padStart(6, '0');
    const sCol = '#' + secondaryHex.toString(16).padStart(6, '0');

    ctx.fillStyle = pCol;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = sCol;
    ctx.fillRect(0, 92, 256, 26);
    ctx.fillStyle = 'rgba(15,23,42,0.28)';
    ctx.fillRect(0, 118, 256, 10);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(96, 140, 64, 52);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numberStr, 128, 167);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

export function createBannerTexture(text: string, bgColor: string, textColor: string, isCheckered: boolean): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const ctx = c.getContext('2d')!;
    if (isCheckered) {
        const sz = 32;
        for (let y = 0; y < 128; y += sz) {
            for (let x = 0; x < 512; x += sz) {
                ctx.fillStyle = ((x / sz + y / sz) % 2 === 0) ? '#ffffff' : '#0f172a';
                ctx.fillRect(x, y, sz, sz);
            }
        }
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillRect(116, 24, 280, 80);
    } else {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, 512, 128);
    }
    ctx.fillStyle = textColor;
    ctx.font = '900 46px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}
