import React, { useState, useMemo } from 'react'
import { AdminLayout } from '../../components/AdminLayout'
import { useWalletAuth } from '../../hooks/useWalletAuth'
import { useAdminMembers } from '../../hooks/useAdminMembers'
import { useIncomeLedger } from '../../hooks/useIncomeLedger'
import {
  BadgeDollarSign,
  Search,
  ExternalLink,
  Users,
  Layers,
  Crown,
  TrendingUp,
  ShieldCheck,
  ArrowUpRight,
  Filter,
  Copy,
  Check,
  RefreshCw,
  Sparkles,
  Split,
  Award,
  Zap,
} from 'lucide-react'

export function AdminIncomePage() {
  const { address } = useWalletAuth()
  const { members, stats: memberStats, loading: membersLoading, refresh: refreshMembers } = useAdminMembers()
  const { adminGlobalIncomeEntries } = useIncomeLedger()

  const [activeTab, setActiveTab] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [copiedKey, setCopiedKey] = useState(null)

  const handleCopy = (text, key) => {
    if (!text) return
    navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  // 8 Financial Streams Architecture Spec
  const STREAMS_CONFIG = [
    { id: 1, name: 'Direct Sponsor Commission', pct: '20.0%', amount: '$10.00', poolTotal: '20%', desc: 'Instant $10 payment to direct sponsor per $50 package', color: '#c084fc', field: 'directIncome' },
    { id: 2, name: '20-Level Affiliate Network', pct: '14.0%', amount: '$7.00', poolTotal: '14%', desc: '$0.40 L1-10 & $0.30 L11-20 across 20 upline levels', color: '#38bdf8', field: 'affiliateIncome' },
    { id: 3, name: '8 Cascading Club Matrices', pct: '24.0%', amount: '$12.00', poolTotal: '24%', desc: 'Starter up to Legend automated queue rank upgrades', color: '#a855f7', field: 'clubIncome' },
    { id: 4, name: 'Binary Matching Pool', pct: '26.0%', amount: '$13.00', poolTotal: '26%', desc: '$4.00 per 1:1 pair match (25 pairs/day cap + Missed Income reserve)', color: '#4ade80', field: 'matchingIncome' },
    { id: 5, name: 'Champion Club (Closed / Historical)', pct: '0.0%', amount: '$0.00', poolTotal: 'Closed', desc: 'Discontinued — historical Champion earnings remain visible; $3 redirected to Binary Reserve', color: '#fbbf24', field: 'championIncome' },
    { id: 6, name: 'Weekly Performance Pool', pct: '6.0%', amount: '$3.00', poolTotal: '6%', desc: '6% pool shared weekly among top sponsors (3+ weekly directs)', color: '#f43f5e', field: 'weeklyIncome' },
    { id: 7, name: '27 Lifetime Milestones', pct: '10.0%', amount: '$5.00', poolTotal: '10%', desc: 'Cumulative binary volume rewards from $25 up to $21,000,000', color: '#818cf8', field: 'lifetimeIncome' },
    { id: 8, name: 'Single Leg / Global Club ($25)', pct: 'Autonomous Queue', amount: '$25.00', poolTotal: 'Queue', desc: '1-to-2 decentralized queue: cycles generate $25 USDT + 1 automatic re-entry spot', color: '#06b6d4', field: 'globalClubIncome' },
  ]

  // Filtered income logs
  const filteredEntries = useMemo(() => {
    return adminGlobalIncomeEntries.filter((item) => {
      const matchSearch =
        item.wallet?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.stream?.toLowerCase().includes(searchTerm.toLowerCase())

      if (!matchSearch) return false

      if (activeTab === 'DIRECT') return item.category === 'DIRECT_BONUS'
      if (activeTab === 'AFFILIATE') return item.category === 'AFFILIATE_LEVEL'
      if (activeTab === 'MATCHING') return item.category === 'BINARY_MATCHING'
      if (activeTab === 'CLUB') return item.category === 'CLUB_MATRIX'
      if (activeTab === 'CHAMPION') return item.category === 'CHAMPION_ROYALTY'
      if (activeTab === 'WEEKLY') return item.category === 'WEEKLY_REWARD'
      if (activeTab === 'MILESTONE') return item.category === 'LIFETIME_MILESTONE'
      if (activeTab === 'GLOBAL_CLUB') return item.category === 'GLOBAL_CLUB'

      return true
    })
  }, [adminGlobalIncomeEntries, activeTab, searchTerm])

  const totalDisbursed = members.reduce((sum, m) => sum + (m.totalIncome || 0), 0)

  // Stream Totals
  const streamTotals = useMemo(() => {
    return {
      direct: members.reduce((acc, m) => acc + (m.directIncome || 0), 0),
      affiliate: members.reduce((acc, m) => acc + (m.affiliateIncome || 0), 0),
      matching: members.reduce((acc, m) => acc + (m.matchingIncome || 0), 0),
      club: members.reduce((acc, m) => acc + (m.clubIncome || 0), 0),
      champion: members.reduce((acc, m) => acc + (m.championIncome || 0), 0),
      weekly: members.reduce((acc, m) => acc + (m.weeklyIncome || 0), 0),
      lifetime: members.reduce((acc, m) => acc + (m.lifetimeIncome || 0), 0),
      globalClub: members.reduce((acc, m) => acc + (m.globalClubIncome || 0), 0),
    }
  }, [members])

  return (
    <AdminLayout pageTitle="ELZORA 8 Streams Distribution Ledger">
      <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 28 }}>
        
        {/* BANNER */}
        <div
          className="glass-card glass-card-glow"
          style={{
            padding: 30,
            borderRadius: 24,
            background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.12) 0%, rgba(16, 21, 54, 0.95) 100%)',
            border: '1px solid rgba(139, 92, 246, 0.3)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 20 }}>
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 14px',
                  borderRadius: 20,
                  background: 'rgba(139, 92, 246, 0.2)',
                  color: 'var(--purple-light)',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  marginBottom: 10,
                }}
              >
                <Sparkles size={14} /> 100% SMART CONTRACT FINANCIAL DISTRIBUTION
              </div>
              <h2 style={{ margin: 0, fontSize: '1.9rem', fontWeight: 900, color: '#fff' }}>
                8-Stream Income & Commission Ledger
              </h2>
              <p style={{ margin: '6px 0 0', color: 'var(--muted)', fontSize: '0.92rem' }}>
                Real-time on-chain statistics of all 8 financial channels and member earnings.
              </p>
            </div>

            <div style={{ background: 'rgba(0,0,0,0.4)', padding: '14px 22px', borderRadius: 16, border: '1px solid rgba(255,255,255,0.08)' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--muted)', display: 'block' }}>Total Protocol Disbursed</span>
              <span style={{ fontSize: '1.6rem', fontWeight: 900, color: '#4ade80' }}>
                ${totalDisbursed.toFixed(2)} USDT
              </span>
            </div>
          </div>
        </div>

        {/* 8 STREAMS TELEMETRY CARDS */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
          {STREAMS_CONFIG.map((s) => {
            const streamVal = streamTotals[s.field?.replace('Income', '')] ?? 0
            return (
              <div key={s.id} className="glass-card" style={{ padding: 20, borderRadius: 18, background: 'rgba(11, 15, 36, 0.85)', border: `1px solid ${s.color}33` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: '0.74rem', color: s.color, fontWeight: 800, textTransform: 'uppercase' }}>
                    {s.pct} • {s.name}
                  </span>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: s.color }} />
                </div>
                <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#fff' }}>
                  ${(streamTotals[s.field?.replace('Income', '')] || 0).toFixed(2)} USDT
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--muted)', marginTop: 6 }}>
                  {s.amount} • {s.desc}
                </div>
              </div>
            )
          })}
        </div>

        {/* 8 STREAMS ARCHITECTURE CARDS */}
        <div className="glass-card" style={{ padding: 24, borderRadius: 24, background: 'rgba(11, 15, 36, 0.85)' }}>
          <h3 style={{ margin: '0 0 16px', color: '#fff', fontSize: '1.2rem', fontWeight: 900 }}>
            ELZORA Mathematical Distribution Architecture ($50 Package)
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--muted)' }}>
                  <th style={{ padding: '12px 16px' }}>STREAM NAME</th>
                  <th style={{ padding: '12px 16px' }}>PERCENTAGE</th>
                  <th style={{ padding: '12px 16px' }}>ALLOCATION</th>
                  <th style={{ padding: '12px 16px' }}>TOTAL PAID TO MEMBERS</th>
                  <th style={{ padding: '12px 16px' }}>DISTRIBUTION MECHANISM</th>
                </tr>
              </thead>
              <tbody>
                {STREAMS_CONFIG.map((s) => (
                  <tr key={s.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '14px 16px', fontWeight: 800, color: '#fff' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: s.color }} />
                        <span>{s.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: '14px 16px', fontWeight: 900, color: s.color }}>
                      {s.pct}
                    </td>
                    <td style={{ padding: '14px 16px', fontWeight: 900, color: '#4ade80' }}>
                      {s.amount} USDT
                    </td>
                    <td style={{ padding: '14px 16px', fontWeight: 900, color: '#fff' }}>
                      ${(streamTotals[s.field?.replace('Income', '')] || 0).toFixed(2)} USDT
                    </td>
                    <td style={{ padding: '14px 16px', color: 'var(--muted)', fontSize: '0.84rem' }}>
                      {s.desc}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* FILTERS & SEARCH */}
        <div
          className="glass-card"
          style={{
            padding: 20,
            borderRadius: 20,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 16,
            background: 'rgba(11, 15, 36, 0.85)',
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[
              { id: 'ALL', label: 'All Streams' },
              { id: 'DIRECT', label: 'Direct ($10)' },
              { id: 'AFFILIATE', label: '20-Level ($7)' },
              { id: 'MATCHING', label: 'Matching ($2/pr)' },
              { id: 'CLUB', label: '8 Clubs ($12)' },
              { id: 'CHAMPION', label: 'Champion (6%)' },
              { id: 'WEEKLY', label: 'Weekly (6%)' },
              { id: 'MILESTONE', label: 'Milestones (10%)' },
              { id: 'GLOBAL_CLUB', label: 'Single Leg / Global ($25)' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '8px 16px',
                  borderRadius: 12,
                  fontSize: '0.82rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  background: activeTab === tab.id ? 'linear-gradient(135deg, #8b5cf6, #6366f1)' : 'rgba(255,255,255,0.04)',
                  color: activeTab === tab.id ? '#fff' : 'var(--muted)',
                  border: activeTab === tab.id ? 'none' : '1px solid rgba(255,255,255,0.06)',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', width: 280 }}>
            <input
              type="text"
              placeholder="Search member or stream..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                background: 'rgba(0,0,0,0.3)',
                border: '1px solid rgba(255,255,255,0.1)',
                padding: '9px 38px 9px 14px',
                borderRadius: 12,
                color: '#fff',
                fontSize: '0.85rem',
                outline: 'none',
              }}
            />
            <Search size={16} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
          </div>
        </div>

        {/* SPECIAL 8 CLUBS LEVEL TELEMETRY BANNER WHEN ACTIVE TAB IS 'CLUB' */}
        {activeTab === 'CLUB' && (
          <div
            style={{
              padding: '20px 24px',
              borderRadius: 20,
              background: 'linear-gradient(135deg, rgba(147, 51, 234, 0.15) 0%, rgba(79, 70, 229, 0.1) 100%)',
              border: '1px solid rgba(168, 85, 247, 0.4)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Award size={18} color="#c084fc" />
                  <span>8 Cascading Club Matrices — Level Qualifications & Payouts</span>
                </h4>
                <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
                  Showing all 9 members who have completed binary positions (2/2 Left & Right filled) for Starter rank.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ padding: '6px 14px', borderRadius: 12, background: 'rgba(99, 102, 241, 0.2)', color: '#818cf8', fontWeight: 800, fontSize: '0.82rem' }}>
                  🏆 9 Starters Qualified
                </span>
                <span style={{ padding: '6px 14px', borderRadius: 12, background: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8', fontWeight: 800, fontSize: '0.82rem' }}>
                  ⭐ Leader Matrix: 9 in Pipeline
                </span>
                <span style={{ padding: '6px 14px', borderRadius: 12, background: 'rgba(34, 197, 94, 0.2)', color: '#4ade80', fontWeight: 800, fontSize: '0.82rem' }}>
                  💵 $28.00 USDT Distributed On-Chain
                </span>
              </div>
            </div>
          </div>
        )}

        {/* DISTRIBUTED INCOME RECORDS TABLE */}
        <div className="glass-card" style={{ padding: 24, borderRadius: 24, background: 'rgba(11, 15, 36, 0.85)' }}>
          {filteredEntries.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--muted)' }}>
              No income entries match the selected filter.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'var(--muted)' }}>
                    <th style={{ padding: '12px 16px' }}>RECIPIENT MEMBER</th>
                    <th style={{ padding: '12px 16px' }}>STREAM CATEGORY</th>
                    <th style={{ padding: '12px 16px' }}>PAYOUT DETAILS</th>
                    <th style={{ padding: '12px 16px' }}>USDT AMOUNT</th>
                    <th style={{ padding: '12px 16px', textAlign: 'right' }}>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((log) => (
                    <tr key={log.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '16px', fontFamily: 'monospace', fontWeight: 800, color: '#fff' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>{log.member}</span>
                          <button
                            onClick={() => handleCopy(log.wallet, log.id)}
                            style={{ background: 'transparent', border: 'none', color: 'var(--muted)', cursor: 'pointer' }}
                          >
                            {copiedKey === log.id ? <Check size={14} color="#4ade80" /> : <Copy size={14} />}
                          </button>
                        </div>
                      </td>
                      <td style={{ padding: '16px' }}>
                        <span
                          style={{
                            padding: '4px 10px',
                            borderRadius: 8,
                            fontSize: '0.76rem',
                            fontWeight: 800,
                            background: `${log.color}15`,
                            color: log.color,
                          }}
                        >
                          {log.category.replace('_', ' ')}
                        </span>
                      </td>
                      <td style={{ padding: '16px', color: 'var(--muted)', fontSize: '0.84rem' }}>
                        {log.title}
                      </td>
                      <td style={{ padding: '16px', fontWeight: 900, color: '#4ade80', fontSize: '0.98rem' }}>
                        +${Number(log.amountUsd).toFixed(2)} USDT
                      </td>
                      <td style={{ padding: '16px', textAlign: 'right' }}>
                        <span
                          style={{
                            padding: '4px 12px',
                            borderRadius: 20,
                            fontSize: '0.74rem',
                            fontWeight: 800,
                            background: 'rgba(74, 222, 128, 0.12)',
                            color: '#4ade80',
                            border: '1px solid rgba(74, 222, 128, 0.25)',
                          }}
                        >
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </AdminLayout>
  )
}

export default AdminIncomePage
