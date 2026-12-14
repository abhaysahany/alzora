import React, { useState, useEffect, useCallback } from 'react'
import { useChainId } from 'wagmi'
import { createPublicClient, http, isAddress } from 'viem'
import { bsc, bscTestnet } from 'viem/chains'
import {
  getContractAddresses,
  getRpcUrl,
  ELZORA_MAIN_ABI,
} from '../web3/contracts'
import {
  GitCommit,
  RefreshCw,
  CheckCircle2,
  Clock,
  Trophy,
  Users,
  DollarSign,
  TrendingUp,
  ArrowRight,
  Sparkles,
  Copy,
  Check,
  Target,
  Activity,
} from 'lucide-react'

function computeEntryMetrics(entryId, isCompleted, queueHead, totalEntries) {
  const spotsAhead = Math.max(0, entryId - queueHead)
  const triggerEntryId = entryId * 2 + 2
  const newIdsNeeded = isCompleted
    ? 0
    : totalEntries >= 2
      ? Math.max(1, entryId - queueHead + 1)
      : 2 - totalEntries + entryId + 1
  const totalSlotsNeeded = isCompleted ? 0 : Math.max(1, triggerEntryId + 1 - totalEntries)

  let progressPct = 100
  if (!isCompleted) {
    const startLen = entryId + 1
    const endLen = triggerEntryId + 1
    const span = Math.max(1, endLen - startLen)
    const done = Math.max(0, totalEntries - startLen)
    progressPct = Math.min(99, Math.max(0, Math.round((done / span) * 100)))
  }

  return {
    isAtHead: !isCompleted && entryId === queueHead,
    spotsAhead,
    triggerEntryId,
    newIdsNeeded,
    totalSlotsNeeded,
    progressPct,
  }
}

function formatShortAddr(addr) {
  if (!addr) return '—'
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`
}

function formatTimestamp(ts) {
  if (!ts || Number(ts) <= 0) return 'Waiting in Queue'
  return new Date(Number(ts) * 1000).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

export function SingleLegTreePanel({ targetAddress }) {
  const chainId = useChainId()
  const activeChainId = Number(chainId) === 97 ? 97 : 56
  const activeChain = activeChainId === 97 ? bscTestnet : bsc
  const rpcUrl = getRpcUrl(activeChainId)
  const CONTRACT_ADDRESSES = getContractAddresses(activeChainId)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copiedAddr, setCopiedAddr] = useState(null)
  const [data, setData] = useState({
    totalEntries: 0,
    queueHead: 0,
    userMemberId: 0,
    userTotalCycles: 0,
    userEntries: [],
    lastPaidEntry: null,
    currentHeadEntry: null,
    queueWindow: [],
  })

  const handleCopy = (addr) => {
    if (!addr) return
    navigator.clipboard.writeText(addr)
    setCopiedAddr(addr)
    setTimeout(() => setCopiedAddr(null), 1800)
  }

  const fetchSingleLegState = useCallback(async () => {
    if (!CONTRACT_ADDRESSES?.ELZORA) return
    setLoading(true)
    setError('')
    try {
      const client = createPublicClient({
        chain: activeChain,
        transport: http(rpcUrl),
      })

      const mainAddr = CONTRACT_ADDRESSES.ELZORA
      const hasValidUser = Boolean(targetAddress && isAddress(targetAddress))

      const [totalRaw, headRaw, userEntryIdsRaw, userCyclesRaw, userMemberIdRaw] = await Promise.all([
        client.readContract({
          address: mainAddr,
          abi: ELZORA_MAIN_ABI,
          functionName: 'getGlobalClubEntriesCount',
        }),
        client.readContract({
          address: mainAddr,
          abi: ELZORA_MAIN_ABI,
          functionName: 'globalClubQueueHead',
        }),
        hasValidUser
          ? client.readContract({
              address: mainAddr,
              abi: ELZORA_MAIN_ABI,
              functionName: 'getUserGlobalClubEntries',
              args: [targetAddress],
            })
          : Promise.resolve([]),
        hasValidUser
          ? client.readContract({
              address: mainAddr,
              abi: ELZORA_MAIN_ABI,
              functionName: 'userGlobalClubTotalCycles',
              args: [targetAddress],
            })
          : Promise.resolve(0n),
        hasValidUser
          ? client.readContract({
              address: mainAddr,
              abi: ELZORA_MAIN_ABI,
              functionName: 'getMemberId',
              args: [targetAddress],
            })
          : Promise.resolve(0n),
      ])

      const totalEntries = Number(totalRaw || 0n)
      const queueHead = Number(headRaw || 0n)
      const userEntryIds = Array.isArray(userEntryIdsRaw) ? userEntryIdsRaw.map((id) => Number(id)) : []

      // Determine unique entry IDs we want to read (user entries + queue context window)
      const windowIds = new Set()
      if (totalEntries > 0) {
        const startWin = Math.max(0, queueHead - 3)
        const endWin = Math.min(totalEntries - 1, queueHead + 7)
        for (let i = startWin; i <= endWin; i++) {
          windowIds.add(i)
        }
        if (queueHead > 0) windowIds.add(queueHead - 1)
        if (queueHead < totalEntries) windowIds.add(queueHead)
      }
      userEntryIds.forEach((id) => windowIds.add(id))

      const sortedIdsToFetch = Array.from(windowIds).sort((a, b) => a - b)

      const entryDetailsList = await Promise.all(
        sortedIdsToFetch.map((eid) =>
          client
            .readContract({
              address: mainAddr,
              abi: ELZORA_MAIN_ABI,
              functionName: 'getGlobalClubEntry',
              args: [BigInt(eid)],
            })
            .then((e) => ({
              entryId: Number(e.entryId ?? eid),
              user: e.user,
              isReentry: Boolean(e.isReentry),
              originalEntryId: Number(e.originalEntryId ?? eid),
              isCompleted: Boolean(e.isCompleted),
              cycleTimestamp: Number(e.cycleTimestamp || 0n),
            }))
            .catch(() => null)
        )
      )

      const entryMap = {}
      const uniqueAddresses = new Set()
      entryDetailsList.forEach((item) => {
        if (item) {
          entryMap[item.entryId] = item
          if (item.user) uniqueAddresses.add(item.user.toLowerCase())
        }
      })

      // Fetch Member IDs for addresses in the queue context
      const addrList = Array.from(uniqueAddresses)
      const memberIdResults = await Promise.all(
        addrList.map((addr) =>
          client
            .readContract({
              address: mainAddr,
              abi: ELZORA_MAIN_ABI,
              functionName: 'getMemberId',
              args: [addr],
            })
            .then((id) => [addr, Number(id || 0n)])
            .catch(() => [addr, 0])
        )
      )
      const memberIdMap = Object.fromEntries(memberIdResults)

      const enrichEntry = (item) => {
        if (!item) return null
        const mId = memberIdMap[item.user?.toLowerCase()] || 0
        return {
          ...item,
          memberId: mId,
          ...computeEntryMetrics(item.entryId, item.isCompleted, queueHead, totalEntries),
        }
      }

      const userEntries = userEntryIds.map((id) => enrichEntry(entryMap[id])).filter(Boolean)
      const lastPaidEntry = queueHead > 0 ? enrichEntry(entryMap[queueHead - 1]) : null
      const currentHeadEntry = queueHead < totalEntries ? enrichEntry(entryMap[queueHead]) : null

      // Build queue timeline window around queueHead (+ user's active entry if outside window)
      const startWin = Math.max(0, queueHead - 3)
      const endWin = Math.min(totalEntries - 1, queueHead + 7)
      const timelineIds = []
      for (let i = startWin; i <= endWin; i++) {
        timelineIds.push(i)
      }
      userEntries.forEach((ue) => {
        if (!ue.isCompleted && !timelineIds.includes(ue.entryId)) {
          timelineIds.push(ue.entryId)
        }
      })
      timelineIds.sort((a, b) => a - b)

      const queueWindow = timelineIds.map((id) => enrichEntry(entryMap[id])).filter(Boolean)

      setData({
        totalEntries,
        queueHead,
        userMemberId: Number(userMemberIdRaw || 0n),
        userTotalCycles: Number(userCyclesRaw || 0n),
        userEntries,
        lastPaidEntry,
        currentHeadEntry,
        queueWindow,
      })
    } catch (err) {
      console.error('SingleLegTreePanel fetch error:', err)
      setError('Unable to fetch Single Leg live queue data from blockchain.')
    } finally {
      setLoading(false)
    }
  }, [CONTRACT_ADDRESSES?.ELZORA, activeChain, rpcUrl, targetAddress])

  useEffect(() => {
    fetchSingleLegState()
  }, [fetchSingleLegState])

  const activeUserEntry = data.userEntries.find((e) => !e.isCompleted) || null
  const completedUserEntries = data.userEntries.filter((e) => e.isCompleted)
  const waitingCount = Math.max(0, data.totalEntries - data.queueHead)
  const globalTotalPaidUsd = data.queueHead * 25
  const userTotalEarnedUsd = data.userTotalCycles * 25

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* HEADER BAR */}
      <div
        style={{
          padding: '18px 22px',
          borderRadius: 18,
          background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.12) 0%, rgba(15, 23, 42, 0.9) 100%)',
          border: '1px solid rgba(6, 182, 212, 0.35)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ padding: 10, borderRadius: 12, background: 'rgba(6, 182, 212, 0.2)', color: '#22d3ee' }}>
            <GitCommit size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900, color: '#fff' }}>
                Single Leg Live Queue & Income Tracker ($25)
              </h3>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 20,
                  background: 'rgba(16, 185, 129, 0.16)',
                  color: '#34d399',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                }}
              >
                LIVE ON-CHAIN
              </span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
              1-to-2 Perpetual FIFO Queue · Every entry completes & pays <strong style={{ color: '#4ade80' }}>$25.00 USDT</strong> + generates 1 Free Re-entry
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchSingleLegState}
          disabled={loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            borderRadius: 10,
            background: 'rgba(6, 182, 212, 0.15)',
            border: '1px solid rgba(6, 182, 212, 0.4)',
            color: '#22d3ee',
            fontWeight: 800,
            fontSize: '0.78rem',
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          <span>{loading ? 'Refreshing...' : 'Refresh Live Queue'}</span>
        </button>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', borderRadius: 12, background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#f87171', fontSize: '0.82rem', fontWeight: 700 }}>
          {error}
        </div>
      )}

      {/* PRIMARY 4 ANSWER CARDS (Entry #, IDs Left, Last Paid Entry, Queue Progress) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
        {/* 1. USER'S ENTRY NUMBER */}
        <div
          style={{
            padding: '18px 20px',
            borderRadius: 16,
            background: 'rgba(11, 16, 40, 0.9)',
            border: activeUserEntry ? '1px solid rgba(34, 211, 238, 0.45)' : '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#22d3ee', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Your Single Leg Entry No.
            </span>
            <Target size={16} color="#22d3ee" />
          </div>

          {activeUserEntry ? (
            <>
              <div style={{ fontSize: '1.75rem', fontWeight: 900, color: '#fff', lineHeight: 1.15 }}>
                Entry #{activeUserEntry.entryId}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#cbd5e1', marginTop: 6 }}>
                {activeUserEntry.isReentry ? (
                  <span style={{ color: '#c084fc', fontWeight: 700 }}>
                    🔄 Auto Re-entry (Original #{activeUserEntry.originalEntryId})
                  </span>
                ) : (
                  <span style={{ color: '#38bdf8', fontWeight: 700 }}>🎫 Original Queue Entry</span>
                )}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 4 }}>
                Total Tickets Owned: <strong style={{ color: '#fff' }}>{data.userEntries.length}</strong> ({completedUserEntries.length} Paid, 1 Waiting)
              </div>
            </>
          ) : data.userEntries.length > 0 ? (
            <>
              <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#4ade80' }}>
                All {data.userEntries.length} Completed ✅
              </div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: 6 }}>
                Last Entry: #{data.userEntries[data.userEntries.length - 1].entryId}
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#94a3b8' }}>Not Activated</div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: 6 }}>
                Activate with $25 USDT or qualify Milestone #1 (5L : 5R) to enter queue.
              </div>
            </>
          )}
        </div>

        {/* 2. HOW MANY IDS AFTER INCOME WILL BE RECEIVED */}
        <div
          style={{
            padding: '18px 20px',
            borderRadius: 16,
            background: 'rgba(11, 16, 40, 0.9)',
            border: activeUserEntry?.isAtHead
              ? '1px solid rgba(74, 222, 128, 0.65)'
              : '1px solid rgba(251, 191, 36, 0.4)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              IDs Left For Your $25 Income
            </span>
            <Clock size={16} color="#fbbf24" />
          </div>

          {activeUserEntry ? (
            <>
              <div style={{ fontSize: '1.75rem', fontWeight: 900, color: activeUserEntry.isAtHead ? '#4ade80' : '#fbbf24', lineHeight: 1.15 }}>
                {activeUserEntry.newIdsNeeded} {activeUserEntry.newIdsNeeded === 1 ? 'New ID' : 'New IDs'}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#cbd5e1', marginTop: 6 }}>
                {activeUserEntry.isAtHead ? (
                  <span style={{ color: '#4ade80', fontWeight: 800 }}>🎯 You are NEXT in line! Just 1 new ID pays $25</span>
                ) : (
                  <>
                    <strong style={{ color: '#fff' }}>{activeUserEntry.spotsAhead}</strong> entries ahead (#{data.queueHead}–#{activeUserEntry.entryId - 1}) + your turn
                  </>
                )}
              </div>
              <div style={{ marginTop: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: '#94a3b8', marginBottom: 4 }}>
                  <span>Trigger at Entry #{activeUserEntry.triggerEntryId}</span>
                  <span style={{ color: '#fbbf24', fontWeight: 800 }}>{activeUserEntry.progressPct}% Ready</span>
                </div>
                <div style={{ width: '100%', height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${activeUserEntry.progressPct}%`,
                      height: '100%',
                      borderRadius: 99,
                      background: activeUserEntry.isAtHead
                        ? 'linear-gradient(90deg, #22c55e, #4ade80)'
                        : 'linear-gradient(90deg, #f59e0b, #fbbf24)',
                    }}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#94a3b8' }}>—</div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: 6 }}>
                Join Single Leg queue to see your exact countdown to $25 payout.
              </div>
            </>
          )}
        </div>

        {/* 3. WHICH ENTRY / ID JUST GOT INCOME CURRENTLY */}
        <div
          style={{
            padding: '18px 20px',
            borderRadius: 16,
            background: 'rgba(11, 16, 40, 0.9)',
            border: '1px solid rgba(74, 222, 128, 0.4)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#4ade80', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Latest ID Paid ($25 Income)
            </span>
            <CheckCircle2 size={16} color="#4ade80" />
          </div>

          {data.lastPaidEntry ? (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: '1.75rem', fontWeight: 900, color: '#4ade80', lineHeight: 1.15 }}>
                  Entry #{data.lastPaidEntry.entryId}
                </span>
                {data.lastPaidEntry.memberId > 0 && (
                  <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#a7f3d0', background: 'rgba(16, 185, 129, 0.15)', padding: '2px 7px', borderRadius: 6 }}>
                    ID #{data.lastPaidEntry.memberId}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#cbd5e1', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>{formatShortAddr(data.lastPaidEntry.user)}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(data.lastPaidEntry.user)}
                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#94a3b8' }}
                  title="Copy Wallet Address"
                >
                  {copiedAddr === data.lastPaidEntry.user ? <Check size={12} color="#4ade80" /> : <Copy size={12} />}
                </button>
              </div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8', marginTop: 3 }}>
                Paid: {formatTimestamp(data.lastPaidEntry.cycleTimestamp)}
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#94a3b8' }}>No Cycles Yet</div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: 6 }}>Waiting for Entry #0 payout</div>
            </>
          )}
        </div>

        {/* 4. NEXT IN LINE (CURRENT QUEUE HEAD) & PERSONAL TOTAL */}
        <div
          style={{
            padding: '18px 20px',
            borderRadius: 16,
            background: 'rgba(11, 16, 40, 0.9)',
            border: '1px solid rgba(168, 85, 247, 0.4)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#c084fc', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Next In Queue (Head)
            </span>
            <Trophy size={16} color="#c084fc" />
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: '1.75rem', fontWeight: 900, color: '#fff', lineHeight: 1.15 }}>
              Entry #{data.queueHead}
            </span>
            {data.currentHeadEntry?.memberId > 0 && (
              <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#e9d5ff', background: 'rgba(168, 85, 247, 0.18)', padding: '2px 7px', borderRadius: 6 }}>
                ID #{data.currentHeadEntry.memberId}
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.74rem', color: '#cbd5e1', marginTop: 6 }}>
            {data.currentHeadEntry ? (
              <>
                Wallet: {formatShortAddr(data.currentHeadEntry.user)} · Needs <strong style={{ color: '#4ade80' }}>1 New ID</strong>
              </>
            ) : (
              'Queue Head Ready'
            )}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 4 }}>
            Your Single Leg Income: <strong style={{ color: '#4ade80' }}>${userTotalEarnedUsd.toFixed(2)} USDT</strong> ({data.userTotalCycles} cycles)
          </div>
        </div>
      </div>

      {/* ADDITIONAL PROTOCOL & PERSONAL SINGLE LEG STATISTICS STRIP */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: 10,
          padding: '14px 16px',
          borderRadius: 16,
          background: 'rgba(8, 12, 30, 0.85)',
          border: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <div>
          <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Total Global Entries</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#fff', marginTop: 2 }}>{data.totalEntries} Entries</div>
        </div>
        <div>
          <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Completed Cycles (Global)</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#4ade80', marginTop: 2 }}>{data.queueHead} Cycles</div>
        </div>
        <div>
          <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Total Paid Globally</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#22d3ee', marginTop: 2 }}>${globalTotalPaidUsd.toLocaleString()} USDT</div>
        </div>
        <div>
          <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Active Queue Waiting</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#fbbf24', marginTop: 2 }}>{waitingCount} Spots</div>
        </div>
        <div>
          <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Your Member ID</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#c084fc', marginTop: 2 }}>
            {data.userMemberId > 0 ? `ELZ${data.userMemberId}` : '—'}
          </div>
        </div>
      </div>

      {/* USER'S OWN SINGLE LEG ENTRIES BREAKDOWN */}
      {data.userEntries.length > 0 && (
        <div
          style={{
            padding: '18px 20px',
            borderRadius: 18,
            background: 'rgba(11, 16, 40, 0.85)',
            border: '1px solid rgba(6, 182, 212, 0.25)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={16} color="#22d3ee" />
              Your Single Leg Queue Positions ({data.userEntries.length})
            </h4>
            <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
              Formula: Entry #N cycles at Total Entry #(2N + 2)
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
            {data.userEntries.map((entry) => (
              <div
                key={entry.entryId}
                style={{
                  padding: '14px 16px',
                  borderRadius: 14,
                  background: entry.isAtHead
                    ? 'linear-gradient(135deg, rgba(74, 222, 128, 0.14), rgba(16, 185, 129, 0.05))'
                    : entry.isCompleted
                      ? 'rgba(16, 185, 129, 0.06)'
                      : 'rgba(255, 255, 255, 0.03)',
                  border: entry.isAtHead
                    ? '1px solid rgba(74, 222, 128, 0.6)'
                    : entry.isCompleted
                      ? '1px solid rgba(74, 222, 128, 0.28)'
                      : '1px solid rgba(6, 182, 212, 0.3)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: '0.95rem', fontWeight: 900, color: '#fff' }}>Entry #{entry.entryId}</span>
                    <span
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: 6,
                        background: entry.isReentry ? 'rgba(168, 85, 247, 0.2)' : 'rgba(56, 189, 248, 0.18)',
                        color: entry.isReentry ? '#d8b4fe' : '#7dd3fc',
                      }}
                    >
                      {entry.isReentry ? `Re-entry of #${entry.originalEntryId}` : 'Original'}
                    </span>
                  </div>

                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '3px 8px',
                      borderRadius: 8,
                      background: entry.isCompleted
                        ? 'rgba(74, 222, 128, 0.2)'
                        : entry.isAtHead
                          ? '#4ade80'
                          : 'rgba(251, 191, 36, 0.18)',
                      color: entry.isCompleted ? '#4ade80' : entry.isAtHead ? '#000' : '#fbbf24',
                    }}
                  >
                    {entry.isCompleted
                      ? 'PAID $25 ✅'
                      : entry.isAtHead
                        ? 'NEXT IN LINE 🎯'
                        : `${entry.newIdsNeeded} NEW IDs LEFT ⏳`}
                  </span>
                </div>

                <div style={{ fontSize: '0.74rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {entry.isCompleted ? (
                    <>
                      <div>
                        Reward Credited: <strong style={{ color: '#4ade80' }}>$25.00 USDT</strong> + Auto Re-entry
                      </div>
                      <div>Completed: {formatTimestamp(entry.cycleTimestamp)}</div>
                    </>
                  ) : (
                    <>
                      <div>
                        Queue Spots Ahead: <strong style={{ color: '#fff' }}>{entry.spotsAhead}</strong> (Head at #{data.queueHead})
                      </div>
                      <div>
                        New Single Leg IDs Needed: <strong style={{ color: '#fbbf24' }}>{entry.newIdsNeeded}</strong> (Triggers at Entry #{entry.triggerEntryId})
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LIVE SINGLE LEG QUEUE LINEAGE TABLE */}
      {data.queueWindow.length > 0 && (
        <div
          style={{
            padding: '18px 20px',
            borderRadius: 18,
            background: 'rgba(11, 16, 40, 0.85)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Activity size={16} color="#06b6d4" />
              Live Single Leg Queue Sequence (Around Head #{data.queueHead})
            </h4>
            <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
              Shows recently paid entries, current Queue Head, upcoming turns & your position
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: '#94a3b8' }}>
                  <th style={{ padding: '10px 12px' }}>ENTRY NO.</th>
                  <th style={{ padding: '10px 12px' }}>MEMBER / WALLET</th>
                  <th style={{ padding: '10px 12px' }}>TYPE</th>
                  <th style={{ padding: '10px 12px' }}>STATUS</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>NEW IDs NEEDED</th>
                </tr>
              </thead>
              <tbody>
                {data.queueWindow.map((row) => {
                  const isTargetUser =
                    targetAddress && row.user?.toLowerCase() === targetAddress.toLowerCase()
                  const isLastPaid = data.lastPaidEntry && row.entryId === data.lastPaidEntry.entryId

                  return (
                    <tr
                      key={row.entryId}
                      style={{
                        borderBottom: '1px solid rgba(255,255,255,0.04)',
                        background: isTargetUser
                          ? 'rgba(6, 182, 212, 0.14)'
                          : row.isAtHead
                            ? 'rgba(251, 191, 36, 0.08)'
                            : isLastPaid
                              ? 'rgba(74, 222, 128, 0.06)'
                              : 'transparent',
                      }}
                    >
                      <td style={{ padding: '10px 12px', fontWeight: 900, color: '#fff' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span>#{row.entryId}</span>
                          {isTargetUser && (
                            <span style={{ fontSize: '0.64rem', background: '#06b6d4', color: '#000', padding: '1px 6px', borderRadius: 6, fontWeight: 900 }}>
                              YOU
                            </span>
                          )}
                          {row.isAtHead && (
                            <span style={{ fontSize: '0.64rem', background: '#fbbf24', color: '#000', padding: '1px 6px', borderRadius: 6, fontWeight: 900 }}>
                              QUEUE HEAD
                            </span>
                          )}
                          {isLastPaid && (
                            <span style={{ fontSize: '0.64rem', background: '#4ade80', color: '#000', padding: '1px 6px', borderRadius: 6, fontWeight: 900 }}>
                              LAST PAID
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', color: '#cbd5e1' }}>
                        <span style={{ fontWeight: 700, color: isTargetUser ? '#22d3ee' : '#fff' }}>
                          {row.memberId > 0 ? `ELZ${row.memberId}` : 'Member'}
                        </span>{' '}
                        <span style={{ color: '#94a3b8', fontSize: '0.74rem' }}>({formatShortAddr(row.user)})</span>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            color: row.isReentry ? '#c084fc' : '#38bdf8',
                          }}
                        >
                          {row.isReentry ? `Re-entry of #${row.originalEntryId}` : 'Original'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        {row.isCompleted ? (
                          <span style={{ color: '#4ade80', fontWeight: 800, fontSize: '0.74rem' }}>
                            ✅ Paid $25
                          </span>
                        ) : row.isAtHead ? (
                          <span style={{ color: '#fbbf24', fontWeight: 800, fontSize: '0.74rem' }}>
                            🎯 Next Payout
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8', fontWeight: 700, fontSize: '0.74rem' }}>
                            ⏳ Waiting ({row.spotsAhead} ahead)
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800 }}>
                        {row.isCompleted ? (
                          <span style={{ color: '#4ade80' }}>Completed</span>
                        ) : (
                          <span style={{ color: row.isAtHead ? '#4ade80' : '#fbbf24' }}>
                            {row.newIdsNeeded} {row.newIdsNeeded === 1 ? 'ID' : 'IDs'}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

export default SingleLegTreePanel
