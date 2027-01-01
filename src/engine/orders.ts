import { gameState } from '../state/gameState';
import type { Cyclist } from '../scene/cyclist';
import { updateCommandButtonsUI } from '../ui/hud';
import { playRadio, radioKindForMessage } from '../audio/soundEngine';
import { pushRadioLog } from '../ui/broadcast';

// ===================== TELSİZ & TAKTİK MOTORU =====================
export function showRadioToast(msg: string): void {
    const el = document.getElementById('radio-toast');
    if (!el) return;
    el.textContent = '📻 ' + msg;
    el.classList.remove('hidden');
    playRadio(radioKindForMessage(msg));
    if (!msg.includes('Kamera') && !msg.includes('odaklandı')) pushRadioLog(msg.replace(/^📻\s*/, ''));
    if (gameState.radioTimeout !== null) clearTimeout(gameState.radioTimeout);
    gameState.radioTimeout = setTimeout(() => el.classList.add('hidden'), 3600);
}

export function getPlayerRiders(): Cyclist[] {
    return gameState.cyclists.filter(c => c.team.isPlayer);
}

export function getPelotonProgress(): number {
    const sorted = gameState.cyclists.slice().sort((a, b) => b.progress - a.progress);
    return sorted[Math.floor(sorted.length * 0.45)].progress;
}

export function setupSprintTrain(sprinterHint?: Cyclist, pool?: Cyclist[]): boolean {
    const team = pool || getPlayerRiders();
    const sprinter = sprinterHint || team.find(x => x.role === 'Sprinter') || team[0];
    if (!sprinter || team.length < 2) return false;
    const others = team.filter(x => x !== sprinter).sort((a, b) => b.stats.flat - a.stats.flat);
    others.forEach((c, idx) => {
        c.order = 'train';
        c.trainSlot = idx;
    });
    sprinter.order = 'train';
    sprinter.trainSlot = others.length;
    return true;
}

export function issueOrder(order: string): void {
    if (!gameState.selectedCyclist || !gameState.selectedCyclist.team.isPlayer) {
        showRadioToast('Komut vermek için Anadolu Pro takımından bir bisikletçi seç!');
        return;
    }
    const r = gameState.selectedCyclist;

    if (order === 'train') {
        gameState.playerTrainActive = !gameState.playerTrainActive;
        if (gameState.playerTrainActive) gameState.trainUsed = true;
        if (gameState.playerTrainActive) {
            gameState.playerEchelonActive = false;
            const team = getPlayerRiders();
            const sprinter = team.find(x => x.role === 'Sprinter') || r;
            setupSprintTrain(sprinter);
            team.forEach(c => { c.manualOverride = true; });
            showRadioToast(`🚂 Sprint Treni kuruldu! ${sprinter.name} en arkada korunuyor.`);
        } else {
            getPlayerRiders().forEach(c => {
                if (c.order === 'train') c.order = 'conserve';
                c.manualOverride = true;
            });
            showRadioToast('Sprint Treni dağıtıldı.');
        }
        updateCommandButtonsUI();
        return;
    }

    if (order === 'echelon') {
        gameState.playerEchelonActive = !gameState.playerEchelonActive;
        if (gameState.playerEchelonActive) gameState.echelonUsed = true;
        if (gameState.playerEchelonActive) {
            gameState.playerTrainActive = false;
            getPlayerRiders().forEach((c, idx) => {
                if (c.order !== 'bidon') {
                    c.order = 'echelon';
                    c.trainSlot = idx;
                    c.manualOverride = true;
                }
            });
            showRadioToast('🌬️ Yan rüzgar EŞELONU kuruldu! Rakipler zorlanıyor!');
        } else {
            getPlayerRiders().forEach(c => {
            if (c.order === 'echelon') c.order = 'conserve';
            c.manualOverride = true;
        });
            showRadioToast('Eşelon düzeni sonlandırıldı.');
        }
        updateCommandButtonsUI();
        return;
    }

    if (order === 'bidon') {
        if (gameState.carBottles <= 0) {
            showRadioToast('Takım arabasında matara kalmadı!');
            return;
        }
        // Lider seçiliyse en dinç domestiği gönder
        let carrier = r;
        if (r.role === 'Lider' || r.role === 'Sprinter' || r.role === 'Tırmanış') {
            const doms = getPlayerRiders().filter(c => c.role === 'Domestik' && c.order !== 'bidon');
            if (doms.length > 0) {
                doms.sort((a, b) => b.greenStamina - a.greenStamina);
                carrier = doms[0];
            }
        }
        carrier.order = 'bidon';
        carrier.manualOverride = true;
        carrier.bidonPhase = 'going';
        carrier.bidonTarget = r;
        gameState.activeCarStatus = carrier.name + ' geliyor';
        showRadioToast(`🍾 ${carrier.name}, ${r.name} için takım arabasına matara almaya düşüyor!`);
        updateCommandButtonsUI();
        return;
    }

    if (order === 'protect') {
        const leader = getPlayerRiders().find(c => c.role === 'Lider') || getPlayerRiders()[0];
        let protector = r;
        if (r === leader) {
            const doms = getPlayerRiders().filter(c => c !== leader && c.order !== 'bidon');
            if (doms.length > 0) {
                doms.sort((a, b) => b.greenStamina - a.greenStamina);
                protector = doms[0];
            }
        }
        protector.order = 'protect';
        protector.protectTarget = leader;
        protector.manualOverride = true;
        showRadioToast(`🤝 ${protector.name}, lider ${leader.name}'i rüzgardan koruyor!`);
        updateCommandButtonsUI();
        return;
    }

    if (order === 'attack' && (r.redExplosive <= 4 || r.yellowEffort <= 6)) {
        showRadioToast(`⚠️ ${r.name} atak için yetersiz enerji (Sarı/Kırmızı bar çok düşük)!`);
        updateCommandButtonsUI();
        return;
    }

    // Tekil emirler (Peloton, Tempo, Atak, Kaçış, Kovala)
    r.order = order;
    r.manualOverride = true;
    if (order === 'breakaway') r.breakawayRole = 'relay';
    else if (r.breakawayRole === 'sit_on') r.breakawayRole = 'relay';
    const labels = {
        conserve: `${r.name} pelotonda enerji koruyor.`,
        pace: `${r.name} yüksek tempoya geçti!`,
        attack: `🔥 ${r.name} ayağa kalktı ve ATAK yapıyor!`,
        breakaway: `🚀 ${r.name} kaçış grubuna girmek için fırladı!`,
        chase: `🎯 ${r.name} öndeki kaçış grubunu kovalıyor!`
    };
    showRadioToast((labels as Record<string, string>)[order] || `${r.name} yeni emir aldı.`);
    updateCommandButtonsUI();
}
