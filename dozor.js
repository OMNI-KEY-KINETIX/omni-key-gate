// ДОЗОР (Watchtower): следит за кошельком команды, пропусками, пулом, замком LP, вестингом и сайтом.
// Запускается Cloudflare Cron каждые 10 минут (бесплатно). Только ЧТЕНИЕ блокчейна: ключей нет, транзакций не отправляет.
// Личные сигналы идут владельцу в личку бота (привязка кодом DOZOR_CODE), публичный анонс продаж только при DOZOR_PUBLIC=on.
// Выключатель: переменная DOZOR=off.

const CHANNEL = "@OMNIKEYKIIX";
const RPCS = ["https://bsc-rpc.publicnode.com", "https://bsc-dataseed.binance.org", "https://bsc-dataseed1.defibit.io"];
const A = {
  TEAM: "0x7438Cd5d156613a9e4F586494893D667C688B01e",
  KIIX: "0xaF82A50c0aC9CfF8c7F39da9Ff998921DB68bC94",
  GATEPASS: "0x289E3BD13a0d5919eAb7D063930027287937B7aD",
  PAIR: "0x313E697825fFB6145e8a2733Cf7c53c2C7CD0837",
  PINKLOCK: "0x407993575c91ce7643a4d4cCACc9A98c36eE1BBE",
  VESTING: "0xF68216333a63d34f7323FECeb0A376C1fA1E2d34",
  USDT: "0x55d398326f99059fF775485246999027B3197955",
  USDC: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d",
  CHAINLINK: "0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE",
};
const SEL = {
  balanceOf: "0x70a08231", totalSupply: "0x18160ddd", minted: "0x7dc0bf3f", maxSupply: "0x869f7594",
  getReserves: "0x0902f1ac", token0: "0x0dfe1681", latest: "0xfeaf968c", released: "0x96132521", releasable: "0xfbccedae",
};
const TH = { bnbIn: 0.002, bnbOut: 0.003, stableIn: 1, stableOut: 1, kiixOut: 1000, lowGas: 0.003, poolMove: 0.10, heartbeatS: 6 * 3600, staleAutopostS: 36 * 3600 };
const TIERS = [["Alpha", 10000], ["Beta", 2500], ["Gamma", 500], ["Omega", 100]];
const LP_UNLOCK = "2027-10-01";
const DATES = [
  { id: "hr", date: "2026-12-12", offs: [2, 0], text: "Проверить ответ из кадров ГУНП о статусе должности" },
  { id: "lawyer", date: "2027-01-15", offs: [14, 3], text: "Записаться на консультацию адвоката (кто принимает оплату, ФЛП, налог)" },
  { id: "cliff", date: "2027-02-06", offs: [14, 7, 0], text: "Вестинг: срок ожидания заканчивается. Аппаратный кошелёк и Safe лучше сделать до этой даты" },
  { id: "decl", date: "2027-04-01", offs: [21, 7], text: "Декларация за 2026 (ТОЛЬКО если кадры подтвердили, что вы субъект закона)" },
  { id: "law", date: "2027-07-01", offs: [14, 0], text: "Закон о виртуальных активах вступает в силу: обновить правовые тексты сайта" },
  { id: "lp", date: LP_UNLOCK, offs: [60, 30, 7, 1], text: "Разблокировка LP (PinkLock). Решение о продлении публикуем не позднее чем за 30 дней" },
  { id: "sectxt", date: "2027-11-17", offs: [30], text: "Истекает security.txt: обновить дату Expires" },
  { id: "domain", date: "2027-11-20", offs: [30, 7], text: "Продление домена omnikeykiix.com: проверить карту в Cloudflare" },
];

// ---------- утилиты ----------
const pad = (a) => a.toLowerCase().replace("0x", "").padStart(64, "0");
const word = (hex, i) => BigInt("0x" + hex.slice(2 + 64 * i, 66 + 64 * i));
const f18 = (b) => Number(b / 10n ** 12n) / 1e6;
const fmt = (n, d = 0) => Number(n).toLocaleString("en-US", { maximumFractionDigits: d });
const usd = (n) => "$" + fmt(n, n < 10 ? 2 : 0);
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const daysTo = (iso, nowMs) => Math.ceil((Date.parse(iso + "T00:00:00Z") - nowMs) / 86400000);

async function jrpc(method, params) {
  let last;
  for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(7000) });
      const j = await r.json();
      if (typeof j.result === "string" && j.result !== "0x") return j.result;
      last = new Error("rpc_empty");
    } catch (e) { last = e; }
  }
  throw last || new Error("rpc_failed");
}
const call = (to, data) => jrpc("eth_call", [{ to, data }, "latest"]);
const bal = async (token, who) => f18(word(await call(token, SEL.balanceOf + pad(who)), 0));

export async function readChain() {
  const [bnbHex, usdt, usdc, kiix, m0, m1, m2, m3, res, t0, cl, lpTot, lpLock, vRel, vAv] = await Promise.all([
    jrpc("eth_getBalance", [A.TEAM, "latest"]),
    bal(A.USDT, A.TEAM), bal(A.USDC, A.TEAM), bal(A.KIIX, A.TEAM),
    ...[0, 1, 2, 3].map((i) => call(A.GATEPASS, SEL.minted + i.toString(16).padStart(64, "0"))),
    call(A.PAIR, SEL.getReserves), call(A.PAIR, SEL.token0), call(A.CHAINLINK, SEL.latest),
    call(A.PAIR, SEL.totalSupply), call(A.PAIR, SEL.balanceOf + pad(A.PINKLOCK)),
    call(A.VESTING, SEL.released), call(A.VESTING, SEL.releasable),
  ]);
  const kiixIs0 = ("0x" + t0.slice(-40)).toLowerCase() === A.KIIX.toLowerCase();
  const r0 = f18(word(res, 0)), r1 = f18(word(res, 1));
  const rB = kiixIs0 ? r1 : r0, rK = kiixIs0 ? r0 : r1;
  const bnbUsd = Number(BigInt.asIntN(256, word(cl, 1))) / 1e8;
  return {
    bnb: f18(BigInt(bnbHex)), usdt, usdc, kiix,
    minted: [m0, m1, m2, m3].map((x) => Number(word(x, 0))),
    rB, rK, bnbUsd, tvl: 2 * rB * bnbUsd,
    lpPct: Number((word(lpLock, 0) * 10000n) / word(lpTot, 0)) / 100,
    vRel: f18(word(vRel, 0)), vAvail: f18(word(vAv, 0)),
  };
}

export async function checkSite() {
  try { const r = await fetch("https://omnikeykiix.com/", { signal: AbortSignal.timeout(8000), headers: { "cache-control": "no-cache" } }); return r.status === 200; }
  catch { return false; }
}

// ---------- анализ изменений (чистая функция) ----------
export function analyze(prev, cur, ctx) {
  const ev = [];
  const P = (text) => ev.push({ to: "priv", text });
  const dB = cur.bnb - prev.bnb;
  if (dB >= TH.bnbIn) P(`💰 Пришло ${fmt(dB, 5)} BNB (≈${usd(dB * cur.bnbUsd)}).\nБаланс газа: ${fmt(cur.bnb, 5)} BNB.`);
  if (dB <= -TH.bnbOut) P(`⚠️ С кошелька команды ушло ${fmt(-dB, 5)} BNB (≈${usd(-dB * cur.bnbUsd)}).\nЕсли это ваша операция (покупка пропуска, газ), всё в порядке. Если нет: срочно проверьте кошелёк на BscScan и не подписывайте ничего лишнего.\nОстаток: ${fmt(cur.bnb, 5)} BNB.`);
  for (const [k, name] of [["usdt", "USDT"], ["usdc", "USDC"]]) {
    const d = cur[k] - prev[k];
    if (d >= TH.stableIn) P(`💰 Пришло ${fmt(d, 2)} ${name}. Баланс: ${fmt(cur[k], 2)} ${name}.`);
    if (d <= -TH.stableOut) P(`⚠️ С кошелька команды ушло ${fmt(-d, 2)} ${name}. Если это не вы: срочно проверьте кошелёк на BscScan.`);
  }
  const dK = cur.kiix - prev.kiix;
  if (dK <= -TH.kiixOut) P(`🚨 БЕЗОПАСНОСТЬ: с кошелька команды ушло ${fmt(-dK)} KIIX.\nЕсли это были не вы: не подписывайте ничего, перенесите остатки на новый кошелёк, смените доступы. Проверка: bscscan.com/address/${A.TEAM}\nОстаток свободных KIIX: ${fmt(cur.kiix)}.`);
  if (dK >= TH.kiixOut) P(`ℹ️ На кошелёк команды пришло ${fmt(dK)} KIIX.`);
  for (let i = 0; i < 4; i++) {
    const n = cur.minted[i] - (prev.minted[i] || 0);
    if (n > 0) {
      P(`🎟 Куплен пропуск ${TIERS[i][0]} × ${n}. Продано: ${cur.minted[i]} из ${fmt(TIERS[i][1])}.`);
      if (ctx.publicOn) ev.push({ to: "pub", text: `🎟 New Gate Pass minted: ${TIERS[i][0]} (${cur.minted[i]} of ${fmt(TIERS[i][1])}).\nAccess pass only: no income, no promises. omnikeykiix.com\n\nNFA, DYOR.` });
    }
  }
  if (prev.rB > 0) {
    const ch = (cur.rB - prev.rB) / prev.rB;
    if (Math.abs(ch) >= TH.poolMove) {
      const dv = Math.abs(cur.rB - prev.rB);
      P(`${ch > 0 ? "📈 В пул вошло" : "📉 Из пула вышло"} ≈${fmt(dv, 4)} BNB (≈${usd(dv * cur.bnbUsd)}). Это движение на PancakeSwap (покупка, продажа или ликвидность).\nBNB в пуле: ${fmt(prev.rB, 4)} → ${fmt(cur.rB, 4)}. Ликвидность ≈${usd(cur.tvl)}.`);
    }
  }
  if (prev.lpPct >= 99 && cur.lpPct < 99) P(`🚨 Доля LP в замке упала: ${fmt(prev.lpPct, 2)}% → ${fmt(cur.lpPct, 2)}%. Проверьте PinkLock и пул.`);
  if (prev.vAvail <= 0 && cur.vAvail > 0) P(`🔓 Вестинг: теперь можно забрать ${fmt(cur.vAvail)} KIIX. Не торопитесь: сначала безопасность.`);
  if (cur.vRel - prev.vRel > 1) P(`ℹ️ Из вестинга выдано ещё ${fmt(cur.vRel - prev.vRel)} KIIX. Всего выдано: ${fmt(cur.vRel)}.`);
  return ev;
}

function lowGas(prev, cur, nowS) {
  return cur.bnb < TH.lowGas && nowS - (prev.lowAt || 0) > 86400;
}

// ---------- статус и сводка ----------
function statusText(cur, nowMs) {
  const sold = cur.minted.reduce((a, b) => a + b, 0);
  return `📟 Состояние\nГаз: ${fmt(cur.bnb, 5)} BNB (≈${usd(cur.bnb * cur.bnbUsd)})\nUSDT: ${fmt(cur.usdt, 2)}, USDC: ${fmt(cur.usdc, 2)}\nСвободные KIIX: ${fmt(cur.kiix)}\nПропусков продано: ${sold} (A${cur.minted[0]} B${cur.minted[1]} G${cur.minted[2]} O${cur.minted[3]})\nПул: ${fmt(cur.rB, 4)} BNB, ликвидность ≈${usd(cur.tvl)}\nLP в замке: ${fmt(cur.lpPct, 2)}%, до разблокировки ${daysTo(LP_UNLOCK, nowMs)} дн.\nВестинг: можно забрать ${fmt(cur.vAvail)} KIIX`;
}

function weeklyText(cur, nowMs, env, lastPost) {
  const up = DATES.map((d) => [d, daysTo(d.date, nowMs)]).filter((x) => x[1] >= 0 && x[1] <= 45).sort((a, b) => a[1] - b[1]);
  let t = "🗓 Недельная сводка Дозора\n\n" + statusText(cur, nowMs);
  t += lastPost ? `\nАвтопост Telegram: последний цикл ${new Date(lastPost * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC` : "\nАвтопост Telegram: данных нет";
  if (up.length) t += "\n\nБлижайшие даты:\n" + up.map((x) => `• ${x[0].date} (через ${x[1]} дн.): ${x[0].text}`).join("\n");
  t += "\n\n✅ 15 минут на неделю: откройте omnikeykiix.com/control.html, нажмите «Обновить» и пролистайте чек-лист.";
  if (env.HW_DONE !== "1") t += "\n🔔 Аппаратный кошелёк (до $100): отложили часть? Нужен до вестинга 06.02.2027.";
  return t;
}

// ---------- владелец: привязка и команды ----------
function same(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

async function pollOwner(env, tg, cur, nowMs, owner, st) {
  const codeOk = !!env.DOZOR_CODE && String(env.DOZOR_CODE).length >= 12;
  st.code = codeOk ? "ok" : (env.DOZOR_CODE ? "short" : "none");
  if (!codeOk && !owner) return owner;
  const off = parseInt((await env.GATE_KV.get("dz:off")) || "0", 10) || 0;
  let r;
  try { r = await tg(env, "getUpdates", { offset: off, timeout: 0, limit: 20, allowed_updates: ["message"] }); } catch { st.tg = "net_error"; return owner; }
  if (r && !r.ok) {
    st.tg = String(r.description || "error").slice(0, 80);
    // на боте мог остаться старый webhook: Worker его не использует, поэтому снимаем, иначе getUpdates не работает
    if (/webhook/i.test(st.tg)) { try { const d = await tg(env, "deleteWebhook", { drop_pending_updates: false }); st.tg += d && d.ok ? " | webhook_deleted" : " | webhook_delete_failed"; } catch {} }
    return owner;
  }
  st.tg = "ok";
  if (!r || !Array.isArray(r.result)) return owner;
  st.upd = r.result.length;
  if (!r.result.length) return owner;
  let next = off;
  for (const u of r.result) {
    next = Math.max(next, u.update_id + 1);
    const m = u.message; if (!m || !m.chat || m.chat.type !== "private" || typeof m.text !== "string") continue;
    const text = m.text.trim(), cid = String(m.chat.id);
    const mm = /^\/(start|pair)(?:@\w+)?\s+(\S+)$/.exec(text);
    if (mm && codeOk && same(mm[2], String(env.DOZOR_CODE).trim())) {
      owner = cid; await env.GATE_KV.put("dz:owner", cid); st.paired = 1;
      try { await tg(env, "deleteMessage", { chat_id: cid, message_id: m.message_id }); } catch {}
      await tg(env, "sendMessage", { chat_id: cid, text: "✅ Дозор подключён. Я буду писать сюда о платежах, продажах пропусков, движениях в пуле и угрозах безопасности.\nКоманды: /status, /help\n\n" + (cur ? statusText(cur, nowMs) : "") });
      continue;
    }
    if (mm && !owner) {
      st.badcode = (st.badcode || 0) + 1;
      await tg(env, "sendMessage", { chat_id: cid, text: codeOk ? "Код не подошёл. Проверьте раскладку (латиница), заглавные буквы и отсутствие пробелов внутри кода." : "Дозор пока не настроен: в Cloudflare нет подходящего секрета DOZOR_CODE (нужно минимум 12 символов)." }).catch(() => {});
      continue;
    }
    if (owner && cid === owner) {
      if (text === "/status") await tg(env, "sendMessage", { chat_id: cid, text: cur ? statusText(cur, nowMs) : "Данные блокчейна сейчас недоступны, повторите через несколько минут." });
      else if (text === "/help" || text === "/start") await tg(env, "sendMessage", { chat_id: cid, text: "Дозор OMNI-KEY. Команды: /status (состояние сейчас), /help. Остальное приходит само." });
    }
  }
  if (next > off) await env.GATE_KV.put("dz:off", String(next));
  return owner;
}

// ---------- главный запуск ----------
export async function runDozor(env, tg, nowMs = Date.now(), deps = {}) {
  if (env.DOZOR === "off" || !env.BOT_TOKEN || !env.GATE_KV) return [];
  const nowS = Math.floor(nowMs / 1000), log = [], st = { t: nowS };
  let cur = null, chainErr = null;
  try { cur = await (deps.read || readChain)(); } catch (e) { chainErr = "chain_error:" + String(e && e.message).slice(0, 60); st.chain = chainErr; }
  let owner = await env.GATE_KV.get("dz:owner");
  try { owner = await pollOwner(env, tg, cur, nowMs, owner, st); } catch (e) { st.poll = String(e && e.message).slice(0, 60); }
  st.owner = !!owner;
  const saveStatus = async () => {
    try {
      const prevSt = JSON.parse((await env.GATE_KV.get("dz:status")) || "null") || {};
      const key = (x) => JSON.stringify({ ...x, t: 0, last: 0 });
      if (key(prevSt) !== key(st) || nowS - (prevSt.t || 0) > 3600) await env.GATE_KV.put("dz:status", JSON.stringify(st));
    } catch {}
  };
  if (!cur) { await saveStatus(); return [chainErr]; }
  const siteOk = await (deps.site || checkSite)();
  const sendPriv = async (text) => { if (!owner) { log.push("priv:no_owner"); return; } try { const r = await tg(env, "sendMessage", { chat_id: owner, text }); log.push(r && r.ok ? "priv:sent" : "priv:fail"); } catch { log.push("priv:error"); } };
  const sendPub = async (text) => { try { const r = await tg(env, "sendMessage", { chat_id: CHANNEL, text, link_preview_options: { is_disabled: true } }); log.push(r && r.ok ? "pub:sent" : "pub:fail"); } catch { log.push("pub:error"); } };

  let prev = null; try { prev = JSON.parse((await env.GATE_KV.get("dz:snap")) || "null"); } catch {}
  const snap = { ...cur, t: nowS, siteBad: 0, lowAt: 0 };
  let dirty = false;
  if (!prev) { dirty = true; log.push("baseline"); }
  else {
    snap.lowAt = prev.lowAt || 0;
    const events = analyze(prev, cur, { publicOn: env.DOZOR_PUBLIC === "on" });
    for (const e of events) { if (e.to === "pub") await sendPub(e.text); else await sendPriv(e.text); }
    if (events.length) dirty = true;
    if (lowGas(prev, cur, nowS)) { await sendPriv(`🪫 Мало газа на кошельке команды: ${fmt(cur.bnb, 5)} BNB. Пополните BNB (сеть BEP-20), иначе нельзя будет подписывать транзакции.`); snap.lowAt = nowS; dirty = true; }
    // сайт: два сбоя подряд (≈20 минут) = тревога
    const bad = siteOk ? 0 : (prev.siteBad || 0) + 1;
    snap.siteBad = bad;
    if (!siteOk && bad === 2) await sendPriv("🌐 Сайт omnikeykiix.com не отвечает уже ~20 минут. Проверьте GitHub Pages и Cloudflare.");
    if (siteOk && (prev.siteBad || 0) >= 2) await sendPriv("🌐 Сайт omnikeykiix.com снова доступен.");
    if (bad !== (prev.siteBad || 0)) dirty = true;
    if (nowS - prev.t >= TH.heartbeatS) dirty = true;
  }

  // ежедневный блок: 07:xx UTC, один раз в сутки
  const d = new Date(nowMs);
  if (d.getUTCHours() === 7 && prev) {
    const day = dayOf(nowMs);
    if (!(await env.GATE_KV.get("dz:day:" + day))) {
      await env.GATE_KV.put("dz:day:" + day, "1", { expirationTtl: 3 * 86400 });
      for (const it of DATES) for (const off of it.offs) {
        if (daysTo(it.date, nowMs) !== off) continue;
        const k = `dz:rem:${it.id}:${off}`;
        if (await env.GATE_KV.get(k)) continue;
        await env.GATE_KV.put(k, "1", { expirationTtl: 90 * 86400 });
        await sendPriv(`⏰ ${off === 0 ? "Сегодня" : "Через " + off + " дн."}: ${it.text}`);
      }
      let lastPost = null; try { const l = JSON.parse((await env.GATE_KV.get("ap:last")) || "null"); lastPost = l && l.t; } catch {}
      if (lastPost && nowS - lastPost > TH.staleAutopostS) await sendPriv("⚠️ Автопостинг в Telegram не публиковал больше 36 часов. Проверьте Cloudflare Workers (cron) и t.me/OMNIKEYKIIX.");
      if (d.getUTCDay() === 1) await sendPriv(weeklyText(cur, nowMs, env, lastPost));
      log.push("daily");
    }
  }
  if (dirty) await env.GATE_KV.put("dz:snap", JSON.stringify(snap));
  await saveStatus();
  return log;
}

export const _test = { analyze, DATES, TH, statusText, weeklyText, lowGas };
