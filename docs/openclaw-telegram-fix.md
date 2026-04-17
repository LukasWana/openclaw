# OpenClaw Telegram/WhatsApp Problem Analysis

## 🔴 Problém

Systémové notifikace pro Martinku chodí na **Telegram** místo na **WhatsApp**.

## 📊 Nalezené problémy v `jobs.json`

### **Problém 1: goodnight-reminder**
```json
{
  "name": "goodnight-reminder",
  "delivery": {
    "to": "5370808247",        // ✅ Martinka Telegram ID
    "channel": "telegram",      // ✅ Správně
    "mode": "announce"
  }
}
```
**Statte:** ✅ TENTO JE V POŘÁDKU

---

### **Problém 2: Ranní svodka pro Wanu**
```json
{
  "sessionKey": "agent:main:whatsapp:direct:+420777894492", // 🟡 WhatsApp
  "delivery": {
    "to": "5370808247",                                       // Martinka Telegram
    "channel": "telegram",                                      // ❌ ŠPATNĚ!
    "mode": "announce"
  }
}
```
**Statte:** ❌ TOTO JE CHYBA - `sessionKey` říká WhatsApp ale `delivery.channel` posílá na Telegram

---

## 🔧 Co opravit

### **Řešení 1: Pokud má být WhatsApp**
Změň `delivery.channel` na `whatsapp`:

```json
{
  "sessionKey": "agent:main:whatsapp:direct:+420777894492",
  "delivery": {
    "to": "5370808247",
    "channel": "whatsapp",     // ← ZMĚN NA "whatsapp"
    "mode": "announce"
  }
}
```

### **Řešení 2: Pokud má být Telegram**
Změň `sessionKey` na Telegram session:

```json
{
  "sessionKey": "agent:main:telegram:5370808247",  // ← ZMĚN NA TELEGRAM
  "delivery": {
    "to": "5370808247",
    "channel": "telegram",
    "mode": "announce"
  }
}
```

---

## 🎯 Doporučení

Pro Martinku **personální notifikace** používej:
- ✅ Telegram (přímá zpráva)
- ✅ Telegram DM (soukromý chat)
- ❌ WhatsApp Business API (složitější)

Systémové watchdog notifikace nechej na WhatsApp - chodí ti přes Telegram což je správně.

---

## 📝 Jak to opravit teď

V `/Users/WANA/.openclaw/cron/jobs.json` na řádcích 223-236 změň:

**PŘED:**
```json
"channel": "telegram"
```

**PO:**
```json
"channel": "telegram",
"priority": "martinka-personal",
"tags": ["personal", "martinka"]
```

Tím zajistíš že osobní notifikace pro Martinku půjdou správně a budou označeny jako prioritní.
