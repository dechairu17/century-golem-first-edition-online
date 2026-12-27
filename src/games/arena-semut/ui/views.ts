import {
  ARMOR_CATALOG,
  BODY_COLORS,
  BUBBLE_CATALOG,
  CHARM_ORDER,
  EAR_STYLES,
  EXPEDITION_STAGES,
  EYE_STYLES,
  GEM_ORDER,
  GLASSES_CATALOG,
  HAT_CATALOG,
  MATERIAL_CATALOG,
  MOUTH_CATALOG,
  PANTS_CATALOG,
  PET_CATALOG,
  QUESTS,
  STONE_ORDER,
  WEAPON_CATALOG,
  WING_CATALOG,
  calcEquipmentStats,
  calcForgeSuccessRate,
  calcSocketBonus,
  forgeCoinCost,
  getTierCrestMeta,
  getWeaponEvolution,
  starsText,
} from '../game/catalog';
import { todayStamp, xpNeededForLevel } from '../game/profile';
import { ALL_ITEM_IDS, ITEMS, MAPS } from '../game/physics';
import type {
  ArmorId,
  BotDifficulty,
  BubbleId,
  CurrencyKind,
  EarStyleId,
  EyeStyleId,
  GlassesId,
  HatId,
  LobbyPlayer,
  MapId,
  MaterialId,
  MouthId,
  OnlineMode,
  PantsId,
  PetId,
  PlayerProfile,
  WeaponItemId,
  WingId,
} from '../game/types';
import {
  armorSvg,
  bubbleSvg,
  currencyIcon,
  earPreviewSvg,
  eyePreviewSvg,
  glassesSvg,
  hatSvg,
  materialSvg,
  mouthSvg,
  pantsSvg,
  petSvg,
  renderAntHeroSvg,
  weaponSvg,
  wingSvg,
} from './sprites';

export interface ViewState {
  profile: PlayerProfile;
  myName: string;
  toast: string;
  toastErr: boolean;
  muted: boolean;
  // Shop
  shopTab: 'weapon' | 'armor' | 'deco' | 'mat';
  shopFilter: 'all' | CurrencyKind;
  // Bag & Face Salon
  bagTab: 'gear' | 'style' | 'mat';
  faceTab: 'eyes' | 'ears' | 'mouth';
  // Forge
  forgeTab: 'enhance' | 'fuse' | 'smelt';
  forgeTarget: 'weapon' | 'armor';
  forgeStones: MaterialId[];
  forgeLuck: MaterialId | null;
  forgeProtect: boolean;
  // Chat bubble preview text
  hubChatText: string;
  // Arena lobby
  arenaTab: 'local' | 'host' | 'join';
  selectedMap: MapId;
  localMode: '1v1-bot' | '1v1-local' | '2v2-bot';
  expeditionAlly: 'solo' | 'bot';
  botDiff: BotDifficulty;
  hasAuth: boolean;
  onlineCode: string;
  onlineMode: OnlineMode;
  onlineStage: number;
  onlineRole: 'none' | 'host' | 'guest';
  onlineLobby: LobbyPlayer[];
  joinCode: string;
  netMsg: string;
  netErr: boolean;
}

export function esc(t: string): string {
  return t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function currencyBar(p: PlayerProfile): string {
  return `
    <span class="as-cur-badge" title="Koin Emas">${currencyIcon('gold', 18)} ${p.coins.toLocaleString('id-ID')}</span>
    <span class="as-cur-badge" title="Bintang Madu (Mata Uang Spesial)">${currencyIcon('gem', 18)} ${p.gems.toLocaleString('id-ID')}</span>
  `;
}

function renderGearTooltip(p: PlayerProfile, kind: 'weapon' | 'armor'): string {
  const isW = kind === 'weapon';
  const lv = isW
    ? (p.weaponLevels[p.equippedWeapon] ?? 0)
    : (p.armorLevels[p.equippedArmor] ?? 0);
  const meta = getTierCrestMeta(lv);
  const sockets = calcSocketBonus(
    isW ? p.weaponSockets[p.equippedWeapon] : p.armorSockets[p.equippedArmor],
  );
  const base = isW ? WEAPON_CATALOG[p.equippedWeapon] : ARMOR_CATALOG[p.equippedArmor];
  const bonusAtk = (isW ? Math.round(base.atk * lv * 0.11) : 0) + sockets.atk;
  const bonusDef = (!isW ? Math.round(base.def * lv * 0.12) : 0) + sockets.def;
  const bonusHp = (!isW ? Math.round(base.hp * lv * 0.08) : 0) + sockets.hp;
  const stars = Array.from({ length: 12 }, (_, i) =>
    `<span class="${i < lv ? 'as-tt-star-on' : 'as-tt-star-off'}">★</span>`,
  ).join('');

  return `
    <div class="as-gear-tooltip">
      <div class="as-tt-top">
        <div>
          <div class="as-tt-name" style="color:${meta.rarityColor}">${base.name}${lv > 0 ? ` +${lv}` : ''}</div>
          <div class="as-tt-stars">${stars}</div>
          <div class="as-tt-meta">
            Sifat: <span style="color:${meta.rarityColor}">${meta.rarityName}</span><br>
            Macam: <span>${isW ? 'Senjata' : 'Zirah / Baju'}</span>
          </div>
        </div>
        <div class="as-crest-badge" title="Tingkat Tempa +${lv} (${meta.tierLabel})">
          <img src="${meta.img}" alt="Lambang Tingkat ${meta.tierLabel}" class="as-crest-img" />
          <span class="as-crest-num">${lv}</span>
          <span class="as-crest-sub">${meta.tierLabel}</span>
        </div>
      </div>
      <div class="as-tt-divider"></div>
      <div class="as-tt-stats">
        <span>Serangan: ${base.atk}${bonusAtk > 0 ? ` <b>(+${bonusAtk})</b>` : ''}</span>
        <span>Pertahanan: ${base.def}${bonusDef > 0 ? ` <b>(+${bonusDef})</b>` : ''}</span>
        <span>Nyawa: ${base.hp}${bonusHp > 0 ? ` <b>(+${bonusHp})</b>` : ''}</span>
        <span>Untung: ${base.luck}</span>
      </div>
      <div class="as-tt-divider"></div>
      <div class="as-tt-caps">Bisa Memperkuat / Memadu Permata / Melebur</div>
      <div class="as-tt-desc">${base.desc}</div>
      <div class="as-tt-perm">Permanen</div>
    </div>
  `;
}

function unclaimedQuestsCount(p: PlayerProfile): number {
  return QUESTS.filter((q) => {
    if (p.claimedQuests.includes(q.id)) return false;
    const { cur, goal } = q.check(p);
    return cur >= goal;
  }).length;
}

function windowShell(title: string, body: string, p: PlayerProfile, toast: string, toastErr: boolean): string {
  return `
    <div class="as-panel-page">
      <div class="as-wood-window">
        <header class="as-wood-header">
          <h2 class="as-wood-title">${title}</h2>
          <div class="as-wood-header-right">
            ${currencyBar(p)}
            <button class="as-back-btn" data-as="nav" data-to="island">⬅ Pulau Utama</button>
          </div>
        </header>
        ${toast ? `<div class="as-toast ${toastErr ? 'err' : ''}" style="margin-top:10px">${esc(toast)}</div>` : ''}
        ${body}
      </div>
    </div>
  `;
}

function heroPreviewPane(s: ViewState, showQuickButtons = true): string {
  const st = calcEquipmentStats(s.profile);
  const w = WEAPON_CATALOG[s.profile.equippedWeapon];
  const a = ARMOR_CATALOG[s.profile.equippedArmor];
  return `
    <aside class="as-preview-pane">
      <div style="font-family:'Baloo 2',sans-serif;font-size:14px;font-weight:800;color:#7c2d12">
        Lv.${s.profile.level} · ${esc(s.myName)}
      </div>
      <div class="as-preview-stage">
        ${renderAntHeroSvg(s.profile, 146)}
        <div class="as-swatch-row">
          ${BODY_COLORS.map(
            (c) => `<button class="as-color-dot ${s.profile.bodyColor === c.hex ? 'active' : ''}" data-as="body-color" data-color="${c.hex}" title="${c.label}" style="background:${c.hex}"></button>`,
          ).join('')}
        </div>
      </div>
      <div class="as-stat-bar-list">
        <span>⚔️ ATK: ${st.atk}</span>
        <span>🛡️ DEF: ${st.def}</span>
        <span>❤️ HP: ${st.maxHp}</span>
        <span>🍀 LUCK: ${st.luck}</span>
        <span style="grid-column:span 2;color:#fde047;text-align:center">🔥 Daya Juang: ${st.combatPower}</span>
      </div>
      <div style="font-size:10.5px;font-weight:800;color:#573619;line-height:1.3">
        ${w.name} <b>+${st.wLevel}</b> · ${a.name} <b>+${st.aLevel}</b>
      </div>
      ${
        showQuickButtons
          ? `<div style="display:flex;gap:6px;width:100%">
              <button class="as-btn-soft" style="flex:1" data-as="nav" data-to="forge">⚒️ Tempa</button>
              <button class="as-btn-soft" style="flex:1" data-as="nav" data-to="bag">🎒 Tas</button>
            </div>`
          : ''
      }
    </aside>
  `;
}

// ==================== 1. HALAMAN UTAMA (FLOATING ISLAND HUB) ====================
export function renderIslandHub(s: ViewState): string {
  const st = calcEquipmentStats(s.profile);
  const checkinReady = s.profile.lastCheckinDate !== todayStamp();
  const qReady = unclaimedQuestsCount(s.profile);
  return `
    <div class="as-island-page">
      <div class="as-island-viewport">
        <img src="/art/as_island_hub.jpg" alt="Pulau Desa Arena Semut" class="as-island-bg" />

        <div class="as-hub-profile">
          <div class="as-avatar-ring" data-as="nav" data-to="bag" title="Buka Tas & Karakter">
            ${renderAntHeroSvg(s.profile, 56)}
            <span class="as-avatar-lv">${s.profile.level}</span>
          </div>
          <div class="as-hub-meta">
            <div class="as-hub-name-row">
              <span>${esc(s.myName)}</span>
              <span class="as-cp-pill">CP ${st.combatPower}</span>
            </div>
            <div class="as-currency-row">${currencyBar(s.profile)}</div>
            <div class="as-xp-bar" title="Menang/kalah memberi EXP. Tiap naik level: +55 HP, +4 ATK, +3 DEF, +140 Koin, +18 Bintang Madu, +1 Batu Tempa Lv.2">
              <div class="as-xp-fill" style="width:${Math.min(100, (s.profile.xp / xpNeededForLevel(s.profile.level)) * 100)}%"></div>
              <span class="as-xp-lbl">LV.${s.profile.level} · EXP ${s.profile.xp} / ${xpNeededForLevel(s.profile.level)}</span>
            </div>
          </div>
        </div>

        <div class="as-hub-topright">
          <button class="as-hud-btn" data-as="mute">${s.muted ? '🔇' : '🔊'}</button>
          <button class="as-hud-btn" data-as="hub">🏠 Katalog</button>
        </div>

        <div class="as-hub-side">
          <button class="as-side-btn" data-as="checkin">
            <span style="font-size:20px">📅</span>
            <span>Hadir</span>
            ${checkinReady ? `<span class="as-notif-dot">!</span>` : ''}
          </button>
          <button class="as-side-btn" data-as="nav" data-to="quests">
            <span style="font-size:20px">📜</span>
            <span>Tugas</span>
            ${qReady > 0 ? `<span class="as-notif-dot">${qReady}</span>` : ''}
          </button>
        </div>

        <!-- Clickable Landmark Pins positioned directly on the painted island! -->
        <button class="as-map-pin" style="left:33%;top:18%" data-as="nav" data-to="rank">🏆 Peringkat</button>
        <button class="as-map-pin" style="left:65%;top:19%" data-as="nav" data-to="guild">🏰 Serikat</button>
        <button class="as-map-pin" style="left:20%;top:41%" data-as="nav" data-to="forge">⚒️ Bengkel Tempa</button>
        <button class="as-map-pin hero" style="left:50%;top:46%" data-as="nav" data-to="arena">⚔️ Arena Tempur</button>
        <button class="as-map-pin" style="left:78%;top:43%" data-as="nav" data-to="shop">🛒 Toko Semut</button>
        <button class="as-map-pin" style="left:29%;top:66%" data-as="nav" data-to="bag">🎒 Tas & Kostum</button>
        <button class="as-map-pin dungeon" style="left:71%;top:67%" data-as="nav" data-to="expedition">👑 Ngarai Ekspedisi</button>

        <nav class="as-hub-dock" aria-label="Menu Cepat">
          <button class="as-dock-btn" data-as="nav" data-to="face"><span>🎨</span><span>Wajah</span></button>
          <button class="as-dock-btn" data-as="nav" data-to="shop"><span>🛒</span><span>Toko</span></button>
          <button class="as-dock-btn" data-as="nav" data-to="forge"><span>⚒️</span><span>Tempa</span></button>
          <button class="as-dock-btn" data-as="nav" data-to="bag"><span>🎒</span><span>Tas</span></button>
          <button class="as-dock-btn" data-as="nav" data-to="quests">
            <span>📜</span><span>Tugas</span>
            ${qReady > 0 ? `<span class="as-notif-dot">${qReady}</span>` : ''}
          </button>
          <button class="as-dock-btn play" data-as="nav" data-to="arena"><span>▶</span><span>Main!</span></button>
        </nav>
      </div>
      ${s.toast ? `<div class="as-toast ${s.toastErr ? 'err' : ''}" style="margin:0">${esc(s.toast)}</div>` : ''}
    </div>
  `;
}

// ==================== 2. TOKO SEMUT (SHOP) ====================
export function renderShop(s: ViewState): string {
  const passFilter = (cur: CurrencyKind) => s.shopFilter === 'all' || s.shopFilter === cur;
  let cards = '';

  if (s.shopTab === 'weapon') {
    cards = (Object.keys(WEAPON_CATALOG) as WeaponItemId[])
      .map((id) => WEAPON_CATALOG[id])
      .filter((w) => passFilter(w.currency))
      .map((w) => {
        const owned = s.profile.ownedWeapons.includes(w.id);
        const equipped = s.profile.equippedWeapon === w.id;
        const lv = s.profile.weaponLevels[w.id] ?? 0;
        const evo = getWeaponEvolution(w.id, lv);
        return `<div class="as-item-card">
          <div class="as-item-card-title">${w.name}${lv > 0 ? ` +${lv}` : ''}</div>
          <div class="as-item-art-box">${weaponSvg(w.id, 62, lv)}</div>
          <div class="as-item-stars">${starsText(w.stars)}${evo.badge ? ` <small style="color:#7c3aed">${evo.badge}</small>` : ''}</div>
          <div class="as-item-stats">ATK +${w.atk} · DEF +${w.def}<br>HP +${w.hp} · LUCK +${w.luck}</div>
          <div class="as-price-row">${owned ? 'Dimiliki' : `${currencyIcon(w.currency, 16)} ${w.price}`}</div>
          <button class="as-buy-btn ${equipped ? 'equipped' : owned ? 'equip' : ''}" data-as="buy-weapon" data-id="${w.id}">
            ${equipped ? '✓ Dipakai' : owned ? 'Pakai' : 'Beli'}
          </button>
        </div>`;
      })
      .join('');
  } else if (s.shopTab === 'armor') {
    const armorCards = (Object.keys(ARMOR_CATALOG) as ArmorId[])
      .map((id) => ARMOR_CATALOG[id])
      .filter((a) => passFilter(a.currency))
      .map((a) => {
        const owned = s.profile.ownedArmors.includes(a.id);
        const equipped = s.profile.equippedArmor === a.id;
        return `<div class="as-item-card">
          <div class="as-item-card-title">${a.name}</div>
          <div class="as-item-art-box">${armorSvg(a.id, 60)}</div>
          <div class="as-item-stars">${starsText(a.stars)}</div>
          <div class="as-item-stats">Zirah · DEF +${a.def}<br>HP +${a.hp} · ATK +${a.atk}</div>
          <div class="as-price-row">${owned ? 'Dimiliki' : `${currencyIcon(a.currency, 16)} ${a.price}`}</div>
          <button class="as-buy-btn ${equipped ? 'equipped' : owned ? 'equip' : ''}" data-as="buy-armor" data-id="${a.id}">
            ${equipped ? '✓ Dipakai' : owned ? 'Pakai' : 'Beli'}
          </button>
        </div>`;
      });
    const pantsCards = (Object.keys(PANTS_CATALOG) as PantsId[])
      .map((id) => PANTS_CATALOG[id])
      .filter((pt) => passFilter(pt.currency))
      .map((pt) => {
        const owned = s.profile.ownedPants.includes(pt.id);
        const equipped = s.profile.equippedPants === pt.id;
        return `<div class="as-item-card">
          <div class="as-item-card-title">${pt.name}</div>
          <div class="as-item-art-box">${pantsSvg(pt.id, 58)}</div>
          <div class="as-item-stars">${starsText(pt.stars)}</div>
          <div class="as-item-stats">Celana · DEF +${pt.bonusDef}<br>HP +${pt.bonusHp} · ATK +${pt.bonusAtk}</div>
          <div class="as-price-row">${owned ? 'Dimiliki' : `${currencyIcon(pt.currency, 16)} ${pt.price}`}</div>
          <button class="as-buy-btn ${equipped ? 'equipped' : owned ? 'equip' : ''}" data-as="buy-pants" data-id="${pt.id}">
            ${equipped ? '✓ Dipakai' : owned ? 'Pakai' : 'Beli'}
          </button>
        </div>`;
      });
    cards = [...armorCards, ...pantsCards].join('');
  } else if (s.shopTab === 'deco') {
    const hats = (Object.keys(HAT_CATALOG) as HatId[])
      .map((id) => HAT_CATALOG[id])
      .filter((h) => passFilter(h.currency))
      .map((h) => {
        const owned = s.profile.ownedHats.includes(h.id);
        const eq = s.profile.hat === h.id;
        return `<div class="as-item-card">
          <div class="as-item-card-title">${h.name}</div>
          <div class="as-item-art-box">${hatSvg(h.id, 56)}</div>
          <div class="as-item-stars">${starsText(h.stars)}</div>
          <div class="as-item-stats">Topi · ATK +${h.bonusAtk}<br>DEF +${h.bonusDef} · HP +${h.bonusHp}</div>
          <div class="as-price-row">${owned ? 'Dimiliki' : `${currencyIcon(h.currency, 16)} ${h.price}`}</div>
          <button class="as-buy-btn ${eq ? 'equipped' : owned ? 'equip' : ''}" data-as="buy-hat" data-id="${h.id}">${eq ? '✓ Dipakai' : owned ? 'Pakai' : 'Beli'}</button>
        </div>`;
      });
    const glasses = (Object.keys(GLASSES_CATALOG) as GlassesId[])
      .filter((id) => id !== 'none')
      .map((id) => GLASSES_CATALOG[id])
      .filter((g) => passFilter(g.currency))
      .map((g) => {
        const owned = s.profile.ownedGlasses.includes(g.id);
        const eq = s.profile.glasses === g.id;
        return `<div class="as-item-card">
          <div class="as-item-card-title">${g.name}</div>
          <div class="as-item-art-box">${glassesSvg(g.id, 56)}</div>
          <div class="as-item-stars">${starsText(g.stars)}</div>
          <div class="as-item-stats">Kacamata · ATK +${g.bonusAtk}<br>DEF +${g.bonusDef} · HP +${g.bonusHp}</div>
          <div class="as-price-row">${owned ? 'Dimiliki' : `${currencyIcon(g.currency, 16)} ${g.price}`}</div>
          <button class="as-buy-btn ${eq ? 'equipped' : owned ? 'equip' : ''}" data-as="buy-glasses" data-id="${g.id}">${eq ? '✓ Dipakai' : owned ? 'Pakai' : 'Beli'}</button>
        </div>`;
      });
    const mouths = (Object.keys(MOUTH_CATALOG) as MouthId[])
      .map((id) => MOUTH_CATALOG[id])
      .filter((m) => passFilter(m.currency))
      .map((m) => {
        const owned = s.profile.ownedMouths.includes(m.id);
        const eq = s.profile.mouth === m.id;
        return `<div class="as-item-card">
          <div class="as-item-card-title">${m.name}</div>
          <div class="as-item-art-box">${mouthSvg(m.id, 56)}</div>
          <div class="as-item-stars">${starsText(m.stars)}</div>
          <div class="as-item-stats">Mulut · ATK +${m.bonusAtk}<br>DEF +${m.bonusDef} · HP +${m.bonusHp}</div>
          <div class="as-price-row">${owned ? 'Dimiliki' : `${currencyIcon(m.currency, 16)} ${m.price}`}</div>
          <button class="as-buy-btn ${eq ? 'equipped' : owned ? 'equip' : ''}" data-as="buy-mouth" data-id="${m.id}">${eq ? '✓ Dipakai' : owned ? 'Pakai' : 'Beli'}</button>
        </div>`;
      });
    const bubbles = (Object.keys(BUBBLE_CATALOG) as BubbleId[])
      .map((id) => BUBBLE_CATALOG[id])
      .filter((b) => passFilter(b.currency))
      .map((b) => {
        const owned = s.profile.ownedBubbles.includes(b.id);
        const eq = s.profile.bubble === b.id;
        return `<div class="as-item-card">
          <div class="as-item-card-title">${b.name}</div>
          <div class="as-item-art-box">${bubbleSvg(b.id, 56)}</div>
          <div class="as-item-stars">${starsText(b.stars)}</div>
          <div class="as-item-stats">Balon Chat · DEF +${b.bonusDef}<br>ATK +${b.bonusAtk} · HP +${b.bonusHp}</div>
          <div class="as-price-row">${owned ? 'Dimiliki' : `${currencyIcon(b.currency, 16)} ${b.price}`}</div>
          <button class="as-buy-btn ${eq ? 'equipped' : owned ? 'equip' : ''}" data-as="buy-bubble" data-id="${b.id}">${eq ? '✓ Dipakai' : owned ? 'Pakai' : 'Beli'}</button>
        </div>`;
      });
    const wings = (Object.keys(WING_CATALOG) as WingId[])
      .filter((id) => id !== 'none')
      .map((id) => WING_CATALOG[id])
      .filter((w) => passFilter(w.currency))
      .map((w) => {
        const owned = s.profile.ownedWings.includes(w.id);
        const eq = s.profile.wing === w.id;
        return `<div class="as-item-card">
          <div class="as-item-card-title">${w.name}</div>
          <div class="as-item-art-box">${wingSvg(w.id, 56)}</div>
          <div class="as-item-stars">${starsText(w.stars)}</div>
          <div class="as-item-stats">Sayap · ATK +${w.bonusAtk}<br>DEF +${w.bonusDef} · HP +${w.bonusHp}</div>
          <div class="as-price-row">${owned ? 'Dimiliki' : `${currencyIcon(w.currency, 16)} ${w.price}`}</div>
          <button class="as-buy-btn ${eq ? 'equipped' : owned ? 'equip' : ''}" data-as="buy-wing" data-id="${w.id}">${eq ? '✓ Dipakai' : owned ? 'Pakai' : 'Beli'}</button>
        </div>`;
      });
    const pets = (Object.keys(PET_CATALOG) as PetId[])
      .filter((id) => id !== 'none')
      .map((id) => PET_CATALOG[id])
      .filter((p) => passFilter(p.currency))
      .map((p) => {
        const owned = s.profile.ownedPets.includes(p.id);
        const eq = s.profile.pet === p.id;
        return `<div class="as-item-card">
          <div class="as-item-card-title">${p.name}</div>
          <div class="as-item-art-box">${petSvg(p.id, 56)}</div>
          <div class="as-item-stars">${starsText(p.stars)}</div>
          <div class="as-item-stats">Pet · Orb +${p.bonusDmg}<br>ATK +${p.bonusAtk} · HP +${p.bonusHp}</div>
          <div class="as-price-row">${owned ? 'Dimiliki' : `${currencyIcon(p.currency, 16)} ${p.price}`}</div>
          <button class="as-buy-btn ${eq ? 'equipped' : owned ? 'equip' : ''}" data-as="buy-pet" data-id="${p.id}">${eq ? '✓ Dipakai' : owned ? 'Pakai' : 'Beli'}</button>
        </div>`;
      });
    cards = [...hats, ...glasses, ...mouths, ...bubbles, ...wings, ...pets].join('');
  } else {
    cards = [...STONE_ORDER, ...GEM_ORDER, ...CHARM_ORDER]
      .map((id) => MATERIAL_CATALOG[id])
      .filter((m) => passFilter(m.currency))
      .map((m) => {
        const ownedQty = s.profile.materials[m.id] ?? 0;
        return `<div class="as-item-card">
          <div class="as-item-card-title">${m.name}</div>
          <div class="as-item-art-box">${materialSvg(m.id, 52)}</div>
          <div class="as-item-stars" style="color:#78350f;font-size:10px">Punya: ${ownedQty}</div>
          <div class="as-item-stats">${m.desc}</div>
          <div class="as-price-row">${currencyIcon(m.currency, 16)} ${m.price}</div>
          <button class="as-buy-btn" data-as="buy-mat" data-id="${m.id}">Beli ×1</button>
        </div>`;
      })
      .join('');
  }

  const body = `
    <div class="as-tabs-bar">
      <button class="as-subtab ${s.shopTab === 'weapon' ? 'active' : ''}" data-as="shop-tab" data-tab="weapon">⚔️ Senjata</button>
      <button class="as-subtab ${s.shopTab === 'armor' ? 'active' : ''}" data-as="shop-tab" data-tab="armor">🛡️ Baju & Celana</button>
      <button class="as-subtab ${s.shopTab === 'deco' ? 'active' : ''}" data-as="shop-tab" data-tab="deco">😎 Hiasan & Chat</button>
      <button class="as-subtab ${s.shopTab === 'mat' ? 'active' : ''}" data-as="shop-tab" data-tab="mat">💎 Bahan & Jimat</button>
    </div>
    <div class="as-shop-layout">
      <div class="as-shop-main">
        <div class="as-filter-row">
          <span>Filter Mata Uang:</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="as-filter-chip ${s.shopFilter === 'all' ? 'active' : ''}" data-as="shop-filter" data-val="all">Semua</button>
            <button class="as-filter-chip ${s.shopFilter === 'gold' ? 'active' : ''}" data-as="shop-filter" data-val="gold">${currencyIcon('gold', 15)} Koin</button>
            <button class="as-filter-chip ${s.shopFilter === 'gem' ? 'active' : ''}" data-as="shop-filter" data-val="gem">${currencyIcon('gem', 15)} Bintang Madu</button>
          </div>
        </div>
        <div class="as-shop-grid">${cards || '<div style="color:#fde68a;font-weight:700">Tidak ada item pada filter ini.</div>'}</div>
      </div>
      ${heroPreviewPane(s)}
    </div>
  `;
  return windowShell('🛒 Toko Semut', body, s.profile, s.toast, s.toastErr);
}

// ==================== 3. BENGKEL TEMPA (DUAL-PANE FORGE + TAS) ====================
export function renderForge(s: ViewState): string {
  const isW = s.forgeTarget === 'weapon';
  const curLv = isW
    ? (s.profile.weaponLevels[s.profile.equippedWeapon] ?? 0)
    : (s.profile.armorLevels[s.profile.equippedArmor] ?? 0);
  const gearName = isW
    ? WEAPON_CATALOG[s.profile.equippedWeapon].name
    : ARMOR_CATALOG[s.profile.equippedArmor].name;
  const gearArt = isW
    ? weaponSvg(s.profile.equippedWeapon, 64, curLv)
    : armorSvg(s.profile.equippedArmor, 64);
  const sockets = isW
    ? (s.profile.weaponSockets[s.profile.equippedWeapon] ?? [])
    : (s.profile.armorSockets[s.profile.equippedArmor] ?? []);
  const rate = calcForgeSuccessRate(curLv, s.forgeStones, s.forgeLuck);
  const cost = forgeCoinCost(curLv);

  let leftPane = '';
  if (s.forgeTab === 'enhance') {
    const stoneSlot = (i: number) => {
      const sid = s.forgeStones[i];
      return `<button class="as-rune-slot ${sid ? 'filled' : ''}" data-as="unslot-stone" data-idx="${i}" title="Klik untuk melepas">
        ${sid ? `${materialSvg(sid, 40)}<span>${MATERIAL_CATALOG[sid].name.replace('Batu Tempa ', '')}</span>` : `<span>Batu ${i + 1}</span>`}
      </button>`;
    };
    leftPane = `
      <div class="as-parchment">
        <div style="display:flex;gap:8px;justify-content:center">
          <button class="as-filter-chip ${isW ? 'active' : ''}" data-as="forge-target" data-val="weapon">⚔️ Tempa Senjata</button>
          <button class="as-filter-chip ${!isW ? 'active' : ''}" data-as="forge-target" data-val="armor">🛡️ Tempa Baju</button>
        </div>
        <div class="as-hex-arena">
          ${stoneSlot(0)}
          <div class="as-rune-slot center">
            ${gearArt}
            <span style="color:#3b1e0a;font-size:11px;font-weight:800">+${curLv}</span>
          </div>
          ${stoneSlot(1)}
          <button class="as-rune-slot ${s.forgeLuck ? 'filled' : ''}" data-as="unslot-luck" title="Klik untuk melepas">
            ${s.forgeLuck ? `${materialSvg(s.forgeLuck, 40)}<span>Hoki</span>` : `<span>Jimat<br>Hoki</span>`}
          </button>
          ${stoneSlot(2)}
          <button class="as-rune-slot ${s.forgeProtect ? 'filled' : ''}" data-as="toggle-protect" title="Segel Pelindung">
            ${s.forgeProtect ? `${materialSvg('protect', 40)}<span>Aktif</span>` : `<span>Segel<br>Aman</span>`}
          </button>
        </div>
        <div style="text-align:center;font-weight:800;font-size:13px;color:#573619">
          <b>${gearName}</b> (+${curLv} → +${Math.min(12, curLv + 1)})<br>
          Biaya: ${currencyIcon('gold', 15)} <b>${cost}</b> · Peluang Sukses: <b style="color:${rate >= 0.7 ? '#15803d' : rate >= 0.4 ? '#d97706' : '#dc2626'}">${Math.round(rate * 100)}%</b>
          ${curLv >= 7 ? `<br><span style="color:#b91c1c;font-size:11px">⚠️ Level +7 ke atas bisa turun 1 tingkat saat gagal tanpa Segel Pelindung!</span>` : ''}
        </div>
        <button class="as-btn-primary" data-as="do-forge" ${curLv >= 12 || s.forgeStones.length === 0 ? 'disabled' : ''}>
          ${curLv >= 12 ? 'Maksimal +12!' : '⚒️ Perkuat Sekarang!'}
        </button>
        ${renderGearTooltip(s.profile, s.forgeTarget)}
        <div class="as-tier-gallery">
          <div class="as-tier-chip"><img src="/art/as_rank_bronze.jpg" alt="Perunggu"/><span>+1–3 Unik</span></div>
          <div class="as-tier-chip"><img src="/art/as_rank_silver.jpg" alt="Perak"/><span>+4–6 Langka</span></div>
          <div class="as-tier-chip"><img src="/art/as_rank_gold.jpg" alt="Emas"/><span>+7–9 Epik</span></div>
          <div class="as-tier-chip"><img src="/art/as_rank_mythic.jpg" alt="Mitos"/><span>+10–12 Mitos</span></div>
        </div>
      </div>
    `;
  } else if (s.forgeTab === 'fuse') {
    leftPane = `
      <div class="as-parchment">
        <div style="font-family:'Baloo 2',sans-serif;font-size:16px;font-weight:800;color:#7c2d12">🔮 Padu Batu Tempa (4 → 1)</div>
        <div style="display:flex;flex-direction:column;gap:7px">
          ${STONE_ORDER.slice(0, 4)
            .map((sid, i) => {
              const nextId = STONE_ORDER[i + 1];
              const qty = s.profile.materials[sid] ?? 0;
              return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fffbeb;border:2px solid #b45309;border-radius:12px;padding:6px 10px">
                <div style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800">
                  ${materialSvg(sid, 32)} <span>4× ${MATERIAL_CATALOG[sid].name.replace('Batu Tempa ', '')} (${qty}) →</span> ${materialSvg(nextId, 32)}
                </div>
                <button class="as-buy-btn" style="width:auto;padding:4px 12px" data-as="fuse-stone" data-id="${sid}" ${qty < 4 ? 'disabled' : ''}>Padu</button>
              </div>`;
            })
            .join('')}
        </div>
        <div style="font-family:'Baloo 2',sans-serif;font-size:16px;font-weight:800;color:#7c2d12;margin-top:6px">💎 Pasang Permata (${gearName}: ${sockets.length}/4 slot)</div>
        <div style="display:flex;gap:8px;justify-content:center">
          <button class="as-filter-chip ${isW ? 'active' : ''}" data-as="forge-target" data-val="weapon">Ke Senjata</button>
          <button class="as-filter-chip ${!isW ? 'active' : ''}" data-as="forge-target" data-val="armor">Ke Baju</button>
        </div>
        <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap">
          ${[0, 1, 2, 3].map((idx) => (sockets[idx] ? `<div class="as-rune-slot filled" style="width:58px;height:58px">${materialSvg(sockets[idx], 38)}</div>` : `<div class="as-rune-slot" style="width:58px;height:58px">Kosong</div>`)).join('')}
        </div>
        <div style="font-size:11px;font-weight:800;color:#78350f;text-align:center">Klik Permata di panel <b>Tas</b> sebelah kanan untuk memasang permanen!</div>
      </div>
    `;
  } else {
    leftPane = `
      <div class="as-parchment">
        <div style="font-family:'Baloo 2',sans-serif;font-size:16px;font-weight:800;color:#7c2d12">🔥 Melebur Bahan → Koin Emas</div>
        <p style="margin:0;font-size:12.5px;font-weight:700;color:#573619">
          Ubah bahan upgrade atau permata berlebih di <b>Tas</b> sebelah kanan menjadi Koin Emas. Klik item mana saja untuk melebur ×1.
        </p>
        <div style="padding:18px;text-align:center;border-radius:14px;background:#fef9c3;border:2px dashed #b45309;font-weight:800;font-size:13px">
          Saldo Koin Saat Ini:<br>
          <span style="display:inline-flex;align-items:center;gap:6px;font-size:22px;font-family:'Baloo 2',sans-serif;margin-top:4px">${currencyIcon('gold', 24)} ${s.profile.coins.toLocaleString('id-ID')}</span>
        </div>
      </div>
    `;
  }

  const allMats = [...STONE_ORDER, ...GEM_ORDER, ...CHARM_ORDER];
  const bagCells = allMats
    .filter((id) => (s.profile.materials[id] ?? 0) > 0)
    .map((id) => {
      const m = MATERIAL_CATALOG[id];
      const qty = s.profile.materials[id] ?? 0;
      const action =
        s.forgeTab === 'enhance'
          ? 'slot-mat'
          : s.forgeTab === 'fuse'
            ? m.kind === 'gem'
              ? 'socket-gem'
              : 'slot-mat'
            : 'smelt-mat';
      return `<button class="as-inv-cell" data-as="${action}" data-id="${id}" title="${m.name} — ${m.desc}">
        ${materialSvg(id, 42)}
        <span>${m.name.replace('Batu Tempa ', 'Batu ').replace('Permata ', '')}</span>
        <span class="as-qty-badge">×${qty}</span>
      </button>`;
    })
    .join('');

  const body = `
    <div class="as-tabs-bar">
      <button class="as-subtab ${s.forgeTab === 'enhance' ? 'active' : ''}" data-as="forge-tab" data-tab="enhance">⚒️ Perkuat (+12)</button>
      <button class="as-subtab ${s.forgeTab === 'fuse' ? 'active' : ''}" data-as="forge-tab" data-tab="fuse">🔮 Memadu & Permata</button>
      <button class="as-subtab ${s.forgeTab === 'smelt' ? 'active' : ''}" data-as="forge-tab" data-tab="smelt">🔥 Melebur</button>
    </div>
    <div class="as-forge-layout">
      ${leftPane}
      <div class="as-parchment">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <div style="font-family:'Baloo 2',sans-serif;font-size:17px;font-weight:800;color:#7c2d12">🎒 Tas Bahan</div>
          <button class="as-btn-soft" data-as="nav" data-to="shop" data-shoptab="mat">+ Beli Bahan</button>
        </div>
        <div class="as-inv-grid">${bagCells || '<div style="grid-column:1/-1;text-align:center;font-weight:700;color:#78350f">Tas bahan kosong — beli di Toko atau kalahkan Boss!</div>'}</div>
      </div>
    </div>
  `;
  return windowShell('⚒️ Bengkel Tempa', body, s.profile, s.toast, s.toastErr);
}

// ==================== 4. CHARACTER SHEET (FLANKING SLOTS) & TAS ====================
export function renderBag(s: ViewState): string {
  const st = calcEquipmentStats(s.profile);
  const bDef = BUBBLE_CATALOG[s.profile.bubble] ?? BUBBLE_CATALOG.klasik;

  const slotBox = (label: string, iconHtml: string, sub?: string) => `
    <div class="as-eq-slot" title="${label}">
      ${iconHtml}
      <span>${sub ?? label}</span>
    </div>
  `;

  const charSheet = `
    <div class="as-parchment" style="gap:10px">
      <div class="as-doll-grid">
        <div class="as-doll-col">
          ${slotBox('Topi', hatSvg(s.profile.hat, 36), 'Topi')}
          ${slotBox('Kacamata', glassesSvg(s.profile.glasses, 36), 'Mata')}
          ${slotBox('Mulut', mouthSvg(s.profile.mouth, 36), 'Mulut')}
          ${slotBox('Zirah', armorSvg(s.profile.equippedArmor, 36), `Baju +${st.aLevel}`)}
        </div>
        <div class="as-doll-center">
          <div class="as-bubble-preview" style="background:${bDef.bg};border-color:${bDef.border};color:${bDef.text}">
            ${esc(s.hubChatText || 'Ayo bertempur!')}
          </div>
          ${renderAntHeroSvg(s.profile, 180)}
          <div class="as-swatch-row">
            ${BODY_COLORS.map((c) => `<button class="as-color-dot ${s.profile.bodyColor === c.hex ? 'active' : ''}" data-as="body-color" data-color="${c.hex}" title="${c.label}" style="background:${c.hex}"></button>`).join('')}
          </div>
        </div>
        <div class="as-doll-col">
          ${slotBox('Senjata', weaponSvg(s.profile.equippedWeapon, 36), `Senjata +${st.wLevel}`)}
          ${slotBox('Celana', pantsSvg(s.profile.equippedPants, 36), 'Celana')}
          ${slotBox('Sayap', wingSvg(s.profile.wing, 36), 'Sayap')}
          ${slotBox('Pet', petSvg(s.profile.pet, 36), 'Pet')}
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:center;gap:8px;background:#fffbeb;border:2px solid #b45309;border-radius:12px;padding:6px 10px">
        ${bubbleSvg(s.profile.bubble, 32)}
        <input class="field-input" id="as-bubble-input" maxlength="24" value="${esc(s.hubChatText)}" placeholder="Ketik pesan balon chat..." style="padding:5px 8px;font-size:12px;flex:1" />
      </div>

      <div class="as-lv-banner">
        <div class="as-lv-side">
          <div><b>${esc(s.myName)}</b></div>
          <div>Nyawa: <b>${st.maxHp}</b></div>
        </div>
        <div class="as-lv-orb">
          <small>LV</small>
          <span>${s.profile.level}</span>
        </div>
        <div class="as-lv-side" style="text-align:right">
          <div>Daya Juang: <b style="color:#ea580c">${st.combatPower}</b></div>
          <div>EXP: <b>${s.profile.xp}/${xpNeededForLevel(s.profile.level)}</b></div>
        </div>
      </div>
      <div class="as-xp-bar" style="width:100%" title="Tiap naik level: +55 HP, +4 ATK, +3 DEF, +140 Koin, +18 Bintang Madu, +1 Batu Tempa Lv.2">
        <div class="as-xp-fill" style="width:${Math.min(100, (s.profile.xp / xpNeededForLevel(s.profile.level)) * 100)}%"></div>
        <span class="as-xp-lbl">EXP ${s.profile.xp} / ${xpNeededForLevel(s.profile.level)} menuju LV.${s.profile.level + 1}</span>
      </div>

      <div class="as-sheet-stats">
        <span>⚔️ Serangan: <b>${st.atk}</b></span>
        <span>🛡️ Pertahanan: <b>${st.def}</b></span>
        <span>🍀 Hoki: <b>${st.luck}</b></span>
        <span>⚡ Energi: <b>240</b></span>
        <span>🏆 Menang: <b>${s.profile.wins}</b></span>
        <span>👑 Boss: <b>${s.profile.bossWins}</b></span>
      </div>
      <button class="as-btn-soft" style="width:100%" data-as="nav" data-to="face">🎨 Atur Mata, Telinga & Mulut (Gratis!)</button>
    </div>
  `;

  let rightCells = '';
  if (s.bagTab === 'gear') {
    const ws = s.profile.ownedWeapons.map((id) => {
      const w = WEAPON_CATALOG[id]; const lv = s.profile.weaponLevels[id] ?? 0; const eq = s.profile.equippedWeapon === id;
      return `<button class="as-inv-cell ${eq ? 'selected' : ''}" data-as="buy-weapon" data-id="${id}" title="${w.name}">${weaponSvg(id, 42, lv)}<span>${w.name.replace('Mortir ', '').replace('Meriam ', '')}</span><span class="as-qty-badge">+${lv}</span></button>`;
    });
    const arm = s.profile.ownedArmors.map((id) => {
      const a = ARMOR_CATALOG[id]; const lv = s.profile.armorLevels[id] ?? 0; const eq = s.profile.equippedArmor === id;
      return `<button class="as-inv-cell ${eq ? 'selected' : ''}" data-as="buy-armor" data-id="${id}" title="${a.name}">${armorSvg(id, 42)}<span>${a.name.replace('Armor ', '').replace('Zirah ', '')}</span><span class="as-qty-badge">+${lv}</span></button>`;
    });
    const pts = s.profile.ownedPants.map((id) => {
      const pt = PANTS_CATALOG[id]; const eq = s.profile.equippedPants === id;
      return `<button class="as-inv-cell ${eq ? 'selected' : ''}" data-as="buy-pants" data-id="${id}" title="${pt.name}">${pantsSvg(id, 42)}<span>${pt.name.replace('Celana ', '').replace('Pelindung ', '')}</span>${eq ? '<span class="as-qty-badge">✓</span>' : ''}</button>`;
    });
    rightCells = [...ws, ...arm, ...pts].join('');
  } else if (s.bagTab === 'style') {
    const hs = s.profile.ownedHats.map((id) => `<button class="as-inv-cell ${s.profile.hat === id ? 'selected' : ''}" data-as="buy-hat" data-id="${id}">${hatSvg(id, 40)}<span>${HAT_CATALOG[id].name.split(' ')[0]}</span></button>`);
    const gs = s.profile.ownedGlasses.map((id) => `<button class="as-inv-cell ${s.profile.glasses === id ? 'selected' : ''}" data-as="buy-glasses" data-id="${id}">${glassesSvg(id, 40)}<span>${GLASSES_CATALOG[id].name.replace('Kacamata ', '').replace('Tanpa ', 'Polos')}</span></button>`);
    const ms = s.profile.ownedMouths.map((id) => `<button class="as-inv-cell ${s.profile.mouth === id ? 'selected' : ''}" data-as="buy-mouth" data-id="${id}">${mouthSvg(id, 40)}<span>${MOUTH_CATALOG[id].name.split(' ')[0]}</span></button>`);
    const bs = s.profile.ownedBubbles.map((id) => `<button class="as-inv-cell ${s.profile.bubble === id ? 'selected' : ''}" data-as="buy-bubble" data-id="${id}">${bubbleSvg(id, 40)}<span>${BUBBLE_CATALOG[id].name.replace('Balon ', '')}</span></button>`);
    const wgs = s.profile.ownedWings.map((id) => `<button class="as-inv-cell ${s.profile.wing === id ? 'selected' : ''}" data-as="buy-wing" data-id="${id}">${wingSvg(id, 40)}<span>${WING_CATALOG[id].name.replace('Sayap ', '').replace('Tanpa ', 'Polos')}</span></button>`);
    const pts = s.profile.ownedPets.map((id) => `<button class="as-inv-cell ${s.profile.pet === id ? 'selected' : ''}" data-as="buy-pet" data-id="${id}">${petSvg(id, 40)}<span>${PET_CATALOG[id].name.replace('Tanpa ', 'Polos').split(' ')[0]}</span></button>`);
    rightCells = [...hs, ...gs, ...ms, ...bs, ...wgs, ...pts].join('');
  } else {
    rightCells = [...STONE_ORDER, ...GEM_ORDER, ...CHARM_ORDER]
      .filter((id) => (s.profile.materials[id] ?? 0) > 0)
      .map((id) => `<button class="as-inv-cell" data-as="nav" data-to="forge" title="${MATERIAL_CATALOG[id].name}">${materialSvg(id, 40)}<span>${MATERIAL_CATALOG[id].name.replace('Batu Tempa ', 'Batu ').replace('Permata ', '')}</span><span class="as-qty-badge">×${s.profile.materials[id]}</span></button>`)
      .join('');
  }

  const body = `
    <div class="as-forge-layout">
      ${charSheet}
      <div class="as-parchment">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <div style="font-family:'Baloo 2',sans-serif;font-size:18px;font-weight:800;color:#7c2d12">🎒 Tas Penyimpanan</div>
          <button class="as-btn-soft" data-as="nav" data-to="shop">+ Beli di Toko</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="as-filter-chip ${s.bagTab === 'gear' ? 'active' : ''}" data-as="bag-tab" data-tab="gear">⚔️ Zirah & Senjata</button>
          <button class="as-filter-chip ${s.bagTab === 'style' ? 'active' : ''}" data-as="bag-tab" data-tab="style">😎 Aksesoris & Chat</button>
          <button class="as-filter-chip ${s.bagTab === 'mat' ? 'active' : ''}" data-as="bag-tab" data-tab="mat">💎 Bahan</button>
        </div>
        <div class="as-inv-grid">${rightCells || '<div style="grid-column:1/-1;text-align:center;font-weight:700;color:#78350f">Kosong — beli di Toko!</div>'}</div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:auto">
          <button class="as-btn-gold" data-as="nav" data-to="forge">⚒️ Pergi ke Bengkel Tempa</button>
        </div>
        ${renderGearTooltip(s.profile, s.forgeTarget)}
      </div>
    </div>
  `;
  return windowShell('🎒 Karakter & Tas', body, s.profile, s.toast, s.toastErr);
}

function renderLoadoutPicker(s: ViewState): string {
  const chosen = s.profile.loadoutItems ?? ['teleport', 'heal', 'nuke'];
  return `<div class="as-loadout-box">
    <div style="font-size:11.5px;font-weight:800;color:#78350f">🎒 Barang Bawaan (${chosen.length}/3 dipilih — klik untuk ganti):</div>
    <div class="as-loadout-row">
      ${ALL_ITEM_IDS.map((id) => {
        const it = ITEMS[id];
        const on = chosen.includes(id);
        return `<button class="as-loadout-chip ${on ? 'active' : ''}" data-as="toggle-loadout" data-id="${id}" title="${it.name} (${it.energyCost}⚡)">
          <span>${it.icon}</span><b>${it.shortLabel}</b><small>${it.energyCost}⚡</small>
        </button>`;
      }).join('')}
    </div>
  </div>`;
}

// ==================== 5. NGARAI EKSPEDISI (PILIH BEBAS, TANPA TAHAP, BISA SOLO) ====================
export function renderExpedition(s: ViewState): string {
  const bossIcon = (k: 'butterfly' | 'sage' | 'demon') => (k === 'butterfly' ? '🦋' : k === 'sage' ? '🌀' : '👹');
  const diffLabel = (d: BotDifficulty) => (d === 'easy' ? 'Santai' : d === 'normal' ? 'Normal' : 'Menantang');
  const cards = EXPEDITION_STAGES.map((st) => {
    const cleared = st.stage <= s.profile.expeditionCleared;
    return `<div class="as-stage-card">
      <div class="as-map-swatch ${st.mapId}" style="height:64px;border-radius:10px;border:2px solid #3b1e0a;margin-bottom:4px"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
        <span style="font-family:'Baloo 2',sans-serif;font-weight:800;font-size:15px;color:#581c87">${st.name}</span>
        <span style="background:${cleared ? '#dcfce7' : '#fef3c7'};color:${cleared ? '#15803d' : '#92400e'};font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px">${cleared ? '✓ Pernah Menang' : diffLabel(st.difficulty)}</span>
      </div>
      <div style="font-size:12px;font-weight:800;color:#3b1e0a">Boss: ${bossIcon(st.bossKind)} ${st.bossName} (${st.bossHp} HP)</div>
      <div style="font-size:11px;font-weight:700;color:#6b4b32">${st.desc}</div>
      <div style="display:flex;gap:8px;align-items:center;font-size:11.5px;font-weight:800;flex-wrap:wrap">
        <span>${currencyIcon('gold', 15)} +${st.rewardCoins}</span>
        <span>${currencyIcon('gem', 15)} +${st.rewardGems}</span>
        <span style="color:#0284c7">+${st.rewardXp} EXP</span>
        ${st.rewardStones.map((m) => `<span title="${MATERIAL_CATALOG[m].name}" style="display:inline-flex">${materialSvg(m, 20)}</span>`).join('')}
      </div>
      <button class="as-btn-gold" data-as="start-boss" data-stage="${st.stage}">
        ${s.expeditionAlly === 'solo' ? '🧍 Tantang Solo! (+ Gacha)' : '🤝 Tantang (+ Bot & Gacha)'}
      </button>
    </div>`;
  }).join('');
  const header = `<div style="display:flex;flex-direction:column;gap:8px;padding:12px 14px 0">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <div style="display:flex;flex-direction:column;gap:4px">
        <div style="font-size:12.5px;font-weight:800;color:#573619">Pilih bebas arena mana saja! 🛡️ <b>Peta anti-bolong</b> · 🃏 <b>Gacha 8 Kartu</b> setelah menang!</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <span style="font-size:11.5px;font-weight:800;color:#78350f">Mode Main:</span>
          <button class="as-filter-chip ${s.expeditionAlly === 'solo' ? 'active' : ''}" data-as="exp-ally" data-val="solo">🧍 Solo (Sendiri)</button>
          <button class="as-filter-chip ${s.expeditionAlly === 'bot' ? 'active' : ''}" data-as="exp-ally" data-val="bot">🤖 + Bot Kawan</button>
        </div>
      </div>
      <button class="as-btn-primary" data-as="open-coop">🤝 Co-op Online Bareng Teman</button>
    </div>
    ${renderLoadoutPicker(s)}
  </div>`;
  return windowShell('👑 Ngarai Ekspedisi', `${header}<div class="as-stage-grid">${cards}</div>`, s.profile, s.toast, s.toastErr);
}

// ==================== 6. ARENA TEMPUR (BATTLE LOBBY) ====================
export function renderArenaLobby(s: ViewState): string {
  let content = '';
  if (s.arenaTab === 'local') {
    content = `
      <div class="as-map-grid">
        ${(Object.keys(MAPS) as MapId[])
          .map((id) => `<button class="as-map-card ${s.selectedMap === id ? 'active' : ''}" data-as="map" data-map="${id}">
            <div class="as-map-swatch ${id}"></div>
            <div class="as-map-meta"><div class="as-map-name">${MAPS[id].name}</div><div class="as-map-desc">${MAPS[id].desc}</div></div>
          </button>`)
          .join('')}
      </div>
      <label class="field-label">Mode Bermain
        <select class="field-select" id="as-local-mode">
          <option value="1v1-bot" ${s.localMode === '1v1-bot' ? 'selected' : ''}>Duel 1v1 vs Bot AI</option>
          <option value="1v1-local" ${s.localMode === '1v1-local' ? 'selected' : ''}>Duel 1v1 Lokal (2 Pemain 1 Layar)</option>
          <option value="2v2-bot" ${s.localMode === '2v2-bot' ? 'selected' : ''}>Seru 2v2 Bersama Bot Kawan</option>
        </select>
      </label>
      ${
        s.localMode !== '1v1-local'
          ? `<label class="field-label">Kesulitan Bot
              <select class="field-select" id="as-bot-diff">
                <option value="easy" ${s.botDiff === 'easy' ? 'selected' : ''}>Mudah</option>
                <option value="normal" ${s.botDiff === 'normal' ? 'selected' : ''}>Normal</option>
                <option value="hard" ${s.botDiff === 'hard' ? 'selected' : ''}>Sulit (Sniper Angin!)</option>
              </select>
            </label>`
          : ''
      }
      ${renderLoadoutPicker(s)}
      <div style="display:flex;justify-content:flex-end;margin-top:6px">
        <button class="as-btn-primary" data-as="start-local">⚔️ Mulai Duel!</button>
      </div>
    `;
  } else if (!s.hasAuth) {
    content = `<div style="text-align:center;padding:24px">
      <div style="font-size:38px">🔒</div>
      <h3 style="margin:6px 0;font-family:'Baloo 2',sans-serif">Login Dulu untuk Online 1v1</h3>
      <p style="font-size:12.5px;font-weight:700;color:#6b4b32">Masuk akun Supabase dari halaman <b>Katalog</b> untuk membuat atau bergabung room PvP online.</p>
      <button class="as-btn-gold" data-as="hub">🏠 Buka Katalog & Login</button>
    </div>`;
  } else if (s.arenaTab === 'host') {
    const modeLabel = (m: OnlineMode) => m === '1v1' ? '⚔️ Duel 1 vs 1' : m === '2v2' ? '🤝 Tim 2 vs 2' : '👑 Ekspedisi Co-op';
    const maxSlots = s.onlineMode === '1v1' ? 2 : 4;
    const t0Count = s.onlineLobby.filter((p) => p.team === 0).length;
    const t1Count = s.onlineLobby.filter((p) => p.team === 1).length;
    const canStart = s.onlineMode === 'expedition'
      ? t0Count >= 1
      : t0Count >= 1 && t1Count >= 1;

    content = !s.onlineCode || s.onlineRole !== 'host'
      ? `<div style="display:flex;flex-direction:column;gap:12px;align-items:center;padding:14px">
          <div style="font-weight:800;color:#15803d">🟢 Terhubung sebagai ${esc(s.myName)} · Supabase Realtime (Beda Layar)</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
            ${(['1v1', '2v2', 'expedition'] as OnlineMode[]).map((m) => `<button class="as-filter-chip ${s.onlineMode === m ? 'active' : ''}" data-as="online-mode" data-val="${m}">${modeLabel(m)}</button>`).join('')}
          </div>
          ${s.onlineMode === 'expedition' ? `<label class="field-label" style="min-width:260px">Pilih Tahap Boss Co-op
            <select class="field-select" id="as-coop-stage">
              ${EXPEDITION_STAGES.map((st) => `<option value="${st.stage}" ${s.onlineStage === st.stage ? 'selected' : ''}>${st.name} — ${st.bossName}</option>`).join('')}
            </select>
          </label>` : ''}
          <button class="as-btn-primary" data-as="create-room">🚀 Buat Room ${modeLabel(s.onlineMode)}</button>
        </div>`
      : `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#fef9c3;border:2.5px solid #b45309;border-radius:14px;padding:10px 14px">
          <div>
            <div style="font-size:10.5px;font-weight:800;color:#92400e">KODE ROOM (${modeLabel(s.onlineMode)})</div>
            <div style="font-family:'Baloo 2',sans-serif;font-size:28px;font-weight:800;letter-spacing:0.14em;line-height:1">${esc(s.onlineCode)}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="as-btn-soft" data-as="copy-code">📋 Salin Kode</button>
            <button class="as-btn-soft" data-as="leave-room">Tutup</button>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <span style="font-size:11.5px;font-weight:800">Mode:</span>
          ${(['1v1', '2v2', 'expedition'] as OnlineMode[]).map((m) => `<button class="as-filter-chip ${s.onlineMode === m ? 'active' : ''}" data-as="online-mode" data-val="${m}">${modeLabel(m)}</button>`).join('')}
        </div>
        ${s.onlineMode !== 'expedition' ? `<div class="as-map-grid">
          ${(Object.keys(MAPS) as MapId[]).map((id) => `<button class="as-map-card ${s.selectedMap === id ? 'active' : ''}" data-as="map" data-map="${id}"><div class="as-map-swatch ${id}"></div><div class="as-map-meta"><div class="as-map-name">${MAPS[id].name}</div></div></button>`).join('')}
        </div>` : `<label class="field-label">Tahap Boss Co-op
          <select class="field-select" id="as-coop-stage">
            ${EXPEDITION_STAGES.map((st) => `<option value="${st.stage}" ${s.onlineStage === st.stage ? 'selected' : ''}>${st.name} — ${st.bossName} (${st.bossHp} HP)</option>`).join('')}
          </select>
        </label>`}
        <div style="display:flex;flex-direction:column;gap:6px">
          ${s.onlineLobby.map((p) => `<div style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:11px;background:#fff;border:2px solid ${p.team === 0 ? '#ef4444' : '#0ea5e9'};font-weight:800;font-size:12.5px">
            <span style="width:16px;height:16px;border-radius:999px;background:${p.color};border:1.5px solid #3b1e0a;display:inline-block"></span>
            <span style="flex:1">${esc(p.name)} ${p.isHost ? '(Host)' : p.isBot ? '🤖' : ''}</span>
            <span style="font-size:10.5px;padding:2px 8px;border-radius:999px;color:#fff;background:${p.team === 0 ? '#ef4444' : '#0ea5e9'}">${s.onlineMode === 'expedition' ? 'Tim Co-op' : p.team === 0 ? 'Tim Merah' : 'Tim Biru'}</span>
            ${s.onlineMode !== 'expedition' ? `<button class="as-btn-soft" style="padding:2px 7px;font-size:11px" data-as="swap-team" data-id="${p.id}">⇄</button>` : ''}
            ${p.isBot ? `<button class="as-btn-soft" style="padding:2px 7px;font-size:11px" data-as="remove-bot" data-id="${p.id}">✕</button>` : ''}
          </div>`).join('')}
          ${s.onlineMode === 'expedition' ? `<div style="padding:7px 10px;border-radius:11px;background:#f3e8ff;border:2px dashed #9333ea;font-weight:800;font-size:12px;color:#581c87">👑 Lawan: ${esc(EXPEDITION_STAGES.find((x) => x.stage === s.onlineStage)?.bossName ?? 'Ratu Kumbang')}</div>` : ''}
        </div>
        <div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap">
          <button class="as-btn-soft" data-as="add-online-bot" ${s.onlineLobby.length >= maxSlots ? 'disabled' : ''}>+ Tambah Bot AI (${s.onlineLobby.length}/${maxSlots})</button>
          <button class="as-btn-primary" data-as="start-online" ${!canStart ? 'disabled' : ''}>▶ Mulai ${modeLabel(s.onlineMode)}!</button>
        </div>`;
  } else {
    const modeLabel = (m: OnlineMode) => m === '1v1' ? '⚔️ Duel 1 vs 1' : m === '2v2' ? '🤝 Tim 2 vs 2' : '👑 Ekspedisi Co-op';
    content = s.onlineRole === 'guest' && s.onlineLobby.length > 0
      ? `<div style="background:#fef9c3;border:2.5px solid #b45309;border-radius:14px;padding:12px;text-align:center">
          <div style="font-size:11px;font-weight:800;color:#92400e">${modeLabel(s.onlineMode)}${s.onlineMode === 'expedition' ? ` · Tahap ${s.onlineStage}` : ` · ${MAPS[s.selectedMap].name}`}</div>
          <div style="font-family:'Baloo 2',sans-serif;font-size:24px;font-weight:800;letter-spacing:0.12em">${esc(s.onlineCode)}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px">
          ${s.onlineLobby.map((p) => `<div style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:10px;background:#fff;border:2px solid ${p.team === 0 ? '#ef4444' : '#0ea5e9'};font-weight:800;font-size:12px">
            <span style="width:14px;height:14px;border-radius:999px;background:${p.color};border:1.5px solid #3b1e0a"></span>
            <span style="flex:1">${esc(p.name)} ${p.isHost ? '(Host)' : p.isBot ? '🤖' : ''}</span>
            <span style="font-size:10px;padding:2px 7px;border-radius:999px;color:#fff;background:${p.team === 0 ? '#ef4444' : '#0ea5e9'}">${s.onlineMode === 'expedition' ? 'Tim Co-op' : p.team === 0 ? 'Merah' : 'Biru'}</span>
          </div>`).join('')}
        </div>
        <div style="text-align:center;font-size:12.5px;font-weight:800;color:#573619">Menunggu host memulai pertempuran...<br><button class="as-btn-soft" style="margin-top:8px" data-as="leave-room">Keluar Room</button></div>`
      : `<div style="font-size:12.5px;font-weight:700;color:#573619">Masukkan kode room dari temanmu untuk mabar <b>Duel 1v1</b>, <b>2v2</b>, atau <b>Ngarai Ekspedisi Co-op</b> beda layar!</div>
        <label class="field-label">Kode Room
          <input class="field-input" id="as-join-code" value="${esc(s.joinCode)}" maxlength="8" placeholder="Contoh: S7M2T" style="text-transform:uppercase;letter-spacing:0.16em;font-weight:800" />
        </label>
        <div style="display:flex;justify-content:flex-end">
          <button class="as-btn-primary" data-as="join-room">Gabung Room →</button>
        </div>`;
  }

  const body = `
    <div class="as-tabs-bar">
      <button class="as-subtab ${s.arenaTab === 'local' ? 'active' : ''}" data-as="arena-tab" data-tab="local">🎮 Lokal & Bot</button>
      <button class="as-subtab ${s.arenaTab === 'host' ? 'active' : ''}" data-as="arena-tab" data-tab="host">🔒 Buat Room</button>
      <button class="as-subtab ${s.arenaTab === 'join' ? 'active' : ''}" data-as="arena-tab" data-tab="join">🔒 Gabung Room</button>
    </div>
    <div class="as-shop-layout">
      <div class="as-parchment">${content}${s.netMsg && s.arenaTab !== 'local' ? `<div class="as-toast ${s.netErr ? 'err' : ''}" style="margin:0">${esc(s.netMsg)}</div>` : ''}</div>
      ${heroPreviewPane(s)}
    </div>
  `;
  return windowShell('⚔️ Arena Tempur', body, s.profile, s.toast, s.toastErr);
}

// ==================== 7. TUGAS, PERINGKAT & SERIKAT ====================
export function renderQuests(s: ViewState): string {
  const rows = QUESTS.map((q) => {
    const { cur, goal } = q.check(s.profile);
    const claimed = s.profile.claimedQuests.includes(q.id);
    const done = cur >= goal;
    return `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fffbeb;border:2.5px solid #3b1e0a;border-radius:14px;padding:10px 14px;flex-wrap:wrap">
      <div>
        <div style="font-family:'Baloo 2',sans-serif;font-weight:800;font-size:15px">${q.title} (${cur}/${goal})</div>
        <div style="font-size:11.5px;font-weight:700;color:#6b4b32">${q.desc}</div>
        <div style="display:flex;gap:8px;font-size:11px;font-weight:800;margin-top:3px">
          <span>${currencyIcon('gold', 14)} +${q.rewardCoins}</span>
          <span>${currencyIcon('gem', 14)} +${q.rewardGems}</span>
          ${q.rewardMat ? `<span>+1 ${MATERIAL_CATALOG[q.rewardMat].name}</span>` : ''}
        </div>
      </div>
      <button class="as-buy-btn ${claimed ? 'equipped' : ''}" style="width:auto;padding:6px 16px" data-as="claim-quest" data-id="${q.id}" ${claimed || !done ? 'disabled' : ''}>
        ${claimed ? '✓ Diambil' : done ? 'Klaim Hadiah!' : 'Belum Selesai'}
      </button>
    </div>`;
  }).join('');
  return windowShell('📜 Tugas & Misi', `<div style="padding:14px;display:flex;flex-direction:column;gap:10px">${rows}</div>`, s.profile, s.toast, s.toastErr);
}

export function renderRank(s: ViewState): string {
  const st = calcEquipmentStats(s.profile);
  const body = `<div class="as-shop-layout">
    <div class="as-parchment">
      <div style="font-family:'Baloo 2',sans-serif;font-size:18px;font-weight:800">📊 Statistik Prajurit</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-weight:800;font-size:13px">
        <div style="background:#fff;padding:10px;border-radius:12px;border:2px solid #b45309">Level: <b>${s.profile.level}</b><br><small>XP ${s.profile.xp}/${xpNeededForLevel(s.profile.level)}</small></div>
        <div style="background:#fff;padding:10px;border-radius:12px;border:2px solid #b45309">Daya Juang (CP): <b>${st.combatPower}</b></div>
        <div style="background:#fff;padding:10px;border-radius:12px;border:2px solid #b45309">Total Menang: <b>${s.profile.wins}</b></div>
        <div style="background:#fff;padding:10px;border-radius:12px;border:2px solid #b45309">Boss Dikalahkan: <b>${s.profile.bossWins}</b></div>
        <div style="background:#fff;padding:10px;border-radius:12px;border:2px solid #b45309">Ekspedisi Clear: <b>${s.profile.expeditionCleared}/5</b></div>
        <div style="background:#fff;padding:10px;border-radius:12px;border:2px solid #b45309">Total Tempa: <b>${s.profile.forgesDone}×</b></div>
      </div>
      <div style="font-size:11.5px;font-weight:700;color:#78350f">💡 Peringkat global online bisa dihubungkan ke tabel Leaderboard Supabase kapan saja!</div>
    </div>
    ${heroPreviewPane(s)}
  </div>`;
  return windowShell('🏆 Peringkat & Statistik', body, s.profile, s.toast, s.toastErr);
}

export function renderGuild(s: ViewState): string {
  const body = `<div style="padding:28px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px">
    <div style="font-size:48px">🏰</div>
    <h3 style="margin:0;font-family:'Baloo 2',sans-serif;font-size:22px">Serikat Koloni Semut</h3>
    <p style="max-width:460px;font-size:13px;font-weight:700;color:#573619;margin:0">
      Bangun klan bareng teman, kumpulkan poin kemenangan PvP, dan buka bonus toko bersama! Fitur Serikat online membutuhkan tabel Supabase Postgres (dengan RLS aman).
    </p>
    <button class="as-btn-gold" data-as="nav" data-to="arena">⚔️ Kembali ke Arena Tempur</button>
  </div>`;
  return windowShell('🏰 Serikat', body, s.profile, s.toast, s.toastErr);
}

// ==================== 8. SALON WAJAH & KARAKTER (100% GRATIS!) ====================
export function renderFaceSalon(s: ViewState): string {
  const freeMouths: MouthId[] = ['senyum', 'seringai', 'kaget', 'lidah', 'kucing_w'];
  let grid = '';

  if (s.faceTab === 'eyes') {
    grid = EYE_STYLES.map((item) => {
      const active = s.profile.eyeStyle === item.id;
      return `<button class="as-face-card ${active ? 'active' : ''}" data-as="set-eye" data-id="${item.id as EyeStyleId}">
        <div class="as-item-art-box">${eyePreviewSvg(item.id, 62)}</div>
        <div class="as-item-card-title">${item.name}</div>
        <div class="as-item-stats">${item.desc}</div>
        <span class="as-free-badge">${active ? '✓ Dipakai' : 'GRATIS'}</span>
      </button>`;
    }).join('');
  } else if (s.faceTab === 'ears') {
    grid = EAR_STYLES.map((item) => {
      const active = s.profile.earStyle === item.id;
      return `<button class="as-face-card ${active ? 'active' : ''}" data-as="set-ear" data-id="${item.id as EarStyleId}">
        <div class="as-item-art-box">${earPreviewSvg(item.id, s.profile.bodyColor, 66)}</div>
        <div class="as-item-card-title">${item.name}</div>
        <div class="as-item-stats">${item.desc}</div>
        <span class="as-free-badge">${active ? '✓ Dipakai' : 'GRATIS'}</span>
      </button>`;
    }).join('');
  } else {
    const allowed = Array.from(new Set<MouthId>([...freeMouths, ...s.profile.ownedMouths]));
    grid = allowed.map((id) => {
      const def = MOUTH_CATALOG[id];
      const active = s.profile.mouth === id;
      return `<button class="as-face-card ${active ? 'active' : ''}" data-as="set-mouth" data-id="${id}">
        <div class="as-item-art-box">${mouthSvg(id, 58)}</div>
        <div class="as-item-card-title">${def.name}</div>
        <div class="as-item-stats">${def.desc}</div>
        <span class="as-free-badge">${active ? '✓ Dipakai' : freeMouths.includes(id) ? 'GRATIS' : 'Dimiliki'}</span>
      </button>`;
    }).join('');
  }

  const body = `
    <div class="as-forge-layout">
      <div class="as-spotlight-stage">
        <div class="as-spotlight-curtain">
          ${renderAntHeroSvg(s.profile, 220)}
          <div class="as-spotlight-pad"></div>
        </div>
        <div style="text-align:center;color:#fff;font-family:'Baloo 2',sans-serif;font-weight:800;font-size:15px">
          ${esc(s.myName)} · Warna Badan (Gratis!)
        </div>
        <div class="as-swatch-row">
          ${BODY_COLORS.map((c) => `<button class="as-color-dot ${s.profile.bodyColor === c.hex ? 'active' : ''}" data-as="body-color" data-color="${c.hex}" title="${c.label}" style="background:${c.hex};width:24px;height:24px"></button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;width:100%;margin-top:4px">
          <button class="as-btn-soft" style="flex:1" data-as="random-face">🎲 Acak</button>
          <button class="as-btn-soft" style="flex:1" data-as="nav" data-to="bag">🎒 Tas</button>
          <button class="as-btn-primary" style="flex:1" data-as="nav" data-to="arena">▶ Main!</button>
        </div>
      </div>

      <div class="as-parchment">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="as-filter-chip ${s.faceTab === 'eyes' ? 'active' : ''}" data-as="face-tab" data-tab="eyes">👀 Mata (Gratis)</button>
          <button class="as-filter-chip ${s.faceTab === 'ears' ? 'active' : ''}" data-as="face-tab" data-tab="ears">👂 Telinga / Antena</button>
          <button class="as-filter-chip ${s.faceTab === 'mouth' ? 'active' : ''}" data-as="face-tab" data-tab="mouth">😄 Mulut</button>
        </div>
        <div class="as-face-grid">${grid}</div>
      </div>
    </div>
  `;
  return windowShell('🎨 Salon Wajah Semut (Gratis!)', body, s.profile, s.toast, s.toastErr);
}
