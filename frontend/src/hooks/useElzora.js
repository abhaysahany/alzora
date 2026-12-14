import { useState, useEffect, useCallback } from 'react'
import { useReadContract, useWriteContract, useChainId, usePublicClient } from 'wagmi'
import { formatUnits, parseUnits } from 'viem'
import { bsc, bscTestnet } from 'viem/chains'
import { useWalletAuth } from './useWalletAuth'
import {
  getContractAddresses,
  getTokenDecimals,
  ELZORA_GATEWAY_ABI,
  ELZORA_MAIN_ABI,
  ERC20_ABI,
} from '../web3/contracts'
import { formatErrorMessage } from '../utils/errorMessages'

const RANK_NAMES = [
  'None',
  'Starter',
  'Leader',
  'Achiever',
  'Mentor',
  'Director',
  'Elite',
  'Crown',
  'Legend',
]

function decodeElzoraError(err, fallback = 'Transaction failed. Please try again.') {
  return formatErrorMessage(err, fallback)
}

export function useElzora() {
  const { address, isConnected } = useWalletAuth()
  const chainId = useChainId()
  const activeChainId = Number(chainId) === 97 ? 97 : 56
  const CONTRACT_ADDRESSES = getContractAddresses(activeChainId)
  const tokenDecimals = getTokenDecimals(activeChainId)
  const activeChain = activeChainId === 97 ? bscTestnet : bsc

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const { writeContractAsync } = useWriteContract()
  const publicClient = usePublicClient({ chainId: activeChainId })

  // 1. Fetch User Dashboard via ElzoraGateway
  const {
    data: dashData,
    refetch: refetchDash,
    isFetched: isDashFetched,
    isLoading: isDashLoading,
    isError: isDashError,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.GATEWAY,
    abi: ELZORA_GATEWAY_ABI,
    functionName: 'getUserDashboard',
    args: [address],
    chainId: activeChainId,
    query: {
      enabled: Boolean(address && isConnected),
      staleTime: 30_000,
      refetchInterval: 15_000,
      refetchOnWindowFocus: false,
      retry: 3,
    },
  })

  // 1b. Direct fallback user read via Gateway
  const {
    data: directUserData,
    refetch: refetchDirectUser,
    isFetched: isDirectUserFetched,
    isLoading: isDirectUserLoading,
    isError: isDirectUserError,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.GATEWAY,
    abi: ELZORA_GATEWAY_ABI,
    functionName: 'getUser',
    args: [address],
    chainId: activeChainId,
    query: {
      enabled: Boolean(address && isConnected),
      staleTime: 30_000,
      refetchInterval: 15_000,
      refetchOnWindowFocus: false,
      retry: 3,
    },
  })

  // 1b-2. Direct fallback user read directly from ElzoraMain Proxy
  const {
    data: directMainUserData,
    refetch: refetchMainUser,
    isFetched: isMainUserFetched,
    isLoading: isMainUserLoading,
    isError: isMainUserError,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.ELZORA,
    abi: ELZORA_MAIN_ABI,
    functionName: 'getUser',
    args: [address],
    chainId: activeChainId,
    query: {
      enabled: Boolean(address && isConnected),
      staleTime: 30_000,
      refetchInterval: 15_000,
      refetchOnWindowFocus: false,
      retry: 3,
    },
  })

  // 1c. Direct Income Breakdown read (Gateway getIncomeBreakdown)
  const {
    data: directIncomeData,
    refetch: refetchDirectIncome,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.GATEWAY,
    abi: ELZORA_GATEWAY_ABI,
    functionName: 'getIncomeBreakdown',
    args: [address],
    chainId: activeChainId,
    query: {
      enabled: Boolean(address && isConnected),
      staleTime: 10_000,
      refetchInterval: 10_000,
      refetchOnWindowFocus: true,
    },
  })

  // 1d. Direct Referrals list read (Gateway getDirectReferrals)
  const {
    data: directRefsData,
    refetch: refetchDirectRefs,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.GATEWAY,
    abi: ELZORA_GATEWAY_ABI,
    functionName: 'getDirectReferrals',
    args: [address],
    chainId: activeChainId,
    query: {
      enabled: Boolean(address && isConnected),
      staleTime: 10_000,
      refetchInterval: 10_000,
      refetchOnWindowFocus: true,
    },
  })

  // 1e. Member ID read (Gateway getMemberId)
  const {
    data: memberIdData,
    refetch: refetchMemberId,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.GATEWAY,
    abi: ELZORA_GATEWAY_ABI,
    functionName: 'getMemberId',
    args: [address],
    chainId: activeChainId,
    query: {
      enabled: Boolean(address && isConnected),
      staleTime: 60_000,
      refetchInterval: 30_000,
    },
  })

  // 1f. Pending Income Deduction read (Main contract pendingIncomeDeduction)
  const {
    data: pendingDeductionData,
    refetch: refetchPendingDeduction,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.ELZORA,
    abi: ELZORA_MAIN_ABI,
    functionName: 'pendingIncomeDeduction',
    args: [address],
    chainId: activeChainId,
    query: {
      enabled: Boolean(address && isConnected),
      staleTime: 10_000,
      refetchInterval: 15_000,
    },
  })

  // 2. Fetch Protocol Overview via ElzoraGateway
  const {
    data: overviewData,
    refetch: refetchOverview,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.GATEWAY,
    abi: ELZORA_GATEWAY_ABI,
    functionName: 'getProtocolOverview',
    chainId: activeChainId,
    query: {
      staleTime: 15_000,
      refetchInterval: 30_000,
    },
  })

  // 2b. Dedicated Binary Reserve Balance read (ElzoraMain.binaryReserveBalance)
  const {
    data: binaryReserveData,
    refetch: refetchBinaryReserve,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.ELZORA,
    abi: ELZORA_MAIN_ABI,
    functionName: 'binaryReserveBalance',
    chainId: activeChainId,
    query: {
      staleTime: 15_000,
      refetchInterval: 30_000,
    },
  })

  // 3. Fetch User USDT Balance & Allowance to Gateway
  const { data: usdtBalData, refetch: refetchUsdtBal } = useReadContract({
    address: CONTRACT_ADDRESSES.USDT,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [address],
    chainId: activeChainId,
    query: {
      enabled: Boolean(address && isConnected),
      staleTime: 0,
      refetchInterval: 5_000,
      refetchOnWindowFocus: true,
    },
  })

  const { data: usdtAllowanceData, refetch: refetchUsdtAllowance } = useReadContract({
    address: CONTRACT_ADDRESSES.USDT,
    abi: ERC20_ABI,
    functionName: 'allowance',
    args: [address, CONTRACT_ADDRESSES.GATEWAY],
    chainId: activeChainId,
    query: {
      enabled: Boolean(address && isConnected),
      staleTime: 0,
      refetchInterval: 5_000,
      refetchOnWindowFocus: true,
    },
  })

  // 4. Fetch Contract Owner & Pending Owner On-Chain
  const {
    data: onChainOwnerData,
    isLoading: isOwnerLoading,
    isFetched: isOwnerFetched,
    refetch: refetchOwner,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.TETHER_STREAM,
    abi: ELZORA_MAIN_ABI,
    functionName: 'owner',
    chainId: activeChainId,
    query: {
      refetchInterval: 10_000,
    },
  })

  const {
    data: onChainPendingOwnerData,
    isLoading: isPendingOwnerLoading,
    isFetched: isPendingOwnerFetched,
    refetch: refetchPendingOwner,
  } = useReadContract({
    address: CONTRACT_ADDRESSES.TETHER_STREAM,
    abi: ELZORA_MAIN_ABI,
    functionName: 'pendingOwner',
    chainId: activeChainId,
    query: {
      refetchInterval: 5_000,
    },
  })

  // Format User Profile (3-source fallback: Gateway Dashboard -> Gateway getUser -> ElzoraMain getUser)
  const rawProfile = dashData?.profile || directUserData || directMainUserData
  const hasResolvedMemberProfile = Boolean(dashData?.profile || directUserData || directMainUserData)
  const isMemberInfoError = Boolean(
    isConnected &&
    address &&
    !hasResolvedMemberProfile &&
    isDashError &&
    isDirectUserError &&
    isMainUserError
  )
  const rawIncome = dashData?.income || directIncomeData
  const directRefs = (dashData?.directReferrals && dashData.directReferrals.length > 0)
    ? dashData.directReferrals
    : (directRefsData || [])

  const contractOwnerAddress = onChainOwnerData || CONTRACT_ADDRESSES.OWNER_ADDRESS || '0x1AD6f582C38C0Ee6036b4EBCd9Af2Be3376D3DE5'
  const pendingOwnerAddress = onChainPendingOwnerData || '0x0000000000000000000000000000000000000000'
  const isPendingOwner = Boolean(
    address &&
    pendingOwnerAddress &&
    pendingOwnerAddress !== '0x0000000000000000000000000000000000000000' &&
    address.toLowerCase() === pendingOwnerAddress.toLowerCase()
  )

  const isRoot = Boolean(
    address &&
    CONTRACT_ADDRESSES.ROOT_ID &&
    address.toLowerCase() === CONTRACT_ADDRESSES.ROOT_ID.toLowerCase()
  )
  // A wallet is confirmed owner ONLY when on-chain owner equals their address, AND they are NOT pending
  const isOwner = Boolean(
    !isPendingOwner &&
    address &&
    (
      (onChainOwnerData && address.toLowerCase() === onChainOwnerData.toLowerCase()) ||
      (!onChainOwnerData && CONTRACT_ADDRESSES.OWNER_ADDRESS && address.toLowerCase() === CONTRACT_ADDRESSES.OWNER_ADDRESS.toLowerCase())
    )
  )

  // User does NOT get admin access until they accept ownership!
  const isAdmin = Boolean(isOwner && !isPendingOwner)
  const isUserRegistered = Boolean(rawProfile?.isRegistered || directUserData?.isRegistered || directMainUserData?.isRegistered || isRoot)

  // Calculate total income sum from breakdown if totalIncomeEarned is 0 (fallback)
  const computedTotalIncome = rawIncome
    ? (
        BigInt(rawIncome.directIncome || 0n) +
        BigInt(rawIncome.affiliateIncome || 0n) +
        BigInt(rawIncome.clubIncome || 0n) +
        BigInt(rawIncome.matchingIncome || 0n) +
        BigInt(rawIncome.championIncome || 0n) +
        BigInt(rawIncome.weeklyIncome || 0n) +
        BigInt(rawIncome.lifetimeIncome || 0n) +
        BigInt(rawIncome.globalClubIncome || 0n)
      )
    : 0n

  const effectiveTotalIncomeEarned = (rawProfile?.totalIncomeEarned && BigInt(rawProfile.totalIncomeEarned) > 0n)
    ? rawProfile.totalIncomeEarned
    : computedTotalIncome

  const effectiveDirectCount = (rawProfile?.directCount && Number(rawProfile.directCount) > 0)
    ? Number(rawProfile.directCount)
    : directRefs.length

  const memberIdRaw = memberIdData ? Number(memberIdData) : 0
  const formattedMemberId = memberIdRaw > 0 ? `ELZ${memberIdRaw}` : ''

  const profile = rawProfile
    ? {
        userAddress: rawProfile.userAddress || address,
        sponsor: rawProfile.sponsor,
        parent: rawProfile.parent,
        leftChild: rawProfile.leftChild,
        rightChild: rawProfile.rightChild,
        position: Number(rawProfile.position || 0), // 1 = Left, 2 = Right
        isRegistered: isUserRegistered,
        active: isUserRegistered,
        memberId: formattedMemberId,
        memberIdRaw,
        currentRank: Number(rawProfile.currentRank || 1),
        rankName: RANK_NAMES[Number(rawProfile.currentRank || 1)] || 'Starter',
        directCount: effectiveDirectCount,
        leftDirectCount: Number(rawProfile.leftDirectCount || 0n),
        rightDirectCount: Number(rawProfile.rightDirectCount || 0n),
        leftTeamCount: Number(rawProfile.leftTeamCount || 0n),
        rightTeamCount: Number(rawProfile.rightTeamCount || 0n),
        leftCarryVolume: Number(rawProfile.leftCarryVolume || 0n),
        rightCarryVolume: Number(rawProfile.rightCarryVolume || 0n),
        hasMatchedFirstPair: Boolean(rawProfile.hasMatchedFirstPair),
        totalIncomeEarned: formatUnits(effectiveTotalIncomeEarned, tokenDecimals),
        withdrawableBalance: formatUnits(rawProfile.withdrawableBalance || 0n, tokenDecimals),
        totalWithdrawn: formatUnits(rawProfile.totalWithdrawn || 0n, tokenDecimals),
        completedLifetimeMilestones: Number(rawProfile.completedLifetimeMilestones || 0n),
        // Compatibility fields
        packageId: isUserRegistered ? 1 : 0,
        packagePrice: isUserRegistered ? '50.00' : '0.00',
        totalEarned: formatUnits(effectiveTotalIncomeEarned, tokenDecimals),
      }
    : {
        isRegistered: isRoot,
        active: isRoot,
        memberId: formattedMemberId,
        memberIdRaw,
        currentRank: 1,
        rankName: 'Starter',
        directCount: directRefs.length,
        leftTeamCount: 0,
        rightTeamCount: 0,
        totalIncomeEarned: formatUnits(computedTotalIncome, tokenDecimals),
        withdrawableBalance: '0.00',
        totalWithdrawn: '0.00',
        totalEarned: formatUnits(computedTotalIncome, tokenDecimals),
      }

  const incomeBreakdown = rawIncome
    ? {
        directIncome: formatUnits(rawIncome.directIncome || 0n, tokenDecimals),
        affiliateIncome: formatUnits(rawIncome.affiliateIncome || 0n, tokenDecimals),
        clubIncome: formatUnits(rawIncome.clubIncome || 0n, tokenDecimals),
        matchingIncome: formatUnits(rawIncome.matchingIncome || 0n, tokenDecimals),
        championIncome: formatUnits(rawIncome.championIncome || 0n, tokenDecimals),
        weeklyIncome: formatUnits(rawIncome.weeklyIncome || 0n, tokenDecimals),
        lifetimeIncome: formatUnits(rawIncome.lifetimeIncome || 0n, tokenDecimals),
        globalClubIncome: formatUnits(rawIncome.globalClubIncome || 0n, tokenDecimals),
      }
    : {
        directIncome: '0.00',
        affiliateIncome: '0.00',
        clubIncome: '0.00',
        matchingIncome: '0.00',
        championIncome: '0.00',
        weeklyIncome: '0.00',
        lifetimeIncome: '0.00',
        globalClubIncome: '0.00',
      }

  const champion = {
    isEligible: Boolean(dashData?.isChampionEligible),
    pendingReward: formatUnits(dashData?.pendingChampionReward || 0n, tokenDecimals),
  }

  const weekly = {
    currentEpoch: Number(dashData?.currentWeeklyEpoch || 0n),
    currentDirects: Number(dashData?.currentWeeklyDirects || 0n),
    isEligible: Boolean(dashData?.isWeeklyEligibleCurrentEpoch),
  }

  const matching = {
    todayPairs: Number(dashData?.todayMatchingPairs || 0n),
  }

  const milestoneStatus = dashData?.milestoneStatus ? Array.from(dashData.milestoneStatus).map(Number) : []

  const globalClub = {
    entriesCount: Number(dashData?.globalClubEntriesCount || 0n),
    cyclesCompleted: Number(dashData?.globalClubCyclesCompleted || 0n),
  }

  const overview = overviewData
    ? {
        totalUsers: Number(overviewData.totalUsers || 0n),
        totalRegistrationVolume: formatUnits(overviewData.totalRegistrationVolume || 0n, tokenDecimals),
        totalIncomeDistributed: formatUnits(overviewData.totalIncomeDistributed || 0n, tokenDecimals),
        totalLiabilities: formatUnits(overviewData.totalLiabilities || 0n, tokenDecimals),
        contractTokenBalance: formatUnits(overviewData.contractTokenBalance || 0n, tokenDecimals),
        isSolvent: Boolean(overviewData.isSolvent),
        championPoolBalance: formatUnits(overviewData.championPoolBalance || 0n, tokenDecimals),
        binaryReserveBalance: formatUnits(binaryReserveData || 0n, tokenDecimals),
        weeklyPoolBalance: formatUnits(overviewData.weeklyPoolBalance || 0n, tokenDecimals),
        currentWeeklyEpoch: Number(overviewData.currentWeeklyEpoch || 0n),
        currentMonthEpoch: Number(overviewData.currentMonthEpoch || 0n),
        globalClubTotalEntries: Number(overviewData.globalClubTotalEntries || 0n),
        isPaused: Boolean(overviewData.isPaused),
      }
    : {
        totalUsers: 0,
        totalRegistrationVolume: '0.00',
        totalIncomeDistributed: '0.00',
        contractTokenBalance: '0.00',
        isSolvent: true,
      }

  const usdtBalance = usdtBalData ? formatUnits(usdtBalData, tokenDecimals) : '0'
  const usdtAllowance = usdtAllowanceData ? formatUnits(usdtAllowanceData, tokenDecimals) : '0'

  const refreshAll = useCallback(() => {
    refetchDash()
    refetchDirectUser()
    refetchMainUser()
    refetchMemberId()
    refetchOverview()
    refetchBinaryReserve()
    refetchUsdtBal()
    refetchUsdtAllowance()
    refetchOwner()
    refetchPendingOwner()
  }, [refetchDash, refetchDirectUser, refetchMainUser, refetchMemberId, refetchOverview, refetchBinaryReserve, refetchUsdtBal, refetchUsdtAllowance, refetchOwner, refetchPendingOwner])

  // --- Actions ---

  const approveUSDT = async (amount = '50') => {
    setLoading(true)
    setError(null)
    try {
      const parsedAmount = parseUnits(amount.toString(), tokenDecimals)
      const txHash = await writeContractAsync({
        address: CONTRACT_ADDRESSES.USDT,
        abi: ERC20_ABI,
        functionName: 'approve',
        args: [CONTRACT_ADDRESSES.GATEWAY, parsedAmount],
        chain: activeChain,
      })

      // Explicitly wait for blockchain confirmation
      if (publicClient && txHash) {
        await publicClient.waitForTransactionReceipt({ hash: txHash })
      }

      // Force immediate refetch
      await Promise.all([
        refetchUsdtAllowance(),
        refetchUsdtBal(),
      ])

      setLoading(false)
      return txHash
    } catch (err) {
      console.error('Approve failed:', err)
      const cleanMsg = decodeElzoraError(err, 'USDT approval failed. Please try again.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const register = async (sponsor, parent, position = 1) => {
    setLoading(true)
    setError(null)
    try {
      let gasLimit = 3_000_000n
      if (publicClient && address) {
        try {
          const estimated = await publicClient.estimateContractGas({
            address: CONTRACT_ADDRESSES.GATEWAY,
            abi: ELZORA_GATEWAY_ABI,
            functionName: 'register',
            args: [sponsor, parent, Number(position)],
            account: address,
          })
          const buffered = (estimated * 125n) / 100n
          gasLimit = buffered > 8_000_000n ? 8_000_000n : buffered
        } catch (simErr) {
          throw new Error(decodeElzoraError(simErr))
        }
      }

      const txHash = await writeContractAsync({
        address: CONTRACT_ADDRESSES.GATEWAY,
        abi: ELZORA_GATEWAY_ABI,
        functionName: 'register',
        args: [sponsor, parent, Number(position)],
        chain: activeChain,
        chainId: activeChain.id,
        account: address,
        gas: gasLimit,
      })

      if (publicClient && txHash) {
        await publicClient.waitForTransactionReceipt({ hash: txHash })
      }

      await refreshAll()
      setLoading(false)
      return txHash
    } catch (err) {
      console.error('Registration failed:', err)
      const cleanMsg = decodeElzoraError(err)
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const joinGlobalClub = async () => {
    setLoading(true)
    setError(null)
    try {
      const txHash = await writeContractAsync({
        address: CONTRACT_ADDRESSES.GATEWAY,
        abi: ELZORA_GATEWAY_ABI,
        functionName: 'joinGlobalClub',
        chain: activeChain,
      })
      if (publicClient && txHash) {
        await publicClient.waitForTransactionReceipt({ hash: txHash })
      }
      await refreshAll()
      setLoading(false)
      return txHash
    } catch (err) {
      console.error('Join Global Club failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to join Global Club. Please try again.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const withdrawIncome = async () => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.GATEWAY,
        abi: ELZORA_GATEWAY_ABI,
        functionName: 'withdrawIncome',
        chain: activeChain,
      })
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Withdraw income failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Withdrawal failed. Please try again.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const claimChampionReward = async () => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.GATEWAY,
        abi: ELZORA_GATEWAY_ABI,
        functionName: 'claimChampionReward',
        chain: activeChain,
      })
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Claim champion reward failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to claim Champion reward.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const claimWeeklyReward = async (epoch) => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.GATEWAY,
        abi: ELZORA_GATEWAY_ABI,
        functionName: 'claimWeeklyReward',
        args: [BigInt(epoch)],
        chain: activeChain,
      })
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Claim weekly reward failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to claim Weekly reward.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const checkAndAwardLifetimeMilestones = async (userAddr = address) => {
    if (!userAddr) return
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'checkAndAwardLifetimeMilestones',
        args: [userAddr],
        chain: activeChain,
      })
      if (publicClient && tx) {
        await publicClient.waitForTransactionReceipt({ hash: tx })
      }
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Check & award milestone failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to process lifetime milestone.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const claimLifetimeMilestone = async () => {
    return checkAndAwardLifetimeMilestones(address)
  }

  const pauseContract = async () => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'pause',
        chain: activeChain,
      })
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Pause failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to pause contract.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const unpauseContract = async () => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'unpause',
        chain: activeChain,
      })
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Unpause failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to unpause contract.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const setGatewayContract = async (gatewayAddress) => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'setGatewayContract',
        args: [gatewayAddress],
        chain: activeChain,
      })
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Set gateway failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to update gateway contract.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const setTreasuryWallet = async (treasuryAddress) => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'setTreasuryWallet',
        args: [treasuryAddress],
        chain: activeChain,
      })
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Set treasury failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to update treasury wallet.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const emergencyTokenRescue = async (tokenAddress, recipient, amount) => {
    setLoading(true)
    setError(null)
    try {
      const parsedAmount = parseUnits(amount.toString(), tokenDecimals)
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.ELZORA,
        abi: ELZORA_MAIN_ABI,
        functionName: 'emergencyRescue',
        args: [tokenAddress, recipient, parsedAmount],
        chain: activeChain,
      })
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Emergency rescue failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Emergency token rescue failed.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const transferOwnership = async (newOwner) => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'transferOwnership',
        args: [newOwner],
        chain: activeChain,
      })
      if (publicClient && tx) {
        await publicClient.waitForTransactionReceipt({ hash: tx })
      }
      await refreshAll()
      await refetchPendingOwner?.()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Transfer ownership failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to propose ownership transfer.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const cancelOwnershipTransfer = async () => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'cancelOwnershipTransfer',
        chain: activeChain,
      })
      if (publicClient && tx) {
        await publicClient.waitForTransactionReceipt({ hash: tx })
      }
      await refreshAll()
      await refetchPendingOwner?.()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Cancel ownership transfer failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to cancel ownership transfer.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const acceptOwnership = async () => {
    setLoading(true)
    setError(null)
    try {
      let gasLimit = 100_000n
      if (publicClient && address) {
        try {
          const estimated = await publicClient.estimateContractGas({
            address: CONTRACT_ADDRESSES.TETHER_STREAM,
            abi: ELZORA_MAIN_ABI,
            functionName: 'acceptOwnership',
            account: address,
          })
          const buffered = (estimated * 130n) / 100n
          gasLimit = buffered > 300_000n ? 300_000n : buffered
        } catch (simErr) {
          throw new Error(decodeElzoraError(simErr))
        }
      }

      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'acceptOwnership',
        chain: activeChain,
        chainId: activeChain.id,
        account: address,
        gas: gasLimit,
      })
      if (publicClient && tx) {
        await publicClient.waitForTransactionReceipt({ hash: tx })
      }
      await refreshAll()
      await Promise.all([refetchOwner?.(), refetchPendingOwner?.()])
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Accept ownership failed:', err)
      const cleanMsg = decodeElzoraError(err)
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  // --- Weekly Pool Admin Distribution Functions (Champion Pool Discontinued) ---
  const createWeeklyPoolSnapshot = async (epoch) => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'createWeeklyPoolSnapshot',
        args: [BigInt(epoch)],
        chain: activeChain,
      })
      if (publicClient && tx) {
        await publicClient.waitForTransactionReceipt({ hash: tx })
      }
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Create Weekly snapshot failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to create Weekly Pool snapshot.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const distributeWeeklyBatch = async (epoch, batchSize = 50) => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'distributeWeeklyBatch',
        args: [BigInt(epoch), BigInt(batchSize)],
        chain: activeChain,
      })
      if (publicClient && tx) {
        await publicClient.waitForTransactionReceipt({ hash: tx })
      }
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Distribute Weekly batch failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to distribute Weekly batch.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const rolloverWeeklyPool = async (fromEpoch, toEpoch) => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'rolloverWeeklyPool',
        args: [BigInt(fromEpoch), BigInt(toEpoch)],
        chain: activeChain,
      })
      if (publicClient && tx) {
        await publicClient.waitForTransactionReceipt({ hash: tx })
      }
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Rollover Weekly pool failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to rollover weekly pool.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const upgradeContractImplementation = async (newImplementationAddress) => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'upgradeToAndCall',
        args: [newImplementationAddress, '0x'],
        chain: activeChain,
      })
      if (publicClient && tx) {
        await publicClient.waitForTransactionReceipt({ hash: tx })
      }
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Contract upgrade failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Contract implementation upgrade failed.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const setExemptFromDirects = async (account, status = true) => {
    setLoading(true)
    setError(null)
    try {
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'setExemptFromDirects',
        args: [account, status],
        chain: activeChain,
      })
      if (publicClient && tx) {
        await publicClient.waitForTransactionReceipt({ hash: tx })
      }
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Set exempt from directs failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Failed to update exempt status.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  const changeUserWalletByMemberId = async (memberIdNum, newWallet) => {
    setLoading(true)
    setError(null)
    try {
      if (publicClient && address) {
        await publicClient.simulateContract({
          account: address,
          address: CONTRACT_ADDRESSES.TETHER_STREAM,
          abi: ELZORA_MAIN_ABI,
          functionName: 'changeUserWalletByMemberId',
          args: [BigInt(memberIdNum), newWallet],
        })
      }
      const tx = await writeContractAsync({
        address: CONTRACT_ADDRESSES.TETHER_STREAM,
        abi: ELZORA_MAIN_ABI,
        functionName: 'changeUserWalletByMemberId',
        args: [BigInt(memberIdNum), newWallet],
        chain: activeChain,
      })
      if (publicClient && tx) {
        await publicClient.waitForTransactionReceipt({ hash: tx, timeout: 90_000 })
      }
      await refreshAll()
      setLoading(false)
      return tx
    } catch (err) {
      console.error('Wallet migration failed:', err)
      const cleanMsg = decodeElzoraError(err, 'Unable to change member wallet address.')
      setError(cleanMsg)
      setLoading(false)
      throw new Error(cleanMsg)
    }
  }

  return {
    address,
    isConnected,
    CONTRACT_ADDRESSES,
    profile,
    memberId: formattedMemberId,
    memberIdRaw,
    refetchMemberId,
    incomeBreakdown,
    directReferrals: directRefs,
    champion,
    weekly,
    matching,
    milestoneStatus,
    globalClub,
    pendingDeduction: pendingDeductionData ? formatUnits(pendingDeductionData, tokenDecimals) : '0.00',
    refetchPendingDeduction,
    overview,
    contractPaused: Boolean(overview?.isPaused),
    usdtBalance,
    usdtAllowance,
    loading,
    error,
    isProfileFetched: isDashFetched,
    isProfileLoading: isDashLoading,
    refreshAll,
    refetchAll: refreshAll,
    isOwnerLoading,
    isOwnerFetched,
    isPendingOwnerLoading,
    isPendingOwnerFetched,
    approveUSDT,
    register,
    joinGlobalClub,
    withdrawIncome,
    claimChampionReward,
    claimWeeklyReward,
    claimLifetimeMilestone,
    checkAndAwardLifetimeMilestones,
    // Admin Controls
    pauseContract,
    unpauseContract,
    setGatewayContract,
    setTreasuryWallet,
    emergencyRescue: emergencyTokenRescue,
    emergencyTokenRescue,
    contractOwnerAddress,
    pendingOwnerAddress,
    isPendingOwner,
    transferOwnership,
    cancelOwnershipTransfer,
    acceptOwnership,
    createWeeklyPoolSnapshot,
    distributeWeeklyBatch,
    rolloverWeeklyPool,
    upgradeContractImplementation,
    setExemptFromDirects,
    changeUserWalletByMemberId,
    // Shorthands & Registration Flags
    isRegistered: isUserRegistered,
    active: isUserRegistered,
    memberInfo: profile,
    isMemberInfoFetched: Boolean(hasResolvedMemberProfile || isRoot),
    isMemberInfoError,
    isAdmin,
    isOwner,
    isRoot,
  }
}

export const useTetherStream = useElzora
export const useAventraContracts = useElzora
