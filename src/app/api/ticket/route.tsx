import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { NextRequest } from 'next/server'

/**
 * Personalised entry ticket as a PNG, e.g.
 *   /api/ticket?e=hannover-3001&name=Олена
 *
 * Public on purpose: a flow's `send_media` node passes this URL to
 * Meta, which fetches the image at send time. Only the guest name is
 * free text (trimmed, length-capped); everything else on the ticket
 * comes from the fixed event list below, so the endpoint cannot be
 * used to render arbitrary wording on a branded image.
 */
export const runtime = 'nodejs'

interface TicketEvent {
  label: string
  title: string
  when: string
  where: string
  programme: string
  note: string
  host: string
}

const EVENTS: Record<string, TicketEvent> = {
  'hannover-3001': {
    label: 'КВИТОК · ВХІД БЕЗКОШТОВНИЙ',
    title: 'Як влаштовані гроші в Німеччині',
    when: 'Субота, 30 січня 2027 · 11:00',
    where: 'Hildesheimer Straße 140, 30173 Hannover',
    programme: 'Три листи січня · кава і пиріг',
    note: 'Покажи цей квиток на вході',
    host: 'Сергій Титарчук · Фінансовий архітектор в Європі',
  },
}

const DEFAULT_EVENT = 'hannover-3001'
const MAX_NAME = 40

const C = {
  bg: '#070E1C',
  bg2: '#0F2347',
  gold: '#C9A84C',
  text: '#EDEFF3',
  muted: '#9AA3B5',
  paper: '#F5F5F7',
  ink: '#0B1220',
  line: '#D3D8E1',
  inkMuted: '#5A6373',
}

const fontRegular = readFile(join(process.cwd(), 'assets/ticket/Inter-Regular.otf'))
const fontSemiBold = readFile(join(process.cwd(), 'assets/ticket/Inter-SemiBold.otf'))

function cleanName(raw: string | null): string {
  const name = (raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!name) return 'Гість'
  return name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1)}…` : name
}

function nameSize(name: string): number {
  if (name.length <= 12) return 104
  if (name.length <= 20) return 80
  if (name.length <= 30) return 60
  return 48
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const event = EVENTS[params.get('e') ?? DEFAULT_EVENT] ?? EVENTS[DEFAULT_EVENT]
  const name = cleanName(params.get('name'))

  try {
    const [regular, semiBold] = await Promise.all([fontRegular, fontSemiBold])
    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            padding: '84px 72px 72px',
            backgroundColor: C.bg,
            backgroundImage: `radial-gradient(circle at 50% 38%, ${C.bg2} 0%, ${C.bg} 72%)`,
            color: C.text,
            fontFamily: 'Inter',
          }}
        >
          <div style={{ display: 'flex', fontSize: 28, fontWeight: 600, letterSpacing: 4, color: C.muted }}>
            {event.label}
          </div>
          <div
            style={{
              display: 'flex',
              marginTop: 28,
              fontSize: 76,
              fontWeight: 600,
              lineHeight: 1.1,
              letterSpacing: -2,
            }}
          >
            {event.title}
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              flexGrow: 1,
              marginTop: 56,
              borderRadius: 36,
              backgroundColor: C.paper,
              color: C.ink,
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', padding: '56px 60px 44px' }}>
              <div style={{ display: 'flex', fontSize: 30, color: C.inkMuted }}>Гість</div>
              <div
                style={{
                  display: 'flex',
                  marginTop: 10,
                  fontSize: nameSize(name),
                  fontWeight: 600,
                  lineHeight: 1.1,
                  letterSpacing: -2,
                }}
              >
                {name}
              </div>
            </div>

            <div style={{ display: 'flex', margin: '0 60px', borderTop: `3px dashed ${C.line}` }} />

            <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, padding: '44px 60px' }}>
              <div style={{ display: 'flex', fontSize: 30, color: C.inkMuted }}>Коли</div>
              <div style={{ display: 'flex', marginTop: 8, fontSize: 46, fontWeight: 600, letterSpacing: -1 }}>
                {event.when}
              </div>
              <div style={{ display: 'flex', marginTop: 40, fontSize: 30, color: C.inkMuted }}>Де</div>
              <div style={{ display: 'flex', marginTop: 8, fontSize: 40, fontWeight: 600, letterSpacing: -1 }}>
                {event.where}
              </div>
              <div style={{ display: 'flex', marginTop: 40, fontSize: 30, color: C.inkMuted }}>Що буде</div>
              <div style={{ display: 'flex', marginTop: 8, fontSize: 40, fontWeight: 600, letterSpacing: -1 }}>
                {event.programme}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                padding: '36px 40px',
                backgroundColor: C.gold,
                fontSize: 40,
                fontWeight: 600,
                letterSpacing: -1,
              }}
            >
              {event.note}
            </div>
          </div>

          <div style={{ display: 'flex', marginTop: 40, fontSize: 30, color: C.muted }}>{event.host}</div>
        </div>
      ),
      {
        width: 1080,
        height: 1350,
        fonts: [
          { name: 'Inter', data: regular, weight: 400, style: 'normal' },
          { name: 'Inter', data: semiBold, weight: 600, style: 'normal' },
        ],
        headers: { 'Cache-Control': 'public, max-age=3600' },
      },
    )
  } catch (error) {
    console.error('[ticket] render failed', error)
    return new Response('Failed to generate the ticket', { status: 500 })
  }
}
