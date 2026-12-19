# Orla Client ⚔️

## ⬇️ הורדה
**[הורדת Orla Client ל-Windows](https://github.com/BlockyTales1235/Slomperi/releases/latest)**: מורידים את `OrlaClient-Windows.zip`, מחלצים ומריצים את `Orla Client.exe`.
אם Windows מציג אזהרה, לוחצים "More info" ואז "Run anyway" (הקובץ לא חתום דיגיטלית).

Orla Client הוא לאנצר Minecraft ל-PvP. הוא בנוי ב-Electron.

## מה יש בו
- **התחברות רשמית עם Microsoft**: ההתחברות נשמרת בין הפעלות, מוצפנת במערכת ההפעלה.
- **הורדת Java אוטומטית**: Java 8, 17 או 21, לפי הגרסה שבחרת (Eclipse Temurin).
- **כל גרסאות Minecraft**: הגרסאות הפופולריות ל-PvP (1.8.9, 1.12.2, 1.16.5, 1.20.1) מופיעות ראשונות.
- **Fabric בלחיצה אחת**: Fabric עובד מגרסה 1.14 ומעלה.
- **עמוד מודים**: רשימת מודים מומלצים ל-PvP (Sodium, Xaero's Minimap, מפת עולם, Zoomify, AppleSkin ועוד), חיפוש בכל מודי ה-Fabric ב-[Modrinth](https://modrinth.com), התקנה בלחיצה אחת עם התלויות (כמו Fabric API), הפעלה, כיבוי ומחיקה של מודים, והוספה של קבצי `.jar` משלך.
- **דגלי JVM ל-PvP**: G1GC עם הפסקות קצרות, כדי שה-FPS יקפוץ פחות.
- **הגדרות**: זיכרון (RAM), רזולוציה, מסך מלא, נתיב Java מותאם וארגומנטים נוספים.
- **קונסול חי**: רואים בו את הלוגים של המשחק.
- המשחק נשמר בתיקייה `%APPDATA%\.orlaclient`, נפרדת מה-Minecraft הרגיל. לכל גרסה יש תיקייה משלה (`instances/<גרסה>`), כך שמודים של גרסאות שונות לא מתערבבים.

## איך מריצים
צריך [Node.js](https://nodejs.org) גרסה 18 ומעלה.

```bash
npm install
```

```bash
npm start
```

## איך בונים קובץ התקנה (.exe)
```bash
npm run dist:win
```
קובץ ההתקנה יופיע בתיקייה `dist/`. כדאי לבנות על Windows.

## מבנה
```
src/main.js            תהליך ראשי: התחברות, הפעלת המשחק, הגדרות
src/java.js            הורדה וחילוץ של Java
src/versions.js        רשימת גרסאות והתקנת Fabric
src/mods.js            חיפוש והתקנה של מודים מ-Modrinth
src/preload.js         גשר בין הממשק לתהליך הראשי
src/renderer/          הממשק (HTML/CSS/JS)
build/icon.png         אייקון
```

> צריך חשבון Minecraft Java קנוי כדי לשחק.
