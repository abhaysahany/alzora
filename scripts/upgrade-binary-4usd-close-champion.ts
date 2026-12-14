import { network } from "hardhat";
import * as dotenv from "dotenv";

dotenv.config();

const PROXY_ADDRESS = "0xAA449d6f4Dad92C1F2D08f7115f9d32B2647Cd2C";
const GATEWAY_ADDRESS = "0x002cB5BbD07163DEf13c41bFaE034866E5d23b5B";
const USDT_ADDRESS = "0x55d398326f99059fF775485246999027B3197955";

async function main() {
  console.log("=========================================================================");
  console.log("UPGRADING ELZORA MAIN: $4/PAIR (25/DAY CAP), BINARY RESERVE & CLOSE CHAMPION");
  console.log("=========================================================================");

  const { ethers } = await network.create({ network: "bscMainnet" });
  const [deployer] = await ethers.getSigners();
  console.log("Owner / Deployer:", deployer.address);

  const feeData = await ethers.provider.getFeeData();
  const gasPrice = feeData.gasPrice ?? ethers.parseUnits("1", "gwei");
  console.log("Gas Price:", ethers.formatUnits(gasPrice, "gwei"), "gwei");

  const ElzoraMainFactory = await ethers.getContractFactory("ElzoraMain");
  const proxy = ElzoraMainFactory.attach(PROXY_ADDRESS) as any;

  const champPoolBefore = await proxy.championPoolBalance();
  console.log("Pre-Upgrade championPoolBalance:", ethers.formatUnits(champPoolBefore, 18), "USDT");

  // Deploy new ElzoraMain implementation
  console.log("\n--- STEP 1: DEPLOYING NEW ELZORA MAIN IMPLEMENTATION ---");
  const newImpl = await ElzoraMainFactory.deploy({ gasPrice });
  await newImpl.waitForDeployment();
  const newImplAddress = await newImpl.getAddress();
  console.log("New Implementation deployed at:", newImplAddress);

  // Upgrade UUPS proxy
  console.log("\n--- STEP 2: UPGRADING UUPS PROXY ---");
  const upgradeTx = await proxy.upgradeToAndCall(newImplAddress, "0x", { gasPrice });
  console.log("Upgrade Tx sent:", upgradeTx.hash);
  await upgradeTx.wait();
  console.log("UUPS Proxy upgraded successfully!");

  // Verify on-chain constants and ElzoraGateway compatibility
  console.log("\n--- STEP 3: VERIFYING POST-UPGRADE STATE & GATEWAY COMPATIBILITY ---");
  const [pairRate, maxDaily, champUsd, matchingUsd, binaryReserve] = await Promise.all([
    proxy.PAIR_RATE_USD(),
    proxy.MAX_DAILY_PAIRS(),
    proxy.CHAMPION_POOL_USD(),
    proxy.MATCHING_INCOME_USD(),
    proxy.binaryReserveBalance(),
  ]);
  console.log("PAIR_RATE_USD:", pairRate.toString());
  console.log("MAX_DAILY_PAIRS:", maxDaily.toString());
  console.log("CHAMPION_POOL_USD:", champUsd.toString());
  console.log("MATCHING_INCOME_USD:", matchingUsd.toString());
  console.log("binaryReserveBalance:", ethers.formatUnits(binaryReserve, 18), "USDT");

  const gateway = await ethers.getContractAt("ElzoraGateway", GATEWAY_ADDRESS);
  const rootAddr = await proxy.rootAddress();
  const [dash, overview] = await Promise.all([
    gateway.getUserDashboard(rootAddr),
    gateway.getProtocolOverview(),
  ]);
  console.log("Gateway getUserDashboard(root) OK -> Champion historical income:", ethers.formatUnits(dash.income.championIncome, 18), "USDT");
  console.log("Gateway getProtocolOverview() OK -> Total Users:", overview.totalUsers.toString(), "| Champion Pool:", ethers.formatUnits(overview.championPoolBalance, 18));

  const usdt = new ethers.Contract(USDT_ADDRESS, ["function balanceOf(address) view returns (uint256)"], ethers.provider);
  console.log("Contract USDT Balance:", ethers.formatUnits(await usdt.balanceOf(PROXY_ADDRESS), 18), "USDT");
}

main().catch((err) => {
  console.error("Upgrade failed:", err);
  process.exit(1);
});
