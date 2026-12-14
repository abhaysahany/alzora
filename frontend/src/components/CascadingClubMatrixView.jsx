import { useState, useEffect, useCallback, useMemo } from 'react'
import { createPublicClient, http, isAddress } from 'viem'
import { bsc, bscTestnet } from 'viem/chains'
import { useChainId } from 'wagmi'
import {
  Trophy,
  Award,
  Layers,
  Users,
  CheckCircle2,
  Lock,
  RefreshCw,
  Sparkles,
  Search,
  PlusCircle,
  GitBranch,
  Target,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { TreePanZoomViewport } from './TreeZoomControls'
import { getRpcUrl, getContractAddresses, ELZORA_GATEWAY_ABI, ELZORA_MAIN_ABI } from '../web3/contracts'
import { useAdminMembers } from '../hooks/useAdminMembers'
import {
  CLUB_MATRIX_CONFIGS,
  fetchGlobalClubPoolState,
  buildGlobalPoolTreeForRank,
} from '../utils/clubTreeCalculator'

export { CLUB_MATRIX_CONFIGS }

function GlobalPoolNodeCard({
  node,
  activeRankIdx,
  onFocusNode,
}) {
  if (!node) return null

  if (node.isSummaryEmpty) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div
          style={{
            width: 146,
            minHeight: 102,
            borderRadius: 14,
            padding: 10,
            background: 'rgba(15, 23, 42, 0.35)',
            border: '1.5px dashed rgba(148, 163, 184, 0.25)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            gap: 4,
          }}
        >
          <PlusCircle size={16} color="#64748b" />
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8' }}>
            +{node.remainingHidden} More Slots
          </div>
          <div style={{ fontSize: '0.62rem', color: '#64748b' }}>
            Empty Global Queue
          </div>
        </div>
      </div>
    )
  }

  if (node.isEmpty) {
    const isNext = Boolean(node.isNextGlobalSlot)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div
          style={{
            width: 146,
            minHeight: 102,
            borderRadius: 14,
            padding: 10,
            background: isNext
              ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.16), rgba(15, 23, 42, 0.9))'
              : 'rgba(15, 23, 42, 0.45)',
            border: isNext
              ? '1.5px dashed #fbbf24'
              : '1.5px dashed rgba(148, 163, 184, 0.25)',
            boxShadow: isNext ? '0 0 18px rgba(245, 158, 11, 0.2)' : 'none',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            gap: 4,
          }}
        >
          <PlusCircle size={17} color={isNext ? '#fbbf24' : '#64748b'} />
          <div style={{ fontSize: '0.7rem', fontWeight: 800, color: isNext ? '#fde68a' : '#94a3b8' }}>
            #{node.positionNumber} · Slot {node.slotNumberUnderParent}
          </div>
          <div style={{ fontSize: '0.63rem', color: isNext ? '#fbbf24' : '#64748b', lineHeight: 1.3 }}>
            {isNext ? 'Next Global Entry' : `Under #${node.parentPoolPosition}`}
          </div>
        </div>
      </div>
    )
  }

  const activeCfg = CLUB_MATRIX_CONFIGS[activeRankIdx] || CLUB_MATRIX_CONFIGS[0]
  const isRootNode = node.depth === 0

  let borderColor = 'rgba(148, 163, 184, 0.28)'
  let bgGrad = 'linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(10, 14, 34, 0.95))'
  if (node.isFocusUser) {
    borderColor = activeCfg.color
    bgGrad = 'linear-gradient(135deg, rgba(30, 41, 59, 0.98), rgba(15, 23, 42, 0.98))'
  } else if (node.completed) {
    borderColor = 'rgba(34, 197, 94, 0.65)'
    bgGrad = 'linear-gradient(135deg, rgba(34, 197, 94, 0.14), rgba(15, 23, 42, 0.95))'
  } else if (node.isHead || node.filledCount > 0) {
    borderColor = 'rgba(245, 158, 11, 0.6)'
    bgGrad = 'linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(15, 23, 42, 0.95))'
  }

  const children = node.children || []
  const showChildren = children.length > 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div
        style={{
          width: isRootNode ? 230 : 162,
          borderRadius: 14,
          padding: isRootNode ? '12px 14px' : '9px 10px',
          background: bgGrad,
          border: `${node.isFocusUser ? 2 : 1.5}px solid ${borderColor}`,
          boxShadow: node.isFocusUser ? `0 0 24px ${borderColor}33` : '0 6px 16px rgba(0,0,0,0.35)',
          textAlign: 'center',
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, marginBottom: 6 }}>
          <span
            style={{
              fontSize: '0.62rem',
              fontWeight: 900,
              padding: '2px 6px',
              borderRadius: 6,
              background: node.isFocusUser ? 'rgba(56, 189, 248, 0.22)' : 'rgba(255,255,255,0.08)',
              color: node.isFocusUser ? '#38bdf8' : '#cbd5e1',
            }}
          >
            #{node.positionNumber}{node.isFocusUser ? ' · YOU' : ''}
          </span>

          {node.isHead ? (
            <span
              style={{
                fontSize: '0.58rem',
                fontWeight: 900,
                padding: '2px 6px',
                borderRadius: 6,
                background: 'rgba(245, 158, 11, 0.22)',
                color: '#fbbf24',
              }}
            >
              FILLING HEAD
            </span>
          ) : node.completed ? (
            <span
              style={{
                fontSize: '0.58rem',
                fontWeight: 900,
                padding: '2px 6px',
                borderRadius: 6,
                background: 'rgba(34, 197, 94, 0.2)',
                color: '#4ade80',
              }}
            >
              DONE ✓
            </span>
          ) : null}
        </div>

        <div style={{ fontSize: '0.82rem', fontWeight: 900, color: '#facc15', fontFamily: 'monospace' }}>
          {node.memberId || 'ELZ---'}
        </div>
        <div style={{ fontSize: '0.67rem', color: '#94a3b8', fontFamily: 'monospace', marginBottom: 6 }}>
          {node.address ? `${node.address.slice(0, 6)}...${node.address.slice(-4)}` : '0x...'}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '4px 8px',
            borderRadius: 6,
            background: node.completed ? 'rgba(34, 197, 94, 0.16)' : 'rgba(255,255,255,0.05)',
            color: node.completed ? '#4ade80' : '#cbd5e1',
            fontSize: '0.68rem',
            fontWeight: 800,
          }}
        >
          <span>{activeCfg.name} Slots</span>
          <span>{node.filledCount}/{node.arity}</span>
        </div>

        {!isRootNode && (
          <button
            type="button"
            onClick={() => onFocusNode(node.address)}
            style={{
              marginTop: 7,
              width: '100%',
              padding: '4px 6px',
              borderRadius: 6,
              border: '1px solid rgba(139, 92, 246, 0.35)',
              background: 'rgba(139, 92, 246, 0.14)',
              color: '#c4b5fd',
              fontSize: '0.64rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Focus Pool View ↓
          </button>
        )}
      </div>

      {showChildren && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ width: 2, height: 18, background: 'rgba(148, 163, 184, 0.35)' }} />
          <div style={{ display: 'flex', gap: children.length > 4 ? 10 : 18, position: 'relative' }}>
            {children.length > 1 && (
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: `${100 / (children.length * 2)}%`,
                  right: `${100 / (children.length * 2)}%`,
                  height: 2,
                  background: 'rgba(148, 163, 184, 0.35)',
                }}
              />
            )}
            {children.map((childNode, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ width: 2, height: 16, background: 'rgba(148, 163, 184, 0.35)' }} />
                <GlobalPoolNodeCard
                  node={childNode}
                  activeRankIdx={activeRankIdx}
                  onFocusNode={onFocusNode}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function CascadingClubMatrixView({
  targetAddress,
  onSelectMember,
  onExploreBinaryTree,
  showSearch = false,
  title = '8 Cascading Club Matrices',
  isAdmin = false,
}) {
  const chainId = useChainId()
  const activeChainId = Number(chainId) === 97 ? 97 : 56
  const activeChain = activeChainId === 97 ? bscTestnet : bsc
  const rpcUrl = getRpcUrl(activeChainId)
  const CONTRACT_ADDRESSES = getContractAddresses(activeChainId)

  const { members } = useAdminMembers()

  const [activeRankIdx, setActiveRankIdx] = useState(0)
  const [treeDepthLimit, setTreeDepthLimit] = useState(3)
  const [zoom, setZoom] = useState(0.95)
  const [loading, setLoading] = useState(false)
  const [showRoadmapTable, setShowRoadmapTable] = useState(true)
  const [downlineFilter, setDownlineFilter] = useState('all')

  const rootAddressFallback = CONTRACT_ADDRESSES.ROOT_ID || '0xE60746348b128D3D99546d78E646946599a0311e'
  const [overrideTarget, setOverrideTarget] = useState(null)
  const [focusHistory, setFocusHistory] = useState([])
  const [memberSearchQuery, setMemberSearchQuery] = useState('')
  const [searchFeedback, setSearchFeedback] = useState(null)

  const activeTarget = useMemo(() => {
    if (overrideTarget && isAddress(overrideTarget)) return overrideTarget
    if (targetAddress && isAddress(targetAddress)) return targetAddress
    return rootAddressFallback
  }, [overrideTarget, targetAddress, rootAddressFallback])

  const setActiveTarget = useCallback((addr) => {
    setOverrideTarget(addr)
  }, [])

  const [poolRoadmapState, setPoolRoadmapState] = useState([])
  const [idLookup, setIdLookup] = useState(() => new Map())
  const [memberId, setMemberId] = useState('')

  // Map of all members for instant metadata / ID lookup
  const memberMap = useMemo(() => {
    const map = new Map()
    if (members && members.length > 0) {
      members.forEach((m) => {
        const addr = (m.walletAddress || m.address || m.wallet || '').toLowerCase()
        if (addr) map.set(addr, m)
        if (m.memberId) map.set(m.memberId.toLowerCase(), m)
        if (m.memberIdRaw) map.set(String(m.memberIdRaw), m)
      })
    }
    return map
  }, [members])

  // Admin Protocol Level Overview using real on-chain ranks
  const clubLevelStats = useMemo(() => {
    return CLUB_MATRIX_CONFIGS.map((cfg) => {
      let achievedCount = 0
      let totalDistributed = 0
      let inProgressCount = 0
      const achieversList = []

      if (members && members.length > 0) {
        members.forEach((m) => {
          const curRank = Number(m.rank || m.currentRank || 1)
          const addr = m.walletAddress || m.address || m.wallet || ''
          // currentRank 1=Member, 2=Starter done, 3=Leader done ... 9=Legend done
          if (curRank >= cfg.index + 2) {
            achievedCount++
            totalDistributed += cfg.netProfit
            achieversList.push({
              memberId: m.memberId || 'ELZ---',
              address: addr,
              payout: cfg.netProfit,
            })
          } else if (curRank === cfg.index + 1 && (m.leftTeamCount > 0 || m.rightTeamCount > 0)) {
            inProgressCount++
          }
        })
      }

      return {
        ...cfg,
        achievedCount,
        totalDistributed,
        inProgressCount,
        achieversList,
      }
    })
  }, [members])

  const loadClubSubtree = useCallback(async () => {
    if (!activeTarget || !isAddress(activeTarget)) return
    setLoading(true)
    try {
      const publicClient = createPublicClient({
        chain: activeChain,
        transport: http(rpcUrl),
      })

      const mainAddress = CONTRACT_ADDRESSES.TETHER_STREAM || CONTRACT_ADDRESSES.ELZORA
      const res = await fetchGlobalClubPoolState({
        publicClient,
        mainAddress,
        mainAbi: ELZORA_MAIN_ABI,
        gatewayAddress: CONTRACT_ADDRESSES.GATEWAY,
        gatewayAbi: ELZORA_GATEWAY_ABI,
        focusAddress: activeTarget,
        memberMap,
      })

      setPoolRoadmapState(res.poolRoadmap || [])
      setIdLookup(res.idLookup || new Map())
      setMemberId(res.focusMemberId || memberMap.get(activeTarget.toLowerCase())?.memberId || '')
    } catch (err) {
      console.error('Failed to load Global 8-Rank Pool state:', err)
    } finally {
      setLoading(false)
    }
  }, [activeTarget, activeChain, rpcUrl, CONTRACT_ADDRESSES.TETHER_STREAM, CONTRACT_ADDRESSES.ELZORA, CONTRACT_ADDRESSES.GATEWAY, memberMap])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadClubSubtree()
    }, 0)
    return () => clearTimeout(timer)
  }, [loadClubSubtree])

  const poolRoadmap = useMemo(() => {
    if (poolRoadmapState.length > 0) return poolRoadmapState
    return CLUB_MATRIX_CONFIGS.map((cfg) => ({
      ...cfg,
      nodes: [],
      poolTotalEntrants: 0,
      headIndex: 0,
      myIdx: -1,
      myPoolPosition: null,
      entered: false,
      progress: 0,
      completed: false,
      pct: 0,
      remainingSlots: cfg.requiredMembers,
      remainingGlobalEntrantsNeeded: null,
      systemIdMultiplier: 1,
      approxSystemIdsNeeded: null,
    }))
  }, [poolRoadmapState])

  const currentRankConfig = CLUB_MATRIX_CONFIGS[activeRankIdx] || CLUB_MATRIX_CONFIGS[0]
  const currentPoolInfo = poolRoadmap[activeRankIdx] || poolRoadmap[0]

  const { root: globalTreeRoot, showingFromGlobalRoot } = useMemo(
    () => buildGlobalPoolTreeForRank(currentPoolInfo, activeTarget, idLookup, treeDepthLimit),
    [currentPoolInfo, activeTarget, idLookup, treeDepthLimit],
  )

  const poolEntrantRows = useMemo(() => {
    const nodes = currentPoolInfo?.nodes || []
    const arity = currentPoolInfo?.requiredMembers || 2
    const headIdx = currentPoolInfo?.headIndex || 0
    const focusLower = (activeTarget || '').toLowerCase()

    return nodes
      .map((addr, idx) => {
        const lc = addr.toLowerCase()
        const filled = Math.max(0, Math.min(arity, nodes.length - (idx * arity + 1)))
        const completed = filled >= arity
        const isHead = idx === headIdx && !completed
        return {
          idx,
          pos: idx + 1,
          address: addr,
          memberId: idLookup.get(lc) || memberMap.get(lc)?.memberId || `${addr.slice(0, 6)}...${addr.slice(-4)}`,
          filled,
          arity,
          completed,
          isHead,
          isFocusUser: lc === focusLower,
        }
      })
      .filter((row) => {
        if (downlineFilter === 'done') return row.completed
        if (downlineFilter === 'filling') return !row.completed && (row.isHead || row.filled > 0)
        if (downlineFilter === 'waiting') return !row.completed && row.filled === 0
        return true
      })
  }, [currentPoolInfo, activeTarget, idLookup, memberMap, downlineFilter])

  const handleDrillIntoNode = (addr) => {
    if (!addr || addr.toLowerCase() === activeTarget.toLowerCase()) return
    setFocusHistory((prev) => [...prev, activeTarget])
    setActiveTarget(addr)
  }

  const handleBackOneLevel = () => {
    setFocusHistory((prev) => {
      if (prev.length === 0) return prev
      const next = [...prev]
      const last = next.pop()
      setActiveTarget(last)
      return next
    })
  }

  const handleExecuteSearch = async (queryText) => {
    const raw = (queryText || memberSearchQuery || '').trim()
    if (!raw) return
    setLoading(true)
    try {
      const q = raw.toLowerCase()
      const digitsOnly = q.replace(/[^0-9]/g, '')
      let matched = null

      if (isAddress(raw)) {
        matched = { address: raw, memberId: memberMap.get(q)?.memberId || '' }
      }
      if (!matched && memberMap.has(q)) {
        const m = memberMap.get(q)
        matched = { address: m.walletAddress || m.address || m.wallet, memberId: m.memberId }
      }
      if (!matched && members && members.length > 0) {
        const exact = members.find((m) => {
          const mAddr = (m.walletAddress || m.address || m.wallet || '').toLowerCase()
          const mId = (m.memberId || '').toLowerCase()
          const mRaw = String(m.memberIdRaw || '')
          return mAddr === q || mId === q || mRaw === digitsOnly || `elz${mRaw}` === q
        })
        if (exact) {
          matched = { address: exact.walletAddress || exact.address || exact.wallet, memberId: exact.memberId }
        }
      }
      if (!matched && digitsOnly && Number(digitsOnly) > 0) {
        try {
          const publicClient = createPublicClient({ chain: activeChain, transport: http(rpcUrl) })
          const onChainAddr = await publicClient.readContract({
            address: CONTRACT_ADDRESSES.GATEWAY,
            abi: ELZORA_GATEWAY_ABI,
            functionName: 'getAddressByMemberId',
            args: [BigInt(digitsOnly)],
          })
          if (onChainAddr && onChainAddr !== '0x0000000000000000000000000000000000000000') {
            matched = { address: onChainAddr, memberId: `ELZ${digitsOnly}` }
          }
        } catch (e) {
          console.warn('On-chain lookup error:', e)
        }
      }

      if (matched?.address) {
        setFocusHistory([])
        setActiveTarget(matched.address)
        setMemberSearchQuery('')
        setSearchFeedback({
          type: 'success',
          message: `Inspecting ${matched.memberId || matched.address.slice(0, 8)}... Club Matrix`,
        })
      } else {
        setSearchFeedback({
          type: 'error',
          message: `Member "${raw}" not found.`,
        })
      }
    } finally {
      setLoading(false)
      setTimeout(() => setSearchFeedback(null), 4000)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* ── 1. HEADER & AUDIT CONTROLS ─────────────────────────────── */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(16, 23, 60, 0.88) 0%, rgba(10, 14, 38, 0.96) 100%)',
          border: '1px solid rgba(139, 92, 246, 0.35)',
          borderRadius: 20,
          padding: '22px 24px',
          boxShadow: '0 10px 30px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                background: 'linear-gradient(135deg, #f59e0b, #d946ef)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
              }}
            >
              <Trophy size={22} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 900, color: '#f8fafc' }}>{title}</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                <span
                  style={{
                    background: 'rgba(56, 189, 248, 0.15)',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    color: '#38bdf8',
                    padding: '2px 8px',
                    borderRadius: 6,
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                  }}
                >
                  Live Global 8-Rank Pool Trees
                </span>
                <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>
                  • 8 separate Top-to-Bottom, Left-to-Right Global Pools with live queue position &amp; needed IDs
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={loadClubSubtree}
              disabled={loading}
              style={{
                padding: '9px 16px',
                borderRadius: 12,
                border: '1px solid rgba(139, 92, 246, 0.4)',
                background: 'rgba(139, 92, 246, 0.16)',
                color: '#c084fc',
                fontWeight: 800,
                fontSize: '0.84rem',
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
              <span>{loading ? 'Loading Tree...' : 'Refresh Tree'}</span>
            </button>

            {(onExploreBinaryTree || onSelectMember) && (
              <button
                type="button"
                onClick={() => (onExploreBinaryTree || onSelectMember)(activeTarget)}
                style={{
                  padding: '9px 14px',
                  borderRadius: 12,
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  background: 'rgba(56, 189, 248, 0.12)',
                  color: '#7dd3fc',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <GitBranch size={14} /> Open Binary Tree
              </button>
            )}
          </div>
        </div>

        {/* Admin Overview Table (Real On-Chain Ranks) */}
        {isAdmin && (
          <div
            style={{
              marginTop: 18,
              padding: '18px 20px',
              borderRadius: 18,
              background: 'rgba(15, 23, 42, 0.85)',
              border: '1px solid rgba(139, 92, 246, 0.3)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Award size={18} color="#fbbf24" />
                <span>Protocol 8-Club On-Chain Achievers Summary</span>
              </h3>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#4ade80' }}>
                Total Distributed: ${clubLevelStats.reduce((s, c) => s + c.totalDistributed, 0).toLocaleString()} USDT
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: '#94a3b8' }}>
                    <th style={{ padding: '8px 10px' }}>Club Rank</th>
                    <th style={{ padding: '8px 10px' }}>Slots</th>
                    <th style={{ padding: '8px 10px' }}>Achieved</th>
                    <th style={{ padding: '8px 10px' }}>In Progress</th>
                    <th style={{ padding: '8px 10px' }}>Net / User</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Total Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {clubLevelStats.map((lvl) => (
                    <tr
                      key={lvl.name}
                      onClick={() => setActiveRankIdx(lvl.index)}
                      style={{
                        borderBottom: '1px solid rgba(255,255,255,0.04)',
                        background: activeRankIdx === lvl.index ? 'rgba(255,255,255,0.04)' : 'transparent',
                        cursor: 'pointer',
                      }}
                    >
                      <td style={{ padding: '8px 10px', fontWeight: 800, color: lvl.color }}>
                        Club #{lvl.index + 1}: {lvl.name}
                      </td>
                      <td style={{ padding: '8px 10px', color: '#cbd5e1' }}>{lvl.requiredMembers}</td>
                      <td style={{ padding: '8px 10px', color: lvl.achievedCount > 0 ? '#4ade80' : '#64748b', fontWeight: 800 }}>
                        {lvl.achievedCount}
                      </td>
                      <td style={{ padding: '8px 10px', color: '#38bdf8' }}>{lvl.inProgressCount}</td>
                      <td style={{ padding: '8px 10px', color: '#4ade80' }}>${lvl.netProfit.toLocaleString()}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', color: '#fff', fontWeight: 800 }}>
                        ${lvl.totalDistributed.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Active Target Banner + Breadcrumb + Search */}
        <div
          style={{
            marginTop: 16,
            padding: '12px 16px',
            borderRadius: 14,
            background: 'rgba(0, 0, 0, 0.35)',
            border: '1px solid rgba(139, 92, 246, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>
              Viewing Club Subtree:
            </span>
            <span
              style={{
                padding: '4px 10px',
                borderRadius: 8,
                background: 'rgba(139, 92, 246, 0.2)',
                border: '1px solid rgba(139, 92, 246, 0.45)',
                color: '#fff',
                fontSize: '0.82rem',
                fontWeight: 800,
                fontFamily: 'monospace',
              }}
            >
              {memberId ? `${memberId} · ` : ''}
              {activeTarget.slice(0, 8)}...{activeTarget.slice(-6)}
            </span>

            {focusHistory.length > 0 && (
              <button
                type="button"
                onClick={handleBackOneLevel}
                style={{
                  background: 'rgba(56, 189, 248, 0.14)',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  color: '#7dd3fc',
                  padding: '4px 10px',
                  borderRadius: 8,
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ← Back Up
              </button>
            )}

            {targetAddress && activeTarget.toLowerCase() !== targetAddress.toLowerCase() && (
              <button
                type="button"
                onClick={() => {
                  setFocusHistory([])
                  setActiveTarget(targetAddress)
                }}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: '#fff',
                  padding: '4px 10px',
                  borderRadius: 8,
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ← Return to My Account
              </button>
            )}
          </div>

          {(isAdmin || showSearch || members?.length > 0) && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleExecuteSearch(memberSearchQuery)
              }}
              style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
            >
              {isAdmin && members?.length > 0 && (
                <select
                  value={activeTarget.toLowerCase()}
                  onChange={(e) => {
                    setFocusHistory([])
                    setActiveTarget(e.target.value)
                  }}
                  style={{
                    background: '#0d1127',
                    border: '1px solid rgba(139, 92, 246, 0.4)',
                    color: '#fff',
                    borderRadius: 10,
                    padding: '7px 10px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                  }}
                >
                  {members.map((m) => {
                    const mAddr = (m.walletAddress || m.address || m.wallet || '').toLowerCase()
                    return (
                      <option key={mAddr} value={mAddr}>
                        {m.memberId || 'ELZ---'} ({mAddr.slice(0, 6)}...{mAddr.slice(-4)}) [{m.rankName || 'Starter'}]
                      </option>
                    )
                  })}
                </select>
              )}

              <input
                type="text"
                placeholder="Search ELZ ID or 0x..."
                value={memberSearchQuery}
                onChange={(e) => setMemberSearchQuery(e.target.value)}
                style={{
                  background: 'rgba(15, 23, 42, 0.85)',
                  border: '1px solid rgba(139, 92, 246, 0.35)',
                  color: '#fff',
                  padding: '7px 11px',
                  borderRadius: 10,
                  fontSize: '0.8rem',
                  minWidth: 170,
                }}
              />
              <button
                type="submit"
                disabled={loading}
                style={{
                  background: 'linear-gradient(135deg, #7c3aed, #4f46e5)',
                  border: 'none',
                  borderRadius: 10,
                  color: '#fff',
                  padding: '7px 12px',
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Search size={13} /> Inspect
              </button>
            </form>
          )}
        </div>

        {searchFeedback && (
          <div
            style={{
              marginTop: 10,
              padding: '8px 14px',
              borderRadius: 10,
              fontSize: '0.8rem',
              fontWeight: 700,
              background: searchFeedback.type === 'success' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
              color: searchFeedback.type === 'success' ? '#4ade80' : '#f87171',
            }}
          >
            {searchFeedback.message}
          </div>
        )}

        {/* ── 2. 8-RANK SELECTOR STRIP (REAL ON-CHAIN PROGRESS) ─────── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(132px, 1fr))',
            gap: 10,
            marginTop: 18,
          }}
        >
          {poolRoadmap.map((rk) => {
            const isSelected = activeRankIdx === rk.index
            return (
              <button
                key={rk.name}
                type="button"
                onClick={() => setActiveRankIdx(rk.index)}
                style={{
                  padding: '11px 10px',
                  borderRadius: 14,
                  border: isSelected
                    ? `2px solid ${rk.color}`
                    : rk.completed
                    ? '1px solid rgba(34, 197, 94, 0.4)'
                    : '1px solid rgba(255, 255, 255, 0.08)',
                  background: isSelected
                    ? 'rgba(30, 41, 59, 0.95)'
                    : rk.completed
                    ? 'rgba(34, 197, 94, 0.08)'
                    : 'rgba(15, 23, 42, 0.6)',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 800 }}>POOL #{rk.index + 1}</span>
                  {rk.completed ? (
                    <CheckCircle2 size={14} color="#22c55e" />
                  ) : rk.progress > 0 ? (
                    <span style={{ fontSize: '0.68rem', fontWeight: 800, color: rk.color }}>{rk.pct}%</span>
                  ) : (
                    <Lock size={12} color="rgba(255,255,255,0.3)" />
                  )}
                </div>

                <div style={{ fontSize: '0.96rem', fontWeight: 900, color: isSelected ? '#fff' : rk.color, marginTop: 3 }}>
                  {rk.name}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#cbd5e1', fontWeight: 700 }}>
                  ${rk.netProfit.toLocaleString()} Net
                </div>

                <div style={{ height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.1)', marginTop: 7, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${rk.pct}%`, background: rk.completed ? '#22c55e' : rk.color }} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: '#94a3b8', marginTop: 4 }}>
                  <span>{rk.progress}/{rk.requiredMembers}</span>
                  <b style={{ color: rk.completed ? '#4ade80' : rk.entered ? '#fbbf24' : '#94a3b8' }}>
                    {rk.completed
                      ? `Done (#${rk.myPoolPosition})`
                      : rk.entered
                      ? `#${rk.myPoolPosition} · ~${(rk.approxSystemIdsNeeded ?? 0).toLocaleString()} IDs`
                      : rk.approxSystemIdsNeeded
                      ? `~${rk.approxSystemIdsNeeded.toLocaleString()} Sys IDs`
                      : `Queue: ${rk.poolTotalEntrants}`}
                  </b>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* ── 3. SELECTED POOL ECONOMICS + MISSING IDs BOTTLENECK ───── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
        <div style={{ background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.8), rgba(15, 23, 42, 0.92))', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, padding: 16 }}>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 800 }}>GROSS POOL INCOME</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: currentRankConfig.color, marginTop: 4 }}>
            ${currentRankConfig.grossIncome.toLocaleString()} USDT
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 3 }}>
            From {currentRankConfig.requiredMembers} {activeRankIdx === 0 ? 'Level 1 joins' : `${CLUB_MATRIX_CONFIGS[activeRankIdx - 1].name} completions`}
          </div>
        </div>

        <div style={{ background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.12), rgba(15, 23, 42, 0.92))', border: '1px solid rgba(34, 197, 94, 0.35)', borderRadius: 16, padding: 16 }}>
          <div style={{ fontSize: '0.72rem', color: '#22c55e', fontWeight: 800 }}>INSTANT NET PROFIT</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#22c55e', marginTop: 4 }}>
            ${currentRankConfig.netProfit.toLocaleString()} USDT
          </div>
          <div style={{ fontSize: '0.72rem', color: '#86efac', marginTop: 3 }}>
            {currentRankConfig.sponsorIncome > 0 ? `+ $${currentRankConfig.sponsorIncome.toLocaleString()} Sponsor Bonus` : 'Auto-credited on pool completion'}
          </div>
        </div>

        <div style={{ background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(15, 23, 42, 0.92))', border: '1px solid rgba(245, 158, 11, 0.35)', borderRadius: 16, padding: 16 }}>
          <div style={{ fontSize: '0.72rem', color: '#fbbf24', fontWeight: 800 }}>GLOBAL POOL POSITION</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: currentPoolInfo.entered ? '#fbbf24' : '#94a3b8', marginTop: 4 }}>
            {currentPoolInfo.entered
              ? `#${currentPoolInfo.myPoolPosition} of ${currentPoolInfo.poolTotalEntrants}`
              : 'Not Entered Yet'}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#fde68a', marginTop: 3 }}>
            {currentPoolInfo.entered
              ? `Slots filled: ${currentPoolInfo.progress} / ${currentPoolInfo.requiredMembers}`
              : `Total in Pool #${activeRankIdx + 1}: ${currentPoolInfo.poolTotalEntrants} members`}
          </div>
        </div>

        <div style={{ background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.12), rgba(15, 23, 42, 0.92))', border: '1px solid rgba(56, 189, 248, 0.35)', borderRadius: 16, padding: 16 }}>
          <div style={{ fontSize: '0.72rem', color: '#38bdf8', fontWeight: 800 }}>SYSTEM IDs NEEDED (APPROX)</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, color: currentPoolInfo.completed ? '#4ade80' : '#38bdf8', marginTop: 4 }}>
            {currentPoolInfo.completed
              ? '0 IDs (Completed ✓)'
              : currentPoolInfo.approxSystemIdsNeeded !== null
              ? `${activeRankIdx === 0 ? '' : '~'}${currentPoolInfo.approxSystemIdsNeeded.toLocaleString()} New IDs`
              : 'Loading...'}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#7dd3fc', marginTop: 3 }}>
            {currentPoolInfo.completed
              ? 'Payout credited on-chain'
              : currentPoolInfo.entered
              ? `Needs ${currentPoolInfo.remainingGlobalEntrantsNeeded} more Pool #${activeRankIdx + 1} entrant(s) · Head #${currentPoolInfo.headIndex + 1}`
              : `Includes finishing Pool #${activeRankIdx} first + ${currentRankConfig.requiredMembers} slots`}
          </div>
        </div>
      </div>

      {/* ── 3B. ALL 8 POOLS GLOBAL MATRIX ROADMAP TABLE ──────────────── */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(16, 23, 60, 0.85), rgba(10, 14, 38, 0.95))',
          border: '1px solid rgba(56, 189, 248, 0.28)',
          borderRadius: 18,
          padding: '16px 20px',
        }}
      >
        <div
          onClick={() => setShowRoadmapTable((v) => !v)}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#38bdf8', fontWeight: 800, fontSize: '0.98rem' }}>
            <Layers size={18} />
            <span>Pool 1 to Pool 8 Global Matrix Roadmap (Live On-Chain)</span>
          </div>
          {showRoadmapTable ? <ChevronUp size={18} color="#94a3b8" /> : <ChevronDown size={18} color="#94a3b8" />}
        </div>

        {showRoadmapTable && (
          <div style={{ overflowX: 'auto', marginTop: 14 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8' }}>
                  <th style={{ padding: '8px 10px' }}>Pool</th>
                  <th style={{ padding: '8px 10px' }}>Global Entrants</th>
                  <th style={{ padding: '8px 10px' }}>Your Pos</th>
                  <th style={{ padding: '8px 10px' }}>On-Chain Slots</th>
                  <th style={{ padding: '8px 10px' }}>Pool Entrants Needed</th>
                  <th style={{ padding: '8px 10px' }}>Approx New System IDs</th>
                  <th style={{ padding: '8px 10px' }}>Net Profit</th>
                </tr>
              </thead>
              <tbody>
                {poolRoadmap.map((row) => (
                  <tr
                    key={row.name}
                    onClick={() => setActiveRankIdx(row.index)}
                    style={{
                      borderBottom: '1px solid rgba(255,255,255,0.05)',
                      background: activeRankIdx === row.index ? 'rgba(56,189,248,0.08)' : 'transparent',
                      cursor: 'pointer',
                    }}
                  >
                    <td style={{ padding: '9px 10px', fontWeight: 800, color: row.color }}>
                      Pool {row.index + 1}: {row.name} ({row.requiredMembers}-wide)
                    </td>
                    <td style={{ padding: '9px 10px', color: '#cbd5e1' }}>
                      {row.poolTotalEntrants} {row.poolTotalEntrants > 0 ? `(Head #${row.headIndex + 1})` : ''}
                    </td>
                    <td style={{ padding: '9px 10px', fontWeight: 800, color: row.entered ? '#facc15' : '#64748b' }}>
                      {row.entered ? `#${row.myPoolPosition}` : 'Not Entered'}
                    </td>
                    <td style={{ padding: '9px 10px', fontWeight: 800, color: row.completed ? '#4ade80' : '#fff' }}>
                      {row.progress} / {row.requiredMembers} {row.completed ? '✓' : ''}
                    </td>
                    <td style={{ padding: '9px 10px', fontWeight: 800 }}>
                      {row.completed ? (
                        <span style={{ color: '#4ade80' }}>Completed ✓</span>
                      ) : row.entered ? (
                        <span style={{ color: '#fbbf24' }}>
                          {row.remainingGlobalEntrantsNeeded} Pool #{row.index + 1} entrant{row.remainingGlobalEntrantsNeeded === 1 ? '' : 's'}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>
                          {row.index > 0 ? `Complete Pool #${row.index} first` : 'Pending'}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '9px 10px', fontWeight: 800 }}>
                      {row.completed ? (
                        <span style={{ color: '#4ade80' }}>0 (Paid ✓)</span>
                      ) : row.approxSystemIdsNeeded !== null ? (
                        <span style={{ color: '#38bdf8' }}>
                          {row.index === 0 ? '' : '~'}{row.approxSystemIdsNeeded.toLocaleString()} System IDs
                        </span>
                      ) : (
                        <span style={{ color: '#64748b' }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '9px 10px', color: '#4ade80', fontWeight: 800 }}>
                      ${row.netProfit.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── 4. INTERACTIVE GLOBAL POOL TREE CANVAS ──────────────────── */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(16, 23, 60, 0.85) 0%, rgba(10, 14, 38, 0.95) 100%)',
          border: '1px solid rgba(139, 92, 246, 0.35)',
          borderRadius: 20,
          padding: '20px',
          boxShadow: '0 10px 30px rgba(0,0,0,0.4)',
          minHeight: 460,
          position: 'relative',
        }}
      >
        {showingFromGlobalRoot && globalTreeRoot && (
          <div
            style={{
              marginBottom: 14,
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(245, 158, 11, 0.12)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              color: '#fde68a',
              fontSize: '0.8rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Target size={16} color="#fbbf24" />
            <span>
              You have not entered Pool #{activeRankIdx + 1} ({currentRankConfig.name}) yet — complete Pool #{activeRankIdx} first. Showing live Global Pool #{activeRankIdx + 1} Queue starting from #1.
            </span>
          </div>
        )}

        {globalTreeRoot ? (
          <TreePanZoomViewport
            zoom={zoom}
            setZoom={setZoom}
            min={0.35}
            max={1.5}
            step={0.1}
            contentKey={`global-club-${activeTarget}-${treeDepthLimit}-${activeRankIdx}-${currentPoolInfo.poolTotalEntrants}`}
            toolbarLeft={
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 800 }}>Tree Depth:</span>
                {[1, 2, 3].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setTreeDepthLimit(d)}
                    style={{
                      padding: '5px 12px',
                      borderRadius: 8,
                      border: treeDepthLimit === d ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.12)',
                      background: treeDepthLimit === d ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255,255,255,0.04)',
                      color: treeDepthLimit === d ? '#38bdf8' : '#cbd5e1',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {d} Level{d > 1 ? 's' : ''}
                  </button>
                ))}
              </div>
            }
          >
            <GlobalPoolNodeCard
              node={globalTreeRoot}
              activeRankIdx={activeRankIdx}
              onFocusNode={handleDrillIntoNode}
            />
          </TreePanZoomViewport>
        ) : (
          <div style={{ padding: 60, color: '#94a3b8', fontWeight: 700, textAlign: 'center' }}>
            {loading
              ? 'Loading live Global Pool matrix...'
              : `No members have entered Pool #${activeRankIdx + 1} (${currentRankConfig.name}) yet.`}
          </div>
        )}
      </div>

      {/* ── 5. GLOBAL POOL ENTRANTS QUEUE ────────────────────────────── */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(16, 23, 60, 0.85), rgba(10, 14, 38, 0.95))',
          border: '1px solid rgba(139, 92, 246, 0.28)',
          borderRadius: 18,
          padding: '18px 20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '0.98rem', color: '#fff' }}>
            <Users size={18} color="#c084fc" />
            <span>
              Pool #{activeRankIdx + 1} ({currentRankConfig.name}) Global Entrants ({currentPoolInfo.poolTotalEntrants} Total)
            </span>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: `All (${currentPoolInfo.poolTotalEntrants})` },
              { id: 'done', label: 'Completed' },
              { id: 'filling', label: 'Filling Now' },
              { id: 'waiting', label: 'Waiting' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDownlineFilter(tab.id)}
                style={{
                  padding: '5px 10px',
                  borderRadius: 8,
                  border: downlineFilter === tab.id ? '1px solid #c084fc' : '1px solid rgba(255,255,255,0.1)',
                  background: downlineFilter === tab.id ? 'rgba(192, 132, 252, 0.2)' : 'rgba(255,255,255,0.04)',
                  color: downlineFilter === tab.id ? '#e9d5ff' : '#94a3b8',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: '#94a3b8' }}>
                <th style={{ padding: '8px 10px' }}>Pool #</th>
                <th style={{ padding: '8px 10px' }}>Member ID</th>
                <th style={{ padding: '8px 10px' }}>Wallet</th>
                <th style={{ padding: '8px 10px' }}>Slots Filled</th>
                <th style={{ padding: '8px 10px' }}>Status</th>
                <th style={{ padding: '8px 10px', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {poolEntrantRows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 18, textAlign: 'center', color: '#64748b' }}>
                    No entrants match this filter in Pool #{activeRankIdx + 1}.
                  </td>
                </tr>
              ) : (
                poolEntrantRows.map((row) => (
                  <tr
                    key={`${row.pos}-${row.address}`}
                    style={{
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                      background: row.isFocusUser ? 'rgba(56, 189, 248, 0.08)' : 'transparent',
                    }}
                  >
                    <td style={{ padding: '8px 10px', fontWeight: 900, color: row.isFocusUser ? '#38bdf8' : '#cbd5e1' }}>
                      #{row.pos} {row.isFocusUser ? '(YOU)' : ''}
                    </td>
                    <td style={{ padding: '8px 10px', fontFamily: 'monospace', color: '#facc15', fontWeight: 800 }}>
                      {row.memberId}
                    </td>
                    <td style={{ padding: '8px 10px', fontFamily: 'monospace', color: '#94a3b8' }}>
                      {row.address.slice(0, 6)}...{row.address.slice(-4)}
                    </td>
                    <td style={{ padding: '8px 10px', fontWeight: 800, color: row.completed ? '#4ade80' : '#fff' }}>
                      {row.filled} / {row.arity}
                    </td>
                    <td style={{ padding: '8px 10px', fontWeight: 800 }}>
                      {row.completed ? (
                        <span style={{ color: '#4ade80' }}>Completed ✓</span>
                      ) : row.isHead ? (
                        <span style={{ color: '#fbbf24' }}>Filling Head</span>
                      ) : row.filled > 0 ? (
                        <span style={{ color: '#38bdf8' }}>In Progress</span>
                      ) : (
                        <span style={{ color: '#64748b' }}>In Queue</span>
                      )}
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={() => handleDrillIntoNode(row.address)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 6,
                          border: '1px solid rgba(139, 92, 246, 0.35)',
                          background: 'rgba(139, 92, 246, 0.14)',
                          color: '#c4b5fd',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Focus View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── 6. HOW IT WORKS FOOTER ───────────────────────────────────── */}
      <div
        style={{
          background: 'rgba(15, 23, 42, 0.72)',
          border: '1px solid rgba(139, 92, 246, 0.25)',
          borderRadius: 16,
          padding: '16px 20px',
          fontSize: '0.8rem',
          color: '#cbd5e1',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#c084fc', fontWeight: 800, marginBottom: 8 }}>
          <Sparkles size={16} /> How 8 Separate Global Pool Trees Work:
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div>
            <b style={{ color: '#fff' }}>1. Top-to-Bottom, Left-to-Right:</b> Every new registration enters Pool 1 (Starter, 2-wide) globally and fills the current Queue Head left-to-right.
          </div>
          <div>
            <b style={{ color: '#38bdf8' }}>2. Separate Trees Per Rank:</b> When a member fills all slots in Pool #1 (`2/2` = `$10` net), they automatically enter Pool #2 (Leader, 4-wide), then Pool #3 (`8`-wide) up to Pool #8 (`256`-wide).
          </div>
          <div>
            <b style={{ color: '#4ade80' }}>3. Exact Global Counter:</b> Shows your exact `#Position` inside each Pool and how many more global entrants into that Pool will complete your payout.
          </div>
        </div>
      </div>
    </div>
  )
}
