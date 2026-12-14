import React, { useRef, useState, useEffect, useCallback } from 'react'
import { Plus, Minus, RotateCcw, ChevronLeft, ChevronRight, Crosshair } from 'lucide-react'

export function TreeZoomControls({
  zoom = 1,
  setZoom,
  min = 0.3,
  max = 1.6,
  step = 0.1,
  onPanLeft,
  onPanRight,
  onCenter,
  style = {},
}) {
  const handleZoomIn = () => {
    setZoom((prev) => Math.min(max, +(prev + step).toFixed(1)))
  }

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(min, +(prev - step).toFixed(1)))
  }

  const handleReset = () => {
    setZoom(1)
    if (onCenter) onCenter()
  }

  const iconBtnStyle = (disabled = false) => ({
    width: 28,
    height: 28,
    borderRadius: '50%',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    background: disabled ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.08)',
    color: disabled ? 'rgba(255, 255, 255, 0.3)' : '#fff',
    cursor: disabled ? 'not-allowed' : 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.15s ease',
    flexShrink: 0,
  })

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        background: 'rgba(15, 23, 42, 0.92)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(139, 92, 246, 0.45)',
        borderRadius: 24,
        padding: '4px 8px',
        boxShadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
        zIndex: 10,
        flexWrap: 'wrap',
        ...style,
      }}
    >
      {onPanLeft && (
        <button type="button" onClick={onPanLeft} title="Move Left" style={iconBtnStyle(false)}>
          <ChevronLeft size={14} />
        </button>
      )}
      {onCenter && (
        <button type="button" onClick={onCenter} title="Center Tree" style={iconBtnStyle(false)}>
          <Crosshair size={12} />
        </button>
      )}
      {onPanRight && (
        <button type="button" onClick={onPanRight} title="Move Right" style={iconBtnStyle(false)}>
          <ChevronRight size={14} />
        </button>
      )}

      {(onPanLeft || onPanRight || onCenter) && (
        <div style={{ width: 1, height: 18, background: 'rgba(255,255,255,0.14)', margin: '0 2px' }} />
      )}

      <button type="button" onClick={handleZoomOut} disabled={zoom <= min} title="Zoom Out (-)" style={iconBtnStyle(zoom <= min)}>
        <Minus size={13} />
      </button>

      <button
        type="button"
        onClick={handleReset}
        title="Reset Zoom to 100%"
        style={{
          padding: '2px 8px',
          height: 28,
          borderRadius: 14,
          border: '1px solid rgba(139, 92, 246, 0.3)',
          background: 'rgba(139, 92, 246, 0.15)',
          color: '#c084fc',
          fontFamily: 'monospace',
          fontSize: '0.78rem',
          fontWeight: 800,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          minWidth: 54,
          justifyContent: 'center',
          transition: 'all 0.15s ease',
        }}
      >
        <span>{Math.round(zoom * 100)}%</span>
        <RotateCcw size={10} style={{ opacity: 0.7 }} />
      </button>

      <button type="button" onClick={handleZoomIn} disabled={zoom >= max} title="Zoom In (+)" style={iconBtnStyle(zoom >= max)}>
        <Plus size={13} />
      </button>
    </div>
  )
}

/**
 * Unified Genealogy Tree Viewport:
 * - Default always-visible horizontal scrollbar (.elzora-tree-scroll)
 * - Left / Center / Right quick-pan buttons + Zoom In / Out / Reset
 * - Click-and-drag panning across empty canvas space
 * - Avoids flexbox center negative-overflow clipping so both Left & Right legs scroll cleanly
 */
export function TreePanZoomViewport({
  zoom = 1,
  setZoom,
  min = 0.3,
  max = 1.6,
  step = 0.1,
  toolbarLeft = null,
  minHeight = 460,
  maxHeight = '72vh',
  contentKey = '',
  children,
  style = {},
}) {
  const scrollRef = useRef(null)
  const dragState = useRef({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 })
  const [isDragging, setIsDragging] = useState(false)

  const centerScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const targetLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2)
    el.scrollTo({ left: targetLeft, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      const el = scrollRef.current
      if (!el) return
      if (el.scrollWidth > el.clientWidth) {
        el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
      }
    }, 60)
    return () => clearTimeout(timer)
  }, [contentKey, zoom])

  const handlePanBy = (dx) => {
    const el = scrollRef.current
    if (!el) return
    el.scrollBy({ left: dx, behavior: 'smooth' })
  }

  const handleMouseDown = (e) => {
    const tag = e.target?.tagName?.toLowerCase()
    if (['button', 'a', 'input', 'select', 'textarea'].includes(tag) || e.target?.closest?.('button, a')) {
      return
    }
    const el = scrollRef.current
    if (!el) return
    dragState.current = {
      active: true,
      startX: e.pageX - el.offsetLeft,
      startY: e.pageY - el.offsetTop,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    }
    setIsDragging(true)
  }

  const handleMouseMove = (e) => {
    if (!dragState.current.active) return
    const el = scrollRef.current
    if (!el) return
    e.preventDefault()
    const x = e.pageX - el.offsetLeft
    const y = e.pageY - el.offsetTop
    el.scrollLeft = dragState.current.scrollLeft - (x - dragState.current.startX)
    el.scrollTop = dragState.current.scrollTop - (y - dragState.current.startY)
  }

  const stopDrag = () => {
    if (dragState.current.active) {
      dragState.current.active = false
      setIsDragging(false)
    }
  }

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10, ...style }}>
      {/* Fixed Toolbar outside horizontal scroll so controls never move off-screen */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          width: '100%',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {toolbarLeft}
          <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>
            Drag canvas or use ◀ ▶ / scrollbar to move Left &amp; Right
          </span>
        </div>

        <TreeZoomControls
          zoom={zoom}
          setZoom={setZoom}
          min={min}
          max={max}
          step={step}
          onPanLeft={() => handlePanBy(-260)}
          onPanRight={() => handlePanBy(260)}
          onCenter={centerScroll}
        />
      </div>

      {/* Scrollable Tree Canvas */}
      <div
        ref={scrollRef}
        className="elzora-tree-scroll"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={stopDrag}
        onMouseLeave={stopDrag}
        style={{
          width: '100%',
          minHeight,
          maxHeight,
          overflowX: 'scroll',
          overflowY: 'auto',
          cursor: isDragging ? 'grabbing' : 'grab',
          userSelect: isDragging ? 'none' : 'auto',
          borderRadius: 16,
          border: '1px solid rgba(139, 92, 246, 0.2)',
          background: 'rgba(6, 9, 24, 0.45)',
          padding: '20px 24px 28px',
        }}
      >
        <div style={{ display: 'inline-block', minWidth: '100%' }}>
          <div
            style={{
              zoom,
              width: 'max-content',
              margin: '0 auto',
            }}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
