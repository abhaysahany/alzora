import { network } from "hardhat";
import * as dotenv from "dotenv";

dotenv.config();

const PROXY_ADDRESS = "0xAA449d6f4Dad92C1F2D08f7115f9d32B2647Cd2C";
const GATEWAY_ADDRESS = "0x002cB5BbD07163DEf13c41bFaE034866E5d23b5B";
const USDT_ADDRESS = "0x55d398326f99059fF775485246999027B3197955";

async function main() {
  console.log("=========================================================================");
  console.log("MIGRATING ELZORA MAIN: 8 SEPARATE GLOBAL POOL TREES & RECONCILIATION");
  console.log("=========================================================================");

  const { ethers } = await network.create({ network: "bscMainnet" });
  const [deployer] = await ethers.getSigners();
  console.log("Owner / Deployer:", deployer.address);

  const feeData = await ethers.provider.getFeeData();
  const minGas = ethers.parseUnits("0.1", "gwei");
  const gasPrice = feeData.gasPrice && feeData.gasPrice > minGas ? feeData.gasPrice : minGas;
  console.log("Gas Price:", ethers.formatUnits(gasPrice, "gwei"), "gwei");

  const gateway = await ethers.getContractAt("ElzoraGateway", GATEWAY_ADDRESS);
  const existingMain = await ethers.getContractAt("ElzoraMain", PROXY_ADDRESS);

  const totalUsers = Number(await gateway.getGlobalMatrixUsersCount());
  console.log("Live Total Global Matrix Users:", totalUsers);

  // Fetch orderedUsers[0..totalUsers-1] + existing paid clubIncome & pending deductions
  const orderedUsers: string[] = [];
  const sponsors: Record<string, string> = {};
  const alreadyPaidClub: Record<string, bigint> = {};
  const existingDeduction: Record<string, bigint> = {};

  for (let i = 1; i <= totalUsers; i++) {
    const addr = await gateway.globalMatrixUsers(i);
    orderedUsers.push(addr);
    const [u, inc, ded] = await Promise.all([
      gateway.getUser(addr),
      gateway.getIncomeBreakdown(addr),
      existingMain.pendingIncomeDeduction(addr),
    ]);
    const lc = addr.toLowerCase();
    sponsors[lc] = u.sponsor;
    alreadyPaidClub[lc] = inc.clubIncome;
    existingDeduction[lc] = ded;
  }

  // Step 1: Deploy libraries
  console.log("\n--- STEP 1: DEPLOYING LIBRARIES ---");
  const MigLibFactory = await ethers.getContractFactory("ElzoraWalletMigrationLib");
  const migLib = await MigLibFactory.deploy({ gasPrice });
  await migLib.waitForDeployment();
  const migLibAddr = await migLib.getAddress();
  console.log("ElzoraWalletMigrationLib:", migLibAddr);

  const ClubLibFactory = await ethers.getContractFactory("ElzoraGlobalClubLib");
  const clubLib = await ClubLibFactory.deploy({ gasPrice });
  await clubLib.waitForDeployment();
  const clubLibAddr = await clubLib.getAddress();
  console.log("ElzoraGlobalClubLib:", clubLibAddr);

  // Step 2: Deploy new ElzoraMain implementation
  console.log("\n--- STEP 2: DEPLOYING NEW ELZORA MAIN IMPLEMENTATION ---");
  const ElzoraMainFactory = await ethers.getContractFactory("ElzoraMain", {
    libraries: {
      ElzoraWalletMigrationLib: migLibAddr,
      ElzoraGlobalClubLib: clubLibAddr,
    },
  });
  const newImpl = await ElzoraMainFactory.deploy({ gasPrice });
  await newImpl.waitForDeployment();
  const newImplAddr = await newImpl.getAddress();
  console.log("New ElzoraMain impl:", newImplAddr);

  // Step 3: Upgrade UUPS Proxy
  console.log("\n--- STEP 3: UPGRADING UUPS PROXY ---");
  const proxy = ElzoraMainFactory.attach(PROXY_ADDRESS) as any;
  const upgradeTx = await proxy.upgradeToAndCall(newImplAddr, "0x", { gasPrice });
  console.log("Upgrade Tx:", upgradeTx.hash);
  await upgradeTx.wait();
  console.log("Proxy upgraded!");

  // Step 4: Sync on-chain 8 Separate Global Pool Trees (no payouts yet)
  console.log("\n--- STEP 4: SYNCING GLOBAL CLUB POOL TREES ON-CHAIN ---");
  const syncTx = await proxy.syncGlobalClubPoolState(orderedUsers, { gasPrice });
  console.log("Sync Tx:", syncTx.hash);
  await syncTx.wait();
  console.log("Global Club Pool Trees synced for", orderedUsers.length, "users!");

  // Step 5: Compute exact expected Club Income per user from on-chain clubRanks
  const rankReqs: number[] = [];
  const rankNets: bigint[] = [];
  const rankSponsors: bigint[] = [];
  const tokenUnit = await proxy.tokenUnit();
  for (let r = 0; r < 8; r++) {
    const cfg = await proxy.clubRanks(r);
    rankReqs.push(Number(cfg.requiredMembers));
    rankNets.push(cfg.netProfit * tokenUnit);
    rankSponsors.push(cfg.sponsorIncome * tokenUnit);
  }

  // Deterministic replay matching ElzoraGlobalClubLib
  const poolNodes: string[][] = Array.from({ length: 8 }, () => []);
  const poolHead = Array(8).fill(0);
  const prog: Record<string, number[]> = {};
  const done: Record<string, boolean[]> = {};
  const expectedClub: Record<string, bigint> = {};
  for (const addr of orderedUsers) {
    const lc = addr.toLowerCase();
    prog[lc] = Array(8).fill(0);
    done[lc] = Array(8).fill(false);
    expectedClub[lc] = 0n;
  }

  for (const addr of orderedUsers) {
    const pending: Array<string | null> = Array(8).fill(null);
    pending[0] = addr;
    for (let r = 0; r < 8; r++) {
      const entrant = pending[r];
      if (!entrant) break;
      poolNodes[r].push(entrant);
      if (poolNodes[r].length <= 1) continue;
      const headIdx = poolHead[r];
      const headUser = poolNodes[r][headIdx];
      const hLc = headUser.toLowerCase();
      if (hLc === entrant.toLowerCase() || done[hLc][r]) continue;
      prog[hLc][r]++;
      if (prog[hLc][r] >= rankReqs[r]) {
        done[hLc][r] = true;
        expectedClub[hLc] += rankNets[r];
        const sp = sponsors[hLc]?.toLowerCase();
        if (sp && expectedClub[sp] !== undefined && rankSponsors[r] > 0n) {
          expectedClub[sp] += rankSponsors[r];
        }
        poolHead[r] = headIdx + 1;
        if (r < 7) pending[r + 1] = headUser;
      }
    }
  }

  // Step 6: Execute exact backlog payouts & pending deductions
  console.log("\n--- STEP 5: RECONCILING BACKLOG PAYOUTS & DEDUCTIONS ---");
  let totalPaidOut = 0n;
  let totalDeductionsAdded = 0n;

  for (const addr of orderedUsers) {
    const lc = addr.toLowerCase();
    const paid = alreadyPaidClub[lc] || 0n;
    const exp = expectedClub[lc] || 0n;
    if (exp > paid) {
      const diff = exp - paid;
      console.log(`Paying backlog $${ethers.formatUnits(diff, 18)} USDT to ${addr}...`);
      const tx = await proxy.issueBacklogClubIncome(addr, diff, { gasPrice });
      await tx.wait();
      console.log("  -> Paid Tx:", tx.hash);
      totalPaidOut += diff;
    } else if (paid > exp) {
      const overpaid = paid - exp;
      const newDed = (existingDeduction[lc] || 0n) + overpaid;
      console.log(`Setting deduction +$${ethers.formatUnits(overpaid, 18)} (total $${ethers.formatUnits(newDed, 18)}) on ${addr}...`);
      const tx = await proxy.setPendingIncomeDeduction(addr, newDed, { gasPrice });
      await tx.wait();
      console.log("  -> Deduction Tx:", tx.hash);
      totalDeductionsAdded += overpaid;
    }
  }

  // Step 7: Final Verification
  const usdt = new ethers.Contract(USDT_ADDRESS, ["function balanceOf(address) view returns (uint256)"], ethers.provider);
  const [p0, p1, p2, bal, ov] = await Promise.all([
    proxy.getGlobalClubPoolNodes(0),
    proxy.getGlobalClubPoolNodes(1),
    proxy.getGlobalClubPoolNodes(2),
    usdt.balanceOf(PROXY_ADDRESS),
    gateway.getProtocolOverview(),
  ]);
  console.log("\n=== MIGRATION COMPLETE ===");
  console.log("Pool 0 (Starter) nodes:", p0.length);
  console.log("Pool 1 (Leader) nodes:", p1.length);
  console.log("Pool 2 (Achiever) nodes:", p2.length);
  console.log("Total Backlog Paid Out:", ethers.formatUnits(totalPaidOut, 18), "USDT");
  console.log("Total Overpaid Deductions Set:", ethers.formatUnits(totalDeductionsAdded, 18), "USDT");
  console.log("Post-Migration Contract USDT Balance:", ethers.formatUnits(bal, 18), "USDT");
  console.log("Gateway Overview OK -> totalUsers:", ov.totalUsers.toString());
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
