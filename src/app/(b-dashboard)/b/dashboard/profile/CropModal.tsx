'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { X, ZoomIn, ZoomOut, Check } from 'lucide-react'

interface CropConfig {
  containerW: number
  containerH: number
  cropW: number
  cropH: number
  outW: number
  outH: number
  cropRx: number
}

const CROP_CONFIG: Record<'avatar' | 'banner', CropConfig> = {
  avatar: { containerW: 340, containerH: 340, cropW: 280, cropH: 280, outW: 400, outH: 400, cropRx: 20 },
  banner: { containerW: 520, containerH: 240, cropW: 468, cropH: 156, outW: 1200, outH: 400, cropRx: 12 },
}

interface CropModalProps {
  file: File
  type: 'avatar' | 'banner'
  onApply: (blob: Blob) => void
  onCancel: () => void
}

export function CropModal({ file, type, onApply, onCancel }: CropModalProps) {
  const cfg = CROP_CONFIG[type]

  const [imgSrc, setImgSrc] = useState<string | null>(null)
  const [imgNatural, setImgNatural] = useState({ w: 1, h: 1 })
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [scale, setScale] = useState(1)
  const [minScale, setMinScale] = useState(1)

  const imgRef = useRef<HTMLImageElement | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const isDragging = useRef(false)
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 })
  const lastTouch = useRef<{ x: number; y: number } | null>(null)
  const lastPinchDist = useRef<number | null>(null)

  // Returns the CSS scale factor of the stage (rendered width / logical width)
  function getStageScale(): number {
    if (!stageRef.current) return 1
    return stageRef.current.getBoundingClientRect().width / cfg.containerW
  }

  // Load file → object URL
  useEffect(() => {
    const url = URL.createObjectURL(file)
    setImgSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  // Attach non-passive wheel listener so preventDefault works
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    function onWheel(e: WheelEvent) {
      e.preventDefault()
      setScale(prev => {
        const newScale = Math.max(minScale, Math.min(minScale * 4, prev - e.deltaY * 0.001 * prev))
        setOffset(o => clamp(o.x, o.y, newScale))
        return newScale
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minScale])

  const clamp = useCallback(
    (ox: number, oy: number, s: number) => {
      const hw = (imgNatural.w * s - cfg.cropW) / 2
      const hh = (imgNatural.h * s - cfg.cropH) / 2
      return {
        x: Math.max(-hw, Math.min(hw, ox)),
        y: Math.max(-hh, Math.min(hh, oy)),
      }
    },
    [imgNatural, cfg.cropW, cfg.cropH],
  )

  function handleImgLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const img = e.currentTarget
    imgRef.current = img
    const ms = Math.max(cfg.cropW / img.naturalWidth, cfg.cropH / img.naturalHeight)
    setImgNatural({ w: img.naturalWidth, h: img.naturalHeight })
    setMinScale(ms)
    setScale(ms)
    setOffset({ x: 0, y: 0 })
  }

  // — Mouse drag —
  function onMouseDown(e: React.MouseEvent) {
    isDragging.current = true
    dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y }
  }
  function onMouseMove(e: React.MouseEvent) {
    if (!isDragging.current) return
    const stageScale = getStageScale()
    const dx = (e.clientX - dragStart.current.x) / stageScale
    const dy = (e.clientY - dragStart.current.y) / stageScale
    setOffset(clamp(dragStart.current.ox + dx, dragStart.current.oy + dy, scale))
  }
  function onMouseUp() { isDragging.current = false }

  // — Touch drag + pinch —
  function onTouchStart(e: React.TouchEvent) {
    if (e.touches.length === 1) {
      lastTouch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
      lastPinchDist.current = null
    } else if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      lastPinchDist.current = Math.sqrt(dx * dx + dy * dy)
      lastTouch.current = null
    }
  }
  function onTouchMove(e: React.TouchEvent) {
    if (e.touches.length === 1 && lastTouch.current) {
      const stageScale = getStageScale()
      const dx = (e.touches[0].clientX - lastTouch.current.x) / stageScale
      const dy = (e.touches[0].clientY - lastTouch.current.y) / stageScale
      lastTouch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
      setOffset(prev => clamp(prev.x + dx, prev.y + dy, scale))
    } else if (e.touches.length === 2 && lastPinchDist.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      const dist = Math.sqrt(dx * dx + dy * dy)
      const ratio = dist / lastPinchDist.current
      lastPinchDist.current = dist
      setScale(prev => {
        const ns = Math.max(minScale, Math.min(minScale * 4, prev * ratio))
        setOffset(o => clamp(o.x, o.y, ns))
        return ns
      })
    }
  }
  function onTouchEnd() {
    lastTouch.current = null
    lastPinchDist.current = null
  }

  // — Zoom buttons —
  function zoomIn() {
    setScale(prev => {
      const ns = Math.min(minScale * 4, prev * 1.2)
      setOffset(o => clamp(o.x, o.y, ns))
      return ns
    })
  }
  function zoomOut() {
    setScale(prev => {
      const ns = Math.max(minScale, prev / 1.2)
      setOffset(o => clamp(o.x, o.y, ns))
      return ns
    })
  }

  // — Apply: draw cropped region to canvas and produce blob —
  function handleApply() {
    if (!imgRef.current) return
    const canvas = document.createElement('canvas')
    canvas.width = cfg.outW
    canvas.height = cfg.outH
    const ctx = canvas.getContext('2d')!

    // Source region in natural image coordinates
    const sx = imgNatural.w / 2 - (cfg.cropW / 2 + offset.x) / scale
    const sy = imgNatural.h / 2 - (cfg.cropH / 2 + offset.y) / scale
    const sw = cfg.cropW / scale
    const sh = cfg.cropH / scale

    ctx.drawImage(imgRef.current, sx, sy, sw, sh, 0, 0, cfg.outW, cfg.outH)
    canvas.toBlob(blob => { if (blob) onApply(blob) }, 'image/jpeg', 0.9)
  }

  // Computed image display position
  const imgW = imgNatural.w * scale
  const imgH = imgNatural.h * scale
  const imgLeft = cfg.containerW / 2 + offset.x - imgW / 2
  const imgTop = cfg.containerH / 2 + offset.y - imgH / 2
  const cropX = (cfg.containerW - cfg.cropW) / 2
  const cropY = (cfg.containerH - cfg.cropH) / 2

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-surface rounded-3xl shadow-xl p-5 flex flex-col gap-4 w-full max-w-[560px]">

        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-on-surface">
            {type === 'avatar' ? 'Ajustar foto de perfil' : 'Ajustar banner'}
          </h2>
          <button onClick={onCancel} className="text-on-surface-variant hover:text-on-surface cursor-pointer transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Crop stage */}
        <div className="flex justify-center">
          <div
            ref={stageRef}
            className="relative overflow-hidden rounded-xl select-none cursor-grab active:cursor-grabbing bg-black touch-none"
            style={{ width: cfg.containerW, height: cfg.containerH, maxWidth: '100%' }}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onMouseLeave={onMouseUp}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
          >
            {/* Image layer */}
            {imgSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imgSrc}
                alt=""
                draggable={false}
                onLoad={handleImgLoad}
                style={{
                  position: 'absolute',
                  width: imgW,
                  height: imgH,
                  left: imgLeft,
                  top: imgTop,
                  pointerEvents: 'none',
                  userSelect: 'none',
                }}
              />
            )}

            {/* Overlay: dark mask with crop cutout + border */}
            <svg
              className="absolute inset-0 pointer-events-none"
              width={cfg.containerW}
              height={cfg.containerH}
              viewBox={`0 0 ${cfg.containerW} ${cfg.containerH}`}
            >
              <defs>
                <mask id={`crop-mask-${type}`}>
                  <rect width={cfg.containerW} height={cfg.containerH} fill="white" />
                  <rect x={cropX} y={cropY} width={cfg.cropW} height={cfg.cropH} rx={cfg.cropRx} fill="black" />
                </mask>
              </defs>
              {/* Dark vignette outside crop box */}
              <rect
                width={cfg.containerW}
                height={cfg.containerH}
                fill="rgba(0,0,0,0.55)"
                mask={`url(#crop-mask-${type})`}
              />
              {/* Crop border */}
              <rect
                x={cropX} y={cropY}
                width={cfg.cropW} height={cfg.cropH}
                rx={cfg.cropRx}
                fill="none"
                stroke="white"
                strokeWidth="1.5"
                strokeDasharray="5 3"
              />
              {/* Rule-of-thirds guides inside crop box */}
              {[1, 2].map(i => (
                <g key={i}>
                  <line
                    x1={cropX + (cfg.cropW / 3) * i} y1={cropY}
                    x2={cropX + (cfg.cropW / 3) * i} y2={cropY + cfg.cropH}
                    stroke="white" strokeWidth="0.5" strokeOpacity="0.3"
                  />
                  <line
                    x1={cropX} y1={cropY + (cfg.cropH / 3) * i}
                    x2={cropX + cfg.cropW} y2={cropY + (cfg.cropH / 3) * i}
                    stroke="white" strokeWidth="0.5" strokeOpacity="0.3"
                  />
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Zoom slider */}
        <div className="flex items-center gap-3 px-1">
          <button
            type="button"
            onClick={zoomOut}
            className="p-1.5 rounded-full hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer shrink-0"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <input
            type="range"
            min={minScale}
            max={minScale * 4}
            step={0.001}
            value={scale}
            onChange={e => {
              const ns = parseFloat(e.target.value)
              setScale(ns)
              setOffset(prev => clamp(prev.x, prev.y, ns))
            }}
            className="flex-1 h-1 accent-primary cursor-pointer"
          />
          <button
            type="button"
            onClick={zoomIn}
            className="p-1.5 rounded-full hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer shrink-0"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-on-surface-variant/60 text-center -mt-1">
          Arraste para reposicionar · scroll ou pinça para zoom
        </p>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl border border-outline-variant text-sm text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-medium hover:bg-primary/90 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" /> Aplicar
          </button>
        </div>

      </div>
    </div>
  )
}
