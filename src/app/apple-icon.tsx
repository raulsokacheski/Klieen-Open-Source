import { ImageResponse } from 'next/og'

/** Ícone para “Adicionar à tela inicial” / Safari (PNG). */
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(145deg, #005061 0%, #55A5DA 100%)',
          borderRadius: 36,
        }}
      >
        <span
          style={{
            fontSize: 112,
            fontWeight: 800,
            color: 'white',
            fontFamily:
              'ui-rounded, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            lineHeight: 1,
          }}
        >
          K
        </span>
      </div>
    ),
    { ...size },
  )
}
