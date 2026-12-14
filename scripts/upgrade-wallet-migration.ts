import { network } from "hardhat";
import * as dotenv from "dotenv";

dotenv.config();

const PROXY_ADDRESS = "0xAA449d6f4Dad92C1F2D08f7115f9d32B2647Cd2C";
const GATEWAY_ADDRESS = "0x002cB5BbD07163DEf13c41bFaE034866E5d23b5B";

async function main() {
  console.log("=========================================================================");
  console.log("UPGRADING ELZORA MAIN: ADD ADMIN WALLET MIGRATION BY MEMBER ID");
  console.log("=========================================================================");

  const { ethers } = await network.create({ network: "bscMainnet" });
  const [deployer] = await ethers.getSigners();
  console.log("Owner / Deployer:", deployer.address);

  const feeData = await ethers.provider.getFeeData();
  const gasPrice = feeData.gasPrice ?? ethers.parseUnits("1", "gwei");
  console.log("Gas Price:", ethers.formatUnits(gasPrice, "gwei"), "gwei");

  // Step 1: Deploy external delegatecall migration library
  console.log("\n--- STEP 1: DEPLOYING ElzoraWalletMigrationLib ---");
  const LibFactory = await ethers.getContractFactory("ElzoraWalletMigrationLib");
  const migLib = await LibFactory.deploy({ gasPrice });
  await migLib.waitForDeployment();
  const libAddr = await migLib.getAddress();
  console.log("ElzoraWalletMigrationLib deployed at:", libAddr);

  // Step 2: Deploy new ElzoraMain implementation linked to the library
  console.log("\n--- STEP 2: DEPLOYING NEW ELZORA MAIN IMPLEMENTATION ---");
  const ElzoraMainFactory = await ethers.getContractFactory("ElzoraMain", {
    libraries: { ElzoraWalletMigrationLib: libAddr },
  });
  const newImpl = await ElzoraMainFactory.deploy({ gasPrice });
  await newImpl.waitForDeployment();
  const newImplAddr = await newImpl.getAddress();
  console.log("New ElzoraMain implementation deployed at:", newImplAddr);

  // Step 3: Upgrade UUPS proxy
  console.log("\n--- STEP 3: UPGRADING UUPS PROXY ---");
  const proxy = ElzoraMainFactory.attach(PROXY_ADDRESS) as any;
  const upgradeTx = await proxy.upgradeToAndCall(newImplAddr, "0x", { gasPrice });
  console.log("Upgrade Tx sent:", upgradeTx.hash);
  await upgradeTx.wait();
  console.log("UUPS Proxy upgraded successfully!");

  // Step 4: Verify storage integrity & Gateway compatibility
  console.log("\n--- STEP 4: VERIFYING POST-UPGRADE STATE & GATEWAY ---");
  const [pairRate, maxDaily, totalUsers, binaryReserve, rootAddr] = await Promise.all([
    proxy.PAIR_RATE_USD(),
    proxy.MAX_DAILY_PAIRS(),
    proxy.totalUsers(),
    proxy.binaryReserveBalance(),
    proxy.rootAddress(),
  ]);
  console.log("PAIR_RATE_USD:", pairRate.toString());
  console.log("MAX_DAILY_PAIRS:", maxDaily.toString());
  console.log("totalUsers:", totalUsers.toString());
  console.log("binaryReserveBalance:", ethers.formatUnits(binaryReserve, 18), "USDT");
  console.log("rootAddress:", rootAddr);

  const gateway = await ethers.getContractAt("ElzoraGateway", GATEWAY_ADDRESS);
  const overview = await gateway.getProtocolOverview();
  console.log("Gateway getProtocolOverview OK -> totalUsers:", overview.totalUsers.toString());
}

main().catch((err) => {
  console.error("Upgrade failed:", err);
  process.exit(1);
});
