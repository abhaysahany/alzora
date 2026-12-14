import { isAddress } from 'viem'

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'

export const CLUB_MATRIX_CONFIGS = [
  { index: 0, name: 'Starter', requiredMembers: 2, grossIncome: 24, upgradeFee: 14, sponsorIncome: 0, netProfit: 10, color: '#818cf8', gradient: 'linear-gradient(135deg, #6366f1, #8b5cf6)' },
  { index: 1, name: 'Leader', requiredMembers: 4, grossIncome: 56, upgradeFee: 30, sponsorIncome: 0, netProfit: 26, color: '#38bdf8', gradient: 'linear-gradient(135deg, #0ea5e9, #38bdf8)' },
  { index: 2, name: 'Achiever', requiredMembers: 8, grossIncome: 240, upgradeFee: 96, sponsorIncome: 24, netProfit: 120, color: '#c084fc', gradient: 'linear-gradient(135deg, #a855f7, #d946ef)' },
  { index: 3, name: 'Mentor', requiredMembers: 16, grossIncome: 1536, upgradeFee: 500, sponsorIncome: 125, netProfit: 911, color: '#f472b6', gradient: 'linear-gradient(135deg, #ec4899, #f43f5e)' },
  { index: 4, name: 'Director', requiredMembers: 32, grossIncome: 16000, upgradeFee: 5000, sponsorIncome: 1250, netProfit: 9750, color: '#fbbf24', gradient: 'linear-gradient(135deg, #f59e0b, #eab308)' },
  { index: 5, name: 'Elite', requiredMembers: 64, grossIncome: 320000, upgradeFee: 15000, sponsorIncome: 3750, netProfit: 301250, color: '#4ade80', gradient: 'linear-gradient(135deg, #22c55e, #10b981)' },
  { index: 6, name: 'Crown', requiredMembers: 128, grossIncome: 1920000, upgradeFee: 30000, sponsorIncome: 7500, netProfit: 1882500, color: '#fb923c', gradient: 'linear-gradient(135deg, #f97316, #fb923c)' },
  { index: 7, name: 'Legend', requiredMembers: 256, grossIncome: 7680000, upgradeFee: 0, sponsorIncome: 0, netProfit: 7680000, color: '#f87171', gradient: 'linear-gradient(135deg, #ef4444, #f43f5e)' },
]

export function isValidNonZeroAddr(addr) {
  return Boolean(addr && typeof addr === 'string' && addr !== ZERO_ADDRESS && isAddress(addr))
}

/**
 * Fetches the focus user's Personal Binary Subtree up to `maxDepth` via batched Gateway RPC calls,
 * enriching every node with live on-chain `userClubProgress(0..7)` & `userRankCompleted(0..7)`.
 */
export async function fetchClubSubtree({
  publicClient,
  gatewayAddress,
  gatewayAbi,
  rootAddress,
  maxDepth = 4,
  memberMap = new Map(),
}) {
  if (!publicClient || !gatewayAddress || !isValidNonZeroAddr(rootAddress)) {
    return { root: null, allNodes: [], maxFetchedDepth: 0 }
  }

  const rootLower = rootAddress.toLowerCase()
  const nodeCache = new Map() // lowerAddr -> fetched node payload

  async function fetchSingleNode(addr) {
    const lc = addr.toLowerCase()
    if (nodeCache.has(lc)) return nodeCache.get(lc)

    const cached = memberMap.get(lc)
    let profile = null
    let memberId = cached?.memberId || ''
    let memberIdRaw = cached?.memberIdRaw || 0

    try {
      const [uRes, mIdRes] = await Promise.all([
        publicClient.readContract({
          address: gatewayAddress,
          abi: gatewayAbi,
          functionName: 'getUser',
          args: [addr],
        }),
        memberId
          ? Promise.resolve(BigInt(memberIdRaw || 0))
          : publicClient
              .readContract({
                address: gatewayAddress,
                abi: gatewayAbi,
                functionName: 'getMemberId',
                args: [addr],
              })
              .catch(() => 0n),
      ])
      profile = uRes
      const mNum = Number(mIdRes || 0n)
      if (mNum > 0) {
        memberIdRaw = mNum
        memberId = `ELZ${mNum}`
      }
    } catch (err) {
      console.warn('fetchClubSubtree getUser failed for', addr, err)
      if (cached) {
        profile = {
          sponsor: cached.sponsor,
          leftChild: cached.leftChild || ZERO_ADDRESS,
          rightChild: cached.rightChild || ZERO_ADDRESS,
          currentRank: BigInt(cached.currentRank || 1),
          leftTeamCount: BigInt(cached.leftTeamCount || 0),
          rightTeamCount: BigInt(cached.rightTeamCount || 0),
          directCount: BigInt(cached.directCount || 0),
          isRegistered: cached.active !== false,
        }
      }
    }

    const currentRank = Number(profile?.currentRank || 1)
    // Only ranks up to min(7, currentRank) can have non-zero on-chain progress/completion
    // Wait: due to _getClubTargetUpline skip-up, even a lower-rank node cannot progress rank r
    // unless rank r-1 is already completed or skipped, so maxRankQuery covers currentRank + 1 safely.
    const maxRankToQuery = Math.min(7, Math.max(1, currentRank))
    const ranks = CLUB_MATRIX_CONFIGS.map((cfg) => ({
      index: cfg.index,
      name: cfg.name,
      requiredMembers: cfg.requiredMembers,
      progress: 0,
      completed: false,
    }))

    try {
      const queries = []
      for (let r = 0; r <= maxRankToQuery; r++) {
        queries.push(
          Promise.all([
            publicClient
              .readContract({
                address: gatewayAddress,
                abi: gatewayAbi,
                functionName: 'userClubProgress',
                args: [addr, BigInt(r)],
              })
              .catch(() => 0n),
            publicClient
              .readContract({
                address: gatewayAddress,
                abi: gatewayAbi,
                functionName: 'userRankCompleted',
                args: [addr, BigInt(r)],
              })
              .catch(() => false),
          ]).then(([prog, comp]) => ({ r, progress: Number(prog || 0n), completed: Boolean(comp) }))
        )
      }
      const rankResults = await Promise.all(queries)
      rankResults.forEach(({ r, progress, completed }) => {
        ranks[r].progress = progress
        ranks[r].completed = completed
      })
    } catch (err) {
      console.warn('fetchClubSubtree rank progress failed for', addr, err)
    }

    const leftChildAddr = isValidNonZeroAddr(profile?.leftChild) ? profile.leftChild : null
    const rightChildAddr = isValidNonZeroAddr(profile?.rightChild) ? profile.rightChild : null
    const sponsor = isValidNonZeroAddr(profile?.sponsor) ? profile.sponsor : ZERO_ADDRESS

    const payload = {
      address: addr,
      memberId,
      memberIdRaw,
      sponsor,
      isDirect: sponsor.toLowerCase() === rootLower,
      currentRank,
      isRegistered: Boolean(profile?.isRegistered),
      directCount: Number(profile?.directCount || 0n),
      leftTeamCount: Number(profile?.leftTeamCount || 0n),
      rightTeamCount: Number(profile?.rightTeamCount || 0n),
      leftChildAddr,
      rightChildAddr,
      ranks,
    }

    nodeCache.set(lc, payload)
    return payload
  }

  // Level-by-level BFS up to maxDepth
  const rootPayload = await fetchSingleNode(rootAddress)
  const rootNode = {
    ...rootPayload,
    isEmpty: false,
    depth: 0,
    path: 'YOU',
    position: 'Root',
    parentAddress: null,
    parentMemberId: null,
    left: null,
    right: null,
  }

  let currentLevel = [rootNode]
  const allNodes = []
  let deepestFetched = 0

  for (let d = 0; d < maxDepth; d++) {
    const addressesToFetch = []
    currentLevel.forEach((node) => {
      if (node.leftChildAddr) addressesToFetch.push(node.leftChildAddr)
      if (node.rightChildAddr) addressesToFetch.push(node.rightChildAddr)
    })

    // Batch fetch in chunks of 10
    const uniqueAddrs = Array.from(new Set(addressesToFetch.map((a) => a.toLowerCase()))).map((lc) =>
      addressesToFetch.find((a) => a.toLowerCase() === lc)
    )
    for (let i = 0; i < uniqueAddrs.length; i += 10) {
      await Promise.all(uniqueAddrs.slice(i, i + 10).map((a) => fetchSingleNode(a)))
    }

    const nextLevel = []
    currentLevel.forEach((parentNode) => {
      const childDepth = d + 1
      if (childDepth > deepestFetched) deepestFetched = childDepth

      const makeChild = (childAddr, side) => {
        const prefix = parentNode.depth === 0 ? '' : `${parentNode.path} → `
        const path = `${prefix}${side === 'Left' ? 'L' : 'R'}`
        if (!childAddr) {
          return {
            isEmpty: true,
            depth: childDepth,
            position: side,
            path,
            parentAddress: parentNode.address,
            parentMemberId: parentNode.memberId || `${parentNode.address.slice(0, 6)}...`,
            left: null,
            right: null,
          }
        }
        const payload = nodeCache.get(childAddr.toLowerCase())
        if (!payload) return null
        const nodeObj = {
          ...payload,
          isEmpty: false,
          depth: childDepth,
          position: side,
          path,
          parentAddress: parentNode.address,
          parentMemberId: parentNode.memberId || `${parentNode.address.slice(0, 6)}...`,
          left: null,
          right: null,
        }
        allNodes.push(nodeObj)
        nextLevel.push(nodeObj)
        return nodeObj
      }

      parentNode.left = makeChild(parentNode.leftChildAddr, 'Left')
      parentNode.right = makeChild(parentNode.rightChildAddr, 'Right')
    })

    currentLevel = nextLevel
    if (currentLevel.length === 0) break
  }

  return { root: rootNode, allNodes, maxFetchedDepth: deepestFetched }
}

function mergeByDepth(target, source) {
  Object.entries(source || {}).forEach(([lvl, cnt]) => {
    target[lvl] = (target[lvl] || 0) + cnt
  })
  return target
}

/**
 * Computes theoretical cost for an empty node at `nodeDepth` to reach `rankIdx`.
 * In ElzoraMain._getClubTargetUpline, advancing through rank r cascades (r+1) hops
 * per rank, so total binary subtree depth needed below the empty node is:
 * rank 0 (Starter) -> +1 (3 total), rank 1 (Leader) -> +3 (15 total),
 * rank r -> triangular depth ((r + 1) * (r + 2)) / 2.
 */
function computeEmptySubtreeCost(nodeDepth, rankIdx) {
  const byDepth = {}
  let total = 0
  const maxOffset = ((rankIdx + 1) * (rankIdx + 2)) / 2
  for (let offset = 0; offset <= maxOffset; offset++) {
    const count = 2 ** offset
    const lvl = nodeDepth + offset
    byDepth[lvl] = (byDepth[lvl] || 0) + count
    total += count
  }
  return { total, byDepth, actions: [], isEstimated: nodeDepth + maxOffset > 4 }
}

/**
 * Collects all binary tree slots at exact relative offset `offset` below `startNode`.
 * Also records any missing intermediate ancestor slots encountered on the way down so we
 * neither under-count missing parents (e.g. an empty L2 required before L3) nor double-count them.
 */
function collectNodesAtRelativeOffset(startNode, offset, absDepth, ancestorPath = [], virtualPrefix = '') {
  if (startNode?.isUnfetchedExisting) {
    const virtualCount = 2 ** offset
    const out = []
    for (let i = 0; i < virtualCount; i++) {
      out.push({
        node: null,
        depth: absDepth + offset,
        isExistingUnfetchedRoot: offset === 0,
        missingAncestors: ancestorPath,
      })
    }
    return out
  }
  if (offset === 0) {
    return [{ node: startNode, depth: absDepth, missingAncestors: ancestorPath }]
  }
  if (!startNode || startNode.isEmpty) {
    const curPath = startNode?.isEmpty
      ? startNode.path
      : virtualPrefix || `L${absDepth}`
    const ancKey = startNode?.isEmpty && startNode?.parentAddress
      ? `${startNode.parentAddress}-${startNode.position}`.toLowerCase()
      : `virtual-${absDepth}-${curPath}`
    const nextMissing = [
      ...ancestorPath,
      {
        key: ancKey,
        parentAddress: startNode?.parentAddress || null,
        parentMemberId: startNode?.parentMemberId || null,
        side: startNode?.position || null,
        level: absDepth,
        path: curPath,
        note:
          startNode?.isEmpty && startNode?.parentAddress
            ? `Place 1 ID under ${startNode.parentMemberId} → ${startNode.position} (Level ${absDepth})`
            : null,
      },
    ]
    const leftList = collectNodesAtRelativeOffset(null, offset - 1, absDepth + 1, nextMissing, `${curPath}→L`)
    const rightList = collectNodesAtRelativeOffset(null, offset - 1, absDepth + 1, nextMissing, `${curPath}→R`)
    return [...leftList, ...rightList]
  }
  const leftArg =
    startNode.left ||
    (startNode.leftChildAddr ? { isUnfetchedExisting: true, isEmpty: false } : null)
  const rightArg =
    startNode.right ||
    (startNode.rightChildAddr ? { isUnfetchedExisting: true, isEmpty: false } : null)
  const leftList = collectNodesAtRelativeOffset(leftArg, offset - 1, absDepth + 1, ancestorPath)
  const rightList = collectNodesAtRelativeOffset(rightArg, offset - 1, absDepth + 1, ancestorPath)
  return [...leftList, ...rightList]
}

/**
 * Recursive minimum new IDs & level-by-level placement calculator for `node` to complete `rankIdx`.
 */
function minIdsToCompleteRank(node, nodeDepth, rankIdx, maxFetchedDepth) {
  if (!node || node.isEmpty) {
    // If parent was already missing or empty slot itself
    const emptyCost = computeEmptySubtreeCost(nodeDepth, rankIdx)
    if (node?.isEmpty && node.parentAddress) {
      emptyCost.actions.push({
        parentAddress: node.parentAddress,
        parentMemberId: node.parentMemberId,
        side: node.position,
        level: nodeDepth,
        path: node.path,
        needCount: 1,
        note: `Open ${node.position} slot under ${node.parentMemberId} (Level ${nodeDepth})`,
      })
    }
    return emptyCost
  }

  const rankState = node.ranks?.[rankIdx]
  if (rankState?.completed) {
    return { total: 0, byDepth: {}, actions: [], isEstimated: false }
  }

  const required = CLUB_MATRIX_CONFIGS[rankIdx].requiredMembers

  // Base case: Starter (rankIdx === 0) needs Left & Right children at nodeDepth + 1
  if (rankIdx === 0) {
    const byDepth = {}
    const actions = []
    let total = 0

    const childSides = [
      { child: node.left, hasChild: Boolean(node.leftChildAddr), side: 'Left' },
      { child: node.right, hasChild: Boolean(node.rightChildAddr), side: 'Right' },
    ]
    childSides.forEach(({ child, hasChild, side }) => {
      if (!hasChild || child?.isEmpty) {
        total += 1
        byDepth[nodeDepth + 1] = (byDepth[nodeDepth + 1] || 0) + 1
        const safeShort = node.address ? `${node.address.slice(0, 6)}...` : 'Member'
        const pLabel = node.memberId || safeShort
        actions.push({
          parentAddress: node.address,
          parentMemberId: pLabel,
          side,
          level: nodeDepth + 1,
          path: child?.path || `${node.path === 'YOU' ? '' : `${node.path} → `}${side === 'Left' ? 'L' : 'R'}`,
          needCount: 1,
          note: `Place 1 ID under ${pLabel} → ${side} (Level ${nodeDepth + 1})`,
        })
      }
    })

    return { total, byDepth, actions, isEstimated: false }
  }

  // Recursive case: rankIdx >= 1 (Leader .. Legend)
  // Downlines completing (rankIdx - 1) reside at relative offset (rankIdx + 1) below `node`
  const offset = rankIdx + 1
  const branchSlots = collectNodesAtRelativeOffset(node, offset, nodeDepth)

  const branchCosts = branchSlots.map((slot) => {
    let baseCost
    if (!slot.node) {
      baseCost = computeEmptySubtreeCost(slot.depth, rankIdx - 1)
      if (slot.isExistingUnfetchedRoot) {
        if (baseCost.byDepth[slot.depth] > 0) {
          baseCost.byDepth[slot.depth] -= 1
          if (baseCost.byDepth[slot.depth] === 0) delete baseCost.byDepth[slot.depth]
          baseCost.total = Math.max(0, baseCost.total - 1)
        }
        baseCost.isEstimated = true
      }
    } else {
      baseCost = minIdsToCompleteRank(slot.node, slot.depth, rankIdx - 1, maxFetchedDepth)
    }
    return { ...baseCost, missingAncestors: slot.missingAncestors || [] }
  })

  const alreadyDoneInSubtree = branchCosts.filter((c) => c.total === 0).length
  const onChainProgress = Math.max(rankState?.progress || 0, alreadyDoneInSubtree)
  const remainingNeeded = Math.max(0, required - onChainProgress)

  if (remainingNeeded === 0) {
    return { total: 0, byDepth: {}, actions: [], isEstimated: false }
  }

  const incompleteCosts = branchCosts
    .filter((c) => c.total > 0)
    .sort((a, b) => a.total - b.total)

  const chosen = incompleteCosts.slice(0, remainingNeeded)
  const totalByDepth = {}
  const actions = []
  const seenAncestors = new Set()
  let total = 0
  let isEstimated = nodeDepth + offset > maxFetchedDepth

  chosen.forEach((c) => {
    // Count each missing intermediate parent slot at most once across chosen branches
    c.missingAncestors.forEach((anc) => {
      if (!seenAncestors.has(anc.key)) {
        seenAncestors.add(anc.key)
        total += 1
        totalByDepth[anc.level] = (totalByDepth[anc.level] || 0) + 1
        if (anc.note) actions.push(anc)
      }
    })
    total += c.total
    mergeByDepth(totalByDepth, c.byDepth)
    actions.push(...c.actions)
    if (c.isEstimated) isEstimated = true
  })

  return { total, byDepth: totalByDepth, actions, isEstimated }
}

/**
 * Builds complete Pool 1..8 roadmap for the focus user (`root`).
 */
export function calculateAllPoolRequirements(rootNode, maxFetchedDepth = 4) {
  if (!rootNode) return []

  return CLUB_MATRIX_CONFIGS.map((cfg) => {
    const rankState = rootNode.ranks?.[cfg.index] || { progress: 0, completed: false }
    const progress = rankState.progress || 0
    const completed = Boolean(rankState.completed)

    const calc = completed
      ? { total: 0, byDepth: {}, actions: [], isEstimated: false }
      : minIdsToCompleteRank(rootNode, 0, cfg.index, maxFetchedDepth)

    // Deduplicate & keep top 6 actionable direct empty slots
    const uniqueActions = []
    const seenKeys = new Set()
    for (const act of calc.actions) {
      if (!act?.note || !act.parentAddress) continue
      const key = `${act.parentAddress}-${act.side}`.toLowerCase()
      if (!seenKeys.has(key)) {
        seenKeys.add(key)
        uniqueActions.push(act)
      }
      if (uniqueActions.length >= 6) break
    }

    const pct = completed ? 100 : Math.min(100, Math.round((progress / cfg.requiredMembers) * 100))

    return {
      ...cfg,
      progress,
      completed,
      pct,
      remainingSlots: completed ? 0 : Math.max(0, cfg.requiredMembers - progress),
      minimumNewIdsRequired: calc.total,
      idsByDepth: calc.byDepth,
      priorityActions: uniqueActions,
      isEstimated: calc.isEstimated,
    }
  })
}

/**
 * Fetches all 8 Separate Global Pool Trees from ElzoraMain (`getGlobalClubPoolNodes` & `globalClubPoolHead`)
 * along with the focus user's on-chain `userClubProgress` & `userRankCompleted` from ElzoraGateway.
 */
export async function fetchGlobalClubPoolState({
  publicClient,
  mainAddress,
  mainAbi,
  gatewayAddress,
  gatewayAbi,
  focusAddress,
  memberMap = new Map(),
}) {
  if (!publicClient || !mainAddress || !gatewayAddress || !isValidNonZeroAddr(focusAddress)) {
    return {
      focusAddress: focusAddress || '',
      focusMemberId: '',
      poolRoadmap: [],
      idLookup: new Map(),
    }
  }

  const focusLower = focusAddress.toLowerCase()
  const rankIndices = CLUB_MATRIX_CONFIGS.map((c) => BigInt(c.index))

  const [poolNodeArrays, poolHeads, focusProgresses, focusCompletions, focusMIdRaw] = await Promise.all([
    Promise.all(
      rankIndices.map((idx) =>
        publicClient
          .readContract({
            address: mainAddress,
            abi: mainAbi,
            functionName: 'getGlobalClubPoolNodes',
            args: [idx],
          })
          .catch(() => []),
      ),
    ),
    Promise.all(
      rankIndices.map((idx) =>
        publicClient
          .readContract({
            address: mainAddress,
            abi: mainAbi,
            functionName: 'globalClubPoolHead',
            args: [idx],
          })
          .catch(() => 0n),
      ),
    ),
    Promise.all(
      rankIndices.map((idx) =>
        publicClient
          .readContract({
            address: gatewayAddress,
            abi: gatewayAbi,
            functionName: 'userClubProgress',
            args: [focusAddress, idx],
          })
          .catch(() => 0n),
      ),
    ),
    Promise.all(
      rankIndices.map((idx) =>
        publicClient
          .readContract({
            address: gatewayAddress,
            abi: gatewayAbi,
            functionName: 'userRankCompleted',
            args: [focusAddress, idx],
          })
          .catch(() => false),
      ),
    ),
    publicClient
      .readContract({
        address: gatewayAddress,
        abi: gatewayAbi,
        functionName: 'getMemberId',
        args: [focusAddress],
      })
      .catch(() => 0n),
  ])

  const idLookup = new Map()
  const missingAddrs = new Set()

  const registerAddr = (addr) => {
    if (!isValidNonZeroAddr(addr)) return
    const lc = addr.toLowerCase()
    if (idLookup.has(lc)) return
    const cached = memberMap.get(lc)
    if (cached?.memberId) {
      idLookup.set(lc, cached.memberId)
    } else {
      missingAddrs.add(addr)
    }
  }

  registerAddr(focusAddress)
  poolNodeArrays.forEach((arr) => {
    ;(arr || []).forEach(registerAddr)
  })

  if (Number(focusMIdRaw || 0n) > 0) {
    idLookup.set(focusLower, `ELZ${Number(focusMIdRaw)}`)
    missingAddrs.delete(focusAddress)
  }

  if (missingAddrs.size > 0) {
    const missingList = Array.from(missingAddrs)
    const BATCH = 25
    for (let i = 0; i < missingList.length; i += BATCH) {
      const slice = missingList.slice(i, i + BATCH)
      const ids = await Promise.all(
        slice.map((addr) =>
          publicClient
            .readContract({
              address: gatewayAddress,
              abi: gatewayAbi,
              functionName: 'getMemberId',
              args: [addr],
            })
            .catch(() => 0n),
        ),
      )
      slice.forEach((addr, j) => {
        const num = Number(ids[j] || 0n)
        idLookup.set(addr.toLowerCase(), num > 0 ? `ELZ${num}` : `${addr.slice(0, 6)}...${addr.slice(-4)}`)
      })
    }
  }

  let cumulativeMultiplier = 1
  let prevApproxSystemIds = 0

  const poolRoadmap = CLUB_MATRIX_CONFIGS.map((cfg, r) => {
    const nodes = (poolNodeArrays[r] || []).map((a) => String(a))
    const headIndex = Number(poolHeads[r] || 0n)
    const myIdx = nodes.findIndex((a) => a.toLowerCase() === focusLower)
    const progress = Number(focusProgresses[r] || 0n)
    const completed = Boolean(focusCompletions[r])
    const pct = completed ? 100 : Math.min(100, Math.round((progress / cfg.requiredMembers) * 100))
    const remainingSlots = completed ? 0 : Math.max(0, cfg.requiredMembers - progress)

    const systemIdMultiplier = cumulativeMultiplier
    cumulativeMultiplier = cumulativeMultiplier * cfg.requiredMembers

    // In Top-to-Bottom, Left-to-Right N-ary global array, node at index `p` fills its `arity` slots
    // at indices `p * arity + 1` .. `p * arity + arity`. So it completes when `nodes.length >= p * arity + arity + 1`.
    const remainingGlobalEntrantsNeeded = completed
      ? 0
      : myIdx >= 0
      ? Math.max(0, myIdx * cfg.requiredMembers + cfg.requiredMembers + 1 - nodes.length)
      : null

    // Approximate total new system registrations needed for this pool to complete:
    // - If already entered: remaining entrants in this pool * steady-state system IDs per entrant
    // - If not entered yet: approx IDs to finish previous pool + (arity * multiplier) behind them
    const approxSystemIdsNeeded = completed
      ? 0
      : myIdx >= 0
      ? remainingGlobalEntrantsNeeded * systemIdMultiplier
      : prevApproxSystemIds + cfg.requiredMembers * systemIdMultiplier

    prevApproxSystemIds = approxSystemIdsNeeded

    return {
      ...cfg,
      nodes,
      poolTotalEntrants: nodes.length,
      headIndex,
      myIdx,
      myPoolPosition: myIdx >= 0 ? myIdx + 1 : null,
      entered: myIdx >= 0,
      progress,
      completed,
      pct,
      remainingSlots,
      remainingGlobalEntrantsNeeded,
      systemIdMultiplier,
      approxSystemIdsNeeded,
    }
  })

  return {
    focusAddress,
    focusMemberId: idLookup.get(focusLower) || memberMap.get(focusLower)?.memberId || '',
    poolRoadmap,
    idLookup,
  }
}

/**
 * Builds a Top-to-Bottom, Left-to-Right tree object for the selected Global Pool `poolInfo`.
 */
export function buildGlobalPoolTreeForRank(poolInfo, focusAddress, idLookup = new Map(), maxDepth = 2) {
  if (!poolInfo || !poolInfo.nodes || poolInfo.nodes.length === 0) {
    return { root: null, showingFromGlobalRoot: false }
  }

  const { nodes, requiredMembers: arity, headIndex, myIdx } = poolInfo
  const focusLower = (focusAddress || '').toLowerCase()
  const startIdx = myIdx >= 0 ? myIdx : 0
  const showingFromGlobalRoot = myIdx < 0

  // For high-arity pools (8+), cap child recursion depth at 1 so UI remains clean and responsive
  const effectiveMaxDepth = arity >= 8 ? 1 : arity === 4 ? Math.min(maxDepth, 2) : maxDepth

  function buildNode(poolIdx, depth, slotNumberUnderParent = 0) {
    if (poolIdx >= nodes.length) return null
    const addr = nodes[poolIdx]
    const lc = addr.toLowerCase()
    const firstChildIdx = poolIdx * arity + 1
    const rawChildrenCount = Math.max(0, Math.min(arity, nodes.length - firstChildIdx))

    const children = []
    if (depth < effectiveMaxDepth) {
      // For arity >= 32, show all filled children + up to 4 empty slots + summary placeholder
      const maxSlotsToRender = arity >= 32 ? Math.min(arity, Math.max(rawChildrenCount + 4, 8)) : arity
      for (let s = 0; s < maxSlotsToRender; s++) {
        const childIdx = firstChildIdx + s
        if (childIdx < nodes.length) {
          children.push(buildNode(childIdx, depth + 1, s + 1))
        } else {
          children.push({
            isEmpty: true,
            poolIndex: childIdx,
            positionNumber: childIdx + 1,
            slotNumberUnderParent: s + 1,
            parentPoolPosition: poolIdx + 1,
            parentMemberId: idLookup.get(lc) || `${addr.slice(0, 6)}...`,
            depth: depth + 1,
            isNextGlobalSlot: childIdx === nodes.length,
          })
        }
      }
      if (maxSlotsToRender < arity) {
        children.push({
          isSummaryEmpty: true,
          remainingHidden: arity - maxSlotsToRender,
          depth: depth + 1,
        })
      }
    }

    return {
      isEmpty: false,
      poolIndex: poolIdx,
      positionNumber: poolIdx + 1,
      slotNumberUnderParent,
      address: addr,
      memberId: idLookup.get(lc) || `${addr.slice(0, 6)}...${addr.slice(-4)}`,
      isFocusUser: lc === focusLower,
      isHead: poolIdx === headIndex,
      depth,
      arity,
      filledCount: rawChildrenCount,
      completed: rawChildrenCount >= arity,
      children,
    }
  }

  return {
    root: buildNode(startIdx, 0, 0),
    showingFromGlobalRoot,
  }
}
