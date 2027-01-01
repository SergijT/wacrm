/**
 * Short, readable invitation link for the Hannover event:
 *
 *   /hannover            → registration without a referrer
 *   /hannover/vladyslav  → registration credited to "Vladyslav"
 *
 * Team members share their own link. The page shows the event and one
 * button that opens WhatsApp with the start word (plus the referrer's
 * name) already typed in, so the flow and the lead sheet can tell who
 * brought the guest. It is a plain HTML response on purpose: messengers
 * read the Open Graph tags for a preview card, and the page needs none
 * of the app's scripts.
 */
const WHATSAPP_NUMBER = '4922039897021'
const START_WORD = 'Ганновер'
const TITLE = 'Як влаштовані гроші в Німеччині'
const DESCRIPTION =
  'Безкоштовна зустріч українською. Субота, 30 січня, 11:00, Ганновер. Лише 20 місць.'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** "vladyslav" → "Vladyslav", "natalia-k" → "Natalia K". Empty when unusable. */
function referrerName(segments: string[] | undefined): string {
  const raw = (segments?.[0] ?? '').replace(/[-_.]+/g, ' ')
  const cleaned = raw
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30)
  return cleaned
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ ref?: string[] }> },
) {
  const { ref } = await params
  const name = referrerName(ref)
  const text = name ? `${START_WORD} ${name}` : START_WORD
  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`
  const origin = new URL(request.url).origin
  const image = `${origin}/api/ticket?e=hannover-3001&name=${encodeURIComponent("Твоє ім'я")}`

  const html = `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(TITLE)} · 30 січня, Ганновер</title>
<meta name="description" content="${escapeHtml(DESCRIPTION)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(TITLE)}">
<meta property="og:description" content="${escapeHtml(DESCRIPTION)}">
<meta property="og:image" content="${escapeHtml(image)}">
<meta name="robots" content="noindex">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{min-height:100vh;display:flex;justify-content:center;background:#070E1C;background-image:radial-gradient(circle at 50% 30%,#0F2347 0%,#070E1C 72%);color:#EDEFF3;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Inter,sans-serif;padding:40px 24px}
main{width:100%;max-width:440px;display:flex;flex-direction:column}
.label{font-size:13px;font-weight:600;letter-spacing:.14em;color:#9AA3B5;text-transform:uppercase}
h1{margin-top:14px;font-size:38px;line-height:1.1;font-weight:600;letter-spacing:-.02em}
.card{margin-top:28px;border-radius:22px;background:#F5F5F7;color:#0B1220;overflow:hidden}
.rows{padding:26px 26px 22px;display:grid;gap:18px}
.rows span{display:block;font-size:14px;color:#5A6373}
.rows b{display:block;margin-top:3px;font-size:20px;font-weight:600;letter-spacing:-.01em}
.btn{display:block;padding:20px;background:#C9A84C;color:#0B1220;text-align:center;text-decoration:none;font-size:20px;font-weight:700;letter-spacing:-.01em}
.hint{margin-top:18px;font-size:15px;line-height:1.45;color:#9AA3B5}
.host{margin-top:28px;padding-top:18px;border-top:1px solid rgba(255,255,255,.14);font-size:15px;color:#9AA3B5}
.host b{display:block;color:#EDEFF3;font-size:17px;font-weight:600;margin-bottom:3px}
</style>
</head>
<body>
<main>
<p class="label">Безкоштовна зустріч · Ганновер</p>
<h1>${escapeHtml(TITLE)}</h1>
<div class="card">
<div class="rows">
<div><span>Коли</span><b>Субота, 30 січня · 11:00</b></div>
<div><span>Де</span><b>Hildesheimer Straße 140, Hannover</b></div>
<div><span>Що буде</span><b>Три листи січня · кава і пиріг</b></div>
</div>
<a class="btn" href="${escapeHtml(whatsappUrl)}">Записатися у WhatsApp</a>
</div>
<p class="hint">Відкриється WhatsApp з готовим повідомленням. Просто надішли його, і місце за тобою. Місць лише 20.</p>
<div class="host"><b>Сергій Титарчук</b>Фінансовий архітектор в Європі${name ? ` · запрошує ${escapeHtml(name)}` : ''}</div>
</main>
</body>
</html>`

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  })
}
