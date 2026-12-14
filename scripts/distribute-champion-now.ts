import { network } from "hardhat";
import * as dotenv from "dotenv";

dotenv.config();

const PROXY_ADDRESS = "0xAA449d6f4Dad92C1F2D08f7115f9d32B2647Cd2C";
const USDT_ADDRESS = "0x55d398326f99059fF775485246999027B3197955";
const TARGET_MONTH_EPOCH = 1n;

async function main() {
  console.log("========================================================================");
  console.log("UPGRADING ELZORA MAIN & DISTRIBUTING FULL CHAMPION POOL ($87.00 USDT)");
  console.log("========================================================================");

  const { ethers } = await network.create({
    network: "bscMainnet",
  });

  const [deployer] = await ethers.getSigners();
  console.log("Operator / Owner:", deployer.address);

  const feeData = await ethers.provider.getFeeData();
  const gasPrice = feeData.gasPrice ?? ethers.parseUnits("3", "gwei");
  console.log("Gas Price:", ethers.formatUnits(gasPrice, "gwei"), "gwei");

  const erc20Abi = ["function balanceOf(address) view returns (uint256)"];
  const usdt = new ethers.Contract(USDT_ADDRESS, erc20Abi, ethers.provider);

  const ElzoraMainFactory = await ethers.getContractFactory("ElzoraMain");
  const proxy = ElzoraMainFactory.attach(PROXY_ADDRESS) as any;

  const champPoolBefore = await proxy.championPoolBalance();
  const members: string[] = await proxy.getChampionMembers();
  const contractBalBefore = await usdt.balanceOf(PROXY_ADDRESS);

  console.log("\n--- PRE-DISTRIBUTION STATE ---");
  console.log("Contract USDT Balance:", ethers.formatUnits(contractBalBefore, 18), "USDT");
  console.log("Champion Pool Balance:", ethers.formatUnits(champPoolBefore, 18), "USDT");
  console.log("Qualified Champions (" + members.length + "):");
  for (const m of members) {
    const [bal, ded, inc] = await Promise.all([
      usdt.balanceOf(m),
      proxy.pendingIncomeDeduction(m),
      proxy.getIncomeBreakdown(m),
    ]);
    console.log(
      `  ${m} | Wallet: ${ethers.formatUnits(bal, 18)} USDT | Deduction: ${ethers.formatUnits(ded, 18)} USDT | ChampIncome: ${ethers.formatUnits(inc.championIncome, 18)} USDT`
    );
  }

  if (champPoolBefore === 0n) {
    console.log("Champion pool balance is already 0. Exiting.");
    return;
  }

  // Step 1: Deploy new ElzoraMain Implementation
  console.log("\n--- STEP 1: DEPLOYING NEW ELZORA MAIN IMPLEMENTATION ---");
  const newImpl = await ElzoraMainFactory.deploy({ gasPrice });
  await newImpl.waitForDeployment();
  const newImplAddress = await newImpl.getAddress();
  console.log("New Implementation deployed at:", newImplAddress);

  // Step 2: Upgrade UUPS Proxy
  console.log("\n--- STEP 2: UPGRADING UUPS PROXY ---");
  const upgradeTx = await proxy.upgradeToAndCall(newImplAddress, "0x", { gasPrice });
  console.log("Upgrade Tx sent:", upgradeTx.hash);
  await upgradeTx.wait();
  console.log("UUPS Proxy upgraded successfully!");

  // Step 3: Execute Champion Pool Distribution
  console.log(`\n--- STEP 3: EXECUTING distributeChampionPoolNow(${TARGET_MONTH_EPOCH}) ---`);
  const distTx = await proxy.distributeChampionPoolNow(TARGET_MONTH_EPOCH, { gasPrice });
  console.log("Distribution Tx sent:", distTx.hash);
  await distTx.wait();
  console.log("Champion Pool distributed successfully!");

  // Step 4: Verify Post-Distribution State
  const champPoolAfter = await proxy.championPoolBalance();
  const contractBalAfter = await usdt.balanceOf(PROXY_ADDRESS);
  const recordAfter = await proxy.championMonthlyRecords(TARGET_MONTH_EPOCH);

  console.log("\n--- POST-DISTRIBUTION STATE ---");
  console.log("Contract USDT Balance:", ethers.formatUnits(contractBalAfter, 18), "USDT");
  console.log("Champion Pool Balance:", ethers.formatUnits(champPoolAfter, 18), "USDT");
  console.log("Month #" + TARGET_MONTH_EPOCH + " Record:", {
    totalPool: ethers.formatUnits(recordAfter.totalPool, 18),
    totalMembers: recordAfter.totalMembers.toString(),
    rewardPerMember: ethers.formatUnits(recordAfter.rewardPerMember, 18),
    distributedMembersCount: recordAfter.distributedMembersCount.toString(),
    isSnapshotCreated: recordAfter.isSnapshotCreated,
    isFullyDistributed: recordAfter.isFullyDistributed,
  });

  for (const m of members) {
    const [bal, ded, inc] = await Promise.all([
      usdt.balanceOf(m),
      proxy.pendingIncomeDeduction(m),
      proxy.getIncomeBreakdown(m),
    ]);
    console.log(
      `  ${m} | Wallet: ${ethers.formatUnits(bal, 18)} USDT | Deduction: ${ethers.formatUnits(ded, 18)} USDT | ChampIncome: ${ethers.formatUnits(inc.championIncome, 18)} USDT`
    );
  }
}

main().catch((err) => {
  console.error("Execution failed:", err);
  process.exit(1);
});
