import { ImageResponse } from 'next/og'

export const alt = 'KLIEEN — agendamento para profissionais e clínicas'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #005061 0%, #0a7a8f 45%, #55A5DA 100%)',
          padding: 48,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 28,
            marginBottom: 24,
          }}
        >
          <div
            style={{
              width: 120,
              height: 120,
              borderRadius: 28,
              background: 'rgba(255,255,255,0.95)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 12px 40px rgba(0,0,0,0.2)',
            }}
          >
            <span
              style={{
                fontSize: 72,
                fontWeight: 800,
                color: '#55A5DA',
                fontFamily:
                  'ui-rounded, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
              }}
            >
              K
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span
              style={{
                fontSize: 72,
                fontWeight: 900,
                letterSpacing: -2,
                color: 'white',
                fontFamily:
                  'ui-rounded, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
              }}
            >
              KLIEEN
            </span>
            <span
              style={{
                fontSize: 26,
                fontWeight: 600,
                color: 'rgba(255,255,255,0.88)',
                letterSpacing: 4,
                textTransform: 'uppercase',
              }}
            >
              Simplifique · Agende
            </span>
          </div>
        </div>
        <span
          style={{
            fontSize: 22,
            fontWeight: 500,
            color: 'rgba(255,255,255,0.85)',
            maxWidth: 900,
            textAlign: 'center',
            lineHeight: 1.35,
          }}
        >
          Agenda, WhatsApp e gestão — do profissional solo à clínica
        </span>
      </div>
    ),
    { ...size },
  )
}
