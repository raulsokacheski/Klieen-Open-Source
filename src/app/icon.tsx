import { ImageResponse } from 'next/og'

/** Favicon PNG — compatível com abas e crawlers que ignoram SVG. */
export const size = { width: 32, height: 32 }
export const contentType = 'image/png'

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#55A5DA',
          borderRadius: 6,
        }}
      >
        <span
          style={{
            fontSize: 20,
            fontWeight: 800,
            color: 'white',
            fontFamily:
              'ui-rounded, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            marginTop: -2,
          }}
        >
          K
        </span>
      </div>
    ),
    { ...size },
  )
}
