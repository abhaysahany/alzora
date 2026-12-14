import { connectorsForWallets } from '@rainbow-me/rainbowkit'
import {
  trustWallet,
  tokenPocketWallet,
  safepalWallet,
  metaMaskWallet,
  binanceWallet,
  walletConnectWallet,
  okxWallet,
  injectedWallet,
} from '@rainbow-me/rainbowkit/wallets'
import { createConfig, http, fallback } from 'wagmi'
import { bscTestnet, bsc } from 'wagmi/chains'

const projectId =
  import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ||
  'f796d115e5cf859b4334a179576c6665'

const mainnetRpc =
  import.meta.env.VITE_BSC_MAINNET_RPC ||
  'https://bsc-dataseed.binance.org/'

const testnetRpc =
  import.meta.env.VITE_BSC_TESTNET_RPC ||
  'https://bsc-testnet.publicnode.com'

const connectors = connectorsForWallets(
  [
    {
      groupName: 'Supported Web3 Wallets',
      wallets: [
        trustWallet,
        tokenPocketWallet,
        safepalWallet,
        metaMaskWallet,
        binanceWallet,
        walletConnectWallet,
        okxWallet,
        injectedWallet,
      ],
    },
  ],
  {
    appName: 'Elzora Ecosystem',
    projectId,
  }
)

export const config = createConfig({
  connectors,
  chains: [bsc, bscTestnet],
  transports: {
    [bsc.id]: fallback([
      http(mainnetRpc),
      http('https://bsc-dataseed1.defibit.io/'),
      http('https://bsc-dataseed1.ninicoin.io/'),
      http('https://bsc-rpc.publicnode.com'),
    ]),
    [bscTestnet.id]: fallback([
      http(testnetRpc),
      http('https://bsc-testnet.publicnode.com'),
    ]),
  },
  ssr: false,
})

