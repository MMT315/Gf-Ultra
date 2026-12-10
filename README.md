# Gf-Mode Pro v2

## فایل‌ها
- `index.html` رابط فارسی و RTL
- `style.css` طراحی واکنش‌گرا، انیمیشن لودینگ و پوسته روشن/تاریک
- `app.js` انتخاب شخصیت، چت، تنظیمات و fallback تصویر
- `data.json` تنظیمات دقیق برنامه، شخصیت‌ها و system prompt هر شخصیت
- `worker.js` پراکسی امن Cloudflare Worker برای GapGPT

## مسیر فایل‌های تصویر
این نسخه تصاویر را از ریشه GitHub Pages می‌خواند:
`https://mmt315.github.io/Gf_pro_data/`

نام فایل‌ها در `data.json`:
- `naz-i.png` و `naz.png`
- `mmd-i.png` و `mmd.png`
- `Fati-i.png` و `Fati.png`

اگر نام واقعی یا حروف بزرگ/کوچک فایل‌ها متفاوت است، مقدارهای `avatar` و `nsfw_image` در `data.json` را اصلاح کنید. GitHub Pages به حروف بزرگ و کوچک حساس است. اگر تصویر آواتار موجود نباشد SVG جایگزین ساخته می‌شود؛ اگر تصویر node موجود نباشد SVG با برچسب NSFW نمایش داده می‌شود.

## اتصال GapGPT با Cloudflare Worker

**توکن GT را هرگز در `app.js`، `data.json` یا هر فایل عمومی GitHub قرار ندهید.** توکن فقط باید به‌عنوان Secret در Cloudflare Worker تنظیم شود.

1. یک Worker بسازید و محتوای `worker.js` را در آن قرار دهید.
2. در تنظیمات Worker یک Secret با نام دقیق `GT` ایجاد کنید و توکن GapGPT را در آن قرار دهید.
3. یک متغیر متنی به نام `GAPGPT_API_URL` اضافه کنید. مقدار آن باید URL دقیق endpoint سازگار با Chat Completions باشد که از مستندات GapGPT یا پنل حساب خود دریافت می‌کنید.
4. متغیر `ALLOWED_ORIGIN` را روی `https://mmt315.github.io` بگذارید.
5. Worker را منتشر کنید.
6. در `data.json` مقدار `app.api.endpoint` را به `https://YOUR-WORKER.workers.dev/chat` تغییر دهید.

با Wrangler:
```bash
npx wrangler secret put GT
npx wrangler deploy
```

Worker فرض می‌کند endpoint upstream از قالب OpenAI Chat Completions پشتیبانی می‌کند و هدر `Authorization: Bearer <GT>` را می‌پذیرد. اگر مستندات GapGPT نام هدر، قالب درخواست یا ساختار پاسخ متفاوتی اعلام می‌کند، بخش fetch در `worker.js` باید مطابق همان مستندات تنظیم شود. URL endpoint را حدس نزده‌ایم.

## انتشار در GitHub Pages
فایل‌های فرانت‌اند (`index.html`, `style.css`, `app.js`, `data.json`) را در ریشه repository منتشر کنید. Worker باید جداگانه روی Cloudflare اجرا شود. پس از انتشار، کش مرورگر را پاک یا hard refresh کنید.

## نکته امنیتی
در نسخه پایه، پروفایل و تنظیمات فقط در حافظه صفحه باقی می‌مانند و با refresh پاک می‌شوند. برای نگهداری دائمی باید به backend حساب کاربری متصل شوند. اعتبارسنجی origin به‌تنهایی جایگزین احراز هویت و rate limiting نیست؛ برای انتشار عمومی، محدودیت نرخ و کنترل سوءاستفاده را در Worker اضافه کنید.
